import { it, expect } from "vitest";
import { publicRolePreview } from "../../src/modules/jobs/preview";
import type { PublishedJob } from "../../src/modules/jobs/model";
it("keeps landing payloads small and uses only reviewed current-version translations", () => {
  const job = {
    id: crypto.randomUUID(),
    company: "Authored",
    title: "Source title",
    summary: "😀".repeat(3000),
    location: "Singapore",
    workplace: "Remote",
    responsibilities: ["FULL RESPONSIBILITY MUST NOT BE SERIALIZED"],
    requirements: [{ text: "FULL REQUIREMENT MUST NOT BE SERIALIZED" }],
    sources: [
      { publisher: "Demo", url: "https://example.com/demo", isDemo: true, freshness: "current" },
      {
        publisher: "Real-source fixture",
        url: "https://example.com/source",
        isDemo: false,
        freshness: "current",
      },
    ],
    translations: {
      "zh-TW": {
        title: "Reviewed title",
        summary: "Reviewed summary",
        responsibilities: ["Reviewed responsibility"],
        reviewedAt: "2026-12-01T00:00:00Z",
      },
    },
  } as unknown as PublishedJob;
  const preview = publicRolePreview(job),
    json = JSON.stringify(preview);
  expect(preview.source.publisher).toBe("Real-source fixture");
  expect(preview.zhTw?.title).toBe("Reviewed title");
  expect(preview.summary.endsWith("😀…")).toBe(true);
  expect(json).not.toContain("MUST NOT BE SERIALIZED");
  expect(json.length).toBeLessThan(2000);
  job.translations!["zh-TW"]!.responsibilities = [];
  expect(publicRolePreview(job).zhTw).toBeNull();
});

it("bases the verification badge on the displayed source and hides the employer target", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");
  const checkedAt = "2026-12-05T10:00:00Z";
  const missing = {
    publisher: "Syndicated",
    url: "https://example.com/syndicated",
    freshness: "current",
    isDemo: false,
    lastValidatedAt: checkedAt,
    employerCheck: {
      status: "not-listed",
      checkedAt,
      posting: "https://example.com/private-target",
    },
  };
  const verified = {
    ...missing,
    publisher: "Verified alternative",
    employerCheck: { status: "listed", checkedAt },
  };
  const job = {
    id: crypto.randomUUID(),
    title: "Preview role",
    summary: "Fixture",
    sources: [missing, verified],
  } as unknown as PublishedJob;
  const preview = publicRolePreview(job, now);
  expect(preview.source).toMatchObject({
    publisher: "Verified alternative",
    recentlyVerified: true,
    lastValidatedAt: checkedAt,
  });
  const fallback = publicRolePreview({ ...job, sources: [job.sources[0]] }, now);
  expect(fallback.source.recentlyVerified).toBe(false);
  expect(fallback.source.employerCheck).toEqual({ status: "not-listed", checkedAt });
  expect(JSON.stringify(fallback)).not.toContain("private-target");
});
