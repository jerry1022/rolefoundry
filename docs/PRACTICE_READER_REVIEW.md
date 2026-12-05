# Reader feedback for practice answers

`/review/` lets a trusted reader give specific comments on a written interview warm-up. The owner explicitly downloads the existing reusable warm-up JSON and manually gives it to the reader. The file contains the question, optional role label, four written sections and self-review checks; users should share it only with people they trust.

The public tool reads the file locally without sign-in, upload, storage or AI. It displays the original text as text, not HTML, and offers three comments: clarity, supporting evidence and the next improvement. Each comment is limited to 800 characters, and at least one must contain non-whitespace text. The original answer is read-only. Choosing another file or clearing asks before discarding an open review. A failed replacement keeps the existing source and comments; generation and mount fences prevent a delayed read from restoring cleared or unmounted content.

The reader deliberately downloads JSON or plain text and returns it themselves. Downloading keeps the open review and its leave warning. The page uses the shared guarded links and browser-controlled beforeunload protection. SPA history Back is outside the shared guard's scope. No invitation, email, notification, shared token, public write endpoint or remote reviewer identity is created.

## Returned file and private import

The version-1 `rolefoundry-practice-review` JSON envelope contains a strict nested version-1 warm-up, interface locale and the three comments. Its UTF-8 size is capped at 64 KiB. Parsing rejects unknown fields at every object boundary, malformed UTF-8, control characters, invalid surrogate text, incompatible formats, empty comments and oversized input without echoing file content. It accepts content only; there are no owner IDs, provenance claims, external links, audio or executable fields. A file can be edited outside the tool: comments and original answers remain unverified content.

The existing private warm-up importer accepts either an original warm-up or a returned review. It previews the original answer and labels reader comments as unverified. Reading and applying cause no write. Applying asks before replacing a populated form and sets practice origin; users review the form and explicitly choose Save. Reader comments never become verified employer feedback, skill certification or a hiring score. The existing owner key, asynchronous read generation, expected-owner save precondition and authorization-failure clearing apply to both file formats.

The import preserves complete text. If the composed answer or reflection exceeds the private record's 4,000-character limit, saving remains disabled until the owner condenses the field. No truncation or automatic save occurs. The original file retains all content.

## Verification

- Unit coverage checks multilingual round trips, strict nested boundaries, source preservation, untrusted instruction-shaped text, byte limits and backend length incompatibility.
- Cross-engine browser coverage checks explicit downloads, no API requests or answer storage, invalid/cancelled replacement, late read cancellation, clear/leave protection, intentional loss on reload and new-tab access from warm-up.
- English, Traditional Chinese and Japanese retain the same source/comments across 390px mobile light and dark themes, with axe accessibility checks.
- Connected UI coverage checks preview/apply/explicit save, cancelled replacements, long content, delayed reads across account changes and stale-actor rejection. A loopback fixture flow downloads a genuine guest draft, returns reader feedback, imports and saves it with a real authenticated local owner, and creates linked practice using the original question.
- Production checks remain anonymous and read-only. Do not create synthetic personal feedback, recordings, AI reports, invitations or email on the production service.

No database migration, new provider, API key or SMTP setting is required. The public reader tool is also available in the static demo; only private note saving needs the live signed-in service.
