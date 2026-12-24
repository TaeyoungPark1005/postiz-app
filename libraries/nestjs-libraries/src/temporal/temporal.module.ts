import { TemporalModule } from 'nestjs-temporal-core';
import { socialIntegrationList } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { emailQueues } from '@gitroom/nestjs-libraries/temporal/email.queues';

/**
 * ACTIVE_PLATFORMS 로 기동할 Temporal 워커를 실제 사용하는 플랫폼으로 좁힌다.
 *
 * 기본값(미설정)은 지원 플랫폼 전체를 띄우는 upstream 동작이다. SaaS 로서는
 * 맞지만, 셀프호스트에서는 계정이 하나도 없는 플랫폼까지 워커를 띄운다.
 * 라즈베리파이(4코어/7.6GB)에서 이게 메모리를 고갈시켜 orchestrator 가 반복
 * 크래시했고, 발행 워크플로우가 videos.insert() 도중 죽어 DB 에 결과를 쓰지
 * 못한 채 재시작되면서 YouTube 에 같은 영상이 10 번 중복 업로드됐다
 * (2026-07-28 사고).
 *
 * ⚠️ 라우팅 키는 providerIdentifier 가 아니라 그 하이픈 앞부분이다
 * (posts.service.ts: `providerIdentifier.split('-')[0].toLowerCase()`).
 * 따라서 instagram-standalone 을 쓰면 `instagram` 을, linkedin-page 를 쓰면
 * `linkedin` 을 넣어야 한다. 여기서 빠진 플랫폼은 워커가 없어 발행이 QUEUE 에
 * 영원히 쌓이므로, 채널을 새로 연결하면 이 값도 함께 갱신할 것.
 *
 * 예: ACTIVE_PLATFORMS=youtube,tiktok,threads,instagram
 */
const resolveActivePlatforms = (): string[] | null => {
  const raw = (process.env.ACTIVE_PLATFORMS || '').trim();
  if (!raw) {
    // 미설정이면 좁히지 않는다 — 설정을 깜빡했을 때 발행이 조용히 멈추는 것보다
    // 느리더라도 동작하는 쪽이 안전하다.
    return null;
  }

  const list = raw
    .split(',')
    .map((p) => p.trim().split('-')[0].toLowerCase())
    .filter(Boolean);

  // 'main' 은 스케줄링 등 공용 워크플로우용이라 항상 필요하다.
  return list.length ? Array.from(new Set(['main', ...list])) : null;
};

export const getTemporalModule = (
  isWorkers: boolean,
  path?: string,
  activityClasses?: any[]
) => {
  const activePlatforms = resolveActivePlatforms();

  // Queues this worker server should NOT run, comma-separated
  // (e.g. EXCLUDE_QUEUE="reddit,x,twitch"). Use it to pin a queue to a single
  // server: exclude it on every server except the one that should own it.
  // Meant for the providers whose concurrency is too low to split (limit 1).
  const excludeQueues = (process.env.EXCLUDE_QUEUE || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // How many worker servers share each (non-excluded) queue. Per-server
  // concurrency is divided by this so the GLOBAL concurrency stays correct.
  // 1 server => 1 (full), 2 servers => 2 (half each), 3 servers => 3, etc.
  const divider = Math.max(
    1,
    Number(process.env.WORKER_CONCURRENCY_DIVIDER) || 1
  );

  const workers = !isWorkers
    ? []
    : [
        ...[
          { identifier: 'main', maxConcurrentJob: undefined },
          ...socialIntegrationList,
        ]
          .filter((f) => f.identifier.indexOf('-') === -1)
          .map((integration) => ({
            integration,
            taskQueue: integration.identifier.split('-')[0],
          }))
          .filter(
            ({ taskQueue }) =>
              !activePlatforms ||
              activePlatforms.includes(taskQueue.toLowerCase())
          )
          .filter(({ taskQueue }) => !excludeQueues.includes(taskQueue))
          .map(({ integration, taskQueue }) => {
            // Split the per-provider cap across the servers sharing this
            // queue. Floor (never below 1) so the global total never exceeds
            // the provider's limit. Providers whose limit is smaller than the
            // server count must be pinned via EXCLUDE_QUEUE instead.
            const concurrency = integration.maxConcurrentJob
              ? Math.max(1, Math.floor(integration.maxConcurrentJob / divider))
              : undefined;

            // Workflows only ever run on the `main` queue; the other Workers
            // are activity-only, so skip the workflow bundle (webpack build,
            // workflow thread + V8 isolate, sticky cache) on them.
            return {
              taskQueue,
              ...(taskQueue === 'main' ? { workflowsPath: path! } : {}),
              activityClasses: activityClasses!,
              autoStart: true,
              workerOptions: {
                // ACTIVE_PLATFORMS 를 쓰는 작은 서버에서는 SDK 기본값(100)을 상한으로 둔다
                maxConcurrentActivityTaskExecutions: activePlatforms
                  ? Math.min(concurrency || 100, 100)
                  : concurrency || 1000000,
                // By default the SDK throttles heartbeat sends to 60s, so
                // against the workflow's heartbeatTimeout one dropped send
                // or a minute of event-loop lag eats most of the margin.
                // Sending every 15s keeps the recorded heartbeat fresh even
                // when individual sends fail or fire late.
                maxHeartbeatThrottleInterval: '15s',
              },
            };
          }),
        // Activity-only Workers for emails, rate limited server side
        // across all workers to stay under the Resend limit.
        // ACTIVE_PLATFORMS 와 무관하게 항상 띄운다: 알림 메일 워크플로우가 이
        // 큐로만 보내므로 워커가 없으면 영원히 열린 채 쌓인다. 번들이 없어 가볍다.
        ...Object.values(emailQueues)
          .filter(({ taskQueue }) => !excludeQueues.includes(taskQueue))
          .map(({ taskQueue, perSecond }) => ({
            taskQueue,
            activityClasses: activityClasses!,
            autoStart: true,
            workerOptions: {
              maxConcurrentActivityTaskExecutions: 10,
              maxTaskQueueActivitiesPerSecond: perSecond,
            },
          })),
      ];

  if (isWorkers) {
    // 어떤 큐가 떴는지 남겨두면 "발행이 QUEUE 에서 안 넘어간다" 는 사고를
    // 즉시 판별할 수 있다.
    console.log(
      `[temporal] workers(${workers.length}): ${workers
        .map((w) => w.taskQueue)
        .join(', ')}` +
        (activePlatforms
          ? ` — ACTIVE_PLATFORMS 로 제한됨`
          : ` — ACTIVE_PLATFORMS 미설정, 전체 기동`)
    );
  }

  return TemporalModule.register({
    isGlobal: true,
    connection: {
      address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
      ...(process.env.TEMPORAL_TLS === 'true' ? { tls: true } : {}),
      ...(process.env.TEMPORAL_API_KEY
        ? { apiKey: process.env.TEMPORAL_API_KEY }
        : {}),
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    },
    taskQueue: 'main',
    logLevel: 'error',
    ...(isWorkers ? { workers } : {}),
  });
};
