# Recorded interview feedback to practice

The `/feedback/` workspace stores an owner's question, original answer and
feedback notes, explicitly labeled as actual-interview notes or practice/self
reflection. These are owner reports, never verified employer statements.

Guest warm-ups can continue through a [reviewed local draft-file import](WARMUP_DRAFT_TRANSFER.md).
The owner explicitly reviews/applies the file and saves it as practice notes before choosing
whether to create linked practice; import makes no AI request.
Source text stays fixed after creation; reflections and a next-answer draft
remain editable with optimistic revisions. No application stage is inferred.

Creating linked practice uses the existing mock-interview producer. The owner
selects a skill area, level, language and time budget. The recorded question
is placed verbatim into that question ID's immutable five-question snapshot;
other prompts remain practice questions. The deep link opens the recorded
question directly. Ordinary same/alternate retakes inherit the source and
keep this question pinned. Role-question generation cannot replace it.

Saving notes and creating practice make no AI request. Requesting a report or
follow-up inside the mock uses the existing approved interview purpose,
recipient admission, consent, allowance and LunaRoute deployment policy.
Original recorded answers and feedback notes are not copied into the request.
Actual practice answers are paired with their real question context as
untrusted gateway data. Reports retain exact answer quotes, practical advice
and available reviewed course recommendations through the existing pipeline.

The source page compares original notes, the next-answer draft and linked
saved practice answers with their actual stored primary-answer reviews. It
does not calculate a skill score or claim that practicing guarantees hiring.
Successful practice creation consumes its client retry key, so an intentional
later attempt can create a fresh session while lost responses remain safe.

Migration `20261204050000_real_interview_feedback.sql` adds owner-scoped,
RLS-protected notes, idempotency records and source-bound practice references.
Deleting notes explicitly deletes all linked sessions, answers, reports and
retakes through the existing producer cleanup, including task cancellation.
Account exports include the note collection, and deletion invalidates copies.

Validation uses authored fixtures for owner isolation, immutable provenance,
idempotency, version conflicts, zero analysis tasks at creation, same/alternate
retakes, exact question/answer pairing, untrusted prompt placement, export
inclusion, deletion and trilingual mobile save/reload/deep-link journeys.
Authored completed-report fixtures test inheritance without claiming a real
external model call or an actual employer outcome.
