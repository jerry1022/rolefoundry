# One-item delivery checkpoints

User request: finish the remaining work one item at a time, compact after each item,
then continue. This tool environment has no conversation-compaction operation.
Saving this file is a handoff checkpoint, not a claim that compaction occurred.

## Item 1 — parallel interview practice forms

Implementation ready for delivery:

- Three authored question forms in English, Traditional Chinese and Japanese.
- The same five competency IDs and skill mappings, with different scenarios.
- `Practice again` chooses the next form; `Repeat core questions` preserves the
  source form and actual role-specific core prompts. Answers, previous coaching,
  reports and practice progress start empty.
- Language, level and role context are preserved and checked by the database.
- Each session stores its immutable question snapshot. Coaching, reports and
  side-by-side comparisons use the actual snapshot and any frozen custom prompts.
- Per-source/mode idempotency keys survive an unsuccessful response, preventing
  a retry from creating a second session.
- Difficulty is not calibrated. The UI describes formative comparisons without
  claiming an ability score or measured improvement.

Validation: 315 unit tests, typecheck, architecture, docs, theme and 2066-label
i18n checks pass. SQL transaction tests pass ownership, active-source rejection,
mode replay protection, form cycling, snapshot stability and account exports.
Six retake browser cases pass across Chromium/Firefox/WebKit; the wider connected
interview suite also passes (15 cases). The alternate case simulates a lost
successful response and verifies the same request key on retry.

Migration: `20261203030000_interview_retake_forms.sql`. Production rollout and
latest CI/deployment identifiers are recorded in the PR and ignored
`.local/latest-delivery.json` once verified. Do not infer remote success from
these local checks alone.

## Next items

1. Durable background notifications and hosting the remaining worker jobs.
2. Hosted sign-in/inbox verification, real administrator bootstrap, source owner
   binding, first crawler run and reviewed publication.
3. Published DeepLearning.AI course metadata; version-specific LunaRoute recipient
   approval, user consent and the first stored production report.

Latest hosted audit on 2026-12-03: zero profiles, verified users and administrators.
Never fabricate an identity, bypass email verification or invent source permissions.
The configured feed registry alone does not constitute a successful crawl.

Active checkout `/tmp/rolefoundry-interview`, branch `feat/ai-interview`, PR #73.
Do not modify the original checkout's user-owned `.env.example` change. Secrets
remain in ignored files/environment variables and must never be printed.
