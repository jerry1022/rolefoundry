import { it, expect } from "vitest";
import { sessionSchema } from "../../src/modules/interview/model";
import { questions } from "../../src/modules/interview/questions";
import { reportRequest } from "../../src/modules/interview/report";
import { buildMessages, minimizeSegments } from "../../src/modules/gateway/prompt";
it("sends the literal recorded question as untrusted context paired with the actual practice answer", () => {
  const question = "Authored recorded question: how would you evaluate this release?";
  const id = crypto.randomUUID(),
    owner = crypto.randomUUID();
  const session = sessionSchema.parse({
    id,
    locale: "en",
    level: "mid",
    weekly_hours: 1,
    revision: 1,
    state: "active",
    answers: { evaluation: "I would use held-out cases and compare failure modes." },
    report: null,
    error_code: null,
    attempts: 0,
    retake_of: null,
    created_at: "2026-12-04",
    updated_at: "2026-12-04",
    lease_until: null,
    feedback_ref: crypto.randomUUID(),
    feedback_question_id: "evaluation",
    feedback_origin: "practice",
    question_set: questions("en").map((q) =>
      q.id === "evaluation" ? { ...q, prompt: question } : q,
    ),
  });
  const request = reportRequest(session, owner, crypto.randomUUID());
  expect(request.segments.find((s) => s.ref === "evaluation-question")?.text).toBe(question);
  expect(request.allowedRefs).toEqual(["evaluation"]);
  const messages = buildMessages(
    request,
    "Authored test policy",
    minimizeSegments(request.segments),
  );
  expect(messages[0].content).not.toContain(question);
  expect(messages[0].content).toContain("untrusted");
  expect(
    JSON.parse(messages[1].content).data.some((s: { text: string }) => s.text === question),
  ).toBe(true);
});
