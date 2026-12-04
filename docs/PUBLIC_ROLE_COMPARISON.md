# Public role comparison

Visitors can select two or three published roles in the connected catalog and open a comparison without an account. The selection lives in the current component only. The resulting link contains public job IDs, with no profile, saved bookmark, resume, personal application, ranking or private matching result.

The request accepts only two or three distinct UUIDs in a bounded single `jobs` parameter. The server reads the anonymous catalog in parallel and transfers a compact public DTO. Draft, expired or unavailable roles do not expose their old title or source facts; a failed lookup has its own recovery panel and does not remove other results. Every load reads current visibility. Missing details stay unknown.

The comparison preserves each source's currency and pay interval without conversion or sorting. Cities, remote eligibility, work authorization and seniority are not inferred. Mandatory and preferred requirements remain separate. Up to five items of each priority are shown with counts and a link to the complete role. Original sources remain one click away. This is a factual comparison, not an employment or eligibility prediction.

The page is excluded from the static demo and marked noindex to avoid indexing arbitrary combinations. Source facts are server rendered, including when JavaScript is disabled. English, Traditional Chinese and Japanese interface copy shares the established language controls; employer text retains its original wording.

## Validation

- Unit tests reject duplicates, malformed, repeated, missing, excessive and unbounded IDs.
- Local catalog integration verifies selection limits, original salary currencies/periods, unknowns, draft/expiry recovery, mobile language changes, accessibility, native HTML and absence of comparison API writes/private reads.
- Production verification uses genuine public records and read-only anonymous navigation; no test jobs are inserted into production.
