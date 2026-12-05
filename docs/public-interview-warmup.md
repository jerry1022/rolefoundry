# Public interview warm-up

`/warmup/` is a guest-accessible written rehearsal. The three original prompts cover individual contribution, technical trade-offs and learning from a setback. They are not employer-provided interview questions.

Each prompt has separate in-memory fields for context, actions, evidence and a next improvement, plus four manual self-review checks. Switching questions or interface language retains the drafts. A confirmed written clear affects only that question's text and self-review; recording controls are separate. Guarded internal links ask before discarding written or recorded work, and browser-controlled unload protection requests a warning on document exit. Confirmed exits discard the drafts; there is no automatic browser storage, backend persistence or AI request. SPA history Back is outside the shared link guard's scope. The page explains this before input and offers a plain-text download of the selected prompt, answer and checked/unchecked review items.

The checklist is self-review, not automated evaluation, verified evidence, employer feedback or a hiring score. No answer enters a profile, portfolio, application or interview transcript. The existing private AI interview and real interview feedback pages remain separate, with explicit sign-in labels on their links.

The public home practice link opens this rehearsal in all three interface languages. The page is also available in the static demo. Browser coverage verifies separate drafts, localized mobile accessibility, export, deliberate clearing, loss on reload and absence of answer writes or private API reads.

Guest or initially unavailable states on the private interview and feedback pages also offer this public rehearsal. The shortcut is omitted while a verified private workspace is ready. Following it does not transfer private answers or notes into the public page. This fallback uses full-document navigation with the configured base path, so reaching the public rehearsal does not depend on a client router transition.

Public role pages can suggest a role through `/warmup/?job=<public UUID>`. A small Suspense query reader loads only the public catalog DTO. The user explicitly adopts the role and can choose one original mandatory/preferred requirement as a focus. Role or requirement changes keep the written answers; removing context also keeps them. Original prompts remain independently authored and are not presented as employer questions or eligibility assessment.

The selected role's title, company, RoleFoundry version, original source links, structured education/work-authorization/minimum-experience fields and selected requirement are included in the explicit text download. Unknown values stay unknown. The rest of the role's requirements remain available through its public detail link. Invalid, duplicate, expired, demo-only or delayed suggestions do not overwrite answers or an already chosen context. The static demo retains generic practice without making live catalog requests. No answers or private identifiers are put in links, sent to AI, saved to an account or stored automatically.

## Learning from a selected requirement

In live catalog deployments, choosing a requirement reveals its mapped skill topics and links to the existing public course catalog filtered by the canonical skill ID. The links open a new tab with `noopener noreferrer`, keeping the rehearsal open. They carry only the public skill identifier, never answers, employer labels or private context. Rendering the links makes no additional API request. The catalog can return no reviewed resources; the UI does not invent a match or describe the topics as assessed weaknesses.

English and Japanese use the pinned English skill labels; Traditional Chinese uses available reviewed labels with English fallback. Requirements without mapped topics offer the unfiltered catalog. Changing or removing the selected requirement updates or removes these actions without editing the answer. The explicit text download includes the selected requirement's resource links and a prompt to build an example, record an observable result and limitation, and improve the answer. The portable version-1 JSON draft format is unchanged.

`tests/e2e/warmup-learning-resources.spec.ts` verifies the new-tab course filter, answer retention, empty results, requirement changes, text export, no extra requests before activation and three-language light/dark mobile accessibility. The real loopback public-role integration suite also checks the exported public link and genuine course filter response. No production synthetic role, answer, account, email or AI request is needed for verification.

## Spoken rehearsal

The optional voice card requests microphone access only after an explicit Record action in a secure browser context. It records one local clip, capped at two minutes and 8 MiB, with a visible timer, Stop, playback, download and deliberate Clear. An unsupported browser or permission/encoder failure retains written practice. The browser selects a supported audio container; downloads use its corresponding extension rather than assuming every platform produces WebM.

The clip remains in the current page's memory and is associated with the question recorded, even after the selected question or UI language changes. A different selected question has an explicit recording label. Replacement asks for confirmation and preserves the prior clip until capture actually starts. Written text/JSON exports do not embed audio; audio has a separate explicit download. Downloading a copy does not clear the page's clip or disable its leave warning.

Changing questions, switching tabs or attempting to leave stops input. Cancelling a navigation warning retains the completed clip for playback. Pending permission requests are fenced by request generation, question and page path; cancelling or leaving releases any late-granted tracks without starting capture. Resource cleanup runs at layout teardown, releases tracks/timers/handlers and revokes object URLs. Failed or interrupted capture can retain available audio and never changes a written answer.

This is self-practice, with no upload, automatic persistence, transcription, voice assessment or AI/provider call. The existing private text interview and portable draft contracts are unchanged. There is no schema migration or new credential.

`tests/e2e/voice-rehearsal.spec.ts` exercises native browser encoding, muted playback and container headers with an authored synthetic local audio stream; it does not request a physical microphone. Controlled cross-engine fixtures cover denial, unsupported APIs, late grants, replacement errors, interruption, caps and leaving. Mobile accessibility covers the recording and replay controls, three languages, both themes and retained written answers. Production smoke checks must remain anonymous and read-only, without real microphone access or synthetic personal recordings.
