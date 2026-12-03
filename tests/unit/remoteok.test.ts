import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createRemoteOKAdapter } from "../../src/modules/ingestion/crawl/adapters/remoteok";
import { crawlEnvelope } from "../../src/modules/ingestion/crawl/envelope";
import type { CrawlContext } from "../../src/modules/ingestion/crawl/model";
const legal = "Authored fixture terms: credit the test source and link its original postings.";
const adapter = createRemoteOKAdapter(createHash("sha256").update(legal).digest("hex"));
const posting = {
  id: "123",
  position: "Senior AI Engineer",
  company: "Authored Example",
  location: "Taiwan",
  url: "https://remoteok.com/remote-jobs/authored-123",
  description:
    "<h2>About the role</h2><p>Build retrieval applications.</p><h2>Requirements</h2><ul><li>Python experience</li></ul>",
  salary_min: 100000,
  company_logo: "https://example.invalid/logo.png",
};
const raw = (items: unknown[] = [posting], terms = legal) =>
  JSON.stringify([{ legal: terms }, ...items]);
describe("approved Remote OK retrieval", () => {
  it("binds the parser to the reviewed terms and rejects changed or missing notices", () => {
    expect(() => adapter.parse(raw([], `${legal} Changed usage restrictions.`))).toThrow();
    expect(() => adapter.parse(JSON.stringify([posting]))).toThrow();
    expect(adapter.parse(raw([], `  ${legal} \n `)).postings).toEqual([]);
  });
  it("keeps the canonical attributed URL and known facts without logos or guessed pay units", () => {
    const parsed = adapter.parse(raw());
    expect(parsed.postings[0]).toMatchObject({
      externalId: "123",
      company: "Authored Example",
      workplace: "Remote",
      salary: null,
      url: posting.url,
    });
    expect(parsed.postings[0]).not.toHaveProperty("company_logo");
    expect(parsed.postings[0]).not.toHaveProperty("apply_url");
    expect(
      adapter.parse(raw([{ ...posting, url: "https://other.example/apply" }])).postings,
    ).toEqual([]);
  });
  it("does not turn a recent-window disappearance into a closure", () => {
    const context: CrawlContext = {
      company: null,
      allowedHosts: ["remoteok.com"],
      permittedFields: ["title", "company", "track", "specialization", "summary", "requirements"],
      allowClosure: true,
      closeMissing: true,
      known: [
        { externalId: "gone", url: "https://remoteok.com/remote-jobs/gone", lastSeenAt: null },
      ],
      sealed: [],
      dictionary: {
        version: 1,
        createdAt: "2026-12-03T00:00:00Z",
        skills: [],
        aliases: [],
        relations: [],
        trackSkills: [],
      },
    };
    const result = crawlEnvelope(adapter.parse(raw()), context);
    expect(result.summary.closures).toBe(0);
    expect(result.records.some((r) => r.state === "closed")).toBe(false);
  });
  it("drops the provider's tracking footer instead of copying its IP-derived marker", () => {
    const result = adapter.parse(
      raw([
        {
          ...posting,
          description:
            posting.description +
            "<br/><br/>Please mention the word EXAMPLE and tag PRIVATE_MARKER when applying.",
        },
      ]),
    );
    expect(result.postings[0].descriptionHtml).toBe(posting.description);
    expect(result.postings[0].descriptionHtml).not.toContain("PRIVATE_MARKER");
  });
});
