# Portable private preparation drafts

Visitors and signed-in owners can download the current JD target and edited letter as
`rolefoundry-private-draft.json`, then restore that file in a later browser session. This
supports continuing preparation without requiring an invitation or a new storage service.
It does not enable public account registration or save anything to the server.

The versioned schema admits only a target title/company/JD/language and the edited letter.
It excludes resume version references, owner or saved-record IDs, evidence links and checklist
results. The letter itself may contain private text or quotations; the file is private user
content and the user chooses where to keep it. File names contain no personal identifiers.

Restore reads at most 256 KiB locally, validates the same target limits and rejects unknown
fields or unsupported formats/versions. Invalid files leave the current form unchanged.
A valid file first produces a confirmation panel. Only the explicit replace action clears
the current resume/record association and checklist selections, rebuilds a local preview
without a resume, and preserves the edited letter. This does not turn imported statements
into confirmed resume facts, grant consent, mark skills complete or submit an application.

Staged files and pending reads are invalidated when a previously authenticated owner is
lost or changed. Initial anonymous authorization does not discard local user input. Explicit
restore also wins over a delayed automatic saved-record link. The file input clears after
selection; file contents are not uploaded or included in telemetry.

Validation covers schema version/admission, excluded private references, malformed/oversized
files, exact edited-letter whitespace and Unicode, actual download/restore with confirmation,
reset checklist/resume state, zero browser writes, trilingual mobile layout, accessibility
and staged-file clearing after owner access loss. Production checks use authored local
browser content only and create no fake personal records.
