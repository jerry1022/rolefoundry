# Jobicy public remote-job source

The [official API and fair-use documentation](https://jobicy.com/jobs-rss-feed)
allows normal job-board/discovery interfaces without individual permission.
Keep Jobicy source credit and the returned Jobicy listing URL. The public API
requires no key; this integration uses no commercial ATS URL, logo or paid access.
The reviewed configuration and normalized attribution-notice hash are recorded in
[data/feeds/jobicy.json](../data/feeds/jobicy.json).

The adapter validates each canonical HTTPS Jobicy URL against its posting ID,
blocks a changed/missing notice, decodes title/company entities, retains the
provider's location restriction verbatim and accepts salary only with an explicit
currency and supported period. Unknown geography is never called worldwide.
The existing description parser and shared role classifier still decide which
postings are AI-related; a provider tag alone is not evidence.

Every response is incomplete for closure purposes: even following every page of
a seven-day feed cannot establish that an absent posting closed. Missing-posting
closure and automatic publication stay off. A retrieval pass follows at most five cursor pages (500 listings), sharing one
deadline and aggregate byte budget. Each page uses the same approved URL, filters,
DNS/TLS and notice checks. Cursor loops or a later-page failure reject the pass.
Even all five pages are not represented as a complete inventory. A separate authoritative status check or
reviewed closure is required to retire a stored listing.

Configuration uses six-hour synchronization by default. Normal feed configuration
and its browser control enforce a minimum 60-minute scheduled interval. Jobicy's
shared rate limit and any HTTP Retry-After remain authoritative. Source/owner
checks and the normal bounded TLS/DNS reader remain in use.

Deploy the compatible adapter to both web and default-branch worker before
installing the new definition. Then a verified administrator creates the reviewed
source, binds the exact approved definition, executes a stored run and reviews
individual rows for publication. Preserve source credit on public details.
Native worker scheduling is a separate unresolved deployment gate; manual
retrieval must never be described as an automatic schedule.

The first-page probe fetched 100 listings and emitted six AI candidates. The
bounded five-page real reader then fetched 500 listings and emitted 33 AI-related
candidates, with geography including worldwide, Hong Kong, Australia and Singapore. This is read evidence,
not production publication or a guarantee of Taiwan work eligibility. Publication
and deployment receipts belong in the outcomes delivery plan after verification.
