# Recruiter message drafts

Visitors can open [the public editor](https://rolefoundry.vercel.app/follow-up/) without an account.
Enter the role and company or pick a role saved in the browser. Saved roles without reported
progress start with a pre-application inquiry. Applied and Interview roles can open the editor
directly from their progress panel. The fragment contains only the public role ID. Dates and
resume content stay out of the draft. Editing the role or stage requires clearing the draft first.

The owner application tracker offers a local editable message inside each selected record.
Preparation-only records generate an inquiry about availability and the application route;
user-reported Applied records generate an application follow-up; Interview records ask about
next steps and preparation without claiming an interview already happened. Offer and Closed
records do not generate new messages.

Only the target title and company enter the template, including owner-entered external targets. Private notes, submission
references, resumes, contact details and account IDs are excluded. English, Traditional
Chinese and Japanese message language can be chosen independently of interface language.
Generating a replacement is an explicit action; changing language or refreshing the same
record retains edits. A changed reported stage shows a review notice and keeps the draft.

Subject and body are editable. The known name placeholder is disclosed until replaced.
Copy copies the body only and falls back to selecting the text when clipboard access fails.
A text download contains the edited subject and body. There is no recipient inference,
message transmission, AI call, stage mutation or backend persistence. Reloading the page
loses this local message unless the user downloaded or copied it. Switching records or losing
the owner session unmounts the selected-record component and removes the draft.

Validation includes all nine stage/language variants, source-label preservation, exclusion
of private fields, unsupported stages and known-placeholder checks. Real owner browser tests
cover editing, local download, manual-copy fallback, interface-language changes, same-record
refresh, reported-stage changes, explicit replacement, record switching and session loss.
Browser actions must produce zero writes and leave application revisions/notes/tasks intact,
except the explicit fixture stage changes made outside the browser to test refresh behavior.
Normal/static builds and full CI precede genuine-owner production read-only verification.
