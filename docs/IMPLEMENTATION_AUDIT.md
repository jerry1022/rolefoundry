# Design implementation audit

This checklist preserves the complete numbered design scope. Passing one module or CI suite does not complete the overall goal. Status refers to implementation, not hosted operations or pilot validation.

## 01 — Identity, access, consent and quotas

- Design: [01-identity-access.md](design/01-identity-access.md).
- Status: Implemented; PR #1, configured-hosting gates remain.
- Required acceptance scope: Reject cross-user reads, role spoofing, expired invitations and duplicate invitation redemption. Verify quota concurrency, idempotent retries, UTC week boundaries, consent version changes and reservation refunds. Verify that unauthenticated users can still browse published jobs and courses.

The integration suite runs against actual local GoTrue, PostgREST, PostgreSQL and the production standalone web build. It includes real email delivery to Mailpit and browser sign-in/sign-out, plus a client-bundle scan for service-role credentials. Unit tests exercise actor forgery, expiry/error handling and UTC boundaries. Hosted configuration remains an operator deployment step, not an implicit change to the existing public demo.

## 02 — Profile and evidence

- Design: [02-profile-evidence.md](design/02-profile-evidence.md).
- Status: Implemented; PR #2, downstream consumers still require integration.
- Required acceptance scope: Round-trip preferences, concurrent edits and version conflicts; confirm that course completion does not change ability; verify evidence source labels and cross-user isolation; invalidate reports after material updates; handle absent, malformed or unavailable browser storage in the scaffold.

## 03 — Job catalog and search

- Design: [03-job-catalog-search.md](design/03-job-catalog-search.md).
- Status: Catalog, source governance and private bookmarks implemented; see [setup and evidence](CATALOG_SETUP.md). Full aliases/personalization/ingestion/application history depend on 04/06/09/10 and remain in this audit. Administrators can add [reviewed zh-TW translations](CATALOG_SETUP.md#reviewed-translations) bound to one published version.
- Required acceptance scope: Verify bilingual aliases, combined filters, stable pagination, no duplicate canonical openings, undisclosed salaries, source closure and network failure. Check that retired jobs are excluded from recommendations while historical tracking remains readable. Ensure private bookmarks cannot be enumerated by another user.

## 04 — Skill dictionary

- Design: [04-skill-dictionary.md](design/04-skill-dictionary.md).
- Status: Implemented; see [setup and verification scope](SKILL_DICTIONARY_SETUP.md). Consumer source/canonical joins are integrated; future reports must still bind dictionary versions. Learner-facing responses carry [version-pinned zh-TW labels](SKILL_DICTIONARY_SETUP.md#localized-skill-labels), and connected screens show them for zh-TW viewers.
- Required acceptance scope: Verify alias normalization, ambiguous input, English/Traditional Chinese labels, cycle rejection, merge redirects, historical dictionary versions and stable references across label changes. Audit mapping changes that materially alter matching results.

## 05 — Assessment

- Design: [05-assessment.md](design/05-assessment.md).
- Status: Fixed-choice production path implemented and locally verified; [setup and evidence](ASSESSMENT_SETUP.md). Question versions can carry [reviewed zh-TW translations](ASSESSMENT_SETUP.md#reviewed-question-translations) whose explanations stay hidden until grading. Expert bank review remains a release gate. Short-answer grading has a grounded grading core, 32 reviewed synthetic examples and a [calibration gate](ASSESSMENT_SETUP.md#short-answer-calibration-not-enabled); it stays disconnected from learner attempts until live calibration passes.
- Required acceptance scope: Cover each track, full/partial/invalid submissions, duplicate submission, question version changes, retries, evidence provenance, answer confidentiality and deleted owners. Calibrate short-answer agreement with reviewed examples before enabling it publicly.

## 06 — Matching and gap analysis

- Design: [06-matching-gaps.md](design/06-matching-gaps.md).
- Status: Deterministic private path implemented: sealed snapshots, real task execution, source-cited reports/API/UI, version guards and immediate deletion purge. See [setup and verification scope](MATCHING_SETUP.md). [Opt-in semantic tie ordering](MATCHING_SETUP.md#optional-semantic-ordering) through module 11 is integrated with consent/allowance reservation, recorded attempts and rule-only fallback; live provider quality evaluation remains pending. Human relevance review and semantic/model recipe evaluation remain release gates.
- Required acceptance scope: Test hard conflicts versus unknowns, mandatory versus preferred requirements, empty profiles, unrelated jobs, duplicate skills, stale versions and deterministic ordering. Human review must confirm that every reported strength or gap has supporting source data.

## 07 — Course catalog and learning plans

- Design: [07-courses-learning.md](design/07-courses-learning.md).
- Status: Implemented and locally verified; see [learning setup](LEARNING_SETUP.md). Source authorization, reviewed real metadata population, editorial usefulness and hosted operations remain release gates. Editorial course text can carry [reviewed zh-TW translations](LEARNING_SETUP.md#reviewed-course-translations) bound to the published version.
- Required acceptance scope: Verify prerequisite order, no matching resource, completed-course deduplication, limited time budgets, unavailable resources, outdated metadata and source-ID validation. Ensure a course-complete event never promotes ability without separate evidence.

## 08 — Resume studio

- Design: [08-resume-studio.md](design/08-resume-studio.md).
- Status: Private sources, confirmation/claims, immutable history, grounded order proposals, individual acceptance, fixed PDF exports, actual workers and deletion cleanup implemented and locally verified. See [resume setup](RESUME_SETUP.md). [Optional AI wording suggestions](RESUME_SETUP.md#optional-ai-wording-suggestions) are integrated through module 11: owner-applied, fact-preserving and reserved against resume consent and allowance. Live provider quality evaluation remains a gate.
- Required acceptance scope: Test text PDF/DOCX, scanned/empty/oversized documents, malformed content, stale proposals, partial acceptance, fact preservation and private export access. Check that exported content exactly matches the accepted version and that failures never overwrite the source.

## 09 — Application tracking

- Design: [09-application-tracking.md](design/09-application-tracking.md).
- Status: Private cycles, manual stages, notes, fixed resume references, UTC follow-ups, immutable events and historical snapshots implemented and locally verified. See [tracking setup](APPLICATIONS_SETUP.md). No external submission or messaging is performed.
- Required acceptance scope: Test idempotent additions, stage transitions, notes across reload, source closure, duplicate cycles, unauthorized access and optimistic conflicts. Verify explicitly that bookmarking, exporting a resume and opening an external page cannot mark an application successful.

## 10 — Ingestion and source governance

- Design: [10-ingestion.md](design/10-ingestion.md).
- Status: Authorized uploads, deployment-approved remote retrieval, source schedules, administrator browser review, immutable previews/origins and publication implemented and locally verified. See [ingestion setup and deployment gates](INGESTION_SETUP.md). No live source rights, hosted schedule or successful external-provider retrieval is claimed by injected feed responses. Crawler adapters for public Greenhouse/Lever/Ashby boards, AI-role classification, opt-in automatic publication/closure and feed batch retention are implemented and locally verified; generic HTML careers-page crawling and real board selection remain open.
- Required acceptance scope: Exercise duplicate batches, cross-source duplicates, partial failures, malformed CSV, undisclosed salary, stale records, revoked source rights, redirects, private-network URLs and explicit closure. Audit every publication back to its batch and reviewer.

## 11 — AI Gateway

- Design: [11-ai-gateway.md](design/11-ai-gateway.md).
- Status: Partial: [provider-neutral gateway core](AI_GATEWAY_SETUP.md) with routing policy, OpenAI-compatible/fake adapters, bounded retry/single transient fallback/repair, reference and fact checks, consent-recipient admission backed by identity tasks/consent/quota with reviewed per-version recipients and content-free attempt/usage records, embedding-space isolation and a fixed bilingual evaluation set implemented and verified with fake adapters. Semantic matching tie ordering and resume wording suggestions are integrated. Short-answer grading and skill extraction have grounded calibration harnesses with enablement gates and no user path. Provider selection and live evaluation remain pending.
- Required acceptance scope: Use fake adapters for malformed JSON, absent fact IDs, invented course IDs, quota errors, prompt-injection content, timeouts and deleted owners. Run explicit live-provider evaluation separately after credentials and data use are authorized. No live provider is required to run scaffold tests.

## 12 — Background worker and tasks

- Design: [12-worker-tasks.md](design/12-worker-tasks.md).
- Status: Durable pgmq engine, queue adapter and actual assessment, matching, learning, resume and ingestion handlers plus resumable resume/account-artifact janitors and private account export/erasure execution implemented/verified. [Administrator queue/lease/retry diagnostics and independent worker presence](OPERATIONS_SETUP.md) are implemented. [Durable profile/dictionary invalidation dispatch](INVALIDATION_SETUP.md) now cancels obsolete queued work through matching/learning/resume contracts with fenced, retryable receipts. [Per-instance document/fetch/general handler limits](WORKER_RESOURCE_SETUP.md) now enforce separate resource budgets with resource-aware pgmq admission and overlap-safe core accounting. Gateway-backed matching/resume analyses run inside existing handlers with identity reservations, and [provider-wide concurrency](AI_GATEWAY_SETUP.md) is enforced across instances through leased slots. [Rolling provider token budgets](AI_GATEWAY_SETUP.md) reserve and settle shared spend. [Estimated provider spend](AI_GATEWAY_SETUP.md) is recorded from deployment-supplied pricing. Hosted telemetry integration and invoice reconciliation are still pending; do not count the entire module complete.
- Required acceptance scope: Simulate duplicate delivery, lease expiry, crash before/after commit, provider timeout, poison payload, stale input, owner deletion and graceful shutdown. Verify that queue age, lease age, retries and terminal failures are observable.

## 13 — Administration and operations

- Design: [13-admin-operations.md](design/13-admin-operations.md).
- Status: Partial: [self-service live deletion, private receipts, persistent recovery and minimal ledger export](ACCOUNT_DELETION_SETUP.md), [private account export/archive removal and artifact cleanup](ACCOUNT_DATA_SETUP.md), [audited administrator task/event/worker diagnostics](OPERATIONS_SETUP.md) plus [local isolated database/queue recovery, guarded newer-ledger application, actual isolated Auth/REST/Storage fixture erasure and service failure-cleanup rehearsal](OPERATIONS_RECOVERY.md) implemented and verified. [Audited domain task recovery](TASK_REPLAY_SETUP.md) now supports current accepted input for all ten implemented kinds without resetting old attempts. [Consolidated domain administration](ADMIN_WORKSPACE_SETUP.md) now reuses skill/question editors, identity invitation/quota/refund controls and source/recovery services with role-loss clearing and minimized paged directories. [Private telemetry and owned scrape/alert/recovery rehearsal](TELEMETRY_SETUP.md) are implemented locally. Authoritative off-host ledger delivery/hosted cutover, hosted durable monitoring/notification ownership, [Opt-in HEAD-only course link observations](COURSE_LINKS_SETUP.md) with shared host admission, lease-fenced completion, audited pause recovery and alerts are implemented locally. Provider metrics, hosted course-link scheduling and hosted/Storage-object recovery remain pending. An [administrator AI usage report](AI_GATEWAY_SETUP.md#administrator-usage-report) shows content-free provider and purpose usage with estimated spend; invoice reconciliation remains pending.
- Required acceptance scope: Verify non-admin rejection, audit coverage, publication rollback, missing-secret startup behavior, failed-task replay, deletion during execution and database/storage restoration. Confirm that deploys do not migrate production data automatically from an unreviewed pull request.

## Cross-module completion gates

- [ ] All thirteen designs implemented and independently reviewed against their responsibility, data, flow, failure and acceptance sections.
- [x] End-to-end identity → private evidence → published job → assessment → matching → reviewed learning → confirmed resume → tracking journey uses persistent services. The [local deterministic journey](PERSISTENT_JOURNEY.md) verifies one account's real services, actual handlers/PDF, fresh mobile reads, foreign-reference denial and deletion propagation. Its owned-fixture task leasing does not establish independent worker acquisition or provider/hosted acceptance; those remain separate gates below.
- [ ] Worker/gateway integration exercises real durable dispatch, retries, authorization/version guards and deletion.
- [ ] Provider adapters and document processing meet their schema/reference/fact-preservation limits.
- [ ] Administration, source permissions, account export/deletion, telemetry and recovery runbooks are executable and tested.
- [ ] README, HLD, API, data/deployment documentation and test evidence match the implemented system.
- [ ] Hosted configuration, source authorization, human content review and live-provider/pilot gates have authoritative evidence; no test fixture is described as a live opening or certified capability.
