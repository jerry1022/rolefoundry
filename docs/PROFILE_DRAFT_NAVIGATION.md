# Private profile draft protection

The connected `/skills/` workspace warns before guarded internal navigation discards unsaved career preferences or evidence edits. The shared shell's keyboard quick navigation uses the same check. Restoring the original fields, including checkbox sets in a different order, removes the warning. English, Traditional Chinese and Japanese confirmations follow the selected UI language.

Quick navigation stays open if the user cancels a draft warning or the destination is still loading. The existing route-change effect closes it after navigation commits, keeping the control available during a pending request.

The shell's [route entrance](THEMING.md#route-transitions) uses CSS after navigation commits. It retains the content entrance effect and reduced-motion preference without waiting for native View Transition snapshots; CI repeatedly exposed WebKit modal navigation stalls with the previous wrapper. Browser coverage verifies both the delayed route commit and the absence of native transition calls, then checks normal sidebar navigation and reduced motion.

Each form owns its draft in React memory. The screen tracks only dirty flags scoped to the verified owner and form instance; typing does not save, upload or persist draft text in browser storage. Leaving after confirmation does not save the draft. A browser `beforeunload` handler requests the browser's native warning for reloads or document exits; the browser controls whether and how that warning appears. Browser-history Back navigation within the SPA is outside the shared link guard's scope.

Switching or cancelling a dirty evidence editor asks before discarding that editor. An explicit profile reload asks before replacing either form; a failed read retains the drafts. A reviewed demo import asks before replacing dirty preferences and preserves unrelated evidence work. Saving preferences preserves an evidence draft, and saving evidence preserves dirty preferences. Deleting another evidence record also preserves the active editor. Deleting its own source closes that editor after the explicit deletion succeeds.

Dirty preferences retain their original revision after another evidence mutation or background refresh, so stale saves still receive a conflict instead of silently overwriting newer data. Pristine preferences adopt a newly verified revision. Access loss or a verified owner change clears the old private state and its dirty markers, following the [rendered-account precondition](PROFILE_ACCOUNT_PRECONDITION.md).

## Verification

- `tests/e2e/profile-draft-navigation.spec.ts`: form replacement, independent saves, conflicts, failed reloads, account changes, keyboard navigation, three languages, mobile light/dark accessibility and absence of draft persistence.
- `tests/e2e/profile-owner-scope.spec.ts`: existing owner/revision protections, including an asserted reload confirmation.
- `tests/identity/profile-navigation.integration.test.ts`: real local Auth/PostgREST preferences and evidence; cancelled navigation preserves work, confirmed navigation does not autosave, and explicit saves persist and release the warning.

Authenticated fixtures run only on the loopback local stack. Hosted verification remains anonymous and read-only. This feature adds no migration, external request, email or model call.
