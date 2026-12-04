# Course link observations

An optional, independent checker sends one bounded HTTPS `HEAD` request at a time to published course links from deployment-approved sources. It records a minimal observation category and status code. It never reads response bodies, follows links outside the approved host set, refreshes editorial review, rewrites course versions or changes learner progress/evidence.

Only a `not-found` observation (404/410) moves an `available` published course to `uncertain` and records an audited catalog event (`course.link_uncertain`). Checker-side or ambiguous outcomes (timeouts, network or DNS failures, rate limits, server errors, HEAD unsupported, access denied, blocked redirects) are recorded as observations. They are visible in the admin panel and the `rolefoundry_course_links_uncertain` alert, but they never change availability on their own. Only a human reviewer can restore availability through the existing reviewed course editor. A successful observation never promotes availability or extends `last_reviewed_at`.

## Configure

Apply `20261114180000_course_link_checks.sql` after the prior migrations. It adds two service-only tables (`course_link_hosts`, `course_link_checks`) with RLS enabled and no client grants, the service-role `course_links_claim`/`course_links_complete` RPCs, administrator `course_links_admin`/`course_links_resume` RPCs and course-link fields in the existing telemetry snapshot.

| Environment | Bounds/default | Meaning |
| --- | --- | --- |
| `ROLEFOUNDRY_COURSE_LINK_SOURCES` | JSON array, at most 20 entries/32 KiB; default `[]` | `{ "sourceId": "<uuid>", "allowedHosts": ["learn.example.com"] }` per approved course source |
| `SUPABASE_URL` | HTTPS, or HTTP only on loopback | Same project as the web/worker hosts |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret manager only | Service role; never a browser variable |

The empty default performs no network check. The policy is authoritative: the database also requires an active source whose own allowed hosts and the provider's allowed hosts both contain every listed host, so a deployment policy cannot widen reviewed source permissions. Duplicate source IDs, malformed hostnames and oversized JSON fail closed before client construction; error messages never print configuration.

Run locally against the fixture stack (it refuses non-loopback credentials):

```bash
npm run identity:start
npx supabase migration up
ROLEFOUNDRY_COURSE_LINK_SOURCES='[{"sourceId":"<reviewed source uuid>","allowedHosts":["learn.example.com"]}]' npm run courses:check:local -- --once
```

Without `--once` the process ticks every five seconds until `SIGINT`/`SIGTERM`. For a hosted deployment, build `Dockerfile.course-links` and run one long-lived container with the settings above. It is separate from the web server and task worker so a provider slowdown cannot occupy worker slots. CI builds the image and verifies both the missing-configuration guard and empty-policy startup.

## Request safety

- Only `https://` URLs on an approved host, without userinfo, port, query, fragment, IP literal, trailing dot or local/internal suffix, are eligible. Validation happens before DNS, and the claim query never leases URLs containing a query, fragment, backslash or control character.
- Every resolved address must be public; mixed public/private, IPv4-mapped/special IPv6, empty or more than 64 results are blocked. The connection is pinned to the checked address with TLS verification against the original hostname, so no second unpinned lookup occurs.
- Requests send no cookie or authorization header, use `Accept-Encoding: identity`, a fixed user agent, an 8 KiB header limit, a 5-second socket deadline and a 10-second total deadline. The response is destroyed immediately after status/`Location`/`Retry-After` are read.
- At most three redirects are followed. Each target is revalidated (without its query or fragment, since nothing about it is stored) and resolved again; loops, escapes to unapproved hosts and overlong chains are recorded as `redirect`/`blocked`. There is no fallback to `GET`. A final redirect URL is never stored.

Status mapping: 2xx `ok`; 404/410 `not-found`; 405/501 `unsupported`; 401/403 `access-denied`; 429 `rate-limit`; 5xx `server-error`; other `http-error`; malformed status `invalid-response`; deadline `timeout`; transport failure `network`.

## Cadence and concurrency

Admission is shared in PostgreSQL rather than per process. Each claim locks the requested hosts in sorted order and is refused while any host is paused or inside its next-probe window (at least 60 seconds after any claim/completion). Course rows are selected with `skip locked` and a 30-second lease token. A claim moves the course's next check ten minutes ahead, so a lease abandoned by a crashed checker cannot keep the course first in line. A failing claim for one source does not stop the other sources in that tick. Completion repeats the same publication locks as human course edits, and discards the observation (with a one-hour back-off) when the lease expired, the course was retired or revised, the published version changed or the source was withdrawn. Successful observations recheck after 24 hours.

`Retry-After` on 429/5xx is persisted to both the course and host; a later human revision never shortens it. A wait longer than seven days, a date beyond the representable range, or an unparseable wait sets an administrator-clearable manual pause instead of stopping the source for that long. The SQL completion function enforces the same seven-day cap. The checker rotates source admission so one continuously due source cannot starve the others.

## Administration and monitoring

The private `/admin/` workspace (API `GET /api/v1/admin/courses/link-checks` and `POST /api/v1/admin/courses/link-checks/resume`) shows a **Course link observations** section: up to 50 published-version observations and 50 hosts per page with independent cursors, current reason/status/check times and host waits. An administrator can clear a manual pause with a reason and expected revision; the action is audited in `course_audit` with the host name, conflicts on concurrent changes and never shortens a provider wait. The panel clears when administrator access is lost.

The telemetry exporter adds `rolefoundry_course_link_metrics_available` plus `rolefoundry_course_links_{checked,uncertain,unprobed,paused_hosts,oldest_check_seconds}`. Alert rules `RoleFoundryCourseLinkReviewNeeded` (uncertain observations for 10 minutes) and `RoleFoundryCourseLinkHostPaused` (paused hosts for 5 minutes) are covered by `ops/observability/alerts.test.yml`. These are observation counts, not editorial review.

## Verify

```bash
npm run typecheck
npm test
npm run architecture:check
npm run identity:test -- tests/identity/course-links.integration.test.ts
```

Unit cases exercise address pinning, pre-DNS rejection, mixed/special DNS results, redirect revalidation/loops/limits, status categories, long and unrepresentable `Retry-After`, hung DNS/HEAD deadlines, cancellation, overlapping ticks, policy authority over replacement stores and fair source rotation. Eight integration cases use real PostgREST/PostgreSQL and the production web build: raw/client claim denial and administrator protection, shared host admission across concurrent instances with forged/duplicate result rejection, expired lease reclamation without late overwrite, the real checker/store against an injected HEAD transport with immutable content, discard after withdrawal/retirement/revision, persisted waits and audited recovery, mobile administrator rendering with access-loss clearing, and bounded pagination.

Worker integration additionally exercises a real idle worker with zero task slots and an injected probe, persisted observation/cadence, optional failure isolation, sanitized invalid policy and cancellation. The hosted HTTP contract still proves single-use capability admission and absence of process-global signal handlers.

No test contacts a real course provider. Running against a real provider requires its permission and reviewed source records; hosted scheduling, notification ownership and real catalog review remain [release gates](IMPLEMENTATION_AUDIT.md).

## Native worker and independent fallback

When `ROLEFOUNDRY_COURSE_LINK_SOURCES` contains a reviewed policy, the shared task worker
attempts one sequential course probe after an idle task tick. Task work has priority.
The hosted five-minute invocation drains at the first idle tick, so it performs at most
one course observation per request; a continuously busy queue can defer this maintenance.
Long-running workers try at most once per minute while idle. The existing AbortSignal and
runtime deadline also bound source claims, DNS-pinned HEAD requests and completion.

Missing or empty optional policy disables course probes. Invalid policy and probe failures
produce sanitized component diagnostics and do not stop the main task worker. The dedicated
course-checker CLI still fails visibly on invalid policy. Both use the same parser, source
admission, persistent host/course cadence and lease-fenced completion. The hosted response's
`courseChecks` is the number of completed observations, including unsuccessful link results;
it is not a count of healthy courses or refreshed editorial reviews.

`.github/workflows/production-course-links.yml` is an independent 20-minute one-shot fallback.
It uses the main-only `production-worker` environment's existing Supabase secrets and explicit
`ROLEFOUNDRY_COURSE_LINK_SOURCES` environment variable (a JSON array of reviewed source UUIDs
and allowed hosts). An absent or empty policy fails that scheduled job visibly. The hourly
`production-runtime.yml` fallback passes the same optional policy to the shared worker.
Configure the same reviewed policy in the Vercel production runtime to enable native probing.
No service credential or user information belongs in the policy itself.

Every invocation uses the same PostgreSQL host pauses, leases, minimum probe interval and
24-hour next-check threshold; no scheduler shortens these. No response body is downloaded.
No personal resumes, application notes, AI credentials or SMTP credentials enter the checker.
Dependency installation in GitHub runs before service keys enter its runtime step.

A workflow dispatch or an operator probe proves only that invocation. Native execution must
be verified from an actual cron dispatch, its completed-observation count and a newly stored
observation. The GitHub fallback separately requires an actual `schedule` event and a new
stored observation. Successful link responses do not establish that a learner can enroll,
has completed the course or has acquired a skill. Production evidence is recorded separately.
