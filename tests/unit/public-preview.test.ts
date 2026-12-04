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
