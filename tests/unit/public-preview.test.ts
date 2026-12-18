import { exampleOpening } from "../support/example-opening";
import { it, expect } from "vitest";
import { publicRolePreview, recentRolePreviews } from "../../src/modules/jobs/preview";
import type { PublishedJob } from "../../src/modules/jobs/model";
it("keeps landing payloads small and uses only reviewed current-version translations", () => {
  const job = {
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    company: "Authored",
    title: "Source title",
    summary: "😀".repeat(3000),
    location: "Singapore",
    workplace: "Remote",
    responsibilities: ["FULL RESPONSIBILITY MUST NOT BE SERIALIZED"],
    requirements: [
      { text: "Preferred Python", priority: "preferred", skills: ["python"] },
      {
        text: "FULL REQUIREMENT MUST NOT BE SERIALIZED",
        priority: "mandatory",
        skills: ["python"],
      },
    ],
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
  expect(preview.practiceHref).toBe(
    `/warmup/?job=${job.id}&version=${job.versionId}&requirement=1`,
  );
  expect(preview.summary.endsWith("😀…")).toBe(true);
  expect(json).not.toContain("MUST NOT BE SERIALIZED");
  expect(json.length).toBeLessThan(2000);
  job.translations!["zh-TW"]!.responsibilities = [];
  expect(publicRolePreview(job).zhTw).toBeNull();
});

it("bases the verification badge on the displayed source and hides the employer target", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");
  const checkedAt = "2026-12-05T10:00:00Z";
  const uncheckedEmployer = {
    status: "not-listed" as const,
    checkedAt,
    posting: "https://example.com/private-target",
  };
  const missing: PublishedJob["sources"][number] = {
    id: crypto.randomUUID(),
    name: "Syndicated fixture",
    publisher: "Syndicated",
    url: "https://example.com/syndicated",
    rightsSummary: "Authored test fixture",
    freshness: "current",
    isDemo: false,
    firstSeenAt: checkedAt,
    lastSeenAt: checkedAt,
    lastValidatedAt: checkedAt,
    employerCheck: uncheckedEmployer,
  };
  const verified: PublishedJob["sources"][number] = {
    ...missing,
    publisher: "Verified alternative",
    employerCheck: { status: "listed", checkedAt },
  };
  const syndicated: PublishedJob["sources"][number] = {
    ...missing,
    publisher: "Recently checked aggregator",
    employerCheck: undefined,
  };
  const job = {
    id: crypto.randomUUID(),
    title: "Preview role",
    summary: "Fixture",
    requirements: [],
    sources: [missing, syndicated, verified],
  } as unknown as PublishedJob;
  const preview = publicRolePreview(job, now);
  expect(preview.source).toMatchObject({
    publisher: "Verified alternative",
    recentlyVerified: true,
    lastValidatedAt: checkedAt,
  });
  expect(preview.practiceHref).toBe(`/warmup/?job=${job.id}`);
  const fallback = publicRolePreview({ ...job, sources: [job.sources[0]] }, now);
  expect(fallback.source.recentlyVerified).toBe(false);
  expect(fallback.practiceHref).toBeNull();
  for (const source of [
    { ...verified, isDemo: true },
    { ...verified, freshness: "uncertain" as const },
  ]) {
    expect(publicRolePreview({ ...job, sources: [source] }, now).practiceHref).toBeNull();
  }
  expect(fallback.source.employerCheck).toEqual({ status: "not-listed", checkedAt });
  const uncertain = { ...syndicated, freshness: "uncertain" as const };
  const alternative = publicRolePreview({ ...job, sources: [missing, uncertain] }, now);
  expect(alternative.source.publisher).toBe(uncertain.publisher);
  expect(alternative.practiceHref).toBeNull();
  expect(JSON.stringify(fallback)).not.toContain("private-target");
});

it("gives recent employers one card each before filling remaining preview slots", () => {
  const now = Date.parse("2026-12-03T00:00:00Z");
  const [a, duplicate, b, c, d, e, f, g] = ["Example", "ＥXAMPLE", "B", "C", "D", "E", "F", "G"].map(
    (company) => exampleOpening({ company }),
  );
  const hidden = [
    exampleOpening({ sources: [{ ...a.sources[0], isDemo: true }] }),
    exampleOpening({ expiresAt: "2026-12-02T00:00:00Z" }),
    exampleOpening({ publishedAt: "2026-12-04T00:00:00Z" }),
  ];
  const preview = (...jobs: PublishedJob[]) =>
    recentRolePreviews([...hidden, ...jobs], now).map((role) => role.id);
  expect(preview(a, duplicate, b, a, c, d, e, f, g)).toEqual([a, b, c, d, e, f].map((j) => j.id));
  expect(preview(a, a, duplicate, b)).toEqual([a.id, b.id, duplicate.id]);
  expect(preview()).toEqual([]);
});

it("keeps unconfirmed openings behind usable roles even when their employer is new", () => {
  const now = Date.parse("2026-12-03T00:00:00Z");
  const current = exampleOpening(),
    second = exampleOpening();
  const missing = exampleOpening({
    company: "Missing",
    sources: [
      {
        ...current.sources[0],
        employerCheck: { status: "not-listed", checkedAt: "2026-12-02T00:00:00Z" },
      },
    ],
  });
  const uncertain = exampleOpening({
    company: "Uncertain",
    sources: [{ ...current.sources[0], freshness: "uncertain" }],
  });
  expect(
    recentRolePreviews([missing, uncertain, current, second], now).map((job) => job.id),
  ).toEqual([current.id, second.id, missing.id, uncertain.id]);
});
