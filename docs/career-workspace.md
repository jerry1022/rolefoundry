# Private career workspace snapshots

The career workspace combines applications, interviews, skill evidence, learning history and saved daily actions. Every successful private listing must identify its verified owner, including empty pages. The HTTP evidence and learning-history handlers attach this metadata from the authenticated actor after the domain service returns; callers cannot choose the owner through query parameters. Browser parsers retain the metadata. The shared evidence/history models allow its absence for adapters without authenticated actors, but the connected workspace rejects that absence.

Evidence is fetched through the existing opaque cursor in pages of at most 50 rows, with a 500-record workspace bound and an explicit notice when more records remain.

Before displaying a snapshot, the workspace compares the owner across all five sources and every fetched application/evidence page. Conflicting ownership clears all private panels and prompts the user to sign in and refresh. Missing ownership cannot contribute data; the connected evidence/history and interview loaders also reject the entire snapshot when their ownership metadata is missing. Ordinary failed requests can leave other verified panels available; data from an unidentified listing is never displayed. Generation checks prevent an older successful or failed refresh from replacing newer activity.

Returning focus to the window or making the document visible starts a fresh load and clears prior activity before replies arrive. Browser reminder permission is also bound to the refresh generation: a permission decision that resolves after a refresh cannot emit reminders from its captured older agenda. Calendar export remains an explicit action using the displayed snapshot.

Email preferences and recent delivery history are displayed only for the verified activity owner. Refreshing activity unmounts the previous form, including unsaved choices. A failed daily summary does not prevent an otherwise identified owner from managing email reminders. The settings view and mutation receipt carry the verified owner; the HTTP update requires `expectedOwnerId` and checks it before calling the existing preference RPC. This is an equality precondition, not authentication. The stored preference schema and SMTP delivery behavior are unchanged. Older open clients without this precondition must reload before saving.

Regression coverage uses local synthetic owners and delayed transports across three browser engines, including mismatched/missing owners, authorization loss, stale replies and notification permission. Local HTTP integration covers actual verified-owner metadata, empty and populated pages, anonymous denial and rejected owner overrides. Production checks are read-only and do not create activity or emit notifications.

## Starting actions

New members receive concrete next steps in the existing daily action planner: choose a target role, add a reusable work example and start a practice interview. The estimates are five, ten and fifteen minutes. The existing daily time budget, three-action cap and activity variety still apply. Due follow-ups and existing feedback, preparation, project and interview work retain priority.

A retained application, preparation packet or learning plan already establishes a target. A portfolio reference or a non-blank self-report/resume context counts as a reusable work example; a quiz result alone does not. Existing saved interview activity suppresses the session-start hint. These are navigation suggestions based on saved activity, not a readiness score.

Each source records known presence, known absence or unknown. A failed request or an incomplete evidence scan cannot establish absence. Failed activity counts show an unavailable state rather than zero; an incomplete action list asks for a refresh instead of claiming no work is due. Independently verified hints remain available when unrelated sources fail. The context resets with the verified owner and refresh generation; guest and disconnected views do not display private empty-state advice. The planner adds no request, persistence, AI execution or notification permission prompt.
