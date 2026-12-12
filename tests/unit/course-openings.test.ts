import { expect, it } from "vitest";
import { compareCourseOpenings } from "../../src/modules/learning/course-openings";
import type { LearningCourse } from "../../src/modules/learning/model";
import type { PublishedJob } from "../../src/modules/jobs/model";

const course = {
  id: crypto.randomUUID(),
  versionId: crypto.randomUUID(),
  providerId: "deeplearning-ai",
  source: { isDemo: false },
  url: "https://www.deeplearning.ai/courses/building-live-voice-agents-with-googles-adk/",
  availability: "available",
  skills: ["agents"],
} as LearningCourse;
const job = {
  id: crypto.randomUUID(),
  versionId: crypto.randomUUID(),
  location: "Tokyo",
  expiresAt: null,
  sources: [{ isDemo: false, freshness: "current" }],
  requirements: [
    { priority: "preferred", text: "Speech recognition", skills: [] },
    { priority: "mandatory", text: "Fluent English", skills: [] },
    { priority: "mandatory", text: "Design a voice agent", skills: [] },
    { priority: "mandatory", text: "Speech processing", skills: ["python"] },
  ],
} as PublishedJob;

it("lists only explicit untagged mandatory excerpts without inflating skill counts", () => {
  const unavailable = { ...job, id: crypto.randomUUID(), expiresAt: "2000-01-01T00:00:00Z" };
  const cases = [job, job, unavailable];
  const now = Date.now();
  const [result] = compareCourseOpenings([course], cases, "東京", now).rows;
  expect(result.count).toBe(0);
  expect(result.related).toHaveLength(1);
  expect(result.related[0]).toMatchObject({ job, index: 2 });
  const params = new URL(result.related[0].practice, "https://example.invalid").searchParams;
  expect(Object.fromEntries(params)).toEqual({
    job: job.id,
    version: job.versionId,
    requirement: "2",
    course: course.id,
    courseVersion: course.versionId,
    topic: "voice-agents",
  });
  expect(compareCourseOpenings([course], cases, "臺北", now).rows[0].related).toEqual([]);
});

it("requires the exact public course path for text matches", () => {
  const rows = compareCourseOpenings(
    [
      course,
      { ...course, url: course.url + "?topic=test" },
      { ...course, url: course.url + "other" },
      { ...course, source: { ...course.source, isDemo: true } },
    ],
    [job],
    "",
    Date.now(),
  ).rows;
  expect(rows.map((r) => r.related.length)).toEqual([1, 0, 0]);
});

it("keeps only exact saved versions and keeps location independent of the saved count", () => {
  const moved = { ...job, id: crypto.randomUUID(), versionId: crypto.randomUUID() };
  const other = { ...job, id: crypto.randomUUID(), versionId: crypto.randomUUID() };
  const expired = { ...other, id: crypto.randomUUID(), expiresAt: "2020-01-01T00:00:00Z" };
  const saved = [job, { id: moved.id, versionId: crypto.randomUUID() }, expired];
  const all = [moved, job, other, job, expired];
  const report = compareCourseOpenings([course], all, "東京", Date.now(), saved);
  expect(report).toMatchObject({ total: 1, updated: 1, filtered: 1, sample: [job] });
  expect(report.rows[0].related.map((item) => item.job.id)).toEqual([job.id]);
  expect(compareCourseOpenings([course], all, "Taipei", Date.now(), saved)).toMatchObject({
    total: 1,
    updated: 1,
    filtered: 0,
    sample: [],
  });
  expect(compareCourseOpenings([course], all, "", Date.now(), []).sample).toEqual([]);
  expect(compareCourseOpenings([course], all, "", Date.now()).total).toEqual(3);
});
