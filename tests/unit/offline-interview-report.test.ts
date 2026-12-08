import { it, expect } from "vitest";
import { offlineLessonReportFixture, offlineReportFixture } from "../support/offline-report";
import { offlineInterviewReport } from "../../src/modules/interview/offline-report";
const t = (key: string, vars?: Record<string, string | number>) =>
  key.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? k));
it("keeps the original quoted feedback and plan, excluding full answers and unrelated private fields", () => {
  const session = offlineReportFixture(),
    text = offlineInterviewReport(session, t)!;
  for (const value of [
    session.report!.feedback.reviews[0].quote,
    "Explain the chosen metric.\nCompare failures.",
    "Authored role-specific project question",
    "Week 1 · 30 minutes",
    session.report!.courses[0].url,
  ])
    expect(text).toContain(value);
  for (const value of [
    session.id,
    session.report!.courses[0].id,
    "Full answer stays private.",
    "Hidden",
    session.practice["0"].evidenceUrl,
  ])
    expect(text).not.toContain(value);
  expect(text).toContain("no ability score is assigned");
  expect(text).not.toContain("Study recommended for this answer");
});
it("uses the snapshotted follow-up for a follow-up review and accepts minimized contact quotes", () => {
  const session = offlineReportFixture();
  session.answers["project-followup"] = "Contact private@example.com for an example.";
  session.report!.feedback.reviews = [
    {
      ...session.report!.feedback.reviews[0],
      answerRef: "project-followup",
      quote: "Contact [email removed] for an example.",
    },
  ];
  const text = offlineInterviewReport(session, t)!;
  expect(text).toContain("Authored follow-up");
  expect(text).toContain("[email removed]");
  expect(text).not.toContain("private@example.com");
});
it("does not export unfinished, missing, ungrounded or unknown-answer reports", () => {
  const session = offlineReportFixture();
  expect(offlineInterviewReport({ ...session, state: "sealed" }, t)).toBeNull();
  expect(offlineInterviewReport({ ...session, report: null }, t)).toBeNull();
  session.report!.feedback.reviews[0].quote = "Invented achievement";
  expect(offlineInterviewReport(session, t)).toBeNull();
  session.report!.feedback.reviews[0].answerRef = "unknown";
  expect(offlineInterviewReport(session, t)).toBeNull();
});
it("keeps source content unchanged when section labels are localized and reports a missing catalog explicitly", () => {
  const session = offlineReportFixture();
  session.report!.courses = [];
  const text = offlineInterviewReport(session, (key) => `中文：${key}`)!;
  expect(text).toContain("中文：Your practice report");
  expect(text).toContain("具体例がある。");
  expect(text).toContain("No matching published DeepLearning.AI resource is available yet.");
});

it("exports the verified lesson and exercise, keeping the official Q&A outside the private practice task", () => {
  const session = offlineLessonReportFixture();
  const text = offlineInterviewReport(session, t)!;
  const [plan, resources] = text.split("Resources for your gaps");
  const [feedback] = plan.split("Coverage and limits");
  expect(feedback).toContain(
    "Study recommended for this answer\nAuthored public resource · Adding structure to your evaluations · 7 minutes",
  );
  expect(plan).toContain("Study 7 min · Practice 23 min");
  expect(plan).toContain("Recommended lesson · Adding structure to your evaluations");
  expect(plan).toContain("Evaluate two versions of one agent step on five fixed cases.");
  expect(plan).toContain(
    "Keep the example and the observed result for each case in a short README.",
  );
  expect(plan).toContain("Practice with one concrete failure case.");
  expect(resources).toContain(
    "DeepLearning.AI course Q&A\nhttps://community.deeplearning.ai/c/short-course-q-a/evaluating-ai-agents/504",
  );
  expect(text).not.toContain(session.practice["0"].evidenceUrl);

  session.report!.plan[0].lesson = "model-graded-evals";
  const mismatched = offlineInterviewReport(session, t)!;
  expect(mismatched).not.toContain("Recommended lesson");
  expect(mismatched).toContain(
    "Study recommended for this answer\nAuthored public resource · 7 minutes",
  );
  expect(mismatched).toContain("Study 7 min · Practice 23 min");
  expect(mismatched).toContain("Practice with one concrete failure case.");

  session.report!.courses[0].url = "https://www.deeplearning.ai/courses/evaluating-ai-agents-other";
  expect(offlineInterviewReport(session, t)).not.toContain("DeepLearning.AI course Q&A");
});
