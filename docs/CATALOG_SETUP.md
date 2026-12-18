# Published job catalog and private bookmarks

Module 03 adds persistent, source-traceable AI roles, server-rendered public browsing and owner-scoped bookmarks. The ten original specializations and their learning/evidence guides remain available even when no job is published in a category. The static demo keeps its eight explicitly fictional fixtures.

## Compare and share from a job guide

On the internship, remote, Taipei and Tokyo guides, select two or three openings
and follow **Review picks**. Changing filters preserves the selections in page
memory. This selection stays separate from saved browser roles and the main job
search comparison. Open the public comparison in a new tab, copy its link or use
the device share sheet. Canceling the share sheet does not copy the link.

The link includes public job IDs in selection order and a language. The recipient
sees current versions and availability without changing their saved language.
Copies and shares include the fixed `guide_comparison` referral campaign.
The analytics filter drops job IDs, language, location, salary and other parameters.

Open **Compare one condition across roles** to check matching language skills,
schedules, deadlines, enrollment, work permits and experience limits side by side.
The topic options come from keyword matches in available public roles. Each
excerpt keeps its mandatory or preferred classification and opens the original
requirement in a new tab. Missing keywords do not establish eligibility.
The search review filter still covers only mandatory requirements.

With at least two available public roles, open **Give feedback on one role**.
Choose a requirement and suggest a project, a question for the employer or
a practice task. The preview, clipboard and TXT download include only that
suggestion and the public requirement link. Practice suggestions also link to
the exercise for the same posting version and original requirement index.
Drafts stay in page memory separately by role version, requirement and language.
Reloading clears them. The site does not send replies.

## Internships and early-career jobs

The [English guide](https://rolefoundry.vercel.app/jobs/early-career/),
[Traditional Chinese guide](https://rolefoundry.vercel.app/jobs/early-career/zh-tw/)
and [Japanese guide](https://rolefoundry.vercel.app/jobs/early-career/ja/) separate
published Intern and Entry roles from openings with no level and an explicit minimum
of two years or less. The third group omits senior or managerial title signals.
An unspecified minimum never counts as zero. Enrollment, internship schedules and work authorization
language are provided for review, with links to the posting, preparation checklist
and practice for a mandatory tagged skill or an explicit technical requirement where available.

The guide scans up to six pages of 50 recently validated public jobs at one
revision. Incomplete results are labeled. Indexing and sitemap inclusion require
a complete scan with at least two distinct employers outside preview deployments.
The location and employer filters run locally. The RSS link is for all recently
checked internships regardless of local filters.

## Setup

Use [Identity setup](IDENTITY_SETUP.md), then review/apply the pending local migration:

```bash
npm run identity:start
npx supabase migration up
npm run identity:dev
```

The local development helper enables identity and the catalog. `/jobs/` now reads the database, initially empty; it does not silently publish fictional fixtures as live jobs. Tests create clearly labeled fictional listings in the isolated local stack and remove only their own records.

For a hosted Next deployment, apply `20261114030000_job_catalog.sql` after modules 01–02 and set `ROLEFOUNDRY_CATALOG_ENABLED=true` at build/runtime. Public reads need only `SUPABASE_URL` and `SUPABASE_ANON_KEY`; they work with identity disabled and without a service key. Private bookmarks and administration additionally use the existing identity configuration and verified session. Rebuild after changing feature flags. Static export forces both live features off and excludes their handlers.

Sources, drafts and permission documents are not anonymous-readable tables. Public RPCs return only published records and allowed source metadata. No cloud migration, live source agreement or external fetch is executed automatically. The [module 10 upload/review backend](INGESTION_SETUP.md) now connects source-governed inputs to reviewed publication; remote scheduling/import UI and the full module 13 admin controls remain; the admin API below is executable now.

## Full-page regression check

After applying migrations through `20261217141000_catalog_job_json_once.sql`, run this against the local fixture stack only. The test temporarily replaces the base job renderer inside a rolled-back transaction. It checks that a 50-job page calls each enrichment input exactly 50 times, including when jobs have multiple requirements.

```bash
docker exec -i supabase_db_rolefoundry-identity psql -U postgres -v ON_ERROR_STOP=1 < tests/catalog/job-json-cost.sql
```

For a deployed catalog, check `GET /api/v1/jobs/?sort=newest&limit=50` without a session. Compare the first 20 jobs with the 20-job query at the same revision and follow `nextCursor` to check for duplicate IDs.

## Company directory and sitemap

Apply `20261218175500_company_directory.sql` before deploying the web release. The public directory reads up to 300 visible job summaries in one snapshot. It can filter by one mandatory skill. Other search filters and installations without the function use the regular catalog pages. The sitemap uses the same summary data when complete and retains its separate 500-role scan if the directory is truncated. Neither path caches expired postings.

Run this test against the migrated local fixture stack. The transaction rolls back its 301 synthetic openings and checks that the directory never invokes the full job renderer.

```bash
docker exec -i supabase_db_rolefoundry-identity psql -U postgres -v ON_ERROR_STOP=1 < tests/catalog/company-directory.sql
```

## Public API

| Method/path | Contract |
| --- | --- |
| GET `/api/v1/jobs` | Optional `q`, `track`, `requiredSkill` or `preferredSkill`, `specialization`, `workplace`, `location`, `level`, `sort=newest`, `freshness=recent-validation`, `limit` (1–50), `cursor` |
| GET `/api/v1/jobs/{id}` | Current published job version; draft/review/retired/unknown IDs return 404 |

Lists return `{data, nextCursor, revision, recipe, appliedFilters, counts}`. Keyword search is AND-based, case-insensitive and includes role/company/content, requirement text, canonical skill IDs, reviewed bilingual dictionary aliases/labels and the original specialization aliases. `%`, SQL-looking text and other symbols are literal text, never SQL or wildcard instructions. Supported full-width query characters are normalized. The lexical recipe is `lexical-v1`; UUID ordering provides deterministic tie-breaking. Cursor tokens bind the original normalized filters and catalog revision. Mutations require restarting stale pagination; naturally elapsed expiry is always rechecked so expired jobs cannot leak through an old cursor. Counts include all ten categories and reflect the other applied filters.

When an empty search can be broadened by removing the career path, the preview
examines at most 20 results with the other filters intact. It highlights up to
three mentions from other paths, using the original title, mandatory or
preferred requirements, then responsibilities in that order. The terms come
from a fixed vocabulary and multilingual job titles. A mention can refer to
a neighboring function or an optional qualification. Check the linked wording
before applying. The preview does not change the job or the search filters.
If there are no mentions, the broader search is labeled separately.

An empty career path search also offers a sample exercise and an optional
DeepLearning.AI course for the requested path. The referral uses a fixed campaign
and omits the search keywords, location, job IDs and personal information.

### Interview practice from public references

The [role practice page](https://rolefoundry.vercel.app/courses/role-practice/)
includes nine original question and follow-up pairs in English, Traditional
Chinese and Japanese. The three paths link to sample projects, employer
references and DeepLearning.AI courses. Each employer link is a dated reading
reference. These references do not create catalog rows, affect search counts
or assert that applications are open. Check the source before applying.
Refresh links and the visible check date together after checking each page.

Question links use a fixed case identifier in the URL fragment. Notes and
self-review choices are separate for each case and language in page memory.
The visitor can download the current notes, including a separate rewrite.

After a choice, **Challenge a friend with this question** previews the authored scenario,
both options and a link to that case in the current language. A visitor may copy this text
or open their system share sheet. Cancelling does not copy anything. Neither action includes
an answer, the correct choice, a score, notes, employer details or inbound parameters.
The invitation URL has a fixed `role_practice` campaign. The existing link-only button
and downloads keep the original clean links. Each locale has a dedicated social preview.

Each scenario has an optional two-choice exercise with fictional data. The
decision report uses the first pick for each attempted case in the current
language, even if the visitor tries the other option. It excludes free text.
No automated assessment is applied to written responses. Every course task
is an independent prompt for applying a lesson to the interview question.

The report offers a second fictional scenario per attempted question, with
first-choice misses listed first. Selecting a topic updates its exercise,
reasoning and DeepLearning.AI course. Selecting an option records the latest
review choice separately from the original decision. The report download
includes completed review choices and explanations. The optional
`reviewChoice` field in the private progress file requires a first attempt.
Files without the field still load. Challenge links, calendar entries and
the sample feedback link exclude both sets of answers.

After answering one scenario, open **View decision report** and choose
**Find jobs for this topic and see what to practice next**. The lookup
shares public batches with the single-question search. Every result needs
a source check in the last 168 hours.

With two or more attempted topics, the report first looks for separate
requirements mentioning different topics. Repeated lines count once. Jobs
with more distinct topics appear first, then those with more mandatory
matches. If none qualify, the report labels single-topic results separately.

In single-topic results a different requirement in the same posting can
suggest an untried question. Choosing to pin it keeps existing drafts and
takes the visitor to that question. An existing pin or imported reference
takes precedence. New suggestions do not count as attempts.

Each excerpt links to the original posting version and the
corresponding warm-up. A language fragment on the warm-up link keeps the
report language in a new tab without changing the browser preference.
Visitors can also save a job in this browser.

Topic matching runs locally. The catalog request contains no topic, pick,
score or answer. A keyword overlap is only a reason to inspect the posting.
It cannot establish qualifications or current availability.

**View sample feedback** opens a separate fictional written-answer review.
It does not send drafts or grades to a model, request access or spend credits.
The [English sample](https://rolefoundry.vercel.app/interviews/sample/),
[Traditional Chinese sample](https://rolefoundry.vercel.app/interviews/sample/zh-tw/)
and [Japanese sample](https://rolefoundry.vercel.app/interviews/sample/ja/)
have canonical URLs with language alternates. A shared Chinese or Japanese
exercise links to the corresponding translated sample, leaving the browser's
saved language preference unchanged. The sample can point interested visitors
to the invitation form when identity is enabled.

Visitors can opt into a private JSON progress download for one language.
It contains written responses, selections and any pinned posting identifiers
in plain text. Keep the file private. The browser previews a file of up to
700 KB and imports only untouched questions in the selected language after
confirmation. A saved reference reopens the original version and requirement
index on request. The importer never accepts employer URLs or job objects.
A separate 25-minute calendar download contains public practice and course
links for up to three first-choice misses, or the current case when there
are no misses. It does not create events on a calendar service.

When a visitor opens the job requirements panel, it requests up to 50
newest catalog entries. **Search the next 50 postings** adds one batch at
a time, up to six batches, using the public pagination cursor. The nine
exercises reuse these results in memory. Refresh replaces the sample.
A failed request retains the prior results. If versions change or a cursor
repeats, the visitor must refresh before combining more postings.
Exercise terms and custom keywords are matched against requirement text in
the browser. The lookup never sends keywords, answers, scores or pinned
choices. A separate explicit action checks supported employer listings.
Matching is independent of the visitor's qualifications. A job contributes
at most one excerpt, with mandatory requirements first. Within each priority,
one example per employer appears before repeat employers. Demo, expired,
withdrawn and uncertain-only postings are excluded. Only the current
question's answer download includes its pinned requirement and the link to
that version and index. Neither the share URL nor the decision report
includes the pin.

After pinning, **Save in this browser** separately saves the public job ID,
version, title and company in the browser list. The list opens in a new tab
to preserve the draft. No answers or keywords enter browser storage.
The save option disappears when a refreshed sample no longer contains that
job version. An employer check that cannot reach the listing does not undo
a prior delisting. Only a successful check for that source can restore it.

With identity enabled, the optional
tracker opens a draft with only the public title, company and reference URL.
A signed-in user must review and save the draft. No application is submitted.

`requiredSkill` takes a public dictionary ID and matches only mandatory
requirements on the published job version. Merged IDs resolve to the current
canonical skill. The filter applies before public counts and cursor pagination.
Use migration `20261206010000` before enabling job links from learning resources.
Migration `20261206020000` adds `preferredSkill` for jobs that list that ID as
preferred and have no mandatory requirement with that ID. The two filters are
mutually exclusive. From an empty required-skill search, the catalog can preview
matching preferred-skill roles under the same remaining filters and asks the
visitor to choose that search explicitly.

**Newest added to RoleFoundry** orders matching roles by their catalog publication timestamp,
with UUID as the tie-breaker. The dates on cards help distinguish catalog addition from source
validation and the original posting date. Apply `20261205120000_catalog_newest_order.sql` before
deploying the sort control. The deployed API reports when the database cannot honor the order.

**Source verified in the past 7 days** includes roles with a permitted non-demo source marked
current and a successful check within the trailing 168 hours. The filter applies across pages
and to the career-path counts. Apply `20261205130000_catalog_recent_validation.sql` before
deploying this filter. Source checks describe the last observation. Verify the original listing
before applying.

For a syndicated listing, an administrator can link the matching employer's Greenhouse,
Lever, or Ashby posting in **Employer posting checks**. Confirm the employer, role, and
location before saving the link. RoleFoundry shows the employer check separately from
the syndicated source and keeps the original application link. A missing employer posting
raises a warning without closing the job. If a subsequent scheduled check cannot reach
the board, the warning keeps the original observation date. The posting stays out of
recommendations until the board lists it again or an administrator corrects the link.
A linked source only qualifies for the recent
filter when both the source check and the employer's listed observation are recent.
A scheduled Ashby check can cover up to 100 due links on the same board in one request.
Each result refers to its own posting ID. On-demand checks still return one observation.
Ashby checks read the official public board with a 24 MiB response limit. A response
over that limit produces an unavailable result.
Apply `20261205200000_employer_posting_checks.sql` before deploying this feature.

In **Employer posting checks**, use **Find direct postings without scheduled checks**
to review the newest 50 results for an optional search term. Continue in batches
of 50 for up to 300 roles. An edited keyword applies on the next new search.
The list keeps its original query and revision when requesting more pages.
Filter for links without a source validation in the last seven days, then
use the individual employer check to inspect a listing on demand. This
read-only lookup does not enroll the source in scheduled checks or change
its recorded validation date. The list includes supported
direct links from current, non-demo sources on unexpired jobs. It skips links with
existing checks. Opening the list or selecting a row does not schedule a check.
Confirm the employer, role and location on the linked board before saving each row.
The form rechecks the job version, source link and existing association before saving.
A new association starts as pending. Only a separate successful source validation and
a recent listed observation can qualify the source for the seven-day filter.

### Check an employer before preparing an application

For an original Greenhouse, Lever or Ashby link, visitors can select **Check the employer’s listing**.
The public GET endpoint at `/api/v1/jobs/{id}/availability?version={versionId}&source={sourceId}`
loads the current published version and checks only its selected non-demo source. The server derives
the posting identifier from the stored link and uses the existing provider adapter. It never accepts
a visitor-supplied target URL. The result shows the observation time. A missing posting may have
moved, and a network failure leaves availability unknown. Visitors can still follow the original link.

In search results, **Check listings before applying** looks up the next three
eligible roles in display order, or fewer if there are fewer left. Expanding the
panel sends no request. The panel counts only the roles currently visible.
Choose a title to retry from its card. When a verification filter returns no
matches, eligible alternatives offer an individual lookup before removing
the filter. These observations leave the seven-day filter and stored records unchanged.

Within one tab, search results, browser-saved roles and role details share an
on-demand check for the same job, published version, source ID and exact URL.
Results remain in memory for up to ten minutes after receipt, or thirty seconds
for failed or unavailable checks. The timestamp remains the original observation
time. Retrying replaces the previous result. Reloading clears the tab history
of checks. Comparisons and practice downloads use their own observations.

The search cards and the comparison page offer the same on-demand check as
the role page. Each comparison card checks just its selected public source.
A completed observation appears in the general comparison download with its
timestamp and URL. Retrying clears that entry first. An invalid or failed
response cannot restore the old observation. Copied shortlist links and
downloads of marked requirements omit the observations.

When at least two comparison cards support a check, **Check employer listings**
requests the selected source on each supported card, up to three. The count
shows how many of the public roles support a lookup. The summary links to each
card and distinguishes a missing listing from a failed check. Retry any one
card to replace only its result. These lookups run on request and have no
effect on scheduled checks or the seven-day filter.

Each server instance shares concurrent lookups for the same provider posting, limits simultaneous
requests to three and retains up to 128 observations for ten minutes (30 seconds on failure).
The check leaves the job, source history, scheduled checks and seven-day search filters unchanged.

A job retains its company/title/version, requirements with mandatory/preferred priority, canonical skills, explicit conditions and source freshness. Missing location, workplace, level, salary, experience or authorization remain null/unknown. Salary stores positive bounds, currency and hour/month/year separately; undisclosed is null. This catalog does not imply market completeness, employer eligibility or hiring probability.

Catalog searches can require a posted salary bound or stated work authorization terms. These
options filter for disclosure and leave the employer's wording visible on each card. An
explicit restriction satisfies the disclosure filter. Both options are shareable and carry
over to Job Radar.

## From search results to an application

Keyword and location search are always available. **Filters and sorting** opens when a
search link carries advanced criteria. A card shows up to three tagged mandatory skills
and puts the searched skill first. A preferred-only match appears separately. Skill links
point to the first corresponding requirement on the exact published version.

On a public role, **Application tools** groups tracking, resume, evidence and interview
actions. Under **Requirements**, visitors can build a preparation checklist without
signing in. Sort each requirement into an example to explain, practice to do, a question
for the employer or a decision for later. The first mandatory item marked for practice
takes priority, followed by preferred items. The checklist opens the same work sample
or practice scenario as the requirement, falling back to a focused warm-up. These
links open in a separate tab. Download a plain text checklist to keep the selections
and links to individual requirements. Unsaved choices clear on reload.

**Save role and choices in this browser** adds the public role to the same twelve-role
browser list and stores one choice per requirement for that version. Anyone using the
browser profile can see the list. Typed questions stay on the page. The save makes no
network request and adds no choices to calendar or application tracker exports.
**Continue saved preparation** on the home page opens the list. **Resume checklist**
opens the role at its checklist. If the role changes, review it and explicitly
replace the saved version to start a fresh checklist. Clearing choices or replacing
the version preserves the saved role and its application progress.

**Find a DeepLearning.AI course for my practice list** checks one requirement
marked for practice, starting with mandatory requirements. Changing the practice
set closes the suggestions. Opening a saved checklist alone makes no course
request. The catalog receives a public topic or skill and, if needed, a page
cursor. The external link uses the fixed `role_checklist` referral campaign for
eligible DeepLearning.AI pages. It excludes the job, selections, questions and
browser list. The separate rehearsal link opens the matching public requirement.
Without a reviewed match the visitor can still practice the requirement.

For the priority exercise, choose a future local time to download a 25-minute
calendar event. Import the ICS file into your own calendar. The private event
includes a generic prompt and links to the exercise and published requirement.
It omits employer text, personal answers and other checklist choices. Choosing a
different priority exercise resets the time. The site schedules no notifications.

On public jobs and comparisons, **Check before applying** highlights mandatory
requirements that mention deadlines, enrollment, relocation or work permits,
attendance or travel, language skills, or an experience cap. The filters match
keywords and may miss other phrasing. Readers can follow the original requirement
link and verify dates and conditions with the employer. Multiple applicant groups
and cohorts stay separate. These highlights have no effect on ranking or matching.

## Search recovery

An empty catalog search can suggest a single filter to remove and show up to three public
examples. The original search stays in place until the visitor chooses the suggestion.
Salary and work authorization disclosure filters carry over. When the verification
window leaves a search empty, the visitor can preview published roles matching every
other filter. This preview omits expired roles, demo sources, uncertain sources and
postings missing from the employer board. It asks the visitor to check the original
listing and leaves the seven-day rule intact until they explicitly remove the filter.
If no single adjustment
produces an example, the catalog can show recently verified roles across the catalog and
labels the broader scope. The unavailable public role page can also offer this verified
list. Its status and robots metadata stay intact, and the suggestions use only current
public catalog data.

## Job source reports

A signed-in member can use **Report a problem with this source** on a real public role. The
report contains a structured reason and the source identifier. Members can submit one report
per source URL, up to ten per day. Repeated submissions for the same source URL are idempotent.

The **Job source reports** panel shows administrators the latest 30 source groups, aggregated
by reason, beside the source validation date and any employer observation. Marking a batch
reviewed covers the reports visible when it loaded. Later arrivals remain pending. A report
and a review leave the original job and its source status intact.

| Method/path | Contract |
| --- | --- |
| POST `/api/v1/jobs/{jobId}/reports` | Active member, same origin. `{sourceId, reason}` returns `received` or `already-reported`. |
| GET `/api/v1/admin/catalog/source-reports` | Administrator-only aggregate queue. |
| PATCH `/api/v1/admin/catalog/source-reports` | Administrator, same origin. `{sourceId, latestReportAt}` returns whether a pending batch was reviewed. |

Apply `20261205210000_job_source_reports.sql` before deploying these controls.

## Browser list for visitors

Visitors can select **Save role** on a public opening and choose **Save in this browser**. The second action writes only the public role ID, version ID, title and company to `rolefoundry:browser-roles:v1` in local storage. The list holds up to twelve distinct roles and is visible to other people using that browser profile. If storage is unavailable, the page reports the failure. Signing in never copies this list into an account.

**My saved roles** shows the browser list separately from account bookmarks. **Check for roles to compare** matches IDs locally against the newest 50 public roles without sending the list. Request additional batches of 50 up to 300 jobs from the same revision. A failed continuation keeps earlier results and individual lookups. Updated versions carry a notice. Missing rows can still be opened individually to check availability. Clearing the browser list leaves account bookmarks and the separate comparison selection intact.

**Track application** lets a visitor explicitly add a stage and optional local calendar dates for applying and following up to the saved role. These fields stay in the same browser list and are visible to everyone using that profile. Saving progress sends no request, submits no application and schedules no messages. Updating the saved role version preserves progress. A stale edit from another tab must be reopened before saving.

**Review oldest** opens the earliest outstanding follow-up, including today. A closed application has no follow-up. **Clear progress** keeps the public role. Removing a role also deletes its progress. The CSV download includes recorded stages and dates, so store it privately.

**Add follow-ups to my calendar** is available when this browser list has dates today or later.
Select days and a local time for all included dates. The file groups tasks by day, with one
15-minute event and a display alert 15 minutes before it. A day with a past alert time or
an ambiguous or skipped time must be deselected or assigned a different time before download.
This uses the same 2000–2100 time conversion range as deadline reminders.

The calendar file contains a private, generic reminder and a link to this browser's list.
It contains no company, title, stage or job ID. Import the file once in a calendar app.
Changes to your browser list cannot update imported entries. Opening the link in a different
browser profile does not transfer any saved roles.

**Review saved roles with my resume examples** opens the guest resume page
with the saved view selected. It reuses the first 20 public roles and offers
an explicit lookup for each missing ID. Only the saved publication version
can be paired. Refresh a changed version in the browser list first. Visitors
can pair examples with untagged requirements and download selected examples
for one job at a time. Editing the examples clears the pairings. The browser
list stores no resume examples or pairing choices.

**Go to the next unpaired requirement** focuses the first remaining mandatory
item before moving to preferred items. Only an explicit choice counts as a
pair. **Download practice list (TXT)** includes the remaining visible public
requirements, exact version links, and a practice activity for each. Links to
course searches use published skill tags. This file excludes all resume text.
Use **Download selected pairs (TXT)** separately for the examples you chose.

## Private bookmarks

| Method/path | Contract |
| --- | --- |
| GET `/api/v1/bookmarks` | Owner list; `limit` (1–50), opaque `cursor`; `{data, nextCursor, revision}` |
| PUT `/api/v1/bookmarks/{jobId}` | Idempotent save of a published job; optional empty JSON body |
| DELETE `/api/v1/bookmarks/{jobId}` | Idempotent removal; optional empty JSON body |

Mutations require the configured same origin. Lists and writes require an active verified session. The owner is never accepted from the client. A bookmark snapshots the title, company, source link and immutable job-version ID. Retired jobs remain readable in the owner's saved list with `available: false`; a different member cannot create a new bookmark for that retired job. Duplicate saves/removals do not increment the owner's bookmark revision. Bookmark pages are bound to that owner and revision. Bookmarks neither change profile evidence nor submit an application.

A saved bookmark shows the latest public employer observation for its saved source URL when
the source is still visible. The observation does not change the bookmark snapshot or its
revision. A missing employer posting or unavailable role offers a link to recently verified
openings.

## Administrator API

Use a verified administrator session and JSON. All routes below are under `/api/v1/admin/catalog`. Bodies are limited to 64 KiB; private identity/profile mutations retain their 8 KiB default. Unknown fields are rejected at the service boundary, and database entry points independently reauthorize the admin role.

| Method/path | Input/result |
| --- | --- |
| POST `/sources` | `{name, publisher, authorizationBasis, rightsSummary, allowedHosts, permittedFields, isDemo}` → source ID |
| POST `/sources/{id}/status` | `{status: "active" | "revoked"}` |
| POST `/jobs` | `{job, source: {sourceId, externalId, url}}` → `{id, revision}` draft |
| PATCH `/jobs/{id}` | `{expectedRevision, job}` → immutable new content version |
| POST `/jobs/{id}/sources` | `{sourceId, externalId, url}` → attach another authorized source |
| POST `/jobs/{id}/status` | `{expectedRevision, status}` → reviewed lifecycle transition |
| POST `/jobs/{id}/translations` | `{versionId, locale: "zh-TW", title, summary, responsibilities, reviewNote}` → reviewed translation of the current version |
| POST `/jobs/{id}/translations/remove` | `{versionId, locale, reason}` → remove that translation |
| POST `/observations/{jobSourceId}/record` | `{event: "confirmed_active" | "confirmed_closed" | "network_failure"}` |
| GET `/employer-checks/{jobSourceId}` | Current employer target and status, or null |
| PATCH `/employer-checks/{jobSourceId}` | `{jobId, url}` links a supported employer posting. `url: null` clears the association. |

The job draft schema is defined in `src/modules/jobs/model.ts`. It contains a stable `canonicalKey`, company/title, assessment track, specialization, nullable location/workplace/level/salary, summary, responsibilities, structured requirements/conditions and optional expiry. Canonical keys prevent duplicate openings. Source/external IDs cannot be attached to two different canonical jobs. Multiple permitted sources produce one job result while retaining their own provenance.

A source's `authorizationBasis` is private operational text; `rightsSummary` is explicitly public. Never put secrets or private agreement terms in that summary. `permittedFields` explicitly names allowed publication fields; publishing requires a valid active source covering every populated public field. Source URLs require HTTPS, no embedded credentials and an exact allowlisted hostname. Module 03 records links only and never fetches arbitrary URLs. Later network adapters need additional DNS/private-network/redirect defenses.

Lifecycle: draft → review → published; review can return to draft or reject; published can return to review or expire; expired must return to review; rejected can return to draft. Published content edits return the job to review and preserve its former content version. Concurrent stale edits return 409. A revoked final authorized source immediately hides the job and returns it to review. Re-enabling rights never silently republishes it.

A network failure preserves the last successful validation and marks an active source uncertain. It cannot reopen a source already confirmed closed. Closing one of several sources retains the job while another permitted source remains available; closing the final one expires it. Explicit expiry is checked at every public read. Admin actions and catalog revisions commit together with an audit reference; no job description or private permission document enters the audit row.

Public job cards and side-by-side comparison show the latest finite successful validation timestamp across non-demo sources, formatted with an explicit UTC date. Missing validation stays unknown; demonstration timestamps are excluded. A successful observation is historical evidence, not a guarantee that an opening remains available. Publication time is not substituted for validation time.

### Reviewed translations

Administrators add reviewed Traditional Chinese text in the **Job translations** section of `/admin/` (migration `20261114320000`). The rules:

- A translation belongs to one immutable job version (`job_version_translations`). Saving requires the current `versionId`, so a stale form returns 409. A later revision hides the translation until someone reviews the new version, which means readers never see text that describes an older listing.
- Only fields that the version itself publishes can be translated: the title, summary and responsibilities. Publication already requires every source to permit those fields, so a translation never exceeds the source's rights. Each published responsibility needs exactly one translated line.
- Every save needs a review note and records the reviewer, and every removal needs a reason. Both are stored as the `catalog_audit` reason (`job.translated`, `job.translation_removed`), with no job text. These writes do not bump the catalog revision, so a translation never marks match reports or learning plans stale (migration `20261114380000`).
- Public job responses carry `translations["zh-TW"]` (title, summary, responsibilities, reviewedAt) for the current version only. `localizedJobText` in `src/modules/jobs/model.ts` uses it for zh-TW viewers and sets `lang="zh-Hant"`. Job details note that the text is a reviewed translation. Everyone else, and any version without an aligned translation, sees the English source.

Lexical search also matches the reviewed translation of each job's current version (migration `20261114350000`), so Traditional Chinese readers can search by the reviewed title, summary or responsibilities. Requirement text, company names and bookmark snapshots stay in the source language.

## Architecture and verification

`JobCatalogService` is independent of Auth; private bookmark/admin services consume an authorization port. Repositories and browser clients are replaceable adapters. The public composition root uses an anonymous client; the private root uses a request-scoped verified session. The shared canonical skill schema lives in the skill module, not profile persistence. The specialization module has compatibility exports for the original local demo.

Run:

```bash
npm run typecheck
npm test
npm run architecture:check
npm run identity:test
npm run test:e2e
npm run build
NEXT_PUBLIC_BASE_PATH=/rolefoundry npm run build:pages
```

The integration suite covers anonymous/SSR reads, no-service-key operation, bilingual combined filters, deduplication, permission withdrawal, network failure versus closure, immutable/conflicting edits, stable cursors, private concurrent bookmarks, retired snapshots and actual mobile browsing/saving. Dictionary aliases and historical canonical projections are integrated in module 04; personalized ranking, real ingestion and application-history integration are tracked in modules 06/09/10; lexical search is the working fallback while embeddings are unavailable.

### Comparing nearby openings

**Compare similar openings** on a public posting runs only when expanded.
It checks the newest 12 results in the same specialization and up to two
mandatory skill searches of the same size. It keeps up to three alternatives
and groups shared mandatory skills ahead of specialization-only results.
Within each group it prioritizes recent source checks, skill overlap, the
same specialization and exact location. Each displayed skill opens the
corresponding requirement. Two-role comparisons and shared practice open in
a separate tab without changing the saved comparison selection. The panel
excludes duplicate URLs, fictional, expired, disputed and uncertain-only
listings. It shows when a source lacks a recent check.

### Skills in the current result set

Expand **Skill breakdown** to see the five most frequent required skills
among the public results currently loaded with usable sources. Each job
counts once per mandatory skill, including when separate requirements mention
it. The denominator includes eligible roles without tags. Results describe
this selection only. They exclude demo, expired and employer-disputed roles.
The chart makes no additional requests. A single example links to its exact
warm-up. For repeated skills the shared study link compares up to three
examples and prioritizes the selected skill if at least two still require it.
The course link carries the current posted-location filter when applicable.

The project picker uses the text of mandatory requirements, including
requirements without skill tags. Switching between projects for one
requirement preserves its role, published version and original position.
**Find roles I can discuss** lets a visitor select skills they can illustrate
with examples. It shows up to three matches. A missing employer listing
observed during this search removes that version from these suggestions.
Expand untagged mandatory requirements to see their original wording.
Skipping a suggestion fills its place from the other matches when possible.
This leaves the catalog results unchanged. Restore skipped suggestions
in the same panel. Closing the selection clears the choices and skipped
versions. The homepage opens the picker
with a blank selection through the public `#my-examples` fragment.

### Revisiting individual requirements

On the comparison page, each group previews five requirements. Expand the
remaining items to see later details such as application deadlines. The full
comparison download includes all published requirements and links to their
positions in the original posting. **Mark requirements to revisit** lets
a visitor download a separate file with just the selected excerpts, posting
links and warm-up links. The comparison URL and general comparison notes
omit selection state. Closing the selection or reloading clears the marks.
