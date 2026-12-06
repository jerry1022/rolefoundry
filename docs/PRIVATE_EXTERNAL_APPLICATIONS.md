# Private external application targets

Invited owners can track a role found outside the public catalog by entering a title,
company and optional HTTPS reference. Creation means Saved/preparation only. Stages remain
explicit user reports; following the provided link never changes progress. The role is not
published, indexed, crawled, independently verified or sent to an AI provider.

## Contract and ownership

POST `/api/v1/applications/external/` accepts exactly `{title, company, externalUrl}` plus
the existing idempotency header. Titles/companies are trimmed and bounded to 200 UTF-16
units. The optional reference is null or a bounded HTTPS URL with a DNS/IPv4-style host,
without credentials, raw whitespace or backslashes, and with a valid nonzero port. HTTP
normalizes URL spelling; direct RPC validates its canonical form. A reference can be omitted.
No link is fetched by the server.

The existing verified-owner lock, same-origin checks, 500-record limit, 2000-request limit,
request replay protection, event history, notes, resume references, follow-ups and deletion
contracts apply. A deleted request cannot recreate its target. A separate owner's identical
input or idempotency key remains independent.

`targetKind` distinguishes catalog and external records. External records expose null
public `jobId` and `jobVersionId`, an optional `externalUrl`, no catalog sources and false
catalog availability. The UI describes availability as unchecked instead of treating that
value as a closed listing. Catalog records retain their IDs and null external URL; the
reader defaults old responses to the catalog kind. Target snapshots remain immutable,
while notes, resume references, reported stages and follow-ups use existing edits.

No public job, company or catalog source is created. The internal private target key groups
explicit cycles; a new external cycle copies only the private target snapshot and begins
with empty notes, submission reference, resume and follow-ups. No claim about reopening or
availability is made. The existing owner cascade removes snapshots, events, reminders and
request receipts.

## Consumers

The empty catalog and Radar results can open the private external-role form directly.
Visitors who sign in can return to the open form. The link carries a form selection only.

The command center skips external records when checking public catalog version changes.
The agenda keeps their owner-created reminders and skips inferred catalog-source alerts.
Outcome reporting uses the existing manually reported event history. Catalog-change email
queries join actual catalog IDs and skip external records; existing opted-in personal
follow-up reminders continue to use owner-created tasks. Public search, role pages and
sitemaps read no external targets.

The new entry form is mounted only after owner admission and keyed by the server-derived
owner. Failed requests retain its fields and request key; successful creation clears the
form. Losing or changing the owner removes private editor state. UI labels are available in
English, Traditional Chinese and Japanese.

## Validation

Unit contracts cover input bounds, malformed links, forged fields, authorization ordering,
origin/ID invariants and reminder behavior without false catalog alerts. Real-stack cases
cover idempotency, owner isolation, unpublished targets, direct-RPC validation, lifecycle,
explicit clean cycles, request tombstones, browser reload, trilingual mobile accessibility,
owner loss and deletion cascades. Existing tracker cases remain regression gates.

Production deployment requires all exact-head CI gates and the reviewed migration. Tests
must not create artificial personal applications in production: verify admission/validation
and the owner form read-only there, with actual persistence exercised on owned local users.
