# Public interview warm-up

`/warmup/` is a guest-accessible written rehearsal. The three original prompts cover individual contribution, technical trade-offs and learning from a setback. They are not employer-provided interview questions.

Each prompt has separate in-memory fields for context, actions, evidence and a next improvement, plus four manual self-review checks. Switching questions or interface language retains the drafts. A confirmed clear affects only the current question. Reloading or leaving discards every draft; there is no automatic browser storage, backend persistence or AI request. The page explains this before input and offers a plain-text download of the selected prompt, answer and checked/unchecked review items.

The checklist is self-review, not automated evaluation, verified evidence, employer feedback or a hiring score. No answer enters a profile, portfolio, application or interview transcript. The existing private AI interview and real interview feedback pages remain separate, with explicit sign-in labels on their links.

The public home practice link opens this rehearsal in all three interface languages. The page is also available in the static demo. Browser coverage verifies separate drafts, localized mobile accessibility, export, deliberate clearing, loss on reload and absence of answer writes or private API reads.

Guest or initially unavailable states on the private interview and feedback pages also offer this public rehearsal. The shortcut is omitted while a verified private workspace is ready. Following it does not transfer private answers or notes into the public page. This fallback uses full-document navigation with the configured base path, so reaching the public rehearsal does not depend on a client router transition.

Public role pages can suggest a role through `/warmup/?job=<public UUID>`. A small Suspense query reader loads only the public catalog DTO. The user explicitly adopts the role and can choose one original mandatory/preferred requirement as a focus. Role or requirement changes keep the written answers; removing context also keeps them. Original prompts remain independently authored and are not presented as employer questions or eligibility assessment.

The selected role's title, company, RoleFoundry version, original source links, structured education/work-authorization/minimum-experience fields and selected requirement are included in the explicit text download. Unknown values stay unknown. The rest of the role's requirements remain available through its public detail link. Invalid, duplicate, expired, demo-only or delayed suggestions do not overwrite answers or an already chosen context. The static demo retains generic practice without making live catalog requests. No answers or private identifiers are put in links, sent to AI, saved to an account or stored automatically.
