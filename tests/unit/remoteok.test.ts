import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createRemoteOKAdapter } from "../../src/modules/ingestion/crawl/adapters/remoteok";
import { crawlEnvelope } from "../../src/modules/ingestion/crawl/envelope";
import type { CrawlContext } from "../../src/modules/ingestion/crawl/model";
import { exampleOpening } from "../support/example-opening";
import { remoteOkText } from "../../src/modules/jobs/remoteok-text";
import { publishedJobSchema } from "../../src/modules/jobs/model";
import { companySnapshotSchema } from "../../src/modules/jobs/company-snapshot";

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

describe("Remote OK text fidelity", () => {
  const misread = (s: string) => Buffer.from(s, "utf8").toString("latin1");
  it("decodes mixed-language fields before whitespace normalization and keeps the URL and terms untouched", () => {
    const [row] = adapter.parse(
      raw([
        {
          ...posting,
          position: "工程師 " + misread("–") + " Zürich",
          location: misread("São Paulo"),
          company: misread("Café™"),
          description:
            "<p>開発 " +
            misread("team’s work — مرحبا 👩‍💻") +
            " 日本語</p><br><br>Please mention the word hidden",
        },
      ]),
    ).postings;
    expect(row).toMatchObject({
      title: "工程師 – Zürich",
      company: "Café™",
      location: "São Paulo",
      url: posting.url,
      descriptionHtml: "<p>開発 team’s work — مرحبا 👩‍💻 日本語</p>",
    });
  });
  it("preserves valid text, ambiguous and incomplete runs, malformed input and directional controls", () => {
    expect(remoteOkText("×© " + misread("–"))).toBe("×© –");
    for (const input of [
      "Âge • 日本語 © 2026 中文 🧑‍💻",
      "À la carte",
      "×©",
      "â\u0080",
      "à\u0080\u0080",
      misread("\u202e"),
    ])
      expect(remoteOkText(input)).toBe(input);
  });
  it("repairs only Remote OK projections, preserving versions, attribution and reviewed translations", () => {
    const job = exampleOpening();
    const title = "工程師 " + misread("–") + " ML";
    const term = misread("Bachelor’s");
    const input = {
      ...job,
      title,
      summary: "Work.Â Next.",
      responsibilities: [misread("Team™")],
      requirements: [{ ...job.requirements[0], text: term }],
    };
    expect(publishedJobSchema.parse(input)).toEqual(input);
    const source = { ...job.sources[0], url: posting.url };
    const fixed = publishedJobSchema.parse({ ...input, sources: [source] });
    expect(fixed).toMatchObject({
      title: "工程師 – ML",
      summary: "Work. Next.",
      responsibilities: ["Team™"],
      requirements: [{ text: "Bachelor’s" }],
      sources: [source],
      versionId: job.versionId,
    });
    expect(publishedJobSchema.parse(fixed)).toEqual(fixed);
    expect(publishedJobSchema.parse({ ...input, sources: [source, ...job.sources] })).toEqual({
      ...input,
      sources: [source, ...job.sources],
    });
    const { id, versionId, publishedAt, expiresAt, company, specialization, location, workplace } =
      job;
    const result = companySnapshotSchema.parse({
      partial: false,
      data: [
        {
          id,
          versionId,
          publishedAt,
          expiresAt,
          company,
          title,
          specialization,
          location,
          workplace,
          translatedTitle: "已審核",
          salaryDisclosed: false,
          required: [{ skill: "python", index: 0, en: term, zh: "學士" }],
          sources: [
            {
              id: source.id,
              url: source.url,
              isDemo: false,
              freshness: "current",
              lastValidatedAt: null,
            },
          ],
        },
      ],
    });
    expect(result.data[0]).toMatchObject({
      title: fixed.title,
      translatedTitle: "已審核",
      required: [{ en: "Bachelor’s", zh: "學士" }],
    });
  });
});
