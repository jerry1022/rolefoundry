import { it, expect, vi, afterEach } from "vitest";
import { publicSiteOrigin } from "../../src/modules/jobs/public-site";
const list = vi.fn();
import { publicRoleSitemap } from "../../src/modules/jobs/sitemap";
const sitemap = () => publicRoleSitemap({ list }, "https://rolefoundry.vercel.app");
afterEach(() => {
  vi.unstubAllEnvs();
  list.mockReset();
});
it("uses only a configured HTTPS origin without userinfo, paths or private query strings", () => {
  vi.stubEnv("ROLEFOUNDRY_PUBLIC_ORIGIN", "https://careers.example.com");
  expect(publicSiteOrigin()).toBe("https://careers.example.com");
  for (const value of [
    "http://careers.example.com",
    "https://user:secret@example.com",
    "https://example.com/?token=private",
    "https://example.com/#private",
    "https://example.com/path/",
  ]) {
    vi.stubEnv("ROLEFOUNDRY_PUBLIC_ORIGIN", value);
    expect(() => publicSiteOrigin()).toThrow();
  }
});
it("follows catalog pagination, excludes demo and expired roles and avoids duplicate sitemap entries", async () => {
  vi.stubEnv("NEXT_PUBLIC_CATALOG_ENABLED", "true");
  const job = (id: string, isDemo = false, expiresAt: string | null = null) => ({
    id,
    sources: [{ isDemo }],
    expiresAt,
  });
  list
    .mockResolvedValueOnce({
      revision: 1,
      nextCursor: "next",
      data: [job("one"), job("demo", true), job("expired", false, "2000-01-01T00:00:00Z")],
    })
    .mockResolvedValueOnce({ revision: 1, nextCursor: null, data: [job("one"), job("two")] });
  const entries = await sitemap();
  expect(entries.filter((e) => e.url.includes("/roles/")).map((e) => e.url)).toEqual([
    "https://rolefoundry.vercel.app/roles/one/",
    "https://rolefoundry.vercel.app/roles/two/",
  ]);
  expect(list.mock.calls[1][0]).toMatchObject({ cursor: "next", limit: 50 });
});
it("rejects an inconsistent or looping sitemap scan instead of claiming it succeeded", async () => {
  vi.stubEnv("NEXT_PUBLIC_CATALOG_ENABLED", "true");
  list
    .mockResolvedValueOnce({ revision: 1, nextCursor: "next", data: [] })
    .mockResolvedValueOnce({ revision: 2, nextCursor: null, data: [] });
  await expect(sitemap()).rejects.toThrow("Catalog changed");
  list.mockResolvedValue({ revision: 1, nextCursor: "loop", data: [] });
  await expect(sitemap()).rejects.toThrow("Repeated sitemap cursor");
});
