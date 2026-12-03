# Delivery checkpoint — 2026-12-03

Active worktree: `/tmp/rolefoundry-interview`, branch `feat/ai-interview`, PR #73. The original workspace remains on `feat/job-crawler` with a user-owned `.env.example` change; do not overwrite it.

## Implemented

Private EN/Traditional Chinese/Japanese interviews, sealed transcripts, LunaRoute gateway integration, quote validation, two-week practice plans, optional role context, consented browser voice drafts, private evidence links, spaced reviews and a three-action interview queue. Local database tests cover ownership, revisions, consent, leases, exports/deletion and practice replay protection. 305 unit tests pass. Full five-answer synthetic LunaRoute DeepSeek report passed schema/evidence checks in 54.93 seconds; HTTP timeout is 120 seconds, function 150 seconds, lease 180 seconds.

Crawler branch has been merged into this branch. Hosted Supabase migrations through `20261202000000` have been applied. Daily Vercel cron uses the canonical `/api/v1/admin/imports/cron/` path with a secret bearer credential. Production endpoint was checked: unauthorized 403, authorized 200 with explicit `no-sources` before feed configuration. Three deployment feed definitions were then configured: OpenAI Ashby (862 postings), Anthropic Greenhouse (635), Mistral Ashby (274), each read through the real SafeFeedReader. These counts are observations, not published catalog counts.

## Deployment and configuration limits

Last confirmed production deployment before the AI design overhaul: `dpl_4276jCB1SDweVodzsLzz1CdHCbpC`. The AI design overhaul still requires commit/deployment verification at this checkpoint. Production identity flag was set true for the next build; catalog remains false. Do not present the demo catalog as live crawled content.

SMTP accepts OTP requests (HTTP 200), but inbox delivery and hosted sign-in remain unverified. Hosted database had zero verified users/profiles and no active administrator. Feed definitions alone cannot schedule: source registration, administrator owner binding and enabled retrieval are still required. No source authorization or publication record should be fabricated. Never bypass email verification by generating a session or confirming a user administratively.

LunaRoute production routing and version-specific recipient approval remain to configure and test with owner consent. No production report completion is claimed.

## CI

Original failures were stale generated dark theme, account usage count still expecting three purposes, and interview consent wording missing the current-version recipient rule. Fixed via commits 881395a and 4c774c6. Identity and worker-image then passed. Remaining verify failure was a Japanese test using the first h2, now the hidden command dialog heading. Changed locator to `main h2`; the targeted Japanese journey passes Chromium, Firefox and WebKit locally. Await the CI run for the next committed head before claiming all green.

## Design validation

Global navy/cyan semantic tokens, technical grid, circuit identity, compact shell/command palette and redesigned interview surfaces are authored. Global generator remains authoritative for theme-dark.css. Existing full route/theme/locale axe checks passed in the design agent. Root desktop/mobile/command tests passed Chromium and screenshots were inspected. Gradient contrast is being rechecked after the learning focus label correction. Root test file: `tests/e2e/design-system.spec.ts`.

## Authorized backlog

Adaptive follow-ups and generated role questions; factual answer coaching; equivalent-question retakes; growth timeline; job changes/deadline/follow-up notifications; public portfolio; interactive skill graph; cross-workspace daily actions. Do not mark these complete based on fixed prompts or existing retake links.

Secrets remain only in ignored `.local`/environment files. Do not print them. User asked to finish this batch, preserve the checkpoint, then compact. There is no compaction tool exposed; do not claim one was executed.

## Confirmed after design deployment

Commit `fcbfaf0` was pushed and deployed to production as `dpl_8tHJa94sSRQgpYxAyyLrYhfJZUSN`. Production `/interviews/` and `/account/` returned HTTP 200 with the new `ai-shell` markup. Interview preview text is absent with production identity enabled. Authenticated cron returned HTTP 200 with `{configuredFeeds:3, scheduled:0, processed:0, status:"completed"}`: the definitions are deployed, but no source schedule has been bound yet. Do not call that a successful crawl.

Root validation: desktop/mobile design and command tests passed; corrected Japanese journey passed all three engines; gradient contrast passed both themes. GitHub run `47003336334` tests commit `fcbfaf0`: worker-image passed, identity and verify were pending at checkpoint. Previous run's identity and worker-image passed, while verify failed only on the now-fixed Japanese h2 locator. Check the new run before claiming CI green.

Pending user response: whether the RoleFoundry OTP was received at the previously configured mailbox. Browser access host was unavailable during the last attempt. No inbox receipt or hosted sign-in completion is asserted.

## Career workspace follow-up

The 2026-12-03 requested feature batch is implemented in commits `25d386b`, `9add6fa`
and `554f5fc`. See [Career workspace delivery](CAREER_WORKSPACE_DELIVERY.md) for
features, tests and limits. Initial production deployment is now
`dpl_C5vCsTyBZxYGAfU8im3ePz7rdXh3`. Supabase has coaching/showcase migrations and
the 20-request weekly interview policy through `20261203020000`. LunaRoute is
configured server-side, with recipient approval checked before quota reservation.
No actual hosted owner sign-in, first crawl or stored production report is claimed.
The latest read-only audit still shows zero verified users/profiles. The pending
question asks whether the owner received the email and could sign in.

## Item-by-item continuation

The prior career-workspace release at `7ea9c90` passed all jobs in GitHub run
`47010765255` and deployed as `dpl_GwHXbdb4zhtpPpujuwPvJNdUPu3U`.
The user then requested one completed item per compaction checkpoint and continued
work afterwards. [Continuation checkpoint](CONTINUATION.md) describes the parallel
interview-form item, validation and the next work. This environment cannot directly
invoke compact; a saved handoff must not be represented as actual compaction.
