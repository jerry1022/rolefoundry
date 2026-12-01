# Interview delivery progress

Work branch: `feat/ai-interview`. This is an implementation in progress, not a release record.

## Implemented, awaiting end-to-end validation

- Private owner interview sessions and bounded history, revision-checked saves, immutable sealed answers, report leases with bounded retries, and account export/deletion integration.
- Engineering question prompts and optional fixed follow-ups in English, Traditional Chinese, and Japanese. Follow-ups are predefined; adaptive AI follow-ups are not implemented.
- Gateway report purpose, independent consent and quota, exact answer quote checks, original practice tasks, and two-week time allocations. No numerical ability score is assigned.
- Recommendations restricted to available, non-demo, published DeepLearning.AI catalog resources. An empty catalog produces an explicit missing-resource state.
- Interview workspace, transcript/report view, retake link and history; shell command palette.

## Verified so far

Production build, TypeScript, translation completeness and architecture checks pass. Four report-boundary tests pass. The migration executes successfully inside a rolled-back transaction on local PostgreSQL. These checks do not establish production readiness or complete owner-isolation coverage.

## Remaining acceptance work

- Browser interaction/accessibility verification.
- Real database session lifecycle, duplicate requests, lease recovery, consent revocation, owner isolation, deletion and export tests.
- Verify email delivery and the full hosted sign-in flow before enabling production identity.
- Configure and evaluate a LunaRoute model with approved recipients and user consent; no model credential is currently configured for this worktree.
- Reviewed course content, end-to-end report generation and publication.

## Accepted extension backlog

Job-specific interviews and adaptive follow-ups; factual answer coaching; weak-area exercises and equivalent-question retakes; progress timeline; job change/deadline/follow-up notifications; portfolio evidence links; interactive skill graph; three-language voice input with editable transcript and explicit consent; daily next actions.

These extensions are authorized but not yet implemented. Existing core question retakes do not measure improvement or transfer to unseen equivalent questions.
