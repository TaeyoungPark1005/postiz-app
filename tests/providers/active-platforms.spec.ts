const mockRegister = jest.fn();
jest.mock('nestjs-temporal-core', () => ({
  TemporalModule: { register: (options: unknown) => mockRegister(options) },
}));
jest.mock('@gitroom/nestjs-libraries/integrations/integration.manager', () => ({
  socialIntegrationList: [
    'x',
    'youtube',
    'tiktok',
    'tiktok-business',
    'threads',
    'instagram',
    'instagram-standalone',
    'linkedin',
    'reddit',
  ].map((identifier) => ({ identifier, maxConcurrentJob: 400 })),
}));

import { getTemporalModule } from '@gitroom/nestjs-libraries/temporal/temporal.module';

const workers = (value?: string) => {
  if (value === undefined) {
    delete process.env.ACTIVE_PLATFORMS;
  } else {
    process.env.ACTIVE_PLATFORMS = value;
  }
  getTemporalModule(true, '/workflows', []);
  return mockRegister.mock.calls.at(-1)![0].workers as any[];
};
const queues = (value?: string) => workers(value).map((w) => w.taskQueue);

describe('ACTIVE_PLATFORMS', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterAll(() => {
    delete process.env.ACTIVE_PLATFORMS;
  });

  it('runs only main, the listed platforms and the email queues', () => {
    expect(queues('youtube,tiktok,threads,instagram').sort()).toEqual(
      ['email', 'email-bulk', 'instagram', 'main', 'threads', 'tiktok', 'youtube'].sort()
    );
  });

  it('runs the instagram queue for instagram-standalone', () => {
    expect(queues('instagram-standalone')).toContain('instagram');
  });

  it('runs every platform when it is not set', () => {
    expect(queues()).toEqual(expect.arrayContaining(['x', 'linkedin', 'reddit']));
    expect(queues('')).toEqual(queues());
  });

  it('runs workflows on main only and caps the concurrency', () => {
    const list = workers('youtube');
    expect(list.filter((w) => w.workflowsPath).map((w) => w.taskQueue)).toEqual(['main']);
    for (const { workerOptions } of list) {
      expect(workerOptions.maxConcurrentActivityTaskExecutions).toBeLessThanOrEqual(100);
    }
  });
});
