import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { digestMessage, notificationInput } from "../../src/modules/notifications/model";
import { smtpOutcome } from "../../src/modules/notifications/adapters/delivery";
describe("background email reminders", () => {
  it("localizes minimal counts without exposing private text", () => {
    for (const locale of ["en", "zh-TW", "ja"] as const) {
      const message = digestMessage(
        {
          id: crypto.randomUUID(),
          email: "owner@example.com",
          locale,
          counts: { followups: 2, jobChanges: 1, newJobs: 0, radarMatches: 3 },
        },
        "https://rolefoundry.example",
      );
      expect(message.text).toContain("https://rolefoundry.example/workspace/#reminders");
      expect(message.text).toContain("#email-reminders");
      expect(message.text).toContain("https://rolefoundry.example/radar/#saved-radar-searches");
      expect(message.text).not.toContain("owner@example.com");
      expect(message.subject).not.toContain("undefined");
    }
  });
  it("retries only errors preceding SMTP DATA", () => {
    expect(smtpOutcome({ command: "CONN" })).toBe("retry");
    expect(smtpOutcome({ code: "EDNS" })).toBe("retry");
    expect(smtpOutcome({ command: "RCPT TO" })).toBe("retry");
    expect(smtpOutcome({ command: "DATA", code: "ETIMEDOUT" })).toBe("unknown");
    expect(smtpOutcome(new Error("socket closed after send"))).toBe("unknown");
  });
  it("rejects arbitrary recipients and string booleans in preferences", () => {
    const value = {
      expectedRevision: 0,
      enabled: true,
      locale: "en",
      followups: true,
      jobChanges: true,
      newJobs: false,
    };
    expect(notificationInput.safeParse({ ...value, email: "other@example.com" }).success).toBe(
      false,
    );
    expect(notificationInput.safeParse({ ...value, enabled: "true" }).success).toBe(false);
    const id = crypto.randomUUID();
    expect(
      notificationInput.safeParse({ ...value, radarSearchIds: [id, id.toUpperCase()] }).success,
    ).toBe(false);
  });
});
