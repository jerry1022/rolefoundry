# Owner-reported application outcomes

The `/outcomes/` workspace reads all retained application cycles (the tracker
caps each owner at 500), rather than treating the first history page as the
whole dataset. The cohort requires an actual recorded `Applied` stage event.
Interview and offer counts require their own later stage events in the same
cycle. An offer does not imply an interview; a missing event is not rejection.

Owners explicitly record channel, reply status and the confirmed resume
version actually used. The tracker currently selected resume is not treated
as submitted history. Unknown replies stay outside the reply denominator;
interview and offer denominators include all recorded Applied cycles. Counts
remain visible below ten records, while percentages are withheld. Different
dates and follow-up periods mean comparisons do not establish causation.

Migration `20261204020000_application_outcomes.sql` exposes owner-scoped reads
and optimistic attribution edits with no direct authenticated table access.
Resume ownership is checked in the transaction; deleted versions become
unknown. Account exports include the outcome collection. Deleting an
application cascades its context and uses existing export invalidation.
No application, message, stage change or external AI request is triggered.

Validation covers full histories beyond a page, milestone order, owner
isolation, raw-table denial, revision conflicts, private export inclusion,
unknown denominators and mobile editing/reload using authored fixtures.
