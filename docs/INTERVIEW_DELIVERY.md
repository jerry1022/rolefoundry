# Interview delivery progress

Work branch: `feat/ai-interview`. This is an implementation in progress, not a release record.

## Implemented, awaiting end-to-end validation

- Private owner interview sessions and bounded history, revision-checked saves, immutable sealed answers, report leases with bounded retries, and account export/deletion integration.
- Engineering question prompts and optional fixed follow-ups in English, Traditional Chinese, and Japanese. Follow-ups are predefined; adaptive AI follow-ups are not implemented.
- Gateway report purpose, independent consent and quota, exact answer quote checks, original practice tasks, and two-week time allocations. No numerical ability score is assigned.
- Recommendations restricted to available, non-demo, published DeepLearning.AI catalog resources. An empty catalog produces an explicit missing-resource state.
- Interview workspace, transcript/report view, retake link and history; shell command palette.
- Browser voice drafts in English, Traditional Chinese and Japanese, explicit speech-service consent, editable transcript and manual insertion. Browser support varies; no audio is stored by RoleFoundry. Mocked-recognition Chromium test verifies consent, review, insertion and subsequent autosave.

## Verified so far

Production build, TypeScript, translation completeness and architecture checks pass. All 279 unit tests pass, including five report-boundary tests. Chromium, Firefox and WebKit pass the preview, command navigation and accessibility check. Local PostgreSQL transaction tests cover idempotent creation, revision conflicts, owner isolation, sealing, consent admission/revocation, duplicate and expired leases, account export and deletion. Tests roll back all changes; hosted migration has not been applied.

## Remaining acceptance work

- Full hosted sign-in/report browser testing. Mocked connected-mode Chromium verifies latest-answer autosave and revision sealing.
- Final-attempt exhaustion and additional concurrent-tab autosave testing. Successful terminal publication and profile-cascade deletion pass the local SQL rehearsal.
- Verify email delivery and the full hosted sign-in flow before enabling production identity.
- Configure and evaluate a LunaRoute model with approved recipients and user consent; the existing local credential successfully queried the model catalog; DeepSeek 4.1 Flash generated two valid evidence-linked synthetic reports, one in 31.96 seconds under the 45-second deadline. GLM probes timed out. Full-length interview latency is still under evaluation.
- Reviewed course content, end-to-end report generation and publication.

## Accepted extension backlog

Job-specific interviews and adaptive follow-ups; factual answer coaching; weak-area exercises and equivalent-question retakes; progress timeline; job change/deadline/follow-up notifications; portfolio evidence links; interactive skill graph; daily next actions.

These extensions are authorized but not yet implemented. Existing core question retakes do not measure improvement or transfer to unseen equivalent questions.

Reproduce local database checks with `node scripts/test-interview-db.mjs`. Reproduce connected UI autosave with `ROLEFOUNDRY_IDENTITY_ENABLED=true E2E_PORT=3192 npx playwright test tests/e2e/interview-connected.spec.ts --project chromium`. The latter mocks transport and does not establish working hosted authentication.
