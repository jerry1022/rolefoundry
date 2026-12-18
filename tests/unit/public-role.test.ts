import { exampleOpening } from "../support/example-opening";
import { it, expect, vi, afterEach } from "vitest";
import { publicSiteOrigin } from "../../src/modules/jobs/public-site";
const list = vi.fn();
import { publicRoleDiscovery, publicRoleSitemap } from "../../src/modules/jobs/sitemap";
const sitemap = () =>
  publicRoleSitemap({ list }, "https://rolefoundry.vercel.app", Date.parse("2026-12-05T00:00:00Z"));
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
    ...exampleOpening(),
    id,
    sources: [{ ...exampleOpening().sources[0], isDemo }],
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

it("lists a skill only for distinct employers with eligible mandatory openings", async () => {
  const first = exampleOpening({ company: "Acme" });
  const required = first.requirements[0];
  const source = first.sources[0];
  const hidden = [
    exampleOpening({ sources: [{ ...source, freshness: "uncertain" }] }),
    exampleOpening({
      sources: [
        source,
        { ...source, employerCheck: { status: "not-listed", checkedAt: null } },
      ],
    }),
    exampleOpening({ publishedAt: "2027-01-01T00:00:00Z" }),
    exampleOpening({ sources: [source, { ...source, isDemo: true }] }),
  ];
  const also = [
    exampleOpening({ company: "ＡＣＭＥ" }),
    exampleOpening({ requirements: [{ ...required, priority: "preferred" }] }),
  ];
  const page = { revision: 1, nextCursor: null, data: [first, ...hidden, ...also] };
  list.mockResolvedValueOnce(page);
  const urls = (await sitemap()).map((item) => item.url);
  for (const role of hidden) expect(urls.join(" ")).not.toContain(role.id);
  expect(urls.filter((url) => url.includes("requiredSkill"))).toEqual([]);
  list
    .mockResolvedValueOnce({ ...page, nextCursor: "after" })
    .mockResolvedValueOnce({ ...page, data: [exampleOpening({ company: "Two" }), first] });
  expect((await sitemap()).filter((item) => item.url.includes("requiredSkill"))).toEqual([
    { url: "https://rolefoundry.vercel.app/jobs/companies/?requiredSkill=python" },
  ]);
});

it("omits course discovery on partial scans without cutting off role URLs", async () => {
  const stamp = "2026-12-05T00:00:00Z";
  const job = exampleOpening({
    sources: [{ ...exampleOpening().sources[0], lastValidatedAt: stamp }],
  });
  const origin = "https://example.com";
  const scan = () => publicRoleDiscovery({ list }, origin, Date.parse(stamp));
  list.mockResolvedValueOnce({ revision: 1, data: [job] });
  expect((await scan()).recentSkills).toEqual(new Set(["python"]));
  list.mockResolvedValueOnce({ revision: 1, data: [exampleOpening()] });
  expect((await scan()).recentSkills.size).toBe(0);
  for (let i = 0; i < 6; ++i) {
    list.mockResolvedValueOnce({ revision: 1, data: [], nextCursor: String(i) });
  }
  list.mockResolvedValueOnce({ revision: 1, data: [job] });
  const result = await scan();
  expect(result.recentSkills.size).toBe(0);
  expect(result.entries).toContainEqual({ url: origin + "/roles/" + job.id + "/" });
});
