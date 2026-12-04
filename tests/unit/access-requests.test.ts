import { it, expect } from "vitest";
import {
  accessRequestInput,
  accessReviewInput,
  accessInvitationMessage,
  accessRequestPolicy,
} from "../../src/modules/identity/access-requests";
const input = {
  email: " Applicant@Example.com ",
  locale: "zh-TW",
  policyVersion: accessRequestPolicy,
  contactPermission: true,
};
it("requires explicit contact permission and the current notice without accepting private career content", () => {
  expect(accessRequestInput.parse(input).email).toBe("applicant@example.com");
  for (const change of [
    { contactPermission: false },
    { contactPermission: "true" },
    { policyVersion: "old" },
    { locale: "ko" },
    { email: "a@example.com\r\nBcc: other@example.com" },
    { answer: "private interview" },
    { reason: "free-form private content" },
  ])
    expect(accessRequestInput.safeParse({ ...input, ...change }).success).toBe(false);
  expect(
    accessReviewInput.safeParse({
      expectedOwnerId: crypto.randomUUID(),
      expectedRevision: 1,
      decision: "approve",
    }).success,
  ).toBe(true);
  expect(
    accessReviewInput.safeParse({
      expectedOwnerId: crypto.randomUUID(),
      expectedRevision: 1,
      decision: "approve",
      email: "override@example.com",
    }).success,
  ).toBe(false);
  expect(accessReviewInput.safeParse({ expectedRevision: 1, decision: "approve" }).success).toBe(
    false,
  );
});
it("localizes an approved invitation without placing recipient addresses or tokens in its body or link", () => {
  for (const locale of ["en", "zh-TW", "ja"] as const) {
    const mail = accessInvitationMessage(
      {
        id: crypto.randomUUID(),
        email: "applicant@example.com",
        locale,
        expiresAt: "2026-12-12T00:00:00Z",
      },
      "https://rolefoundry.example",
    );
    expect(mail.text).toContain("https://rolefoundry.example/account/");
    expect(mail.text).toContain("2026-12-12T00:00:00.000Z");
    expect(mail.text).not.toContain("applicant@example.com");
    expect(mail.text).not.toContain("undefined");
  }
});
it("rejects unsafe or non-origin invitation destinations", () => {
  const mail = {
    id: crypto.randomUUID(),
    email: "applicant@example.com",
    locale: "en" as const,
    expiresAt: "2026-12-12T00:00:00Z",
  };
  for (const origin of [
    "javascript:alert(1)",
    "https://attacker@example.com",
    "https://rolefoundry.example/path",
    "https://rolefoundry.example?email=private@example.com",
    "http://public.example",
  ])
    expect(() => accessInvitationMessage(mail, origin)).toThrow();
});
