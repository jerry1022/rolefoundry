# Public role pages and discovery

Published catalog roles have independent, anonymous URLs at `/roles/<job-id>/`. Unlike a
modal-only result, the server-rendered page exposes the role description, responsibilities,
mandatory/preferred requirements, salary disclosure, conditions and source attribution in
HTML. It offers the original listing first, saves a bookmark only after genuine sign-in, and
links into existing evidence and resume tools. Anonymous visitors can inspect and share a
role before deciding whether to create an account.

When an anonymous save needs sign-in, the account link retains a validated public role UUID
in `returnRole`. A sign-in started from the tracker for a specific role uses
`returnTrackingRole`. The account page explains the next step before sign-in and offers an
explicit return link after verification. The owner chooses when to save or start tracking.
Duplicate, conflicting and malformed identifiers are ignored. Return links use fixed internal
destinations and are hidden when the catalog is disabled. URL changes update the link without
retaining an old role.

**Mock interview for this role** opens private interview setup. Choose the published requirements
to bring into the editable role-context field. Opening the role and selecting requirements
creates no interview. **Start practice** creates the session, and AI feedback uses the existing
approval flow. Before the session is created, changing the setup requires confirmation when
leaving the page. Cancelling preserves the settings and role context.

The page uses the ordinary anonymous catalog producer, never a privileged database client or
owner profile. Draft, removed, missing and expired roles return 404/noindex. The unavailable
view offers a recovery link in the actual browser. Next's non-streaming error response can
use its RSC fallback shell; raw 404 HTML is checked for noindex and absence of private role
text, while the recovery message is separately verified in a real browser.

Canonical, Open Graph and Twitter metadata use the exact published title/company and a
bounded source summary. Share URLs contain only the role ID under the deployment-controlled
HTTPS `ROLEFOUNDRY_PUBLIC_ORIGIN` (default `https://rolefoundry.vercel.app`). Request Host
headers, owner IDs, evidence and query strings never become share URLs. Clipboard denial
reveals a selectable field rather than silently failing. Demo listings are explicitly labeled
and noindexed; previews also receive noindex role metadata.

The publication date is labeled "Added to RoleFoundry" to distinguish catalog publication
from the original employer's posting date. Source freshness and the actual validation date
remain visible. A Remote tag never establishes work eligibility. No Google JobPosting
eligibility, hiring probability or automatic application is claimed.

`/sitemap.xml` includes the public entry points and up to 500 current, non-demo roles.
It uses the directory snapshot when complete and scans revision-consistent catalog pages
if the snapshot is truncated or unavailable. Role indexing, company guides and RSS exclude
future publication dates, demo sources, roles lacking a current public source and roles
with a recorded employer delisting. An interactive check in one visitor's browser does
not edit that catalog. The same scan includes [skill guides](SHAREABLE_JOB_SEARCH.md)
for comparisons across distinct employers. Duplicate IDs are removed; revision changes and
cursor loops fail the scan. This is bounded discovery, not a census of the job market.
`/robots.txt` advertises that sitemap and excludes private workspaces/API paths from crawling;
normal identity authorization remains the privacy boundary.

Live role pages/layouts and metadata use `.ts` files with React composition, which is supported
by the installed Next pageExtensions contract. The existing static demo exports only `.tsx`,
so no database-backed role pages, sitemap or robots metadata are baked into that artifact.

Validation covers anonymous server HTML and escaped source markup, canonical metadata,
unpublished/expired/missing roles, demo exclusion, sitemap pagination and origin restrictions,
real-browser unavailable states, clipboard fallback, mobile layout and all UI languages.

## Remote work by location

The remote guide lives at `/jobs/remote/`, `/jobs/remote/zh-tw/` and
`/jobs/remote/ja/`. Open it from the home location links or a remote
catalog search. The guide reads up to 300 remote jobs from one revision
of the newest-first public search. It includes only discoverable openings
with a source check in the past seven days. A partial result is labelled.
The guide requests indexing only for a complete result from at least two
employers outside preview deployments.

Enter a city or region to match the employer's location field. The filter
uses the existing location aliases. A separate group can include jobs whose
entire location is a label such as “Anywhere” or “Worldwide”. For example,
“Anywhere in Canada” remains a Canadian location. The labels cannot establish
eligibility, residence rules, work authorization or working hours. Each job
links to its public detail page for original sources. Where available the
guide shows the published work authorization field, a short original excerpt
about working hours or location, and pay in the original currency and period.
Excerpts are keyword matches and may miss conditions elsewhere in the posting.

Location input stays in the current tab. The full search and RSS links include
remote work, the validation window, newest-first ordering and the optional
pay disclosure filter. They cover all locations. Visitors can copy a question
about their location and working hours. The site sends no message to employers.

### Comparing posted pay privately

Open **Compare posted pay** on the remote guide or follow its shortcut
from a salary-disclosed catalog search. The comparison covers the visible
remote jobs. Choose one currency and pay period. The chart orders ranges by
the published lower bound, with upper-only figures last. A dot represents
one known amount and the optional vertical marker shows the target.
No conversion between currencies or periods takes place.

The optional minimum stays in React state for this visit. A published lower
bound equal to or above the target meets it. A published maximum below the
target rules out the range. A target above the lower bound and no higher
than the maximum lies within the range. When the known bound is insufficient,
the guide asks the visitor to verify the missing value. Hiding lower ranges
keeps uncertain ones visible. Changing units clears the target. This
comparison does not change the job list, subscription URL or RSS contents.
A listed range may depend on location or level and does not guarantee an offer.
