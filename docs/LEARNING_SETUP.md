# Reviewed courses and private learning plans

Module 07 implements an anonymous course catalog, administrator source/review workflow and private two-week plans. DeepLearning.AI is the initial registered provider. The deterministic `learning-rules-v1` planner consumes `rules-v1` gaps through a replaceable adapter. It uses no external model, provider consent or AI allowance. RoleFoundry is independent of course providers.

## Practice against public roles

The related-roles panel checks recently validated matches when opened. If both the skill
and topic previews are empty, **Include roles without recent verification** looks for the
same skill and topic while retaining any location. Up to three examples are shown, with
matching mandatory requirements first. The broader preview excludes expired roles and
requires a current public source without a missing-posting warning. Check the original
posting before applying. The toggle leaves Job Radar settings unchanged. Reopening the
panel starts with recently verified roles again.

## Lesson practice and interview evidence

Choose **Practice this lesson** on a reviewed course with a matching lesson.
The warm-up checks the published course version, path and skill before displaying
the exercise. The report can reserve study time for a matching lesson that fits
the practice budget. Practice examples and interview prompts are written by
RoleFoundry. They do not report enrollment, course completion or a credential.

For [Building Agentic RAG with LlamaIndex](https://www.deeplearning.ai/courses/building-agentic-rag-with-llamaindex),
open **Diagnose six RAG requests**. Choose which requests need a passage lookup
and which call for a summary. The comparison separates your choices from a
fictional router's decisions. Diagnose the retrieval case to download the
comparison or explicitly append the simulated findings to your answer.
The comparison download excludes the private answer. The exercise runs in
the browser and never calls a model.

## PyTorch classifier practice

The independent project at `/courses/practice/pytorch-classifier/` pairs the reviewed
[PyTorch for Deep Learning](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)
course with a CPU exercise using synthetic stripe images. The downloadable Python
starter requires PyTorch. Run it with Python to compare a network and a constant
baseline on the same validation examples. Keep the test split for a final run
with `--test`. The two input counts are the diagonal entries of the classifier
matrix for a balanced 100-image split. The example counts support browser-only
practice. Neither example nor entered counts populate evidence, update course
completion or leave the page. Users write their own observations in rehearsal.

## Run locally

Follow [identity setup](IDENTITY_SETUP.md), [catalog setup](CATALOG_SETUP.md) and [profile setup](PROFILE_SETUP.md), then:

```bash
npx supabase migration up
npm run identity:dev
# In another terminal:
npm run worker:local
```

Sign in at `/account/`. Administrators can create a course source policy, author metadata, request review and publish at `/learning/`. Each source requires a documented authorization basis, a public rights summary, an explicit host subset and permission for all twelve stored metadata fields. A policy entry records an operator decision; it does not itself grant third-party rights. Migrations register the provider but publish no courses. Real metadata and the planned 30–50 reviewed resources remain content-release gates.

Members choose a published target role and weekly hours. Links from job details and matching reports select the target. The worker creates the plan; its saved URL and history support reload. Progress is explicitly self-reported. Saving an HTTPS practice reference stores an independently authored private URL/summary; it does not fetch that page or create verified skill evidence. Step completion, whole-course completion and capability evidence are distinct records.

**Prepare portfolio draft** opens the existing evidence editor with the learner's
saved link and note, and suggests current skills from the assigned step. References
whose step has been removed still work with a manual skill choice. The learner
reviews and saves the portfolio reference explicitly. After that save, the practice
reference and portfolio entry are independent records and can be deleted separately.

The same catalog flags as jobs enable public course reads: `ROLEFOUNDRY_CATALOG_ENABLED=true` at build/runtime, with the public Supabase URL/key. Next configuration derives the corresponding `NEXT_PUBLIC_CATALOG_ENABLED` browser flag during the build. Public reads use an anonymous database adapter and need no service key or identity backend. Private UI requires `ROLEFOUNDRY_IDENTITY_ENABLED=true` during the build (which derives `NEXT_PUBLIC_IDENTITY_ENABLED`) and the configured identity backend at runtime. A public-only deployment displays a read-only catalog. With catalog disabled, `/learning/` retains the clearly labelled six-link browser-local demo. Static exports contain no API routes.

## Planning behavior

The plan seals one published target job, exact profile/evidence versions, dictionary and catalog revisions, relevant reviewed course versions, prior course progress, weekly hours and optional owner duration estimates. It derives gaps directly; a previous assessment or matching run is not required.

- Mandatory gaps precede preferred gaps. One course can address several gaps without duplicate assignments.
- Course prerequisites and prerequisite skills are separate. Missing foundations come before dependent content; cycles are rejected during publication and guarded again by the planner. Already completed courses are not assigned again, but completion never verifies a prerequisite skill or capability.
- Weekly capacity is `floor(weeklyHours * 60)` minutes, for two weeks. Zero schedules no steps. Study and practice both consume capacity. Partial resources show their remaining minutes and cannot be mistaken for an entire course completion.
- Duration precedence is an owner's plan-specific estimate, then reviewed official duration, then a visibly labelled editorial estimate. Unknown durations are withheld until estimated. Catalog facts are not overwritten by owner estimates.
- Sparse coverage, completed resources without supporting evidence, unknown durations, blocked prerequisites and insufficient time produce explicit issues. Conditions such as experience are not presented as course-solvable gaps.
- Only available resources are planned. A review older than 90 days or a network-failure report means uncertain, not closed. Explicit retirement or source revocation prevents new recommendations while historical references/progress remain private and readable with availability warnings.

Candidates are courses linked to target skills, their transitive course/skill foundations and explicitly estimated resources. The snapshot rejects more than 200 relevant candidates, 500 evidence items or 2 MiB with `409 RF_LEARNING_LIMIT`; it never silently truncates the catalog. Plans contain at most 40 steps with a visible limit issue; practice references are limited to 100 per plan. History and public catalog pages contain 20 records with opaque cursors. A changed catalog/dictionary invalidates a public cursor and requires reload.

## API

Paths are under `/api/v1`. Public list responses are `{data, nextCursor, revision, dictionaryVersion}`; private history is `{data, nextCursor}`. Single resources use `{data: value}`. Mutations require same-origin requests and a verified session. Ownership is derived from that session. Standard errors are safe application envelopes; `409` requires reloading the changed resource.

| Method/path | Input | Result |
| --- | --- | --- |
| GET `/courses` | Optional `skill`, `difficulty`, `cursor` | Anonymous reviewed metadata; excludes drafts, retired/revoked sources and private permission documents |
| GET `/courses/{id}` | Course UUID | Current published metadata |
| POST `/learning-plans` | `{jobId, weeklyHours, durationOverrides}` plus `Idempotency-Key` | `202 {data: {planId, taskId, status}}` |
| GET `/learning-plans` | Optional history `cursor` | Owner history, newest first |
| GET `/learning-plans/{id}` | Owner plan UUID | Task state, stale flag, output, steps, private references and progress revision |
| PATCH `/learning-plans/{id}/steps/{stepId}` | `{expectedRevision, completed}` | Updated plan; no ability promotion |
| POST `/learning-plans/{id}/steps/{stepId}/practice` | `{expectedRevision, url, summary}` | `201`, updated plan with private reference |
| GET `/learning-plans/{id}/practice/{submissionId}/portfolio` | Owner plan and practice UUIDs | Private read-only draft fields for the specified reference |
| DELETE `/learning-plans/{id}/practice/{submissionId}` | `{expectedRevision}` | Updated plan; also allowed after derived-content invalidation |
| GET `/learning-progress` | None | Owner aggregate `{revision, data}` |
| PATCH `/learning-progress/courses/{courseId}` | `{expectedRevision, completed}` | Updated whole-course progress aggregate |
| GET `/admin/courses` | None | Role-verified provider/source/current-draft bank |
| POST `/admin/courses/sources` | Source policy | Created source ID |
| POST `/admin/courses/sources/{id}/status` | `{status: "active" or "revoked", reason}` | Audited source transition |
| POST `/admin/courses` | Course draft | Created immutable version and revision |
| PATCH `/admin/courses/{id}` | `{course, expectedRevision}` | New immutable draft; prior published version remains visible |
| POST `/admin/courses/{id}/translations` | `{versionId, locale, summary, practicePrompt, completionCriteria, reviewNote}` | Reviewed `zh-TW` or `ja` translation of the published version |
| POST `/admin/courses/{id}/translations/remove` | `{versionId, locale, reason}` | Audited removal |
| POST `/admin/courses/{id}/transition` | `{expectedRevision, action, reason}` | Audited review/publication/retirement/revalidation |
| GET `/admin/courses/link-checks` | Optional `cursor`, `hostCursor` | Bounded [course link observations](COURSE_LINKS_SETUP.md) and host waits |
| POST `/admin/courses/link-checks/resume` | `{host, expectedRevision, reason}` | Audited manual-pause clearance; never shortens a provider wait |
| GET `/tasks/{id}` | Owner task UUID | Safe execution status/error/result reference |

`weeklyHours` is 0–80. `durationOverrides` is required (use `[]`) and contains unique `{courseId, minutes}` entries, at most 100, with integer minutes 1–50,000. Same key and request return the original plan even after inputs change; a conflicting request under that key returns `409`. A fresh plan needs a new key. The UI retries uncertain submissions with the original key, polls for a bounded window and offers manual status checks. Delayed responses cannot undo known invalidation or newer progress/reference edits.

A source policy has `providerId, name, publisher, authorizationBasis, rightsSummary, allowedHosts, permittedFields, isDemo`. The twelve required fields are `title, url, provider, summary, skills, prerequisites, duration, practice, language, difficulty, format, availability`.

A draft has `key, providerId, sourceId, title, url, summary, skills, prerequisiteSkills, prerequisiteCourseIds, language, difficulty, format, officialMinutes, editorialMinutes, durationNote, practice`. Practice has `prompt, completionCriteria, minutes`. Use canonical dictionary IDs and course UUIDs. Difficulty is `Beginner`, `Intermediate`, `Advanced` or `Unknown`; missing duration/language are null. Revision PATCH wraps this draft in `{course, expectedRevision}`. Transition actions are `review`, `publish`, `retire`, `confirmed_active`, `network_failure`; explicit reasons are mandatory. Review precedes publication. The role-verified UI exposes these forms without asking users to compose API payloads.

### Reviewed course translations

Migration `20261218181000_localize_course_exercises.sql` supplies AI-assisted Traditional Chinese and Japanese editorial notes for 44 published DeepLearning.AI resources. It checks the URL and a SHA-256 digest of the English title, summary, prompt, completion criteria and exercise minutes, separated by ASCII 31. Each insertion references the current published version and records an audit reason with no human reviewer attribution. Existing translations, previous removals, demo content and changed texts are skipped.

This migration only affects eligible versions present when it runs. Later publications and new installations that load courses after the migration use the administrator workflow below. A translation updates the course search revision and leaves the planning revision unchanged.

The **Course translations** section of `/admin/` stores reviewed Traditional Chinese and Japanese versions of RoleFoundry's summaries, practice prompts and completion criteria. Japanese review requires migration `20261206000000`. Official titles, provider names and URLs stay in the provider's language because they name the linked page.

- A translation belongs to the **published** course version (`course_version_translations`). Saving with any other `versionId` returns 409. Publishing a new version hides it until someone reviews the new version, while a pending draft leaves the published translation in place.
- Saves need a review note, which becomes the `course_audit` reason (`course.translated`). Removal needs its own reason (`course.translation_removed`). Neither bumps the course catalog revision, so translating never marks learning plans stale.
- Public course JSON returns translations keyed by locale. Course discovery and interview warm-up use the reviewed notes for the viewer's language when available, with `lang="zh-Hant"` or `lang="ja"`. The public catalog can search either reviewed translation.

Learning-plan steps keep the text snapshotted when the plan was built, and plan JSON adds the reviewed translation of the **exact** course version each step was planned from (migration `20261114360000`). A later course version's translation never rewrites an earlier plan. Viewers see the translated exercise prompt, with translated criteria on full-resource steps. Partial steps keep the planner's own wording. The planner's stored sentences (issues, notes, generated practice text) render through UI messages (`src/components/learning/planner-text.ts`), and `tests/unit/planner-text.test.ts` fails if the planner gains a sentence without a translation.

## Source policy and replacement boundaries

Provider records own exact allowed hosts, allowed path prefixes and URL identity rules. The initial provider permits bare/www DeepLearning.AI hosts under `/courses/` and `/short-courses/`; policies select an explicit subset of those hosts. HTTPS URLs cannot contain credentials or custom ports. Query strings, fragments and trailing slashes do not create duplicate courses. A provider can use `path` identity to unify host aliases or `origin-path` to keep hosts distinct. A reviewed migration registers additional providers; the planning core and UI contracts do not change. Tests register a second provider with a different path and identity rule.

Metadata is versioned rather than overwritten. Publishing a revised draft changes the current pointer; saved plans retain their original version. Dictionary merges update canonical join projections, preserving original source metadata. The editor resolves redirects when authoring a new version. Raw lesson content, syllabus mirrors, login scraping and provider private-progress requests are outside this module.

The consuming learning module owns `CourseCatalog`, `LearningRepository`, `LearningAdministration`, `LearningExecutionStore` and `LearningGapAnalyzer`. `LearningService` authorizes before persistence. UI forms receive client ports; only entry/composition files select concrete adapters. `LearningHandler` loads a validated sealed snapshot, awaits a cancelable injected gap analyzer, calls the pure planner, validates output and publishes through the store. The default analyzer adapts the public matching rules. SDK, HTTP and Next dependencies stay outside the core. A new semantic recipe requires versioned schema/validation and evaluation work with module 11, not a silent replacement of historical recipes.

## Persistence, deletion and recovery

Migration `20261114070000_courses_learning.sql` owns provider/source associations, catalog state, immutable course versions/links/prerequisites, URL identity registry/audit, learning plans/evidence references/steps, course progress/revisions and independently authored practice submissions. Session roles cannot read raw private tables or execute worker functions. Owner RPCs reauthorize every read/write; administrator RPCs verify the stored role.

Lock order is catalog → dictionary → course catalog → owner → task → plan. Private operations take shared catalog/dictionary/course locks; course administration takes exclusive catalog/course locks and a shared dictionary lock. Source/dictionary updates therefore cannot race publication guards. Starting a plan atomically seals inputs and writes a general task plus a task-ID-only pgmq message. The worker rechecks ownership, source availability/expiry, input revisions and lease validity on load and publication. Output references, prerequisites, duration bases, week budgets and totals are checked against the sealed input. Steps, output and terminal task success commit together; expiry during publication rolls everything back. Redelivery after commit archives without duplicating results. Existing task retry, heartbeat, cancellation and shutdown rules apply; see [worker setup](ASSESSMENT_SETUP.md).

Ordinary source/profile/progress edits mark historical plans stale. Deleting a referenced evidence version synchronously cancels pending work, erases copied inputs/output and removes generated steps in the same evidence-deletion transaction. The plan retains an invalidated tombstone. Independently authored practice references remain owner-controlled, with their deleted step link set to null, and can be individually removed; they contain no generated evidence copy. Hard account deletion cascades all owner records. Deactivation/deletion blocks late publication. No pending module 12 outbox consumer is needed to enforce this immediate privacy boundary.

## Verification and release gates

Local verification adds ten unit tests and eighteen real-stack integration tests: pure prerequisite/budget/sparse-coverage rules, duration precedence, source validation, authorization-before-persistence, injected async gap replacement/cancellation, and delayed-read guards; anonymous published-only reads, alternate-provider configuration, immutable reviewed versions, deduplication/DAG rejection, concurrent idempotency, ID-only messages, actual Node planning, owner isolation, optimistic progress, unchanged capability evidence, profile/course/progress freshness, retirement/review expiry/source revocation, dictionary merge history, forged references, evidence purge with private-reference retention, mid-publication lease rollback, redelivery and deleted/deactivated owners. Chromium tests cover mobile create/poll/reload/progress/practice and administrator source/draft/review/publish/retire workflows.

The test bank is authored synthetic metadata marked as demonstration content, never a verified provider offering. Passing the suite does not validate live course access/prices, source rights, a real 30–50-resource catalog, editorial usefulness, hosted worker operation or recovery under load. Official pages can restrict automated retrieval; a retrieval failure is not closure evidence. Those content, operations and pilot gates remain open in the [complete audit](IMPLEMENTATION_AUDIT.md).

## Demo catalog

The public demo's `/learning/` page (no backend) uses 30 DeepLearning.AI courses from `src/lib/fixtures.ts`. Their titles, levels, formats and canonical URLs were checked against the official catalog on the `reviewedAt` date shown on each card. Skill mappings, summaries and practice exercises are RoleFoundry editorial content pending human review. Gap recommendations show the six best matches (fewest missing prerequisites first), and **All resources** lists the full set. A unit test enforces unique IDs and URLs, canonical `deeplearning.ai/courses|specializations/<slug>/` links and review dates. The configured database catalog is separate: it starts empty and publishes only reviewed source records.

### Course keyword search

The public catalog at `/courses/` and the embedded course catalog accept an optional `q` alongside skill and difficulty. Search is bounded to 200 characters before and after Unicode NFKC normalization, with case/whitespace normalization and AND terms. It covers the complete eligible published catalog: titles, summaries, practice text, taught-skill aliases and reviewed editorial translations of the published version. Prerequisite-only skills, private review notes and unpublished versions are excluded. Search does not fetch a provider, call AI or save personal activity.

Search links preserve `q`, skill and difficulty through reload; unrelated job context and fragments remain intact. Results use stable 20-row pagination with catalog, dictionary, normalized filter and search revision checks. Encoded cursors allow at most 2,048 characters to accommodate a bounded CJK query. Blank queries retain the existing list RPC and cursor format. Reviewed translation changes increment a separate search revision, so search pages are invalidated without marking saved learning plans stale.

Migration `20261205010000` adds the narrow `learning_courses_search` RPC and service-only search revision state. Apply the reviewed migration before deploying the keyword-search client. Existing blank-query clients continue to use `learning_courses_list` unchanged. Both paths enforce the same source/publication visibility. Browser generation checks ignore delayed results from older queries or pages.

### Multiple projects for the same qualification

A requirement can match several independent projects. The primary entry point
keeps its original default. On the project page, **Other projects for this
requirement** offers the other exact matches with the same public job ID,
version and requirement index. Each destination rechecks the current posting
and reviewed course. The downloadable Markdown brief includes the validated
role link, starter instructions and rehearsal links when available. It treats
the published wording as literal text and leaves unrelated URL parameters out.
A stale or unavailable role retains the generic practice brief.
