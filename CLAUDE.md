This project is Postiz, a tool to schedule social media and chat posts to 28+ channels.
You can add posts to the calendar, they will be added into a workflow and posted at the right time.
You can find things like:
- Schedule posts
- Calendar view
- Analytics
- Team management
- Media library

This project is a monorepo with a root only package.json of dependencies.
Made with PNPM.
We have 3 important folders

- apps/backend - this is where the API code is (NESTJS)
- apps/orchestrator - this is temporal, it's for background jobs (NESTJS) it contains all the workflows and activities
- apps/frontend - this is the code of the frontend (Vite ReactJS)
- /libraries contains a lot of services shared between backend and orchestrator and frontend components.

We are using only pnpm, don't use any other dependency manager.
Never install frontend components from npmjs, focus on writing native components.

The project uses tailwind 3, before writing any component look at:
- /apps/frontend/src/app/colors.scss
- /apps/frontend/src/app/global.scss
- /apps/frontend/tailwind.config.js

All the --color-custom* are deprecated, don't use them.

And check other components in the system before to get the right design.

When working on the backend we need to pass the 3 layers:
DTO >> Controller >> Service >> Repository (no shortcuts)
In some cases we will have
DTO >> Controller >> Manager >> Service >> Repository.

Most of the server logic should be inside of libs/server.
The backend repository is mostly used to write controller, and import files from libs.server.

For the frontend follow this:
- Many of the UI components lives in /apps/frontend/src/components/ui
- Routing is in /apps/frontend/src/app
- Components are in /apps/frontend/src/components
- always use SWR to fetch stuff, and use "useFetch" hook from /libraries/helpers/src/utils/custom.fetch.tsx

When using SWR, each one have to be in a separate hook and must comply with react-hooks/rules-of-hooks, never put eslint-disable-next-line on it.

It means that this is valid:
const useCommunity = () => {
   return useSWR....
}

This is not valid:
const useCommunity = () => {
  return {
    communities: () => useSWR<CommunitiesListResponse>("communities", getCommunities),
    providers: () => useSWR<ProvidersListResponse>("providers", getProviders),
  };
}

- Linting of the project can run only from the root.
- Use only pnpm.
- Never use RAW SQL queries, always use Prisma.
- The system is in production with many users, if you want to change something, you need to be sure that you are not breaking anything for existing users and a migration might be needed
- Whenever you generate a PR, PR description, or similar, **always** follow the PR Template (.github/PULL_REQUEST_TEMPLATE.md)
- Every PR description **must** contain a `# QA` section with real, numbered steps a reviewer can follow to verify the change (setup, action, expected result), written so they can be run without asking the author anything. This is not optional and applies to humans and agents alike, including one-line fixes. The section is extracted verbatim and shown on the review board, so:
  - Use the exact heading `# QA` (`# Testing`, `# Test plan`, `# How to test`, `# How to verify`, `# Verification`, `# Steps to test` and `# Manual testing` are also recognised, but prefer `# QA`). The whole heading must match, so something like `## Testing philosophy` is not picked up.
  - Never leave the template placeholder in place, and never write `N/A`, `TBD`, `todo`, `none` or a bare empty checkbox as the whole section - those all count as no QA at all and the board will show the PR as missing testing notes.
  - Steps inside a fenced code block are ignored, so keep them as plain numbered lines. Write each step as a numbered checkbox (`1. [ ] step`) so a reviewer can tick it off while working through it - the numbering is what the board extracts, the checkbox is for the reviewer.
- Every PR description **must** answer `# What kind of change does this PR introduce?` with actual detail, not just a category. `Bug fix.` / `Feature.` on its own is not acceptable. State the type, the area it touches (backend, frontend, orchestrator, a specific provider or screen), and in one to three sentences what concretely changed and where - the key function, endpoint, file or field - plus what deliberately stayed the same. A reader should understand the change from this section alone, without opening the diff.
- Avoid as much as possible creating new files with pure logic of algorithms, it's usually wrong
- When you write code, make sure that what you add looks like something similar somewhere else in the code, don't make weird patterns
- When you finished running, run another agents that matches the new code with the existing system code, to see that it looks similar and is not a weird pattern.
- Workflows files can never be changed if they are already in origin/main, because changing a workflow will fail all its activities, instead create a new workflow with the version, and everywhere the workflow being called, change it to the new workflow version.
- Workflows activities parameters cannot be changed, as it will break the workflow, if we need to change the parameters, if we need to change the parameters, we need to create a new activity with the new parameters, and then create a new workflow that uses the new activity.
- Code must always be generic, there can't be a way that a specific logic, let's say facebook or instagram, appear in a file that use a generic logic, instead, we need to edit the interface of the provider, add another function, and then generically call it from the generic code, and then implement the specific logic in the provider implementation. we can't have something like if(facebookProvider) {} inside a non facebook provider file.
- Before adding a field to a shared repository/service `select` or changing a shared method's return shape, grep for all its consumers (frontend, public API, MCP/agent tools, orchestrator, webhooks) and confirm the change is intended for each.
- Exposing a stored field to a new external surface (public API, MCP, webhooks) is a data-exposure decision — ask first, and check what existing production rows hold for that column before shipping it.
- Never silently change the meaning or format of a value persisted in an existing DB column; that affects every reader and all historical rows, so ask first. 
- Never return a raw Prisma row from a model that holds credentials (`Integration`, `User` and similar) in a controller response. Repository writes on those models must use a `select` with only the fields the caller needs (like `setTimes` with `select: { id: true }`), or the controller returns nothing. This applies even where nearby code looks different.
- Be extra careful with code invoked by webhooks of external systems (Stripe, RevenueCat and other payment providers), including everything they call down the stack (e.g. `SubscriptionService.createOrUpdateSubscription`, `modifySubscription`, `deleteSubscription`). That code must not throw exceptions: never add a `throw`, and wrap any call that can fail (DB, provider API) so a failure is caught and logged instead of propagating. A webhook that throws leaves billing state half-applied for a paying customer.
- GAdvisory (gadvisory.org) is where Postiz tracks vulnerability reports, security advisories and their CVE and GCVE identifiers. Keep affected versions, severity, remediation and fix release consistent between a report and its advisory. Use the GAdvisory MCP whenever it is connected, and always when investigating or fixing a vulnerability. If it needs reconnecting, ask the operator to do that.
- Automated scanner results are scanner findings in GAdvisory, a private triage list that is never public. Do not file them as reports or advisories. Call `preview_scanner_round`, then `import_scanner_round` once the user agrees with the preview. A finding goes from PENDING to TRIAGED, then to PATCHED, DISCARDED (give a reason) or DUPLICATE (name the original). Use `promote_scanner_findings` only for a confirmed finding the user decides to disclose. Reproducers and patches are sealed and can only be downloaded. Never run a reproducer.
- Before drafting or updating an advisory, read published advisories of the same project, organization or group. Follow their structure, terminology and level of detail. Never publish an advisory unless the user explicitly tells you to publish that specific one.
- Never discuss an embargoed report or finding in a public issue, pull request or commit message. The commit and pull request of a fix reveal no vulnerability details beyond what the advisory will publish, even where the pull request rules above ask for detail.

## Jocoding fork and production handoff

- Current work branch: `jocoding/workspace-analytics-fork`; origin is `TaeyoungPark1005/postiz-app`, upstream is `gitroomhq/postiz-app`.
- Production is `https://postiz.jocoding.io` on Raspberry Pi behind Cloudflare Tunnel. Do not use the old Tencent host (`ssh tencent`, `43.166.0.152`) as the current origin; that CVM expired and Postiz was moved off it.
- Cloudflare DNS currently routes `postiz.jocoding.io` to `a55a28da-05b7-4a80-8115-b414176104e9.cfargotunnel.com` (proxied CNAME, changed 2026-06-23). Current SSH target is `openclaw@192.168.123.105`.
- Production runs the Jocoding fork image/tag `taeyoung1005/postiz-app:jocoding-arm64` on the Raspberry Pi, not upstream vanilla Postiz. Re-check the live image digest and `docker-compose.override.yaml` before assuming a change is deployed.
- The fork is an internal Jocoding social operations tool. Public signup is disabled; `POSTIZ_INVITE_ONLY=true`, `POSTIZ_ALLOWED_EMAIL_DOMAINS=jocoding.net`, and `DISABLE_REGISTRATION=true` are expected in production.
- Product workspaces are project-level scopes such as `Jocohunt` and `PolaPop`. `Integration` records are organization-wide, while `WorkspaceChannel` maps a channel to a product workspace.

### Production operations

- Before deploy or debugging: check `git status`, current branch, remote drift, Cloudflare DNS/tunnel state for `postiz.jocoding.io`, then `ssh openclaw@192.168.123.105` and work from `/home/openclaw/postiz-restore`. Run `docker compose ps`, `docker exec postiz pm2 ls`, `docker exec postiz ss -ltnp`, `df -h /`, and `docker system df`. Do not try to revive Tencent for current Postiz outages.
- Repeated pulls/builds of this image can fill the 50GB root disk. Clean unused Docker images/build cache only, for example `docker image prune -af` and `docker builder prune -af`; do not prune volumes unless explicitly restoring from backup.
- Two deployment paths have been used. Earlier Tencent rollouts used GitHub Actions `dockerhub-jocoding.yml` to refresh Docker Hub then `docker compose pull postiz && docker compose up -d postiz`. On the Raspberry Pi, verify the current arm64 image/tag and compose path before reusing old amd64 build commands.
- Before risky server changes, run the existing secure backup flow from the jocoHunt repo if available, but set `REMOTE_HOST` to the current Raspberry Pi SSH target (`openclaw@192.168.123.105`) rather than `tencent`. Prior backups were stored under `/Users/taeyoungpark/SecureBackups/postiz/`.
- Public API base is `https://postiz.jocoding.io/api/public/v1`; auth header is the raw API key, not `Bearer <key>`.

### Workspace and channel pitfalls

- OAuth-created social channels are org-wide and are not automatically assigned to the currently intended product workspace.
- A channel can be mapped to multiple workspaces through `WorkspaceChannel`. Use the workspace selector controls to add/remove mappings; deleting the main integration deletes the channel globally.
- The fork added `DELETE /workspace-analytics/workspaces/:workspaceId/channels/:integrationId` to remove only the mapping and related snapshots while preserving the connected social account.
- Workspace isolation QA confirmed separate organizations see only their own product workspaces, but direct unauthorized summary access returned 500 instead of 403/404. Treat that as a known quality issue.
- Media library scoping uses `Media.productWorkspaceId`. Legacy media may have `NULL`; the current decision is to show `NULL` legacy media together with the selected workspace.

### TikTok and provider notes

- TikTok video music editing requires `content_posting_method=UPLOAD`; `DIRECT_POST` publishes directly and does not open the in-app editing/music flow.
- TikTok Pull from URL requires the actual media domain or URL prefix to be verified in the TikTok developer app. `postiz.jocoding.io` verification does not cover `polapop.jocoding.io`.
- YouTube provider support exists in the fork; production env lives in `/home/openclaw/postiz-restore/docker-compose.override.yaml`.
- X provider expects `X_API_KEY` and `X_API_SECRET` with callback `https://postiz.jocoding.io/integrations/social/x`; credentials were not present in the last handoff.

### Verification bar

- Local verification usually means `pnpm exec tsc --noEmit --pretty false --project apps/frontend/tsconfig.json`, `pnpm exec tsc --noEmit --pretty false --project libraries/nestjs-libraries/tsconfig.json`, `pnpm run build:frontend`, and `pnpm run build:backend`.
- `apps/backend` standalone tsc has pre-existing implicit-any errors in unrelated provider/agent files. Prefer the project checks above and name the baseline if it appears again.
- Production verification should include container health, PM2 `backend`/`frontend`/`orchestrator` online with restart 0, listening ports `3000`/`3002`/`4200`/`5000` inside `postiz`, Temporal `main` task-queue pollers, `https://postiz.jocoding.io/auth` 200, unauthenticated public API 401, and browser/API QA through the actual affected route.
