# Attributed Remote OK source

The [official FAQ](https://remoteok.com/faq) describes public feeds for job
aggregators. The [live API notice](https://remoteok.com/api) requires named source
credit and a follow link to the original Remote OK URL, and excludes logo use
without separate permission. The 2026-12-03 review is recorded in
[`data/feeds/remoteok.json`](../data/feeds/remoteok.json), including the normalized
notice SHA-256 and exact deployment definition. This supplies a reviewed source
option without inventing authorization for the three employer ATS boards.

The adapter pins the reviewed notice hash and refuses a changed or missing
notice. A change requires a new policy review and code release. It uses the
canonical Remote OK listing URL rather than an employer apply URL, ignores logos,
and removes the provider's appended anti-spam tracking footer. The existing job
detail renders the publisher/source name and `rel="noopener noreferrer"` source
link, with no `nofollow`. Applicants use the original posting for current details
and application instructions. No application submission is automated.

The feed is a recent window, not a complete employer inventory. `complete` is
always false: missing postings can never trigger automatic closure. The source
also disables `allowClosure` and `closeMissing`. Salary numbers without explicit
currency/period are withheld. Source availability and review warnings remain
authoritative; a disappeared window entry needs a separate closure review.

## Deployment order and owner gate

1. Deploy the compatible adapter to web and the default-branch worker first.
2. Add `manifest.feed` to both web and worker approved-feed registries without
   changing the original definitions. The resulting revision is recorded in the
   manifest. Registering a new adapter ID before deploying its parser would make
   an older runtime reject the complete registry.
3. Apply the reviewed operator source preparation in
   [`releases/2026-12-03-remoteok-source.sql`](releases/2026-12-03-remoteok-source.sql).
   Exact replay is safe. The source and settings exist with retrieval, uploads,
   automatic publication and closure disabled; owner is null. It creates no
   account, task, report, review decision or published job.
4. Complete genuine owner email sign-in and trusted administrator bootstrap.
   Through the administrator feed configuration, bind that administrator and
   explicitly enable hourly retrieval with the exact approved definition.
5. Observe a stored feed run, sealed batch, normalization/review and an actual
   reviewed publication. Retain named attribution and the original URL. Only
   consider automatic publication after reviewing real runs; keep closure off.

Source preparation can precede deployment because it is disabled. Enabling or
installing the new definition must follow the compatible-code step. The deployed
three-board registry remains unchanged until then.

## Verified scope

The real `SafeFeedReader` DNS/TLS/size/type path fetched 100 postings on review.
Using the actual public skill dictionary, the shared classifier produced six
AI-related import candidates with zero closures. This is a read probe, not a
stored production feed run or publication. The probe remains separate from the
first owned run so an unverified identity is never represented as a reviewer.
Unit cases cover notice changes, canonical URL/attribution facts, unknown salary
units, logo exclusion, tracking-footer removal and recent-window closure safety.

## Text encoding

Some valid UTF-8 feed responses contain individual fields with misread
UTF-8 sequences. The adapter repairs complete recognizable sequences in
display text before collapsing whitespace. The notice, external IDs and
source links are checked as supplied. Public job and directory reads
also handle previously published Remote OK records without rewriting
stored versions or reviewed translations. Mixed-source records retain
their original text. Run `npx vitest run tests/unit/remoteok.test.ts`
to check the parser and both public views.
