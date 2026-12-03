# Career workspace delivery

Requested 2026-12-03: finish the recommended features, including production verification.

- [ ] CI: fix WebKit command navigation and confirm hosted checks.
- [x] Interview: role-specific questions, answer-dependent follow-ups, factual coaching.
- [x] Growth: chronological reports and side-by-side retake evidence.
- [x] Command center: applications, interview practice and learning next actions.
- [x] Skill graph: evidence and relevant published learning resources.
- [x] Notifications: checked job changes, stored follow-up dates and calendar export.
- [x] Portfolio: owner-selected content, preview, explicit publish and revocation.
- [x] Motion: report reveal and elapsed-time processing states, reduced-motion support.
- [ ] Production: actual SMTP login, crawler import, LunaRoute stored report.
- [ ] Validate EN / Traditional Chinese / Japanese, mobile, accessibility and deployment.

Existing dependencies: real owner email verification; source registration and owner binding;
AI recipient policy configuration. HTTP 200 alone does not prove email delivery, a crawl,
or report completion. Record evidence before checking an item.

## Evidence and limits

Local SQL lifecycle tests pass for coaching ownership, consent, duplicate leases,
stale revisions, frozen prompts, showcase URL rotation, exports and profile deletion.
Anonymous roles cannot read the showcase table or private RPCs. Public viewing reads
only explicitly curated title, bio, skills and project links. Preview must match the
current content before the publish action is available.

311 unit tests pass. Connected Chromium UI tests pass for calendar download, evidence
selection, mobile/desktop overflow, both themes, axe and preview/publish/withdraw.
LunaRoute synthetic calls passed strict schema and literal quote verification for
five role questions (18.51 s) and one answer-specific follow-up (8.64 s). Initial
free-form quotes were rejected; the provider schema now constrains quote choices.

Production migrations through `20261203020000` are applied. Interview allowance is
20 requests per week to accommodate role questions, follow-ups and reports. Server-only LunaRoute
credentials, base URL and routing are configured with one attempt, a 120 s deadline,
two concurrent calls and a rolling 100,000 token cap. No user report has been generated.
The current model catalog reports `deepseek-4.1-flash` as owned by LunaRoute; the
deployment recipient is LunaRoute. See the [provider model catalog](https://docs.lunaroute.com/models/)
and [retention scope](https://docs.lunaroute.com/concepts/zero-data-retention/).
Recipient approval is still required for the active interview consent version.
The HTTP entry checks approval before reserving interview allowance.

Browser notifications run only on the explicit visit action; exported calendars can
remind while the site is closed. Job change checks cover at most 30 tracked jobs per
refresh and disclose incomplete checks. No automatically inferred closing date or
background email delivery is claimed. No course is fabricated when the reviewed
published catalog has no matching resource.

Latest production read-only audit: zero profiles, zero verified users, zero completed
reports. User confirmation of real inbox delivery/login remains pending.

Initial production delivery: commit `554f5fc`, deployment
`dpl_C5vCsTyBZxYGAfU8im3ePz7rdXh3`, https://rolefoundry.vercel.app.
Home, workspace, showcase and interview pages return 200; private interviews return
401 to an anonymous visitor; an unknown public showcase token returns 404.
Cron rejects anonymous requests with 403; authenticated response reports three
configured feeds but zero scheduled/processed jobs. This is not a completed crawl.

Built-app checks: 58 browser tests pass with 17 connected-mode skips; the connected
suite separately passes all 15 cases across Chromium, Firefox and WebKit. That suite
also covers role questions, answer-specific coaching, autosave conflicts and revoking
a published page while preserving an invalid, unsaved draft. The WebKit production
prefetch cancellation failure was fixed by disabling bulk shell/dashboard prefetch.
CI run `47008396706` is testing the initial delivery; worker image passed, other
jobs were pending at this update. The withdrawal refinement awaits its next commit.

Further verification: all 295 local backend integration tests passed (29 files).
The withdrawal fix shipped in `2de9501` as production deployment
`dpl_4BVNB96Q2Up5BhXCKQ21RLA52JcC`. Mobile skill controls now use a three-column
card layout after screenshot review. Calendar events include explicit 15-minute
display alarms and retain their follow-up UID when a due date changes. These small
refinements passed unit tests and both Chromium/WebKit connected UI checks.

Remote run `47008396706` finished with identity and worker-image passing. Verify
failed on Linux WebKit's command palette navigation: the trace contained a 200
resume RSC response, but the modal and old route remained visible. Command results
now use ordinary same-origin anchors (including the configured base path), avoiding
that modal client-transition path. All nine targeted command/preview checks passed
locally across three engines; the next CI run must verify the remote fix.
