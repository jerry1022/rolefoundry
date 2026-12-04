# Public first-use home

The connected deployment's `/` entry now shows public job-search value instead of mounting
the private Career command center for every visitor. `/workspace/` remains the authenticated
workspace. Existing users have an explicit link back to it; anonymous visitors can browse a
real role or try JD preparation before deciding whether to sign in and save their work.

The primary Browse roles action jumps directly to the live preview. The homepage reads one
anonymous catalog batch of twelve, excludes demo/expired roles, and displays up to six. It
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
