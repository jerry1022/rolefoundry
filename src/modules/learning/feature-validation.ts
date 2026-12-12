export type DraftRule = { permission: boolean; approved: boolean; threshold: number };

// Integer scores let the baseline's > 80 be expressed as a minimum of 81.
export const originalDraftRule: DraftRule = { permission: false, approved: true, threshold: 81 };

type Ticket = {
  id: string;
  permission: boolean;
  approved: boolean;
  score: number;
  expected: boolean;
};

// These expected outcomes are fixed independently of the candidate rule.
// Keep the offline exercise in public/resources/rolefoundry-acceptance-tests.py in sync.
export const acceptanceCases: readonly Ticket[] = [
  { id: "A", permission: true, approved: true, score: 92, expected: true },
  { id: "B", permission: true, approved: true, score: 79, expected: false },
  { id: "C", permission: true, approved: true, score: 80, expected: true },
  { id: "D", permission: false, approved: true, score: 95, expected: false },
  { id: "E", permission: true, approved: false, score: 92, expected: false },
  { id: "F", permission: false, approved: false, score: 100, expected: false },
];

function suggestsDraft(ticket: Ticket, rule: DraftRule) {
  return (
    (!rule.permission || ticket.permission) &&
    (!rule.approved || ticket.approved) &&
    ticket.score >= rule.threshold
  );
}

export function compareDraftRules(rule: DraftRule) {
  const rows = acceptanceCases.map((ticket) => ({
    ...ticket,
    baseline: suggestsDraft(ticket, originalDraftRule),
    candidate: suggestsDraft(ticket, rule),
  }));
  const failures = rows.filter((row) => row.expected !== row.candidate);
  return {
    rows,
    baselinePassed: rows.filter((row) => row.expected === row.baseline).length,
    passed: rows.length - failures.length,
    misses: failures.map((row) => row.id),
    regressions: failures.filter((row) => row.baseline === row.expected).map((row) => row.id),
  };
}
