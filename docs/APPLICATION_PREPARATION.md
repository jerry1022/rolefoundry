# Private application preparation

The `/prepare/` page accepts a pasted job description and an optional confirmed
resume version. The preparation aid quotes up to 20 source lines (500 Unicode
code points each), shows reviewed dictionary skill mentions and links matching
owner-confirmed facts. This is a relevance aid, not an assessment of ability.
Merged skill references resolve through the current dictionary. Unmatched
requirements remain visible; no experience or skill is invented.

Explicit English, Traditional Chinese and Japanese labels on individual lines
or headings above bullet lists distinguish required and preferred items. When
the description exceeds 20 excerpts the preview keeps required items first,
then preferred items, and displays retained excerpts in source order. Select
**Locate in job description** to inspect an exact excerpt. Filtering this view
leaves the letter, learning suggestions and full packet download unchanged.
Preparation and project practice recognize Latin skill names next to Chinese
or Japanese characters. Quoted text and positions always use the original input.

The editable letter starts from a localized template. Only completed relevant
resume facts may appear as quoted accomplishments. Learning goals, work in
progress and contact facts are not used as letter accomplishments. The user
must replace placeholders, check claims and send any application themselves.
This feature makes no external AI request and does not modify a resume or
application stage.

Verified owners can save up to 50 private packets, edit letters and checklist
progress, reload saved packets and download a local text copy. Saving uses a
stable creation key and optimistic revisions. A deleted packet's creation key
cannot recreate it. No packets are imported from demo data or browser storage.

Unsaved target fields, letters and checklist changes are protected on guarded
links and browser unload. Rebuilding the preview or changing its target asks
before replacing the edited letter and checklist. Opening a saved packet asks
before replacing the current unsaved draft. A confirmed save clears the warning.

Migration `20261204010000_application_packets.sql` adds owner-scoped RPCs and
RLS-protected tables without direct browser table access. Resume references
are checked inside the owner transaction. Deleting a linked resume purges its
derived packets, including edited letters; account deletion cascades. Account
exports include the private packet collection, and packet deletion invalidates
outstanding account export snapshots. No public sharing is enabled here.

Validation includes authored unit cases for exact source spans, bounded
excerpts, merged skills, missing facts and learning/contact exclusion, plus
real local-stack tests for idempotency, revision conflicts, owner isolation,
RPC validation, source deletion, export inclusion and mobile save/reload.
Authored fixtures are not evidence of an actual application submission.

The initial anonymous sign-in check cannot clear a JD being typed for public
preview. Once a private owner has been attached, losing access still clears
the loaded private packet and resume data. Saved historical resume versions
remain explicitly labeled even when outside the current choices page.

## Interview questions from a description

When the public catalog is enabled, build a preparation packet and open
**Interview questions for this description**. This section appears when
a visible excerpt matches one of the nine public scenarios or mentions Python.
The Python review traces duplicate rows, links to AI Python for Beginners
and offers an offline example with tests. Only the fixed topic and language
are used to build the public practice link.
It ranks required lines first, followed by preferred and unlabelled lines,
and shows one example per question. Filtering to required items updates
the question choices. Locate the highlighted term at its original
position using the button below the excerpt.

Read the follow-up and answer guidance locally or open the full exercise
in a separate tab. The exercise link contains only a public language path
and case fragment. The course link is a fixed DeepLearning.AI URL. Neither
link includes the excerpt, employer, resume or application ID. Topic matching
requires no additional API call. Question selections do not change the
letter, the saved packet or its download.

## Review the letter before applying

Open **Check the letter before applying** below the draft. The panel checks
the role and company wording, highlights later copies of nonblank lines and
lets you enter a form's character limit. Counts follow browser textarea
length, including line breaks. Selecting excess text keeps a split emoji
surrogate pair together. Nothing is removed or sent.

For percentage figures, compare the context against the first completed,
non-contact entry in the linked resume with the same figure. A match does
not establish that the claim is true. Without a linked resume, use your own
records. The limit and review results stay in this tab and are excluded from
the letter download and saved packet. Opening another packet resets the limit.
