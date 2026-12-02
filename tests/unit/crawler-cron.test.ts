import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  requireCrawlerSecret,
  runScheduledCrawler,
} from "../../src/modules/ingestion/adapters/cron";
const secret = "test-only-cron-secret-000000000000000000";
afterEach(() => vi.unstubAllEnvs());
describe("scheduled crawler admission", () => {
  it("denies missing, short and incorrect credentials before any database work", () => {
    const request = (value: string) =>
      new Request("https://example.com/api/v1/admin/imports/cron", {
        headers: { authorization: value },
      });
    expect(() => requireCrawlerSecret(request(`Bearer ${secret}`), undefined)).toThrow();
    expect(() => requireCrawlerSecret(request("Bearer short"), "short")).toThrow();
    expect(() => requireCrawlerSecret(request(`Bearer ${secret.slice(0, -1)}x`), secret)).toThrow();
    expect(() => requireCrawlerSecret(request(secret), secret)).toThrow();
    expect(() => requireCrawlerSecret(request(`Bearer ${secret}`), secret)).not.toThrow();
  });
  it("reports unconfigured sources honestly and performs no external fetch", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    vi.stubEnv("ROLEFOUNDRY_APPROVED_FEEDS", "[]");
    const request = new Request("https://example.com/api/v1/admin/imports/cron", {
      headers: { authorization: `Bearer ${secret}` },
    });
    expect(await runScheduledCrawler(request)).toEqual({
      configuredFeeds: 0,
      scheduled: 0,
      processed: 0,
      status: "no-sources",
    });
  });
});
