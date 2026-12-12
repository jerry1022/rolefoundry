# Warm-up drafts to private practice notes

The public `/warmup/` page can download the selected question, its four answer fields,
self-review checks and optional public role labels as `rolefoundry-warmup.json`.
The existing text download remains available. The private-notes link opens a new tab,
leaving the current warm-up page intact. Neither download saves a server record.

After sign-in, `/feedback/` accepts the reusable file into a local preview. **Use this
warm-up draft** explicitly replaces the new-note form, with a confirmation when the form
already has content. The owner reviews the role title, original question, combined answer
and reflection before **Save recorded question**. Imported notes stay classified as
practice/self-reflection; discarding the imported draft restores a blank ordinary form.
Creating linked practice is a separate existing action and preserves the recorded question
verbatim. Reading, applying and saving the file request no AI report or coaching.

The version-1 file format is `rolefoundry-interview-warmup`, limited to 64 KiB of valid UTF-8.
Its strict schema accepts only the locale, question, public title/company labels, four
4,000-character fields and distinct self-check indices. Owner/record/job/source IDs, origin
claims and other authority fields are rejected. Invalid input produces a fixed local error
without echoing file contents. Nothing is automatically uploaded or stored in browser storage.

Version 2 adds a public course title and optional lesson. Version 3 identifies a personal question with the literal kind `personal`, a null role and a trimmed question of 4 to 2,000 UTF-16 code units. It accepts no course metadata. General, career and role exports retain version 1. Personal questions do not participate in preset or course matching, even if the visible wording coincides. Reader feedback wraps the same validated draft. Continuing an answer copies the four original fields and leaves the prior self-review available for comparison.

The existing feedback API retains its 4,000-character answer and reflection limits. Combining
warm-up sections can exceed them: the full imported text remains visible, saving is disabled,
and the owner must explicitly condense the fields. Neither import nor conversion truncates
the original file. A role-less draft requires the owner to supply a role title before saving.

File previews are keyed to the verified owner. Unmount/epoch checks discard late file reads
after owner loss/change; applying checks the current owner again. Browser creates include an
`expectedOwnerId` precondition bound to the form's rendered owner. The HTTP handler compares
it with the verified actor before its create RPC and removes it from stored content. Older
clients may omit this additive precondition while retaining ordinary server-derived ownership.

Validation covers multilingual/maximum-size roundtrips, strict provenance rejection, invalid
UTF-8/control text, explicit preview/apply/save, overwrite cancellation, manual condensation,
owner changes during file reads and before saving, all three UI languages/themes on mobile,
and a real local guest-download → authenticated note → exact-question practice → deletion
journey. Production verification remains anonymous/read-only; authored users, answers and
saved notes are confined to the loopback integration stack.
