import { describe, it, expect } from "vitest";
import { applicationAgenda, agendaCalendar } from "../../src/modules/applications/agenda";
import { applicationSchema } from "../../src/modules/applications/model";
import { coachingRequest, coachingSpec } from "../../src/modules/interview/coaching";
import { sessionSchema, questionIds } from "../../src/modules/interview/model";
import { reportRequest } from "../../src/modules/interview/report";
import { showcaseContent } from "../../src/modules/profile/showcase";
const uuid = "00000000-0000-4000-8000-000000000001";
const session = sessionSchema.parse({
  id: uuid,
  locale: "zh-TW",
  level: "mid",
  weekly_hours: 3,
  revision: 2,
  state: "active",
  answers: { project: "I compared retrieval precision with a fixed evaluation set." },
  report: null,
  error_code: null,
  attempts: 0,
  retake_of: null,
  created_at: "2026-12-03T00:00:00Z",
  updated_at: "2026-12-03T00:00:00Z",
  lease_until: null,
  role_context: "Build reliable RAG applications with offline evaluation.",
});
describe("career workspace", () => {
  it("derives dated reminders only from explicit incomplete follow-ups", () => {
    const a = applicationSchema.parse({
      id: uuid,
      ownerId: uuid,
      revision: 1,
      cycle: 1,
      jobId: uuid,
      jobVersionId: uuid,
      title: "RAG engineer",
      company: "Example",
      sources: [],
      available: true,
      stage: "Saved",
      note: "",
      confirmationReference: null,
      resume: null,
      followUps: [
        {
          id: uuid,
          title: "Ask about timeline",
          dueAt: "2026-12-05T01:00:00Z",
          completed: false,
          createdAt: "2026-12-03T00:00:00Z",
        },
      ],
      createdAt: "2026-12-03T00:00:00Z",
      updatedAt: "2026-12-03T00:00:00Z",
    });
    expect(applicationAgenda([a])).toHaveLength(1);
    expect(applicationAgenda([a])[0].href).toBe(
      `/applications/?application=${uuid}&followup=${uuid}`,
    );
    expect(
      applicationAgenda([{ ...a, followUps: [{ ...a.followUps[0], completed: true }] }]),
    ).toEqual([]);
    expect(applicationAgenda([a], new Set([uuid])).map((r) => r.kind)).toEqual([
      "followup",
      "change",
    ]);
    expect(
      applicationAgenda([{ ...a, available: false }]).some(
        (r) => r.kind === "source" && r.due === null,
      ),
    ).toBe(true);
    expect(
      applicationAgenda([{ ...a, available: false }]).find((r) => r.kind === "source")?.href,
    ).toBe(`/applications/?application=${uuid}`);
  });
  it("escapes calendar injection and folds multibyte lines within 75 bytes", () => {
    const ics = agendaCalendar(
      [
        {
          id: "test",
          applicationId: uuid,
          title: "面試".repeat(60) + "\r\nBEGIN:VALARM",
          detail: "a,b;c\\d",
          due: "2026-12-05T01:00:00Z",
          href: "/applications/",
          kind: "followup",
        },
      ],
      "2026-12-03T00:00:00Z",
    );
    expect(ics).toContain("DTSTART:20261205T010000Z");
    expect(ics.match(/^BEGIN:VALARM\r$/gm)).toHaveLength(1);
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics).toContain("a\\,b\\;c\\\\d");
    expect(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(
      true,
    );
  });
  it("requires coaching to quote its own answer and preserve its question ID", () => {
    const req = coachingRequest(
      session,
      { expectedRevision: 2, kind: "followup", question: "project" },
      uuid,
      uuid,
    );
    const q = {
      id: "project" as const,
      prompt: "Which baseline did you compare?",
      quote: "retrieval precision",
      hint: "Describe your actual baseline and measured difference.",
    };
    expect(coachingSpec.verify!({ questions: [q] }, req)).toBe(true);
    expect(
      coachingSpec.verify!({ questions: [{ ...q, quote: "I increased revenue 50%" }] }, req),
    ).toBe(false);
    expect(coachingSpec.verify!({ questions: [{ ...q, id: "safety" }] }, req)).toBe(false);
    expect(coachingSpec.verify!({ questions: [q, q] }, req)).toBe(false);
  });
  it("requires exactly five distinct role questions quoting the supplied job", () => {
    const req = coachingRequest(
      session,
      { expectedRevision: 2, kind: "questions", question: "project" },
      uuid,
      uuid,
    );
    const questions = questionIds.map((id) => ({
      id,
      prompt: "How would you evaluate this system?",
      quote: "offline evaluation",
      hint: "Use a concrete, clearly labeled example.",
    }));
    expect(coachingSpec.verify!({ questions }, req)).toBe(true);
    expect(coachingSpec.verify!({ questions: questions.slice(0, 4) }, req)).toBe(false);
    expect(
      coachingSpec.verify!({ questions: questions.map((q) => ({ ...q, id: "project" })) }, req),
    ).toBe(false);
  });
  it("reports the actual frozen questions and follow-ups", () => {
    const req = reportRequest(
      {
        ...session,
        custom_questions: {
          project: { prompt: "Tailored project question", hint: "hint", quote: "quote" },
        },
        coaching: { project: { prompt: "Specific follow-up", hint: "hint", quote: "quote" } },
        answers: { ...session.answers, "project-followup": "I used a fixed baseline." },
      },
      uuid,
      uuid,
    );
    expect(req.segments.find((s) => s.ref === "project-question")?.text).toBe(
      "Tailored project question",
    );
    expect(req.segments.find((s) => s.ref === "project-followup-question")?.text).toBe(
      "Specific follow-up",
    );
  });
  it("only allows curated public content and safe project links", () => {
    const content = {
      title: "My work",
      bio: "",
      skills: ["rag"],
      projects: [{ title: "Search", summary: "A demo", url: "https://example.com" }],
    };
    expect(showcaseContent.safeParse(content).success).toBe(true);
    expect(showcaseContent.safeParse({ ...content, answers: session.answers }).success).toBe(false);
    expect(
      showcaseContent.safeParse({
        ...content,
        projects: [{ ...content.projects[0], url: "https://user:secret@example.com" }],
      }).success,
    ).toBe(false);
    expect(
      showcaseContent.safeParse({
        ...content,
        projects: [{ ...content.projects[0], url: "javascript:alert(1)" }],
      }).success,
    ).toBe(false);
  });
});
