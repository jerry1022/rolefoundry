# Time-bounded daily job-search actions

The existing `/workspace/` command center now combines actual due follow-ups, recorded
interview feedback, saved application-preparation checks, portfolio progress, practice and
learning. The owner chooses 15, 30 or 60 minutes for the current visit. The planner offers
up to three small steps with explicit time estimates, never exceeding that chosen total.

Due follow-ups take priority, followed by feedback, application preparation, portfolio work,
existing practice, the job radar and learning. Repeated nonurgent activity categories cannot
fill all three slots. Project work is omitted when the saved weekly learning budget is zero.
Suggestions neither infer employer deadlines nor mark tasks, applications or skills complete.

`GET /api/v1/outcomes/daily/` calls `career_daily_snapshot()` under genuine owner identity.
Its read-only projection includes only record IDs, role titles, saved completion flags,
timestamps, weekly hours and whether radar preferences exist. It excludes the private JD,
original answers, feedback notes, cover letters and contact information. No new personal
data is stored, so existing deletion and account-portability paths remain authoritative.

Each saved-record action opens its exact owned record: `/prepare/?record=…`,
`/projects/?record=…`, or the existing `/feedback/?record=…` link. A URL does not grant access;
selection is limited to records returned by that owner's normal private API.

Activity refresh clears the previous view first, commits responses only for the current
refresh generation, and discards the aggregate if any authenticated source denies access or
the application/daily projections disagree about the owner. Failed categories stay empty
with an explicit message rather than presenting cached activity as current.

Verification covers actual local owner isolation, minimized projection and zero queued AI
work; changing saved progress and deletion cascades; time limits and prioritization; mobile
navigation into all three record types; and removal of private actions after sign-out.
English, Traditional Chinese and Japanese labels use the existing locale contract.
