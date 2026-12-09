import { expect, it } from "vitest";
import {
  recruiterMessage,
  hasMessageNamePlaceholder,
} from "../../src/modules/applications/message-draft";
const role = {
  title: "Authored role",
  company: "Fixture company",
  stage: "Saved" as const,
  note: "PRIVATE NOTE MUST NOT APPEAR",
  confirmationReference: "PRIVATE REFERENCE",
  ownerId: "PRIVATE OWNER",
  resume: { text: "PRIVATE RESUME" },
};
it("produces nine stage/language drafts from public role labels with explicit name placeholders", () => {
  const messages = new Set<string>();
  for (const language of ["en", "zh-TW", "ja"] as const)
    for (const stage of ["Saved", "Applied", "Interview"] as const) {
      const draft = recruiterMessage({ ...role, stage }, language)!;
      expect(draft).toMatchObject({ stage, language });
      expect(draft.subject).toContain(role.title);
      expect(draft.body).toContain(role.company);
      expect(draft.body).toContain(role.title);
      expect(hasMessageNamePlaceholder(draft.body)).toBe(true);
      expect(draft.body.match(/\[.*?\]/g)).toHaveLength(1);
      expect(JSON.stringify(draft)).not.toContain("PRIVATE");
      messages.add(draft.body);
    }
  expect(messages.size).toBe(9);
});
it("adds an opted-in HTTPS work sample to a post-interview thank-you in each language", () => {
  const workSampleUrl = "https://example.com/portfolio/retrieval";
  const interview = { ...role, stage: "Interview" as const, workSampleUrl };
  for (const language of ["en", "zh-TW", "ja"] as const) {
    const usual = recruiterMessage(interview, language)!;
    const thanks = recruiterMessage(interview, language, { purpose: "thanks", workSampleUrl })!;
    expect(usual.body).not.toContain(workSampleUrl);
    expect(thanks.subject).not.toBe(usual.subject);
    expect(thanks.body).toContain(workSampleUrl);
    expect(thanks.body).toContain(role.company);
    expect(thanks.body).not.toContain("PRIVATE");
    expect(hasMessageNamePlaceholder(thanks.body)).toBe(true);
  }
  expect(
    recruiterMessage(role, "en", { purpose: "thanks", workSampleUrl: "http://example.com" }),
  ).toEqual(recruiterMessage(role, "en"));
});
it("uses only the supplied interview time or availability in a localized invitation reply", () => {
  const interview = { ...role, stage: "Interview" as const };
  const confirmedTime = "18 Dec 2026, 14:30 JST";
  const alternativeTimes = "21 Dec, 09:00 or 22 Dec, 11:00 GMT+8";
  for (const language of ["en", "zh-TW", "ja"] as const) {
    const confirm = recruiterMessage(interview, language, {
      purpose: "confirm",
      interviewTiming: `  ${confirmedTime}  `,
    })!;
    const reschedule = recruiterMessage(interview, language, {
      purpose: "reschedule",
      interviewTiming: alternativeTimes,
    })!;
    expect(confirm.body).toContain(confirmedTime);
    expect(reschedule.body).toContain(alternativeTimes);
    expect(reschedule.body).not.toContain(confirmedTime);
    expect(reschedule.subject).not.toBe(confirm.subject);
    for (const reply of [confirm, reschedule]) {
      expect(reply.body).not.toContain("PRIVATE");
      expect(hasMessageNamePlaceholder(reply.body)).toBe(true);
    }
  }
  expect(
    recruiterMessage(interview, "en", { purpose: "confirm", interviewTiming: " " }),
  ).toBeNull();
  expect(
    recruiterMessage(interview, "en", { purpose: "reschedule", interviewTiming: "x".repeat(181) }),
  ).toBeNull();
  expect(
    recruiterMessage(role, "en", { purpose: "confirm", interviewTiming: confirmedTime }),
  ).toEqual(recruiterMessage(role, "en"));
});
it("keeps preparation inquiries separate from reported applications and avoids assuming a completed interview", () => {
  const inquiry = recruiterMessage(role, "en")!.body;
  expect(inquiry).toContain("whether applications are still open");
  expect(inquiry).not.toContain("my application");
  const applied = recruiterMessage({ ...role, stage: "Applied" }, "en")!.body;
  expect(applied).toContain("my application");
  expect(applied).not.toMatch(/\d{4}-\d{2}|interviewed|offer/i);
  const interview = recruiterMessage({ ...role, stage: "Interview" }, "en")!.body;
  expect(interview).toContain("interview process");
  expect(interview).not.toMatch(/thank you for (meeting|speaking)|after (our|the) interview/i);
  for (const stage of ["Offer", "Closed"] as const)
    expect(recruiterMessage({ ...role, stage }, "en")).toBeNull();
});
it("checks only known template placeholders and normalizes subject whitespace without rewriting the body", () => {
  const draft = recruiterMessage({ ...role, title: "Role\nwith spaces" }, "ja")!;
  expect(draft.subject).not.toContain("\n");
  expect(draft.body).toContain("Role\nwith spaces");
  expect(hasMessageNamePlaceholder("A real name and unrelated [context]")).toBe(false);
  for (const text of ["[Your name]", "[你的姓名]", "[お名前]"])
    expect(hasMessageNamePlaceholder(text)).toBe(true);
});
