# Shareable public job search

Connected `/jobs/` URLs retain the public keyword, track, specialization, workplace,
location and level filters. A bookmarked or shared link queries the current public catalog,
initializes its controls consistently and renders matching roles before JavaScript runs.
It is not a frozen snapshot of a particular publication revision.

The parser reuses catalog validation and normalization, rejects duplicate or invalid
supported parameters, and ignores unsupported parameters. Invalid links recover explicitly
with an unfiltered public catalog. URL generation includes only the six public fields;
private saved-role state, owner IDs, matching results, page cursors and limits are excluded.
Native GET form fields use the same recipe. Public sources and role detail links remain
usable without JavaScript. The connected public search alone does not wait for browser-only
demo workspace initialization; other editing pages retain their existing initialization
barrier. Private actions continue to require server-side authorization.

Client-side searches update browser history while retaining the local role-comparison
selection across filters. Back/forward restores controls and results, reload reads fresh
results, language selection keeps the recipe, and reset returns to the unfiltered URL.
A full reload intentionally does not preserve the ephemeral comparison selection.

Filtered and invalid search pages are noindex with a canonical unfiltered catalog URL;
individual public role pages retain their own indexing rules. The static demo still builds
without reading dynamic search parameters and uses its existing fictional local catalog.

## Browse by company

Select **Browse by company** from a connected search to keep its applied public filters on
`/jobs/companies/`. The directory shows one newest matching job per employer. Expand a card to see
the other openings. Search within the results by company, title or location and switch between
newest and alphabetical order. Local refinements stay on the page. The link back restores the
original public search.

The server checks up to six pages of 50 jobs in newest order and never combines catalog revisions.
A later failure, repeated cursor, revision change or further page beyond this limit produces a partial
results notice. The directory omits demos, expired and future jobs, openings without an active source
and listings flagged as removed by an employer. Employer grouping normalizes Unicode width, whitespace
and case. It does not infer corporate ownership. Source validation follows the catalog's 168-hour rule.

For older sources without a successful check in the last seven days, the directory offers
**Check the employer’s listing** on supported canonical employer links. Opening the directory
makes no employer request. A negative check leaves the original card available but removes
that version from the skill chart and practice suggestions while this page remains open.
An unavailable retry does not reverse that decision. A listed result restores the role.
These checks reuse the current tab's catalog observations and do not change the stored posting.

### Compare required skills across employers

Expand **Which skills do these companies require?** to see the mandatory skill tags on the
current results. The bar shows the share of visible companies requiring a skill. Each employer
and each role counts at most once per skill. The chart ranks by employer count, then opening
count. Changing filters updates the chart. A missing tag does not establish that a company
does not use a skill.

Choose a skill to look up reviewed DeepLearning.AI courses. The request uses only the skill
ID and any catalog cursor. Choose a company to see its newest matching job. The preview
ranks up to 20 reviewed courses by the number of required skill tags they share with that
job. Ties favor a matching lesson, then catalog order. When several courses match, use
**Choose a course** to change the lesson, exercise and completion criteria. Changing
companies or courses uses the results already loaded in this tab.

The official course link includes fixed referral parameters. **Practice this requirement**
opens the exact public job version, requirement and, when available, selected course
version. **What to build after studying** shows the exercise time and how to check the work.

For a standard skill, **Copy skill guide link** creates a public URL like
[this Python guide](https://rolefoundry.vercel.app/jobs/companies/?requiredSkill=python&utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=company_skills#company-skills).
It includes the selected skill and fixed referral labels. It excludes your search terms, chosen
employer, follows and other filters. If automatic copying fails, select the URL manually.

The recipient sees the current public results for that skill. Where a matching opening exists,
the skill panel opens with a practice example. Social preview images use fixed skill labels only.
The directory links to skill guides where at least two different employers require the
same reviewed skill. The clean URL, such as `/jobs/companies/?requiredSkill=python`,
has its own canonical link. The sitemap includes those guides from the same catalog scan
as the role URLs. Extra query parameters, repeated skills and guides without two employers
are excluded from indexing. Search engines decide which pages to include.

Each guide offers a RoleFoundry practice question and a course link. Choose a second skill
to find jobs requiring both. The counts cover distinct openings after local filters.
Two separate jobs at one employer cannot satisfy a pair. Preferred skills do not count.
The second filter stays on this device and is excluded from shared links.

### From a course to a job requirement

Choose **Related jobs and portfolio exercise** on a public course card or in a company skill
guide. For example, the [Agentic AI guide](https://rolefoundry.vercel.app/courses/jobs/agentic-ai/)
matches skills taught in the course against mandatory job requirements. Counts cover public
openings in the current directory. The guide starts with up to four examples from different
employers, prioritizing skill overlap and recent source checks. **Show more jobs** reveals
the other openings, including additional roles at the same company.
The match says nothing about employer endorsement or the other qualifications you may need.

Use **Filter and follow jobs** to narrow the list by city or country, workplace, pay
disclosure and a skill taught in the course. Selecting a skill focuses the practice links on
that requirement. Remote postings may still have location restrictions. Choose one skill to
preview that search in the job radar or follow it via RSS. The search, radar and RSS links
contain the selected filters, including the location. The public guide link excludes them.

Open the job title to read the requirement or practice against that specific job and course
version in a new tab. The exercise time covers the independent project only. Use **Download
notes** before reloading or leaving the guide. The draft lives in the current tab and the
download contains your answers in plain text. **Copy public guide link** shares the course,
language and fixed referral labels. The recipient sees current openings and a blank exercise.

### Follow companies in this browser

Use **Follow on this device** to track up to 30 employers. The directory keeps just the public
company name and a server timestamp in `rolefoundry:followed-companies:v1`. The list is visible
to anyone using this browser profile. It works across tabs without an account or emails.
**Manage followed companies** lets you remove an employer even if it no longer has visible openings.

On a return visit, **Followed companies only** narrows the results. New means published on RoleFoundry
after you followed the company or explicitly marked its jobs reviewed. The total covers the current
filters. Only an unfiltered, complete directory offers the action to mark a company's roles reviewed.
A filtered search, a partial page, or simply reloading cannot mark hidden roles read.

## Subscribe to a public search

On the connected jobs page, apply filters and expand **Follow new jobs via RSS**. Check the address before sharing it with a feed reader. It contains the applied public filters, including any keywords. **Copy RSS link** copies the address without contacting a reader. The feed is also available via the page's RSS alternate link.

The [latest jobs feed](https://rolefoundry.vercel.app/jobs/feed.xml?sort=newest) reads the newest 20 matching listings per refresh. It leaves out demo, expired, uncertain-only and known delisted jobs. Items use stable role URLs as identifiers and link back to the public role page. Their dates indicate publication on RoleFoundry. Readers may retain older entries, so verify availability before applying.

The route accepts public search fields only and always uses newest order. Invalid, duplicate, private and pagination parameters return HTTP 400. Conditional requests can reuse a matching ETag. A temporary catalog outage returns HTTP 503 so a reader can retry without treating a failure as an empty list.

## Validation

- Unit cases cover normalization, bounds, duplicate/unknown parameters and exclusion of
  cursors/private state from generated links.
- Real-stack browser cases cover native no-JavaScript GET search and invalid-link recovery,
  retained initialization protection on an editing page, SSR canonical/noindex metadata,
  history/reload/reset, cross-filter comparison selection, trilingual mobile and zero writes.
- Normal and static builds validate the live and demo branches separately.
- Production checks use genuine published roles and read-only navigation only.

## Japanese career keywords

All ten existing career categories include common Japanese aliases, alongside their retained
English and Traditional Chinese aliases. Examples include Japanese equivalents of AI
engineer, machine learning, data analysis and model operations. These are category search
terms, not translations of employer
requirements, reviewed Japanese job copy, proof of applicant skills or eligibility judgments.
The existing lexical AND search still combines every keyword with the selected filters.
Both the connected catalog and fictional demo recognize compatible full-width input through
NFKC normalization; source facts remain unchanged.

The migration appends unique aliases without replacing existing entries, takes the catalog
writer lock and advances its revision so previous pagination snapshots expire. Real-stack
coverage compares all category seeds, searches each Japanese category with combined filters,
checks unrelated-keyword exclusions and verifies original titles, requirements, conditions
and translation state. Production verification uses actual public openings separately.

## Published conditions in keyword search

Keyword search includes the explicitly published work-authorization and education text.
Visitors can find a phrase such as visa sponsorship when it appears only in those public
conditions. Unknown values add no synthetic search text. Existing source permissions,
visibility, lexical AND matching, filters and deterministic pagination still apply; the
migration takes the catalog writer lock and advances its revision.

This remains literal discovery: a negative statement containing the same keywords can also
match. The original condition text is preserved for review; search does not classify a
statement as sponsorship approval or decide an applicant's eligibility. Real-stack tests
cover positive and negative statements, unknowns, unpublished/expired jobs, revoked field
permissions and combined terms/filters. Production checks use the current independent Appier
editorial records and verify the source statements separately.

## City job guides

Open `/jobs/cities/taipei/` or `/jobs/cities/tokyo/`. Append `zh-tw/` or `ja/`
for Traditional Chinese or Japanese. The home page links to both guides. The
catalog also links to a guide when its city filter is active. Each guide uses the
same location aliases and seven-day employer confirmation as job search. A job
that explicitly lists both cities can appear in both guides. The sitemap
includes a city only when at least two distinct employers qualify. Empty or
partial pages stay out of the search index and offer a wider catalog search.

Choose a required skill to narrow the list, jump to the corresponding versioned
requirement, or practice it in a warm-up. Search, Radar and RSS retain that
skill and the city and confirmation filters. The city-wide catalog link clears
the skill and confirmation filters. Course suggestions use reviewed live
DeepLearning.AI courses for the chosen skill and prioritize overlap with a
matching role and the availability of a specific lesson.

The share button reconstructs the public city and language URL with a fixed
`city_jobs` campaign. It omits the selected skill, private notes and incoming
query parameters. The official course link sends only the standard RoleFoundry
referral fields. Social cards contain fixed city artwork and labels.
