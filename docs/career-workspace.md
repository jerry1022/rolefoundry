# Private career workspace snapshots

The career workspace combines applications, interviews, skill evidence, learning history and saved daily actions. Every successful private listing must identify its verified owner, including empty pages. The HTTP evidence and learning-history handlers attach this metadata from the authenticated actor after the domain service returns; callers cannot choose the owner through query parameters. Browser parsers retain the metadata. The shared evidence/history models allow its absence for adapters without authenticated actors, but the connected workspace rejects that absence.

Evidence is fetched through the existing opaque cursor in pages of at most 50 rows, with a 500-record workspace bound and an explicit notice when more records remain.

Before displaying a snapshot, the workspace compares the owner across all five sources and every fetched application/evidence page. Conflicting ownership clears all private panels and prompts the user to sign in and refresh. Missing ownership cannot contribute data; the connected evidence/history and interview loaders also reject the entire snapshot when their ownership metadata is missing. Ordinary failed requests can leave other verified panels available; data from an unidentified listing is never displayed. Generation checks prevent an older successful or failed refresh from replacing newer activity.

Returning focus to the window or making the document visible starts a fresh load and clears prior activity before replies arrive. Browser reminder permission is also bound to the refresh generation: a permission decision that resolves after a refresh cannot emit reminders from its captured older agenda. Calendar export remains an explicit action using the displayed snapshot.

Regression coverage uses local synthetic owners and delayed transports across three browser engines, including mismatched/missing owners, authorization loss, stale replies and notification permission. Local HTTP integration covers actual verified-owner metadata, empty and populated pages, anonymous denial and rejected owner overrides. Production checks are read-only and do not create activity or emit notifications.
