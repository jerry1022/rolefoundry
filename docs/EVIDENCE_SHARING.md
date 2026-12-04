# Explicit, expiring evidence sharing

The `/share/` workspace starts private. An owner selects a saved preparation
packet, up to ten non-contact confirmed resume facts and up to three project
references. A public display name is optional. An exact preview precedes an
explicit seven-day publication confirmation. The target role and company,
selected facts with their self-reported states and selected project URLs are
visible; private JD text, letters, project notes, source documents and account
identifiers are not included. No skill or work-history certification is made.

Links use a random 256-bit bearer token in the `/proof/#...` URL fragment.
The browser sends it in the anonymous read request body, not a URL query.
Only its SHA-256 hash is stored; neither token nor hash enters account exports.
The complete URL is shown once. Owners can review and replace a lost link,
revoke it or delete its record. An idempotent repeated creation never returns
a newly generated token that would fail to match the existing record.

Migration `20261204040000_evidence_sharing.sql` binds selections to actual
owned sources and pins selected project revisions. Source project changes,
deletion of evidence, source resume deletion and owner deactivation invalidate
links. Changed project sources require a new preview/publication rather than
silently renewing an outdated snapshot. Account deletion cascades all records.
Existing copies made by a reader cannot be erased by revocation.

Public reads use an anonymous database client regardless of viewer cookies.
Malformed, expired, revoked and deleted links all return the same unavailable
response. Responses disable caching, indexing and referrers; external evidence
links use `noopener noreferrer`. Aggregate API telemetry records only the
fixed route family, status, method and duration, never tokens or request bodies.
Public pages declare no indexing and support static export routing.

Validation covers consent, source ownership, contact exclusion, minimal public
fields, identical anonymous/other-owner reads, idempotency, token-free exports,
expiry, rotation, revocation, stale source versions, deactivation, deletion and
mobile preview/publication/anonymous-view/revoke journeys with authored data.
