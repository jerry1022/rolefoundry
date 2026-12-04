import { describe, expect, it } from "vitest";
import {
  gradeAssessment,
  initialWorkspace,
  matchJob,
  recommendCourses,
  searchJobs,
  workspaceSchema,
} from "../../src/lib/domain";
import { courses, jobs, questions } from "../../src/lib/fixtures";
import { FixtureJobRepository } from "../../src/lib/services";
import { careerPaths, careerPathIds } from "../../src/lib/career-paths";

describe("job discovery and evidence boundaries", () => {
  it("retains the nine original pathways and the creative AI direction, including empty categories", () => {
    expect(careerPaths.map((path) => path.id)).toEqual([...careerPathIds]);
    expect(careerPaths).toHaveLength(10);
    expect(
      careerPaths.every(
        (path) =>
          path.learning.length >= 3 && path.evidence.length >= 2 && path.project.length > 30,
      ),
    ).toBe(true);
    expect(jobs.every((job) => careerPathIds.includes(job.specialization))).toBe(true);
    expect(searchJobs(jobs, "", "All tracks", "Any workplace", [], "mlops-platform")).toEqual([]);
    expect(careerPaths.find((path) => path.id === "mlops-platform")).toBeDefined();
  });
  it("combines specialization with existing track, keyword and workplace filters", () => {
    expect(
      searchJobs(jobs, "python", "Engineering & data", "Remote", [], "ai-llm-applications").map(
        (job) => job.id,
      ),
    ).toEqual(["rf-02"]);
    expect(
      searchJobs(jobs, "", "Product & strategy", "Any workplace", [], "machine-learning"),
    ).toEqual([]);
  });
  it("searches original role names and Traditional Chinese/Japanese category aliases", () => {
    expect(
      searchJobs(jobs, "AI Application", "All tracks", "Any workplace", []).map((job) => job.id),
    ).toEqual(["rf-01", "rf-02"]);
    expect(
      searchJobs(jobs, "AI PM", "All tracks", "Any workplace", []).map((job) => job.id),
    ).toEqual(["rf-03", "rf-07"]);
    expect(
      searchJobs(jobs, "資料科學家", "All tracks", "Any workplace", []).map((job) => job.id),
    ).toEqual(["rf-08"]);
    expect(
      searchJobs(jobs, "データ分析", "All tracks", "Any workplace", []).map((j) => j.id),
    ).toEqual(["rf-08"]);
    expect(
      searchJobs(jobs, "ＡＩエンジニア", "All tracks", "Any workplace", []).map((j) => j.id),
    ).toEqual(["rf-01", "rf-02"]);
    expect(
      searchJobs(jobs, "AI導入コンサルタント nonexistent", "All tracks", "Any workplace", []),
    ).toEqual([]);
  });
  it("combines keywords, track and workplace without returning unrelated roles", () => {
    expect(
      searchJobs(jobs, "python", "Engineering & data", "Remote", ["python"]).map((j) => j.id),
    ).toEqual(["rf-02"]);
    expect(searchJobs(jobs, "nonexistent", "All tracks", "Any workplace", [])).toEqual([]);
  });
  it("treats missing skills as a gap rather than a hiring probability", () => {
    const result = matchJob(jobs[0], ["python", "prompting"]);
    expect(result.covered).toEqual(["python", "prompting"]);
    expect(result.missing).toEqual(["rag", "evaluation"]);
    expect(result.coverage).toBe(50);
  });
  it("does not duplicate coverage for duplicated self-reported inputs", () => {
    expect(matchJob(jobs[0], ["python", "python"]).coverage).toBe(25);
  });
  it("does not expose mutable fixture references through repositories", async () => {
    const repo = new FixtureJobRepository();
    const first = await repo.list();
    first[0].title = "changed";
    expect((await repo.find("rf-01"))?.title).toBe("AI Application Engineer");
    expect(await repo.find("missing")).toBeNull();
  });
});
describe("learning recommendations", () => {
  it("returns resources only for requested gaps, prioritizing achievable prerequisites", () => {
    const ranked = recommendCourses(courses, ["agents", "evaluation"], ["python", "prompting"]);
    expect(ranked[0].course.id).toBe("dl-agent");
    expect(ranked.every((r) => r.addresses.length > 0)).toBe(true);
    expect(recommendCourses(courses, [], [])).toEqual([]);
  });
  it("marks missing prerequisites explicitly and ranks achievable resources first", () => {
    const ranked = recommendCourses(courses, ["rag"], []);
    const missing = ranked.map((result) => result.prerequisitesMissing.length);
    expect(missing).toEqual([...missing].sort((a, b) => a - b));
    expect(ranked.find((result) => result.course.id === "dl-rag")!.prerequisitesMissing).toEqual([
      "python",
      "prompting",
    ]);
  });
  it("keeps a reviewed, unique catalog of official DeepLearning.AI links", () => {
    expect(courses.length).toBeGreaterThanOrEqual(30);
    expect(new Set(courses.map((course) => course.id)).size).toBe(courses.length);
    expect(new Set(courses.map((course) => course.url)).size).toBe(courses.length);
    for (const course of courses) {
      expect(course.url).toMatch(
        /^https:\/\/www\.deeplearning\.ai\/(courses|specializations)\/[a-z0-9-]+\/$/,
      );
      expect(course.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(course.skills.length).toBeGreaterThan(0);
    }
  });
});
describe("scenario scoring and browser persistence", () => {
  it("grades all four tracks with fixed answers and explanations", () => {
    expect(questions).toHaveLength(12);
    for (const track of new Set(questions.map((q) => q.track))) {
      const items = questions.filter((q) => q.track === track);
      const correct = Object.fromEntries(items.map((q) => [q.id, q.correct]));
      expect(gradeAssessment(items, correct).correct).toBe(items.length);
      expect(gradeAssessment(items, {}).correct).toBe(0);
      expect(items.every((q) => q.explanation.length > 20)).toBe(true);
    }
  });
  it("rejects invalid saved workspace data and supports the current version", () => {
    expect(workspaceSchema.safeParse(initialWorkspace).success).toBe(true);
    expect(workspaceSchema.safeParse({ ...initialWorkspace, version: 2 }).success).toBe(false);
    expect(
      workspaceSchema.safeParse({ ...initialWorkspace, track: "made-up", resume: 42 }).success,
    ).toBe(false);
  });
  it("keeps course completion separate from ability evidence", () => {
    const state = workspaceSchema.parse({ ...initialWorkspace, completedCourses: [courses[0].id] });
    expect(state.evidence).toEqual([]);
    expect(state.knownSkills).toEqual(initialWorkspace.knownSkills);
  });
});
