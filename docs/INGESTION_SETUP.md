# Authorized ingestion — sources, feeds and reviewed publication

Module 10 implements authorized upload and remote ingestion with human review by default, plus an opt-in crawler for public ATS job boards whose valid rows an administrator can choose to publish automatically ([crawler section](#crawler-adapters-for-public-ats-job-boards)). Its configured backend accepts authorized JSON/CSV uploads, creates durable `catalog.import` tasks, runs the actual Node worker, preserves immutable review previews and publishes explicitly reviewed job/course versions with origin/reviewer records. The administrator browser workflow, approved feed execution and source-specific scheduling are connected to the actual worker. The default deployment has an empty feed registry; no live source, redistribution permission or hosted scheduled operation is implied by implementation tests.

## Local setup and authority

The existing project identity/catalog/worker settings are sufficient. Local migrations through `20261114103000_ingestion_feeds.sql` are applied. No new credential or provider key is needed:

```bash
npm run identity:start
npx supabase migration up
npm run identity:dev
# Separate terminal:
npm run worker:local
```

Use a verified administrator account and an existing source from [job catalog administration](CATALOG_SETUP.md) or [course administration](LEARNING_SETUP.md). Import uploads default to disabled. Explicitly enable uploads and, separately, closure handling for the intended source using its current settings revision. No sample source is left enabled by the tests, and no agreement, hosted migration or real external retrieval is implied by local setup.

Source permission/provider settings have a monotonic policy revision. A revoke/reactivate cycle or changed import settings invalidates previous authority. Every upload, task load/result commit, preview rebase and publication checks the current source policy. Queue execution additionally checks that its original owner is still an active administrator and that its exact task/input/lease remains valid. Other members cannot read batches, configure sources, inspect raw tables or invoke worker helpers.

## Implemented administrator API

Paths below are under `/api/v1/admin/imports`. Mutations require JSON and the configured same origin. Every endpoint derives administrator authority from the verified session. All responses are private/no-store. Dynamic APIs are excluded from static export.

| Method/path | Input | Result |
| --- | --- | --- |
| GET `/sources` | None | `{data: sourceSettings[]}` with source name/status, effective policy, import revision and enabled flags |
| PATCH `/sources/{sourceId}` | `{expectedRevision, uploadsEnabled, allowClosure}` | Updated effective source policy |
| GET `/` | Optional cursor | `{data, nextCursor}`; 20 bounded batch summaries without full previews/source payloads |
| POST `/` | `{sourceId, batchId, format, content}` and `Idempotency-Key` | `202 {data: {id, taskId, status}}` |
| GET `/{batchId}` | Batch UUID | Full bounded issues/latest previews, task status and source authority flag |
| GET `/reviews/{reviewId}` | Review UUID | Immutable current preview, source/dictionary/target freshness, source-row recency and publication reference |
| GET `/pending-openings` | Optional `source`, `location`, `clearOnly=true` and `cursor` | Up to 20 current pending new openings across real job sources |
| POST `/reviews/{reviewId}/rebase` | `{expectedRevision, targetId: UUID or null}` | New preview version against current permitted source, dictionary and curation |
| POST `/reviews/{reviewId}/decide` | `{expectedRevision, decision, draft, reason, allowNewDuplicate}` and idempotency header | Stable publication/decision receipt |

Decision is `publish`, `reject`, `close` or `confirm`. `publish` takes a complete job/course draft using the existing producer schema; identity/source/key/URL values remain bound to the reviewed source/target. Other decisions require `draft: null`. Reasons are 1–1,000 characters. `allowNewDuplicate` is an explicit acknowledgement when creating a separate record despite duplicate suggestions; it cannot bypass the course provider's unique URL identity rule. Linking to a suggested canonical record requires a rebase selecting that candidate first. An existing source/external binding cannot silently be reassigned.

A repeated source/batch ID or actor/request key returns the prior batch only for the same source fingerprint, sanitized content and SHA-256 fingerprint of the original text. Changed forbidden values or file bytes cannot masquerade as an identical request, while forbidden raw values are never stored. A repeated decision key returns its original receipt, including after an uncertain HTTP response; it cannot publish another version. Conflicts require refreshing/reviewing the current state.

## Administrator browser workflow

Open `/admin/` on the configured local server. The public demo inspector remains clearly labelled; the separate **Source imports and publication review** section checks the verified session before loading private import data. Anonymous and member sessions cannot use its controls or read batch contents. Static/demo deployments retain their original inspector without import controls.

1. Register a job source using the publisher, private authorization basis, public rights summary, lowercase allowed hostnames and explicitly permitted metadata fields. Mark synthetic metadata as demonstration content. Registration calls the existing job producer contract and leaves uploads disabled. For course sources, open **Course administration** on `/learning/` and choose the provider there.
2. Expand **Authorized source settings**. Enable uploads for that source; enable explicit closure separately only when intended. Revoked sources cannot accept uploads. Save settings against the displayed revision; a conflict requires reloading current settings.
3. Choose the source, enter a stable batch identifier and upload a JSON/CSV file or paste its content. The browser checks the 2 MiB limit; the server independently checks all limits and rights. Queue the batch and run the independent worker. Status polling stops after 60 checks; **Refresh selected batch** resumes it.
4. Open a batch and **Review row**. Rejected rows show bounded issues separately. Compare previous values with the source proposal and inspect the original source link. For a duplicate suggestion, choose a catalog target and explicitly rebuild the preview before deciding. Candidate UUIDs are stable catalog identities; suggestions never merge automatically.
5. Correct publication metadata in structured fields. Canonical identity, provider, source and original URL remain bound to the reviewed source. Skill inputs accept canonical IDs; inspect `/dictionary/` for reviewed concepts. No raw JSON replacement is needed for editorial review. Unknown values remain empty. The server independently validates complete producer drafts.
6. Explain the decision and publish, reject, confirm unchanged metadata or confirm an explicit source closure. Creating a separate record despite duplicate suggestions requires explicit acknowledgement. A conflict preserves unsaved editorial input. **Rebuild preview** and **Reload review** explicitly discard those edits; a superseded row cannot be rebased or published. Completed decisions show their saved publication reference and remain available after reload.

Use **Open direct review link** to bookmark a record or share it with another
administrator. The link contains the review ID. Opening it loads the retained
review after the normal administrator check. Publication still requires a separate
decision, and the same source and version checks apply.

The injected `ImportAdminClient` owns browser operations. Only its HTTP adapter chooses routes; screens do not import a database client or privileged credentials. File contents and editorial drafts stay in component memory rather than browser storage. Retried identical submissions/decisions reuse their request key until acknowledged.

**Pending new openings** spans batches and lists only the latest observations of
unlinked, active job postings that are still pending. Filter by source and the original
location text or a supported English, Traditional Chinese or Japanese location alias. A
posting with semicolon-separated locations counts once under each distinct label, while
the review row shows the full posted location. The issue filter excludes rows with
blocking validation issues or duplicate suggestions. Opening a row uses the ordinary
review screen, which rechecks current source and target authority before each editorial
action. Migration `20261205170000` enables the list, and
`20261205230000_pending_opening_review_facets.sql` adds its location and skill counts.

## Input, normalization and review

A JSON file has `{records: [{externalId, url, state, fields}]}`. `state` is `active` or `closed`; `fields` is a partial metadata object. CSV uses `externalId,url`, optional `state` and the same metadata field names as headers. Nested arrays/objects use JSON; durations accept minute counts or supported explicit units. [CSV quoting](https://www.rfc-editor.org/rfc/rfc4180) supports doubled quotes and embedded line breaks. Malformed headers/quoting fail safely; bad individual records do not discard valid rows. Formulas stay literal text and are never executed or exported to a spreadsheet.

Limits: 2 MiB input, 100 rows, 64 KiB per row, nesting depth 16, 8 MiB planning context and 4 MiB planned output. The HTTP upload envelope is separately bounded to allow JSON escaping. An empty JSON records array or header-only CSV produces an empty review batch and never closes earlier records. Each source retains at most 200 batches; each review retains at most 20 preview versions. Forbidden fields reject the row without retaining their values. Rejected rows store bounded identity/issue metadata only. The submission use case authorizes before source reads/parsing/persistence; database RPCs independently validate the permitted field names, identities, URL scope, positions and bounds.

An absent field or empty CSV cell retains approved curation. Explicit JSON null or literal CSV `null` clears it; clearing required metadata remains a blocking issue until the reviewer supplies valid metadata. Partial salary/condition/practice objects preserve omitted curated members. No salary/currency, duration, skill, level or track is invented. New optional values remain unknown. Explicit numeric/work-mode/duration units normalize without currency conversion or assumed work hours.

Explicit canonical IDs and reviewed bilingual aliases resolve against a pinned dictionary. Ambiguous/unmapped terms remain visible in the permitted source fields and issues, without creating concepts automatically. Cross-source suggestions are candidate IDs rather than automatic merges. Missing feed rows never imply closure; an explicit closure needs the source's closure capability. Unknown closed IDs cannot create fake catalog entries.

The actual `catalog.import` handler loads a sealed source/dictionary/current-target context, runs pure review planning and commits source observations/previews plus terminal task success atomically. Its queue message contains only the task ID. Rechecking authority at the end of publication makes mid-commit lease loss roll back every generated review row. A forged source ID, target version or candidate reference is rejected. Unrelated later processing cannot replace the immutable input/context or original preview.

The latest observed source row is ordered by batch creation sequence, including when workers finish out of order. An older source row cannot overwrite or be published after a newer observed row; it may be rejected with an audit record. For a current row whose target curation/dictionary/policy changed, an explicit rebase appends a preview version and preserves prior previews. Rebase retains the original permitted source patch and applies it to current curation; it does not silently overwrite unsaved operator edits.

Publishing calls the existing job/course producer validation, immutable version creation and review/publication transitions in one database transaction. Each decision links the review, preview version, batch, source record, reviewer and resulting resource/version. A changed URL is reviewed explicitly. Course edits retain prior versions and saved plans. Source closure preserves application snapshots and notes; it only changes the relevant catalog availability. Unchanged records can be explicitly confirmed without inventing a metadata change. A rejection remains available even when source authority has become stale.

## Replaceable implementation boundaries

The consuming ingestion module owns source/input/context/output schemas, submission/administration/review/execution/authorization/digest ports and pure parsing/planning. Core code has no Next, database/provider SDK or environment reads. Request-scoped composition chooses the Supabase and hashing adapters. HTTP/routes handle bounded transport and origin checks. The worker uses the same validated pure planner behind a lease-aware execution port.

Producer-owned read/link contracts expose current job/course drafts and reviewed link changes. Source/external binding, live policy, target versions and publication audit remain database transaction boundaries; controllers do not reach directly into another domain's tables. Immutable `ingestion_review_versions` preserve the original and rebased previews. `ingestion_publications` links each processed review to its actual result/reviewer; `ingestion_decisions` retains reference-only idempotent receipts. Upgrade/replacement tests must preserve these contracts, not just schema compatibility.

## Approved-feed core and retry authority

`StaticFeedRegistry` accepts deployment-owned definitions: ID, kind, format, exact initial HTTPS URL and exact redirect-host allowlist. Definitions are immutable and have a SHA-256 configuration revision. The API selects an ID and never accepts arbitrary worker URLs, proxy options, headers, TLS overrides or paths. Define the same server-only `ROLEFOUNDRY_APPROVED_FEEDS` JSON value on the web deployment and independent worker. An absent value or `[]` disables available feed choices. Invalid definitions fail closed without printing URLs or credentials. The entire value is bounded to 64 KiB and fifty definitions.

This example is a structure template, not a verified public source or copying agreement:

```json
[
  {
    "id": "authorized-job-metadata",
    "kind": "jobs",
    "format": "json",
    "url": "https://feed.publisher.example/authorized-jobs.json",
    "allowedHosts": ["feed.publisher.example"]
  }
]
```

Use `kind: "courses"` and `format: "csv"` for an authorized course CSV feed. Original record URLs must independently pass the selected source/provider policy. A distribution feed host may differ from original publisher URLs, so review that mapping explicitly. The current network adapter supports public HTTPS JSON/CSV feeds without authentication headers; private-provider authentication needs a separately reviewed reader adapter. No provider website is converted into a feed automatically. DeepLearning.AI resources can continue to use independently authored, reviewed metadata and original links; this configuration does not assert that the provider offers this feed format or grants copying rights.

In a local shell, export the approved value before starting **both** helpers, or use a protected process environment file loaded by both processes. Next loads `.env.local`, while `npm run worker:local` inherits its shell environment; a Next environment file alone does not configure the worker. On Vercel set the server variable in the intended deployment environment and redeploy. Set the identical value on the separately hosted worker and restart it. Keep service credentials server/worker only. Local helpers already configure the local database credentials; no new API key is needed for public authorized feeds.

On `/admin/`, expand **Approved remote feeds and schedules**, refresh settings after registering a source, select an approved ID, set a 15–10,080 minute interval and enable retrieval. Saving assigns the schedule to the verified administrator; an inactive/deleted/non-admin owner is skipped. Upload permission is independent: a feed-only source cannot accept a manual upload. Saving either capability changes its policy authority, requiring old previews to be reviewed/rebased deliberately. Use **Fetch approved feed** to request a run, inspect its status and open its resulting batch. Browser polling stops after sixty checks. The saved runs remain available after reload. [Actual mobile flow](assets/ingestion-feed-mobile.png).

`SafeFeedReader` uses [Node HTTPS request options](https://nodejs.org/api/https.html) with an explicit pinned socket lookup. It checks HTTPS/host membership, credentials/ports/fragments, redirects/loops, each-hop DNS and all resolved addresses. Private/reserved or mixed answers fail closed. It sends no service cookies/keys; it retains the original TLS host/certificate check and never checks one address then re-resolves a different one. Media/identity encoding/UTF-8/header/body/deadline/cancellation bounds exclude arbitrary HTML/login scraping or compressed archives.

At most three short attempts are made; a valid longer `Retry-After` is returned as structured metadata. A delay beyond one day requires a manual pause, not a shortened one-day retry. Service-only `task_fail_after` releases the task lease and persists supported waits in both `tasks.next_run_at` and actual pgmq visibility. Stale/expired leases cannot reschedule work, and visibility does not shorten existing backoff. The integrated `catalog.fetch` handler consumes this authority. It loads current source/owner/lease/configuration before retrieval, validates the deployment definition revision, filters the input and atomically seals a new immutable feed-origin batch plus a `catalog.import` task. Only after that transaction commits does the fetch task succeed. Retries cannot replace or refetch a previously sealed input. Both tasks use ID-only messages. Old upload batches cannot be relabelled as feed input or use feed-only permissions to rebase.

Every worker process checks due schedules at startup and at most once per minute thereafter. The service-only scheduler atomically queues at most ten sources per tick, binds a source/configuration/window, and serializes concurrent scheduling. Pending work for the same configuration blocks overlapping windows. Only definitions present with the exact revision on that worker can be scheduled. The standalone mode requires a continuously running worker. The bounded Vercel cron mode below is an alternative for daily catalog fetch/import work. `--once`/`--drain` are bounded development/test modes rather than hosted schedulers.

Failures record bounded issue codes, retain published metadata/versions and mark the affected producer's availability uncertain. Closed job links and retired courses stay closed/retired. For ordinary feeds, missing rows, including an empty valid feed, never imply closure, and successful retrieval only creates review proposals; human confirmation/publication is what restores confirmed availability. Crawler feeds with owner-enabled automation are the exception described below.

Short provider waits are persisted in source settings and queue visibility. On redelivery the handler reads the persisted wait before any network access, including a crash between recording a provider reply and writing queue backoff. Longer-than-one-day waits pause automatic retrieval, retain the reported delay and become terminal task failures. An explicit resume is rejected before the stored provider deadline, even after interval or approved-definition changes. Unbounded/unrepresentable waits use an indefinite pause; an operator must resolve the provider policy rather than force a shortened retry. Disabling and re-enabling retrieval does not erase a wait. Source configuration/revocation, owner deletion or lease expiry prevents sealing and failure-side effects from committing under stale authority.

## Crawler adapters for public ATS job boards

A feed definition can name an `adapter` for a provider's public, unauthenticated job-board API. The worker reads the provider listing, keeps AI-related postings, maps them into the ordinary `{records}` envelope and seals it like any other feed batch. Everything after that — sanitization, dictionary mapping, duplicate suggestions, review items, producer validation and publication audit — is the existing pipeline.

| `adapter` | Definition `url` (exact) | Posting host to allow on the source |
| --- | --- | --- |
| `greenhouse` | `https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true` | `job-boards.greenhouse.io` (older boards: `boards.greenhouse.io`) |
| `lever` | `https://api.lever.co/v0/postings/{company}?mode=json` | `jobs.lever.co` |
| `ashby` | `https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true` | `jobs.ashbyhq.com` |

```json
[
  {
    "id": "example-ai-greenhouse",
    "kind": "jobs",
    "format": "json",
    "url": "https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true",
    "allowedHosts": ["boards-api.greenhouse.io"],
    "adapter": "greenhouse",
    "company": "Example AI"
  }
]
```

`adapter` requires `kind: "jobs"` and `format: "json"`. `company` is the display name for providers whose listing omits it (Lever, Ashby); Greenhouse supplies its own. Both keys are optional, so existing definitions keep their configuration revision. Register one job source per board with the provider API host on the definition and the posting host on the source (`allowedHosts`); postings that link to any other host, such as a custom careers domain, are skipped rather than rejected one by one. Provider listings with full descriptions are large (a 600-posting board is roughly 10–15 MiB), so adapter feeds use a 32 MiB raw-body bound; the sealed envelope stays under the 2 MiB import limit.

The pure crawl step lives in `src/modules/ingestion/crawl/`. Each provider is one parser that returns provider-neutral postings; filtering, field mapping and batching are shared, so a new provider is one file plus a registry entry.

- **AI relevance and career path.** Title rules assign one of the ten career paths and its track. Generic titles (software engineer, data analyst, solutions engineer) count only when the description names at least three distinct AI terms. Other postings are skipped; skipping never closes a record.
- **Fields.** Summary, responsibilities and requirements come from the description's own headings and lists. Level comes from the title. For concurrent mandatory experience requirements, use the largest explicit lower bound, without adding durations. For example, seven years including two as a lead requires at least seven years. For a range use its lower endpoint. Leave recognized alternative qualifications such as “two years or a PhD” without a single cutoff. Read the original requirement for exact eligibility. Public catalog reads and new matching calculations recheck legacy minimums against mandatory text when the stored value matches the old smallest-number extraction. This leaves database versions and prior reports untouched. Workplace, location and salary come from provider fields (Greenhouse's pay-transparency block, Lever `salaryRange`, Ashby compensation). Unknown values are omitted, never guessed, and fields the source does not permit are dropped before sealing.
- **Skills.** Requirement text is matched against the reviewed dictionary's names and aliases. Only unambiguous active canonical IDs are emitted, so crawler output never creates unmapped-skill issues. Terms shorter than three characters are ignored.
- **Batching.** One run seals at most 100 records: closures first, then postings the source has never sealed, then the rest ordered by their last sealed observation, oldest first. Rows still awaiting review rotate too, so a board larger than one batch is covered across consecutive scheduled runs instead of repeating the same 100. At 150–200 AI postings, two runs cover a board.
- **Multiple locations.** For one posting ID, the crawler keeps the main location and explicit additional labels from Ashby `secondaryLocations` or Lever `categories.allLocations`. It removes duplicate labels and includes only whole additional labels that fit the catalog field. Each label can be found in location search once the reviewed record is published.
- **Same-title postings.** When a provider advertises one title under several posting IDs, the crawler retains those IDs as separate observations. Duplicate suggestions are cross-source only: another job that the same source links under a different external ID is not offered as a duplicate candidate, so those postings publish as separate jobs. Equal URLs still produce a suggestion.

A posting the crawler cannot complete (for example, no recognizable requirements section) is still sealed. Its missing required fields are blocking issues, so it waits for manual review even when automation is on.

## Automatic publication and closure

Each job source with a configured feed has a separate **Automation** form under **Approved remote feeds and schedules** (`PATCH /api/v1/admin/imports/feeds/{sourceId}/automation`). Both switches default to off, and saving either bumps the feed settings revision, which stales queued runs.

- **Publish valid rows automatically.** When a feed batch finishes normalization, `ingestion_auto_publish` decides eligible rows in the same transaction through the unchanged `ingestion_review_decide` function, acting as the administrator who queued the run. Eligible rows are new or changed active rows with no blocking issue and no duplicate candidate (publish), unchanged rows (confirm, which refreshes freshness), and closure rows for linked records (close). Each decision is recorded in `ingestion_publications` with that administrator as reviewer and the reason "Automatic … from an approved feed with automation enabled." A row that fails any check is rolled back on its own, audited as `review.auto_skipped` and stays pending. Rows from manual uploads are never auto-decided.
- **Close postings that disappear.** Requires the source's explicit closure capability (`allowClosure`). The crawl step emits a closure for each linked posting absent from the provider listing only when the listing is complete (every posting parsed and, for Greenhouse, the count matches `meta.total`) and non-empty. If more than half of the linked postings (and more than ten) would close at once, the run closes nothing and treats it as a provider fault. Closure keeps prior versions, application snapshots and notes; the job leaves search because its only source link is closed.

Automation does not change what a source is allowed to copy. It only removes the manual click for rows that already pass every check a reviewer's publication would run. With automatic publication on, the provider listing is the source of truth for crawler-derived fields: a later crawl that sees a changed posting republishes it from the provider data, replacing an administrator's edits to those fields. Edit such jobs through the provider, or turn automation off for that source.

### Feed retention

Every scheduled run seals a batch, so the per-source bounds (200 import batches, 500 fetch runs) would otherwise stop an hourly crawler within days. When a feed batch is sealed, `ingestion_feed_retain` prunes feed batches beyond the newest 100 for that source, but only batches that are no longer any source record's latest observation (their open items are superseded and can no longer be decided) and whose task has finished. It removes those batches' review items, preview versions, publication links and decision receipts, and records one `batch.pruned` row per batch in `ingestion_audit`. Jobs, job versions, source links and the catalog audit trail are untouched. Fetch runs that sealed nothing, beyond the newest 300 per source, are pruned the same way. Upload batches are never pruned.

## Deployment and editorial gates

- Choose crawler boards deliberately: confirm the provider's terms permit reuse of public listing metadata for this purpose, and turn on automatic publication only after reviewing a few manual runs from that board.
- Supply real authorized metadata and document publisher permission, permitted fields, feed/original-host mapping, refresh interval and closure policy. The empty default registry remains intentional until these are available.
- Apply reviewed migrations to the hosted database, configure matching web/worker definitions, deploy the independent worker and verify an owned end-to-end run before enabling a production schedule.
- Review duplicate targets, unmapped skills, proposed changes, freshness and each publication's origin. The API validates controlled identities and versions; it cannot establish the truth of externally supplied metadata or a copying agreement.
- Hosted worker monitoring, recovery and broader administration continue under modules 12/13; feed batch retention is described above. Each source is bounded to 500 fetch runs and 200 import batches, and one administrator to twenty queued/running tasks; reaching a bound stops new work instead of deleting review/audit history silently.

## Verification

The processing core has twenty tests covering JSON/CSV/permission erasure/bounds/partial patches/normalization/dictionary ambiguity/duplicates/provider paths/closure and approved-feed DNS/redirect/media/body/retry/cancellation decisions. The additional comparison case distinguishes JSON object key ordering from meaningful array changes. A worker test covers persisted-delay handoff. Three actual database/queue cases cover backoff visibility and lease/service authority. Seventeen new real-stack cases cover configured administrator APIs, actual Node job/course/CSV processing, ID-only dispatch, source revoke/reactivate, source/target/lease guards, immutable inputs/previews, reviewed publication/provenance/idempotence, current-policy rebase, different-source duplicates, course closure and superseded source rows; real mobile/desktop browsers additionally register sources, upload files, retain editorial edits on conflicts, rebuild previews, publish job/course corrections, reload decisions, save source settings and deny anonymous/member controls. Actual screenshots: [mobile](assets/ingestion-mobile.png), [desktop](assets/ingestion-desktop.png). Twelve additional feed integration cases cover approved-ID selection, feed-only permissions, concurrent manual requests and schedules, pinned redirect decisions with real queue/database execution, sealed input retention, actual Node DNS/network failure, provider delay/visibility, crash-before-backoff redelivery, long manual pauses and early-resume rejection, revoked/different definitions, mid-commit lease rollback, malformed input, empty feeds, provider CSV/course publication/failure/closure, browser configuration/fetch/review/reload, and raw/worker-helper access denial. The successful remote responses and DNS are injected through `SafeFeedReader`'s network port while task/PGMQ/PostgreSQL/Next/browser operations are real. The actual Node HTTPS adapter's fail-closed address checks are separately tested; successful external TLS/provider retrieval is an explicit deployment gate rather than a fixture claim.

Crawler coverage: `tests/unit/crawl.test.ts` (21 cases) exercises hand-authored Greenhouse/Lever/Ashby replies, partial-listing detection, heading and list parsing, career-path classification with the AI-context threshold, explicit-only level/experience, dictionary skill matching (merged, ambiguous and short terms), permitted-field and host filtering, closure guards (disabled, no closure capability, partial, empty, mass disappearance), batch ordering across the 100-row limit, planner compatibility, definition revisions and the fetch handler. `tests/identity/ingestion-crawler.integration.test.ts` (3 real-stack cases) covers the automation API's role, closure-capability and revision checks, then three crawls through the real queue, worker and database: automatic publication under the administrator's identity with an audited reason, an incomplete posting left pending, a non-AI posting skipped, a changed posting revised in place, a vanished posting closed and removed from search, and an empty listing that closes nothing. Provider replies are injected; the adapters were also checked by hand against live public boards during development, which is not a fixture claim.

The worker Docker image builds and resolves the new handler imports; missing configuration fails closed.

```bash
npm run typecheck
npm test
npm run architecture:check
npm run identity:test -- tests/identity/ingestion-batches.integration.test.ts tests/identity/ingestion-feeds.integration.test.ts tests/identity/ingestion-crawler.integration.test.ts
npm run identity:test
```

Authored fixtures are removed after tests. No live offering, copying permission, hosted worker, network sandbox, model quality or human editorial review is established by those fixtures. Keep [configuration status](CONFIGURATION.md) and the [complete implementation audit](IMPLEMENTATION_AUDIT.md) as the authoritative remaining goal/release checklist.

## Bounded Vercel crawler schedule

`vercel.json` schedules `GET /api/v1/admin/imports/cron/` once daily at `0 21 * * *` (UTC; the 05:00 hour in Taipei). This uses the Hobby-compatible daily frequency; it is not a promise of minute-precise execution. Configure a random production `CRON_SECRET` of at least 32 characters. The endpoint accepts only the exact bearer secret and rejects untrusted callers before database work.

The invocation schedules due approved definitions and processes only `catalog.fetch` and `catalog.import` leases. It stops after 20 batches, queue exhaustion or 240 seconds, below the 300-second function limit. Database leases and source/window guards handle overlapping invocations; provider retry times remain persisted for a later run. This is not a replacement for the worker that handles resume, matching, account exports or account deletion. Large queues may require a continuously running worker.

With no `ROLEFOUNDRY_APPROVED_FEEDS`, the authenticated result is explicitly `status: no-sources` with zero scheduled/processed tasks. A registered cron is not proof of a successful crawl. Sources still require an active administrator, exact approved feed definition, source registration and enabled retrieval. Automatic publication and closure remain opt-in. Verify `ingestion_feed_runs`, published jobs and worker presence after the first configured run.
