# Personal job radar

`/radar/` is an anonymous entry point into real published roles. Account owners can keep one
private set of explicit search preferences, bookmark a role, and continue into the existing
evidence comparison. Saving a filter never applies to a job or enables email.

Keep up to eight named searches for different job targets. The picker shows each search’s
match count from the last completed scan, using the same filters as the shortlist. Save the current draft with a
name, or choose an existing search and update it. Opening a named search previews its
filters without replacing the saved active radar preferences or recording an active review. Each search is private and
included in the owner's account archive. Deploy the schema in
`20261205140000_named_radar_searches.sql` to enable named searches.

From the job catalog, use the radar preview link to bring across the applied keyword, career
track, workplace, location, level and recent source validation. Review the incoming fields before using them. The
preview combines these fields with your existing salary, experience and unknown-field
preferences. Save the preferences explicitly to use the setup again later. Leaving via app
links or reloading with unsaved preferences prompts for confirmation. If a save is already in
progress, further edits stay in the draft after the saved version is confirmed.

The radar scans up to ten catalog pages of 50 roles. It rejects changing catalog revisions and
repeated cursors, excludes demonstration and expired listings, and explicitly discloses a
truncated scan. Results prefer fewer unknown filter fields, then newer publication dates;
there is no hiring probability or inferred qualification score.

Filters cover title/requirement keywords, career track, workplaces, levels, a literal location
phrase, self-reported relevant experience, and advertised salary. A Remote workplace does not
mean worldwide eligibility. Only an explicit Anywhere/Worldwide/Global location is treated as
matching any location phrase. Phrase boundaries prevent US matching Australia or Russia.
Language and work authorization remain source requirements for the applicant to verify.

Select **Source verified in the past 7 days** to require at least one permitted real source
marked current with a successful check in the trailing 168 hours. A source linked to an
employer posting also needs a listed observation from the employer within that window.
The catalog, Radar, and email preflight enforce the same freshness requirement. The setting carries over
from the catalog and can be saved with active or named preferences. Apply
`20261205160000_radar_recent_source_filter.sql` before saving it in a hosted environment.

Salary comparisons require the same currency and period. A lower bound meeting the threshold
is a match; an upper bound below it is a conflict. Overlapping ranges, absent lower bounds,
different currencies and different periods remain unknown. No currency or period conversion
is performed. Users can include or exclude unknown filter fields.

**Salary disclosed** requires at least one posted bound, independent of the minimum-salary filter.
**Work authorization details stated** requires nonblank employer terms, including explicit
restrictions. Both options carry over from the catalog and apply to named-search alerts.
Apply `20261205190000_job_disclosure_filters.sql` for the public and private filters.

`GET/PATCH /api/v1/outcomes/radar/` uses genuine owner identity, same-origin protection,
strict bounded input and private no-store responses. RPCs derive ownership from identity,
serialize changes with the existing private application lock, and reject stale revisions.
Direct table access is revoked with RLS enabled. Clear removes the preferences and review
timestamp while retaining a concurrency revision. Account archives include only the owner's
active preferences; updates/clears invalidate existing exports, and account deletion cascades.

Review time is explicitly recorded by the owner and highlights matching roles published since
that time. It is not proof the publisher checked an opening, nor does it mark an application.
Source freshness remains visible in the existing role cards and detailed source view.

Verification: unit tests cover geography boundaries, salary uncertainty, eligibility filters,
ordering, expired/demo exclusion, pagination limits, revision changes and cursor loops. Local
real-stack tests cover owner isolation, direct RPC validation, origin checks, private exports,
clear/stale write behavior, mobile save/reload, session loss and the anonymous auth/draft race.
