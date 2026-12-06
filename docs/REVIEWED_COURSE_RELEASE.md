# Reviewed DeepLearning.AI references

The initial live content release contains 30 independently curated official
DeepLearning.AI references. Its source manifest is
[`data/courses/deeplearning-ai-2026-12-03.json`](../data/courses/deeplearning-ai-2026-12-03.json).
Each record includes the canonical official URL, observed HTTP status/time and
page SHA-256, plus a typed course draft. Official resource names, visible levels,
language and displayed total duration were checked on the live pages. Search
snippets can have older durations and are not the duration source. A successful
page fetch proves the public catalog page is available; it does not guarantee
enrollment, pricing, account access or course completion.

The [production engineering addendum](../data/courses/deeplearning-ai-2026-12-06.json)
adds five independently reviewed references for data pipelines, model training,
inference benchmarks and agent reliability. It uses the same source record and
adds only new course keys. PyTorch and vLLM are searchable by course title.
Their drafts map to model evaluation in the current skill dictionary.

The [applied systems addendum](../data/courses/deeplearning-ai-2026-12-06-applied-systems.json)
adds three short courses on live voice agents, agent memory and retrieval quality.
Their practice tasks ask candidates to demonstrate interruptions and tool failures,
handle stale memory, or compare search rankings with a repeatable set of queries.

The [product practice addendum](../data/courses/deeplearning-ai-2026-12-06-product-practice.json)
covers prototyping, technical trade-offs and project scoping for the project and
collaboration interview competencies. Each independent practice exercise takes
30 minutes or less. The full-course filters use the displayed official duration.

Summaries, nine-skill mappings, suggested prerequisites and independent practice
exercises are RoleFoundry editorial guidance. They are not official provider
outcomes or certification. No lessons or syllabus bodies are stored. The public
source summary distinguishes resource ownership from our learning guidance and
does not claim a partnership or a redistribution license. The source policy
records this limited operator decision; it does not grant third-party rights.

The content release is separate from schema migrations so development/CI stacks
retain their isolated authored fixtures. It uses reviewed operator SQL with a
null audit actor, explicitly identified as an operator-assisted content release.
It never creates a fake signed-in administrator or grants owner consent.
Application administrator changes continue to require a verified real account.

```bash
# Schema/provenance shape only; no network check or database mutation.
node --import tsx scripts/prepare-course-release.ts --check
# Requires each actual page observation to be less than 24 hours old.
node --import tsx scripts/prepare-course-release.ts
# Prepare only the five addendum records with their own fresh observations.
node --import tsx scripts/prepare-course-release.ts data/courses/deeplearning-ai-2026-12-06.json
# Prepare only the three applied systems references.
node --import tsx scripts/prepare-course-release.ts data/courses/deeplearning-ai-2026-12-06-applied-systems.json
# Prepare the product practice references.
node --import tsx scripts/prepare-course-release.ts data/courses/deeplearning-ai-2026-12-06-product-practice.json
# First rehearse the generated SQL inside a local BEGIN/ROLLBACK transaction.
# Then apply to the explicitly selected hosted project:
npx supabase db query --remote=<reviewed-project-ref> --file .local/reviewed-course-release.sql --yes
```

The generated release locks catalog/dictionary/course administration in their
established order, registers official `/specializations/` URLs alongside the
existing course paths, validates every draft through the database contract,
writes immutable versions, and records review/publication audit events. Exact
replays skip identical records. A conflicting source or edited existing draft
fails atomically instead of overwriting an administrator's work. Review dates
remain the actual page-observation times. Normal review-expiry, retirement and
source-revocation rules remain in force. New releases require refreshed evidence.

Interview recommendations query the saved question competencies behind up to three
actionable feedback priorities. Each distinct competency uses at most five pages and
the lookups share a four-second deadline. Only available, non-demo DeepLearning.AI
resources can enter the report. An incomplete lookup is labeled in the report and
TXT export. If the catalog is unavailable, the original feedback and practice tasks
remain usable. Course links come from published catalog versions, and historical
reports retain their exact references. The general learning UI
also needs the deployed catalog feature flag; published database records alone
do not prove that browser feature is enabled.

The administrator's **Course translations** panel includes prepared Japanese drafts
for six published references across the three career tracks. Selecting one reads
the current course and checks its identity, official URL and exact version before
filling the editor. An administrator reviews the draft and enters a review note
before saving. The draft list itself is never included in public course JSON.
