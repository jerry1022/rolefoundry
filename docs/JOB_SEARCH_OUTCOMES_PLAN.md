# Job-search outcomes delivery plan

User-approved scope (2026-12-04): complete all six recommended improvements,
including a JD-based preparation entry point. Preserve English, Traditional
Chinese and Japanese, verified-owner privacy and actual production evidence.
Native automatic scheduling now has observed production evidence; see
[the hosted worker rollout](HOSTED_WORKER.md).

| Item | Deliverable | Acceptance evidence | Status |
| --- | --- | --- | --- |
| 1. Useful job supply | More reviewed, real openings; region/remote restrictions, salary disclosure and freshness visible; source attribution and permitted reuse retained | Actual permitted feed retrieval, stored batch, review/publication, anonymous catalog and filters; never invent a Taiwan/APAC opening | Delivered: PR 79; six reviewed Jobicy openings published and anonymously verified |
| 2. Role-specific application packet | JD entry, requirements-to-confirmed-evidence mapping, resume changes, editable cover-letter draft and preparation checklist; saved with the target role | Owner persistence, reload, grounded facts, source/version handling, export and trilingual/mobile journey; no invented experience or automatic submission | Deployed in PR 80; genuine owner API read verified |
| 3. Application outcomes | Owner-reported application/interview funnel, channels and resume-version comparisons, clear denominators and insufficient-sample states | Full retained history rather than one page, realistic stage histories, owner isolation and no causal/ability claims | Deployed in PR 81; genuine owner API read verified |
| 4. Gaps to portfolio work | Role-linked bounded project briefs, acceptance criteria, README scaffolds and evidence references integrated with course/practice plans | Work fits stated time budget, suggestions derive from actual gaps, no course-completion-to-skill promotion; persisted progress and links | Deployed with PR 83; production migration complete |
| 5. Role-specific evidence sharing | Explicitly published/revocable share page containing owner-selected relevant evidence | Private by default, preview/confirmation, minimal public fields, revocation/expiry/deletion, no private application notes or resume source leakage | Deployed with PR 83; production migration complete |
| 6. Real interview feedback loop | Actual interview questions/owner feedback become linked practice tasks and mock-interview preparation; compare concrete answer evidence | No fictional employer feedback, immutable provenance, owner confirmation, persistence, deletion and real follow-up practice journey | Delivered in PR 84; production migration, genuine-owner API and trilingual/anonymous browser smoke verified on release 624a4b1 |

Implementation should reuse existing catalogs, profile/evidence, resumes,
applications, learning and interview contracts. New external AI processing
must use the existing selected LunaRoute integration with current purpose
consent, recipient admission, allowances, fact checks and bounded execution.
Configured models, test fixtures and preparation drafts are never described
as confirmed employer outcomes or a guarantee of interviews.

Ship independently reviewable slices, run relevant real-stack/browser checks,
and record PR/deployment/migration evidence per completed item. A successful
code test does not establish source rights, a published real job, personal
application submission, public-sharing consent or automatic scheduling.

## Continuing autonomous improvements

The user authorized further improvements focused on acquisition and job-search outcomes.
The weekly remaining-allowance stop point is 40%. The official app-server
`account/rateLimits/read` request works through a task-owned stdio process; its 10080-minute
window showed 94% remaining at 2026-12-04T12:24:22Z. Recheck periodically with the ignored
`.local/check-weekly.mjs`; do not substitute this goal's token counter for weekly allowance.

1. Personal job radar: implement `/radar/`, explicit saved constraints, explained shortlist,
   truthful salary/geography uncertainty, bounded multi-page catalog scan and owner privacy.
   Delivered in PR 85 (ca97582); all three CI jobs passed, production migration applied, and anonymous location/salary plus trilingual/mobile and genuine-owner API smoke verified.
2. Resume studio already supports role-specific, fact-preserving proposals and fixed PDF
   exports. Editable DOCX export is a real remaining gap, deferred while the documents
   skill's required bundled rendering environment is unavailable; no implementation is claimed.
3. Extended the existing Career command center with time-bounded packet, project, feedback
   and radar actions; implemented exact-record links and failed-refresh privacy protection.
   355 unit tests and 13 focused integration cases passed (daily three rerun after fixture
   corrections). Delivered in PR 86 (a24bd54), with all CI jobs passed after one startup retry, production migration applied and genuine-owner mobile/API smoke verified.
4. Implemented anonymous SSR role permalinks, canonical/share metadata, source-first navigation, unavailable recovery, and bounded public sitemap/robots. 358 unit tests, five local real-stack/browser cases, static-export exclusion, i18n and architecture/docs checks passed. Delivered in PR 87 (f0b3ef5): all CI jobs passed and actual public role, sitemap, save gate, 404 recovery and trilingual mobile checks passed in production.
5. Native scheduling verified: GitHub schedule run 47348801893 succeeded and retrieved both original feeds. PR 89 also deployed the bounded hosted worker; two actual Supabase cron cycles returned HTTP 200, with the second retrieving Mistral and storing a review batch. GitHub now becomes the hourly fallback.

6. Public first-use home: replace the connected homepage's private command center with an
   anonymous SSR preview and direct browsing/JD entry. Preserve `/workspace/` and the static
   demo. Compact source-grounded previews avoid shipping unused requirements. 359 unit tests,
   six real-stack/browser cases and static build pass; latest visitor case rerun after the
   direct-to-openings CTA. Accessibility passes in desktop/mobile light/dark. Delivered in PR 88 (0190876), merged as a7481c5; actual anonymous home, real role links, browse anchor and Chinese/Japanese mobile smoke passed without private API requests.

7. Added two independently summarized, current employer postings from the public Mistral
   ATS: Applied AI Engineer in Singapore and Applied Scientist in Seoul. Original application
   links and factual constraints are preserved; unknown salary/work authorization are not
   inferred, and Korean fluency remains explicit for Seoul. Anonymous detail pages, mobile
   layout and Singapore filtering passed. The approved Mistral feed now runs every six hours
   with review required and no inferred closure.
8. Per-reminder calendar downloads in the application tracker (PR 90) share the existing
   workspace agenda serializer and preserve stable IDs. 363 unit tests and all 15 local
   application integration cases pass, including an actual mobile download. Delivered in
   PR 90 (94a89f6), with all CI gates and the production private-page/mobile smoke passed.

9. First-time workspace and JD visitors now receive useful sign-in/preview guidance instead
   of an account-change error. Previously authenticated owner loss still clears private
   activity and preparation. Delivered in PR 92 (d048029), with ten local integration cases,
   complete CI and genuine anonymous trilingual/mobile preview-without-writes smoke.
10. The public homepage hero streams before its dynamic openings query. Delivered in PR 93
    (0f2e7b8); complete CI includes a controlled delayed-catalog/failure probe. Production
    observed the hero at 427 ms and the first role card at 1829 ms in one read-only request,
    followed by successful trilingual/mobile navigation with zero private homepage requests.
11. Public landing language variants use `/zh-tw/` and `/ja/`, native server-rendered copy,
    reciprocal language metadata and explicit language links. Private editing pages retain
    in-place language selection. See [localized public home](LOCALIZED_PUBLIC_HOME.md) for
    the implementation and verification contract; publication evidence is recorded separately.
