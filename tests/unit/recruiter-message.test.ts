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
      expect(JSON.stringify(draft)).not.toContain("PRIVATE");
      messages.add(draft.body);
    }
  expect(messages.size).toBe(9);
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
