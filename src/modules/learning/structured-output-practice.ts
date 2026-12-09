import { z } from "zod";

const supportTicket = z.strictObject({
  ticket_id: z.string().regex(/^T-[0-9]{3}$/),
  queue: z.enum(["billing", "technical"]),
  urgent: z.boolean(),
});

export const structuredOutputPracticeCases = [
  '{"ticket_id":"T-101","queue":"billing","urgent":false}',
  '{"ticket_id":"T-102","queue":"technical"}',
  '{"ticket_id":"T-103","queue":"technical","urgent":"false"}',
  '{"ticket_id":"T-104","queue":"other","urgent":true}',
  '{"ticket_id":"T-105","queue":"billing","urgent":false,"approved_refund":true}',
  '{"ticket_id":"T-106","queue":"billing","urgent":',
] as const;

type TicketIssue = "json" | "object" | "ticket_id" | "queue" | "urgent" | "extra";

export function checkStructuredOutput(payload: string): {
  parsed: boolean;
  accepted: boolean;
  issues: TicketIssue[];
} {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return { parsed: false, accepted: false, issues: ["json"] };
  }
  const result = supportTicket.safeParse(value);
  const issues = new Set<TicketIssue>();
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if (field === "ticket_id" || field === "queue" || field === "urgent") issues.add(field);
      else issues.add(issue.code === "unrecognized_keys" ? "extra" : "object");
    }
  }
  return { parsed: true, accepted: result.success, issues: Array.from(issues) };
}
