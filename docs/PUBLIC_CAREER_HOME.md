# Public first-use home

The connected deployment's `/` entry now shows public job-search value instead of mounting
the private Career command center for every visitor. `/workspace/` remains the authenticated
workspace. Existing users have an explicit link back to it; anonymous visitors can browse a
real role or try JD preparation before deciding whether to sign in and save their work.

The public search form accepts a role, employer or skill and a location. Both
fields are optional. Submitting opens the standard jobs page with only the
public search terms in the URL, including when scripts are off. Separate links
lead to local resume matching, pasting a job description, browsing by skill,
and interview warm-up. The connected catalog enables these public search
controls immediately. Private workspace controls retain their readiness checks.

The three search shortcuts use a rolling seven-day validation window. Each
links to the same newest-first catalog search used to define its count. The
employer search requires a positive observation on the validated source.
Remote and salary searches use a recent source check together with the
published workplace or pay disclosure. One role can be in several searches.
Remote work may still have location restrictions.

An independent server component reads the anonymous company directory and
sends only three counts, a UTC timestamp and a partial-result flag. A warm
server can reuse the counts for one minute. Counts from a partial directory
are lower bounds marked with a plus sign. Empty categories are omitted.
While loading or if this projection fails, ordinary search links remain
available without a number. A failing summary cannot block the hero or the
opening cards.

**Browse roles** jumps directly to the live preview. The homepage reads one
anonymous `catalog_recent_jobs(12)` batch, ordered by `jobs.published_at` descending and
UUID ascending for ties. It excludes demo/expired roles and requires an active, permitted,
valid non-demo source. The preview gives the first six distinct employers with usable jobs one slot each.
If there are fewer employers, the newest remaining usable roles fill the other slots.
Unconfirmed listings appear last, with their source warnings. **Browse by
company** opens the larger directory with employer follows and skill practice.
The visible section label says “Recently added
to RoleFoundry”: this timestamp records publication on this platform, not an employer’s
original posting date. Ordinary catalog search and its cursor order remain unchanged. It
never invents a listing, a market-wide count or hiring outcomes. Each card links to the real
public role page and the permitted original source. Empty/error states disclose missing
results rather than substituting fictional employers.

Only a compact `PublicRolePreview` crosses the server/client boundary: title/company,
location/workplace, a Unicode-safe summary excerpt, one source link and freshness state.
Full requirements/responsibilities and other unused catalog payloads are omitted. Reviewed
Traditional Chinese copy is used only when the translation still matches the source-version
responsibility shape; otherwise the published English remains visible with the right lang.

No personal profile, application, interview, notification or daily-action requests run on
the homepage. Viewing it never creates a practice session, reserves AI use or enables email.
JD preview remains anonymous with the existing genuine-owner save gate. The static exported
demo retains its existing explicitly fictional Dashboard rather than reading production data.

Validation: minimized-payload/translation unit test; actual anonymous SSR and browser
navigation, zero private homepage API requests, live role preview and anchor jump, all three
UI languages, 1440/390px light/dark accessibility and overflow checks, and a guest's
homepage-to-JD-preview journey with saving disabled. Normal and static builds are release
gates, followed by production browser verification.

The hero, JD entry and preparation explanation render before the dynamic catalog query.
A nested server component streams the compact role preview through a Suspense boundary;
its loading status is localized and does not pretend that an unfinished query has zero
results. Catalog failures replace only the openings section, leaving public actions usable.

`npm run home:streaming:test` checks the built standalone server through an owned loopback
proxy and the real local fixture catalog. It delays that catalog response by 1500 ms,
requires the hero to arrive before the database reply, and verifies recovery for a failed
catalog. It creates no records and accepts no hosted service URL. CI runs the probe after
the connected build/integration suite; the static demo build remains an independent gate.
The initial local observation delivered the hero in 116 ms with the deliberately delayed
response completing in 1586 ms. This is a controlled regression check, not a field-performance
guarantee.

The recent feed RPC accepts only integer limits from 1 to 12. Anonymous and authenticated
readers may call it; it returns only the existing public catalog DTO. A partial publication
index supports the bounded feed. Integration tests reverse UUID/date order, check stable
ties and invalid limits, and exclude demo, expired, closed and revoked sources plus a job
whose non-demo source lacks permission even when a separate demo source is valid.
