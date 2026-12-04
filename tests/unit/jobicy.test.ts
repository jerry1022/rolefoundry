import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createJobicyAdapter } from "../../src/modules/ingestion/crawl/adapters/jobicy";
import { StaticFeedRegistry } from "../../src/modules/ingestion/adapters/safe-feed";
import { FeedAdministrationService } from "../../src/modules/ingestion/feed-service";
import type { FeedAdministrationStore } from "../../src/modules/ingestion/ports";
import type { Actor } from "../../src/modules/identity/core";
import {
  readJobicyPages,
  jobicyPageLimit,
} from "../../src/modules/ingestion/adapters/jobicy-pages";

const notice = "Authored attribution notice for integration tests.",
  digest = createHash("sha256").update(notice).digest("hex"),
  adapter = createJobicyAdapter(digest),
  posting = {
    id: 123,
    url: "https://jobicy.com/jobs/123-ml-engineer",
    jobTitle: "ML &amp; Evaluation Engineer",
    companyName: "Example &amp; Co",
    jobDescription: "<p>Build model evaluation pipelines.</p>",
    jobGeo: "Hong Kong",
    salaryMin: 120000,
    salaryMax: 160000,
    salaryCurrency: "USD",
    salaryPeriod: "yearly",
    companyLogo: "https://example.invalid/logo.png",
  },
  reply = (jobs: unknown[], friendlyNotice = notice, page: Record<string, unknown> = {}) =>
    JSON.stringify({ friendlyNotice, jobs, hasMore: false, nextCursor: null, ...page }),
  feed = new StaticFeedRegistry([
    {
      id: "jobicy-pages",
      kind: "jobs",
      format: "json",
      url: "https://jobicy.com/api/jobs?count=100&geo=apac",
      allowedHosts: ["jobicy.com"],
      adapter: "jobicy",
    },
  ]).find("jobicy-pages", "jobs")!;

describe("Jobicy public feed", () => {
  it("preserves source URLs and explicit geography/pay without copying logos", () => {
    const listing = adapter.parse(reply([posting]));
    expect(listing.complete).toBe(false);
    expect(listing.postings).toEqual([
      {
        externalId: "123",
        url: posting.url,
        title: "ML & Evaluation Engineer",
        company: "Example & Co",
        location: "Hong Kong",
        workplace: "Remote",
        descriptionHtml: posting.jobDescription,
        salary: { min: 120000, max: 160000, currency: "USD", interval: "year" },
      },
    ]);
  });
  it("blocks changed/missing attribution notices and malformed envelopes", () => {
    expect(() => adapter.parse(reply([posting], `${notice} Changed.`))).toThrow();
    expect(() => adapter.parse(JSON.stringify({ jobs: [posting] }))).toThrow();
    expect(() => adapter.parse("{")).toThrow();
    expect(() => adapter.parse(JSON.stringify({ friendlyNotice: notice, jobs: {} }))).toThrow();
    expect(() =>
      adapter.parse(JSON.stringify({ friendlyNotice: notice, jobs: [posting], success: false })),
    ).toThrow();
  });
  it("refuses external/credentialed/redirect-style URLs and mismatched posting IDs", () => {
    const invalid = [
      "https://employer.invalid/apply",
      "https://user:secret@jobicy.com/jobs/123-ml-engineer",
      "https://jobicy.com/jobs/123-ml-engineer?redirect=https://other.invalid",
      "http://jobicy.com/jobs/123-ml-engineer",
      "https://jobicy.com/jobs/456-other-role",
    ];
    expect(
      adapter.parse(reply([...invalid.map((url) => ({ ...posting, url })), posting])).postings,
    ).toHaveLength(1);
  });
  it("keeps unknown geography/pay unknown and accepts only explicit supported periods", () => {
    const [unknown, hourly] = adapter.parse(
      reply([
        { ...posting, jobGeo: null, salaryCurrency: null, salaryPeriod: "unspecified" },
        { ...posting, id: 124, url: "https://jobicy.com/jobs/124-hourly", salaryPeriod: "hourly" },
      ]),
    ).postings;
    expect(unknown.location).toBeNull();
    expect(unknown.salary).toBeNull();
    expect(hourly.salary?.interval).toBe("hour");
    expect(adapter.parse(reply([])).complete).toBe(false);
  });
  it("advertises and enforces the provider's hourly automated-pass minimum", async () => {
    const sourceId = "12345678-1234-4234-8234-123456789012",
      registry = new StaticFeedRegistry([
        {
          id: "jobicy-public",
          kind: "jobs",
          format: "json",
          url: "https://jobicy.com/api/jobs?count=100",
          allowedHosts: ["jobicy.com"],
          adapter: "jobicy",
        },
      ]),
      configureFeed = vi.fn(async () => ({ sourceId })),
      store = {
        source: async () => ({ kind: "jobs" }),
        feedSettings: async () => [],
        configureFeed,
      } as unknown as FeedAdministrationStore,
      service = new FeedAdministrationService(store, registry, { authorize: async () => {} }),
      actor = {} as Actor,
      input = {
        expectedRevision: 0,
        feedId: "jobicy-public",
        enabled: true,
        intervalMinutes: 30,
        resume: false,
      };
    expect((await service.settings(actor)).definitions[0].minimumIntervalMinutes).toBe(60);
    await expect(service.configure(actor, sourceId, input)).rejects.toMatchObject({ status: 400 });
    expect(configureFeed).not.toHaveBeenCalled();
    await service.configure(actor, sourceId, { ...input, intervalMinutes: 60 });
    expect(configureFeed).toHaveBeenCalledOnce();
  });
});

describe("bounded Jobicy cursor traversal", () => {
  it("retains filters and treats the cursor as an opaque value on the approved URL", async () => {
    const pages = [
      reply([posting], notice, { hasMore: true, nextCursor: "opaque & https://other.invalid/" }),
      reply([{ ...posting, id: 124, url: "https://jobicy.com/jobs/124-second" }]),
    ];
    const read = vi.fn(async (_page: typeof feed, _signal: AbortSignal) => pages.shift()!);
    const raw = await readJobicyPages(feed, AbortSignal.timeout(1000), read, digest);
    expect(read).toHaveBeenCalledTimes(2);
    const second = new URL(read.mock.calls[1][0].url);
    expect(second.origin).toBe("https://jobicy.com");
    expect(second.pathname).toBe("/api/jobs");
    expect(second.searchParams.get("geo")).toBe("apac");
    expect(second.searchParams.get("count")).toBe("100");
    expect(second.searchParams.get("cursor")).toBe("opaque & https://other.invalid/");
    expect(adapter.parse(raw).postings).toHaveLength(2);
    expect(adapter.parse(raw).complete).toBe(false);
  });
  it("caps a pass at five pages and 500 records without claiming a complete inventory", async () => {
    let page = 0;
    const read = vi.fn(async () => {
      page++;
      const jobs = Array.from({ length: 100 }, (_, index) => {
        const id = page * 100 + index;
        return { ...posting, id, url: `https://jobicy.com/jobs/${id}-role` };
      });
      return reply(jobs, notice, { hasMore: true, nextCursor: `page-${page}` });
    });
    const raw = await readJobicyPages(feed, AbortSignal.timeout(1000), read, digest);
    expect(read).toHaveBeenCalledTimes(jobicyPageLimit);
    expect(adapter.parse(raw).postings).toHaveLength(500);
    expect(adapter.parse(raw).complete).toBe(false);
  });
  it("rejects a cursor loop and invalid page sizes", async () => {
    const loop = vi.fn(async () => reply([posting], notice, { hasMore: true, nextCursor: "same" }));
    await expect(readJobicyPages(feed, AbortSignal.timeout(1000), loop, digest)).rejects.toThrow();
    expect(loop).toHaveBeenCalledTimes(2);
    await expect(
      readJobicyPages(
        feed,
        AbortSignal.timeout(1000),
        async () => reply(Array.from({ length: 101 }, () => posting)),
        digest,
      ),
    ).rejects.toThrow();
  });
  it("rejects a changed notice on a later page instead of returning a partial success", async () => {
    const pages = [
      reply([posting], notice, { hasMore: true, nextCursor: "next" }),
      reply([posting], "Changed terms"),
    ];
    await expect(
      readJobicyPages(feed, AbortSignal.timeout(1000), async () => pages.shift()!, digest),
    ).rejects.toThrow();
  });
  it("honors a cancelled outer operation before making another request", async () => {
    const controller = new AbortController(),
      read = vi.fn(async () => reply([posting]));
    controller.abort();
    await expect(readJobicyPages(feed, controller.signal, read, digest)).rejects.toThrow();
    expect(read).not.toHaveBeenCalled();
  });
});
