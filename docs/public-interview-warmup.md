# Public interview warm-up

`/warmup/` is a guest-accessible written rehearsal. The three original prompts cover individual contribution, technical trade-offs and learning from a setback. They are not employer-provided interview questions.

Each prompt has separate in-memory fields for context, actions, evidence and a next improvement, plus four manual self-review checks. Switching questions or interface language retains the drafts. A confirmed written clear affects only that question's text and self-review; recording controls are separate. Guarded internal links ask before discarding written or recorded work, and browser-controlled unload protection requests a warning on document exit. Confirmed exits discard the drafts; there is no automatic browser storage, backend persistence or AI request. SPA history Back is outside the shared link guard's scope. The page explains this before input and offers a plain-text download of the selected prompt, answer and checked/unchecked review items.

The checklist is self-review, not automated evaluation, verified evidence, employer feedback or a hiring score. No answer enters a profile, portfolio, application or interview transcript. The existing private AI interview and real interview feedback pages remain separate, with explicit sign-in labels on their links.

The public home practice link opens this rehearsal in all three interface languages. The page is also available in the static demo. Browser coverage verifies separate drafts, localized mobile accessibility, export, deliberate clearing, loss on reload and absence of answer writes or private API reads.

Guest or initially unavailable states on the private interview and feedback pages also offer this public rehearsal. The shortcut is omitted while a verified private workspace is ready. Following it does not transfer private answers or notes into the public page. This fallback uses full-document navigation with the configured base path, so reaching the public rehearsal does not depend on a client router transition.

Public role pages can suggest a role through `/warmup/?job=<public UUID>`. A small Suspense query reader loads only the public catalog DTO. The user explicitly adopts the role and can choose one original mandatory/preferred requirement as a focus. Role or requirement changes keep the written answers; removing context also keeps them. A requirement link from the role page also carries the published version ID and the requirement index. The warm-up previews that requirement and selects it only after confirmation. If the current version differs or the index is invalid, the visitor can adopt the current role and choose a requirement manually. Original prompts remain independently authored and are not presented as employer questions or eligibility assessment.

The selected role's title, company, RoleFoundry version, original source links, structured education/work-authorization/minimum-experience fields and selected requirement are included in the explicit text download. Unknown values stay unknown. The rest of the role's requirements remain available through its public detail link. Invalid, duplicate, expired, demo-only or delayed suggestions do not overwrite answers or an already chosen context. The static demo retains generic practice without making live catalog requests. No answers or private identifiers are put in links, sent to AI, saved to an account or stored automatically.

## Update a saved preparation checklist

After accepting a public role, select a requirement already marked for practice in the same browser and posting version. In **Your self-review**, enter your own actions and an outcome, verify that the example fits this requirement and choose **Mark this requirement as having an example**. Disclose simulated results as practice. The action changes only the choice for this requirement and keeps the current answers on the page. Other people using the browser profile can see saved choices. No grade is assigned.

**Move back to practice** reverses the change. The next rehearsal opens separately, with mandatory items first. **Resume checklist** returns to the role. A new job version, a discarded list or a private application cannot silently update an old checklist.

## Practice a question of your own

Open **Practice my own question** on the general or career warm-up. Enter a non-confidential question and choose **Practice this question**. The general question menu now includes your own prompts. Identical personal prompts reopen the existing answer. A personal prompt that happens to match a preset has a separate draft. The site keeps your wording when you change languages and omits read-aloud. Inputs stay in the tab until an explicit copy or download. No question is added to a URL.

**Remove this question** asks before dropping the prompt, its draft and any recordings for that prompt. Finish or cancel a live recording first. Ordinary answer clearing leaves the question and recordings available. Previously downloaded copies are independent. Use **Continue a saved answer** to reopen an exported personal draft or its reader review. The file preview never replaces a populated answer.

## Learning from a selected requirement

In live catalog deployments, choosing a requirement reveals its mapped skill topics and links to the existing public course catalog filtered by the canonical skill ID. The links open a new tab with `noopener noreferrer`, keeping the rehearsal open. They carry only the public skill identifier, never answers, employer labels or private context. Rendering the links makes no additional API request. The catalog can return no reviewed resources; the UI does not invent a match or describe the topics as assessed weaknesses.

English and Japanese use the pinned English skill labels; Traditional Chinese uses available reviewed labels with English fallback. Requirements without mapped topics offer the unfiltered catalog. Changing or removing the selected requirement updates or removes these actions without editing the answer. The explicit text download includes the selected requirement's resource links and a prompt to build an example, record an observable result and limitation, and improve the answer. The portable version-1 JSON draft format is unchanged.

`tests/e2e/warmup-learning-resources.spec.ts` verifies the new-tab course filter, answer retention, empty results, requirement changes, text export, no extra requests before activation and three-language light/dark mobile accessibility. The real loopback public-role integration suite also checks the exported public link and genuine course filter response. No production synthetic role, answer, account, email or AI request is needed for verification.

## Spoken rehearsal

The optional voice card requests microphone access only after an explicit Record action in a secure browser context. Each recording has a two-minute and 8 MiB limit, a visible timer, playback and separate controls for downloading and clearing audio. An unsupported browser or permission/encoder failure retains written practice. The browser selects a supported audio container; downloads use its corresponding extension rather than assuming every platform produces WebM.

Choose **Keep this take and record a second one** to compare two answers to the same question. The second take becomes available when the recorder returns audio. Select either take to listen, download it or clear it. Clearing one leaves the other available. A confirmed retry replaces only the second take. Recording a different question requires confirmation to replace both. An empty or denied attempt preserves the previous recordings. The comparison is for self-review and does not assign a score.

Each clip remains in the current page's memory and is associated with the question recorded, even after the selected question or UI language changes. A different selected question has an explicit recording label. Replacement asks for confirmation and preserves the prior clip until the replacement produces audio. Written text/JSON exports do not embed audio; audio has a separate explicit download. Downloading a copy does not clear the page's clip or disable its leave warning.

Changing questions, switching tabs or attempting to leave stops input. Cancelling a navigation warning retains the completed clip for playback. Pending permission requests are fenced by request generation, question and page path; cancelling or leaving releases any late-granted tracks without starting capture. Resource cleanup runs at layout teardown, releases tracks/timers/handlers and revokes object URLs. Failed or interrupted capture can retain available audio and never changes a written answer.

This is self-practice, with no upload, automatic persistence, transcription, voice assessment or AI/provider call. The existing private text interview and portable draft contracts are unchanged. There is no schema migration or new credential.

`tests/e2e/voice-rehearsal.spec.ts` exercises native browser encoding, muted playback and container headers with an authored synthetic local audio stream; it does not request a physical microphone. The test waits for native encoder data beyond Chromium’s one-byte placeholder before stopping; a wall-clock UI tick alone does not prove the OS audio graph has supplied input. The authored Web Audio source is released after the native stop event, preserving final data delivery. When the native recording API is absent (including the Linux WebKit build), that same test asserts the disabled recording control, visible written alternative and zero microphone requests. Linux CI starts a PulseAudio null sink so Firefox can run its real-time synthetic Web Audio source. Controlled cross-engine fixtures cover denial, unsupported APIs, late grants, replacement errors, interruption, caps and leaving. Protocol fixtures also exercise mobile accessibility, independently of OS codecs. Mobile accessibility covers the recording and replay controls, three languages, both themes and retained written answers. Production smoke checks must remain anonymous and read-only, without real microphone access or synthetic personal recordings.

The additional `tests/e2e/voice-microphone-permission.spec.ts` gate targets Linux Chromium in CI and calls the original browser microphone API using its documented fake-device flags. It checks explicit activation, fake-device labels, stopped input tracks and a valid downloaded container. The local macOS fake-device backend stayed pending even on independent blank control pages with granted permission; that extra gate is not reported as a local pass. Cross-engine native encoding and playback use the synthetic Web Audio source instead. Neither path opens a physical microphone.

The CI audio probe (`scripts/probe-browser-audio.mjs`) reports native chunks, decoded sample duration/peak and actual muted playback time for an authored oscillator in each engine. It does not call microphone APIs, visit application routes or substitute for the E2E release gate. Linux diagnostics run before and after routing ALSA clients through the PulseAudio plugin to the virtual sink, following the [PulseAudio ALSA setup documentation](https://wiki.freedesktop.org/Software/PulseAudio/Documentation/User/PerfectSetup/#alsa-applications). This configuration applies only to the ephemeral CI runner.

## One example, two audiences

After adding actions and evidence, expand **One example, two audiences**. Draft a 30-second explanation for a hiring manager and a 90-second explanation for a technical teammate. The timer starts only on request and never activates a microphone. Finish early or let the countdown expire to reveal the follow-up question. Reset the timer before starting another round.

The page highlights numeric forms in each script that do not appear in the action and evidence fields. Full-width digits are normalized. Signs, percentages and separators matter. The reminder cannot verify a claim, compare units, interpret numbers written in words or determine whether two versions mean the same thing.

Each question keeps its scripts in memory. Clearing that answer clears both scripts. Download the audience notes separately to keep the versions and their follow-up prompts. The ordinary answer, reusable JSON, feedback and career checklist exports omit these scripts. The practice label stays on the separate download for course and simulated work.

## Practice after a personal question

For a personal prompt with a recognized course topic, **DeepLearning.AI practice for my question** lists up to three public search terms. The page matches the question text locally. Expanding the suggestions makes no catalog request. Selecting one sends only that displayed term to the RoleFoundry catalog. A topic search can reveal a general area of interest. No answer, question, file, role, or recording is included.

Only a reviewed matching course can lead to an exercise. Choose 30, 60, or 90 minutes to divide between studying and practicing. Course and work sample links open separately, keeping the draft available. Switching questions removes the previous lookup. An unmatched question keeps the regular writing and recording controls without a course card.
