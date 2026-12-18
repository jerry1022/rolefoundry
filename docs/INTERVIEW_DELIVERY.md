# Interview delivery progress

Work branch: `feat/ai-interview`. This is an implementation in progress, not a release record.

## Implemented, awaiting end-to-end validation

- Private owner interview sessions and bounded history, revision-checked saves, immutable sealed answers, report leases with bounded retries, and account export/deletion integration.
- Engineering question prompts and optional fixed follow-ups in English, Traditional Chinese, and Japanese. Follow-ups are predefined; adaptive AI follow-ups are not implemented.
- Gateway report purpose, independent consent and quota, exact answer quote checks, original practice tasks, and two-week time allocations. No numerical ability score is assigned.
- Recommendations restricted to available, non-demo, published DeepLearning.AI catalog resources. An empty catalog produces an explicit missing-resource state.
- Match each practice task to the competency in its saved question. Rank reviewed courses by
  target interview level and time available across the two-week plan. Reserve at least half of
  each task's time for hands-on practice. A selected course may receive a partial allocation.
  Course totals use the official duration when present, followed by a reviewed editorial estimate.
  Unknown course totals stay unknown. Study allocations and the reviewed course links appear in
  the browser and TXT export. Existing saved reports remain readable.
- A saved work URL on a course-backed practice task can open a portfolio-reference draft in the
  private skill profile. The owner-only handoff sends the saved URL, question skill, and reviewed
  course title. The user reviews the draft and saves it through the normal evidence form. A
  task-level retake opens the alternate question set directly at that competency and keeps the
  focus when the new session reloads.
- Interview workspace, transcript/report view, retake link and history; shell command palette.
- Browser voice drafts in English, Traditional Chinese and Japanese, explicit speech-service consent, editable transcript and manual insertion. Browser support varies; no audio is stored by RoleFoundry. Mocked-recognition Chromium test verifies consent, review, insertion and subsequent autosave.

- Optional job-description context is saved and minimized before feedback generation. Core questions remain fixed.
- Private practice evidence links and revision-checked review tracking, with 1/3/7/14-day reminders and a three-item interview action queue. SQL tests cover ownership, stale revisions, unsafe links and duplicate review clicks.

## Verified so far

Production build, TypeScript, translation completeness and architecture checks pass. All 305 unit tests pass, including seven report and next-action tests. Chromium, Firefox and WebKit pass the preview, command navigation and accessibility check. Local PostgreSQL transaction tests cover idempotent creation, revision conflicts, owner isolation, sealing, consent admission/revocation, duplicate and expired leases, account export and deletion. Tests roll back all local fixture changes. Hosted crawler and interview migrations were applied successfully on 2026-12-02.

## Remaining acceptance work

- Full hosted sign-in/report browser testing. Mocked connected-mode Chromium verifies latest-answer autosave and revision sealing.
- Final-attempt exhaustion testing. Concurrent-tab conflict recovery passes Chromium; failed autosaves pause and drafts can be downloaded before reloading. Successful terminal publication and profile-cascade deletion pass the local SQL rehearsal.
- Verify email delivery and the full hosted sign-in flow before enabling production identity.
- Configure and evaluate a LunaRoute model with approved recipients and user consent; the existing local credential successfully queried the model catalog; DeepSeek 4.1 Flash generated two valid evidence-linked synthetic reports, one in 31.96 seconds under the 45-second deadline. GLM probes timed out. A five-answer probe timed out at 45 seconds and then passed schema/evidence checks in 54.93 seconds with a 120-second deadline. The HTTP deadline is now 120 seconds, the function limit 150 seconds, and the database lease 180 seconds. Hosted end-to-end reporting still needs verification.
- Reviewed course content, end-to-end report generation and publication.

## Accepted extension backlog

Adaptive follow-ups and role-specific generated questions; factual answer coaching; equivalent-question retakes; growth timeline; job change/deadline/follow-up notifications; public portfolio; interactive skill graph; cross-workspace daily next actions.

These extensions are authorized but not yet implemented. Existing core question retakes do not measure improvement or transfer to unseen equivalent questions.

Reproduce local database checks with `node scripts/test-interview-db.mjs`. Reproduce connected UI autosave with `ROLEFOUNDRY_IDENTITY_ENABLED=true E2E_PORT=3192 npx playwright test tests/e2e/interview-connected.spec.ts --project chromium`. The latter mocks transport and does not establish working hosted authentication.

Completed saved reports can be downloaded explicitly as an [offline text review](OFFLINE_INTERVIEW_REPORT.md), after a fresh owner-authorized read. No new AI call is made.

## Preview report options

Connected guest practice pages and sample feedback link to the invitation form. Opening the form sends no access request and carries no interview answers or job parameters.

The access request page compares immediate guest tools with workspace features.
Trying a goal opens a separate public page with no email or other form fields.
The preview reads no private records. The request still requires explicit consent.

Signed-in users with report generation enabled can plan a number of reports
for the rest of the week. Opening the panel reads `GET /api/v1/interviews/report-budget/`
for the current owner. The response contains only that owner's interview
allowance and a funding summary. It omits payment identifiers and client tokens.
An estimate expires after five minutes or at the Monday UTC boundary, whichever
comes first. Refreshing does not reserve a report or start a checkout.

The projection subtracts consumed and reserved interview uses from the weekly
limit. Coaching can also consume this allowance. Remaining demand uses existing
live credits before any whole packs are estimated. A paused wallet can still
cover reports from its balance, without displaying a price. A deployment with
no wallet shows only the free projection. No estimate is shown for the sandbox
wallet. Actual availability and tax are checked separately when using the service.

## Interactive feedback sample

The public sample at `/interviews/sample/#sample-review` and its Traditional
Chinese and Japanese versions use the same fictional six questions, source
passages and scoring rules as the RAG worksheet. Compare the original and
reranked citations. Two answers gain supporting passages, one loses support
and one correctly abstains in both runs. Inspect the camera question for an
example of explaining the regression in an interview.

Selections stay in the page. The copy action uses a fixed public origin,
language path and exercise fragment. It carries no query, chosen row or
private interview data. Trying the exercise does not start an AI session,
consume credits or submit a request for workspace access. The worksheet,
DeepLearning.AI lesson and lesson discussion remain separate links.

## Check Paddle sandbox configuration

Set `ROLEFOUNDRY_APP_ORIGIN` to the deployment's bare HTTPS origin and run
`npm run billing:check:sandbox -- --host-only` to check anonymous reachability
using HEAD for the interview page and OPTIONS for the webhook path. The probe
follows zero redirects and uses zero merchant credentials. A passing OPTIONS
check confirms public reachability and an advertised POST method. A signed
sandbox event still needs to reach and exercise the application's handler.

Load the sandbox settings from your secret manager and run
`npm run billing:check:sandbox` from the repository root for both the host
probes and GET requests to Paddle's sandbox API. It checks the active one-time product and
price, quantity, country overrides, default payment-link origin, and the exact
notification destination including its secret and purchase and refund events.

The check needs Paddle permissions `price.read`, `checkout_settings.read` and
`notification_setting.read`. Set `ROLEFOUNDRY_PADDLE_SANDBOX_PREFLIGHT_API_KEY` in
the operator shell if these permissions are on a separate read-only key. The app
runtime does not use this optional key. The command reports check outcomes and
HTTP status codes without printing credentials, destination data, or provider
response bodies. Run it against the same HTTPS origin and secrets that the
sandbox deployment uses.

After the checks pass, use a Paddle sandbox test card to verify a purchase,
signed webhook delivery, the credited report, and a full refund on the target
deployment. That end-to-end test confirms SDK initialization, webhook
reachability, and settlement in the application's database. The provider checks
alone cover configuration.

## Check Paddle live account readiness

Load a live read-only API key as `ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY`
in the operator shell, set `ROLEFOUNDRY_APP_ORIGIN` to the intended checkout
origin, and run `npm run billing:check:live`. The key needs
`verification.read`, `checkout_domain.read` and `checkout_settings.read`.
The command reads the onboarding status, the approval of the exact hostname
and the default payment link's origin. It uses the live Paddle API, with no
account, product, price, deployment or checkout changes. Runtime checkout
configuration and settlement are separate release checks.

Set the planned live price, credits, currency and subtotal in the operator
shell and run `npm run billing:check:live-offer`. The same live read-only API
key needs `price.read` for this check. The command reads the exact price and its
product, verifies that both are active, and checks that one bundle can be
purchased at the same amount and currency in every configured country. You can
run it before enabling checkout or configuring a live client token or webhook.
See the [Paddle price response reference](https://developer.paddle.com/api-reference/prices/get-price/).

Set `ROLEFOUNDRY_PADDLE_LIVE_WEBHOOK_SECRET` to the secret configured for the
production webhook and run `npm run billing:check:live-webhook` with the same
readiness key and origin. The key needs `notification_setting.read`. The
command checks anonymous access to the interview and webhook routes and reads
the exact active Paddle notification destination. It verifies the matching
secret and subscriptions for completed transactions and both adjustment events
without printing credentials or creating a transaction.
See the [Paddle notification settings reference](https://developer.paddle.com/api-reference/notification-settings/list-notification-settings/).

Run `npm run billing:check:live-launch` to run all three live checks together
with the anonymous deployment probes and a format check of the runtime values in
the current shell. Run `npm run --silent billing:check:live-launch -- --json`
for a machine-readable result. A failed check exits with status 1. The command
reports every group so reachable routes can pass before merchant credentials are
available. It reads Paddle with the readiness key and never sends the runtime
key or client token. Use the result to prepare the rollout while purchases are
paused. The runtime format check covers the values loaded into the shell, and
signed delivery and settlement still need end-to-end verification.

### Select an operating mode

| Deployment state | `ROLEFOUNDRY_INTERVIEW_CREDIT_MODE` | `ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED` |
| --- | --- | --- |
| Credits unconfigured | Omit | Omit |
| Sandbox with test cards | `sandbox` | Omit |
| Live receipts and previously purchased credits, with new purchases paused | `live` | Omit or `false` |
| Live purchases after merchant and deployment verification | `live` | `true` |

Before deploying the live credit flow, apply
`20261209113000_interview_credit_mode_reads.sql` and
`20261209120500_interview_credit_mode_checkout.sql` through the normal Supabase
migration process. These add mode-specific receipt lookups and checkout claims.
The existing sandbox procedures still address sandbox orders.

For a live rollout, verify the merchant account, checkout origin and offer with the commands above. Configure the live client token, separate API key,
and webhook secret as shown in [the environment template](../.env.example).
Run the live webhook check with the deployment's matching configuration.
Confirm signed events reach the production webhook URL and verify checkout and
refund behavior on a sandbox deployment before accepting live purchases.

To pause new purchases, set `ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED=false`
and keep the credit mode set to `live`. Buyers can still view their balance and
spend credits on reports after their free allowance runs out. Keep the live
merchant and webhook configuration in place so that pending purchases and
refunds can still settle. Turning off live mode also hides live credits and
ends live webhook handling.
