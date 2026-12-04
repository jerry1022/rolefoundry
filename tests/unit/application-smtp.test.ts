import { it, expect, vi, afterEach } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("nodemailer", () => ({ createTransport: vi.fn(() => ({ sendMail: vi.fn() })) }));
import { createTransport } from "nodemailer";
import { applicationSmtp } from "../../src/modules/platform/smtp";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
function configured() {
  for (const [k, v] of Object.entries({
    ROLEFOUNDRY_NOTIFICATIONS_ENABLED: "true",
    SMTP_HOST: "smtp.example.invalid",
    SMTP_PORT: "587",
    SMTP_USER: "synthetic-user",
    SMTP_PASSWORD: "synthetic-secret",
    SMTP_FROM: "sender@example.invalid",
    ROLEFOUNDRY_APP_ORIGIN: "https://rolefoundry.example",
  }))
    vi.stubEnv(k, v);
}
it("preserves TLS, timeouts and restricted content access for configured SMTP", () => {
  configured();
  expect(applicationSmtp()?.origin).toBe("https://rolefoundry.example");
  expect(createTransport).toHaveBeenCalledWith(
    expect.objectContaining({
      port: 587,
      secure: false,
      requireTLS: true,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 30000,
      logger: false,
      debug: false,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  );
  vi.stubEnv("SMTP_PORT", "465");
  applicationSmtp();
  expect(createTransport).toHaveBeenLastCalledWith(
    expect.objectContaining({ port: 465, secure: true, requireTLS: true }),
  );
});
it("does not construct a sender while notifications are disabled", () => {
  configured();
  vi.stubEnv("ROLEFOUNDRY_NOTIFICATIONS_ENABLED", "false");
  expect(applicationSmtp()).toBeNull();
  expect(createTransport).not.toHaveBeenCalled();
});
it("rejects unsupported ports or insecure public origins without disclosing credentials", () => {
  configured();
  vi.stubEnv("SMTP_PORT", "2525");
  try {
    applicationSmtp();
    throw Error("Expected invalid configuration");
  } catch (error) {
    expect(String(error)).toContain("configuration is invalid");
    expect(String(error)).not.toContain("synthetic-secret");
  }
  vi.stubEnv("SMTP_PORT", "587");
  vi.stubEnv("ROLEFOUNDRY_APP_ORIGIN", "http://rolefoundry.example");
  expect(() => applicationSmtp()).toThrow("configuration is invalid");
  expect(createTransport).not.toHaveBeenCalled();
});
