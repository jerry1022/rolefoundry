import { expect, it, vi } from "vitest";
import { otherPathMentions } from "../../src/modules/jobs/path-mentions";
import { suggestJobSearch } from "../../src/modules/jobs/search-recovery";
import { querySchema, type JobQuery, type PublishedJob } from "../../src/modules/jobs/model";
import { careerPathIds } from "../../src/modules/jobs/specializations";
import { roleSearchTitles } from "../../src/modules/jobs/role-search-titles";
import { authoredJob } from "../support/authored-job";

function role(i: number, update: Partial<PublishedJob> = {}): PublishedJob {
  const id = authoredJob.id.slice(0, -2) + i.toString(16).padStart(2, "0");
  return { ...authoredJob, id, versionId: id, ...update };
}
const pipeline = role(10, {
  requirements: [
    { ...authoredJob.requirements[1], text: "ETL experience is welcome." },
    { ...authoredJob.requirements[0], text: "Maintain data pipelines." },
  ],
});
const lead = role(11, { title: "Product manager — Data Engineering" });
const page = (data: PublishedJob[]) => ({
  data,
  recipe: "lexical-v1" as const,
  revision: 1,
  nextCursor: null,
  appliedFilters: {},
  counts: {},
});
it("ranks explicit titles and mandatory requirements first, keeps original indexes, and limits suggestions", () => {
  const first = role(1, { responsibilities: ["Build a data warehouse"] });
  const second = role(2, {
    requirements: [{ ...authoredJob.requirements[1], text: "ELT is a plus" }],
  });
  expect(otherPathMentions("data-engineering", [first, second, pipeline, lead])).toEqual([
    { job: lead, field: "title", term: "Data Engineering" },
    { job: pipeline, field: "mandatory", index: 1, term: "data pipelines" },
    { job: second, field: "preferred", index: 0, term: "ELT" },
  ]);
  expect(otherPathMentions("data-engineering", [first])).toEqual([
    { job: first, field: "responsibility", term: "data warehouse" },
  ]);
});
it("does not treat a company name, summary, original path, or embedded letters as evidence", () => {
  expect(
    otherPathMentions("data-engineering", [
      role(1, { company: "ETL", summary: "data engineering", title: "Belt designer at Netlify" }),
      role(2, { specialization: "data-engineering", title: "Data engineer" }),
    ]),
  ).toEqual([]);
  expect(
    otherPathMentions("ai-llm-applications", [
      role(1, { specialization: "machine-learning", title: "Storage engineer" }),
    ]),
  ).toEqual([]);
});
it.each(careerPathIds)("recognizes multilingual job titles for %s", (path) => {
  for (const pair of Object.values(roleSearchTitles[path])) {
    for (const title of pair) {
      const job = role(5, {
        title,
        specialization: path === "ai-research" ? "data-engineering" : "ai-research",
      });
      expect(otherPathMentions(path, [job])).toEqual([{ job, field: "title", term: title }]);
    }
  }
});
it("uses one wider page and keeps disclosure, geography and freshness when finding related roles", async () => {
  const query = querySchema.parse({
    specialization: "data-engineering",
    location: "Taiwan",
    freshness: "recent-validation",
    salaryDisclosure: "stated",
    workAuthorizationDisclosure: "stated",
    cursor: "old",
  });
  const source = { ...lead.sources[0], lastValidatedAt: new Date().toISOString() };
  const target = { ...lead, sources: [source] };
  const list = vi.fn(async (request: JobQuery) =>
    page(
      request.specialization
        ? []
        : [
            ...Array.from({ length: 7 }, (_, i) => role(i, { sources: [source] })),
            pipeline,
            role(12, { title: "ETL", sources: [source] }),
            target,
            role(13, {
              title: "Data engineer",
              sources: [
                {
                  ...source,
                  employerCheck: { status: "not-listed", checkedAt: source.lastValidatedAt },
                },
              ],
            }),
            role(14, { title: "ELT", sources: [source], expiresAt: "2021-01-01T00:00:00Z" }),
          ],
    ),
  );
  const result = await suggestJobSearch(
    { list },
    query,
    new AbortController().signal,
    new Set([role(12).versionId]),
  );
  expect(result?.kind).toBe("related-path");
  expect(result?.jobs).toEqual([target]);
  const wide = { ...query, specialization: undefined, cursor: undefined, limit: 20 };
  expect(result?.query).toEqual(wide);
  expect(list.mock.calls.filter(([q]) => !q.specialization).map(([q]) => q)).toEqual([wide]);
});
it("falls back to a plainly labeled wider search without claiming unrelated roles are matches", async () => {
  const data = Array.from({ length: 10 }, (_, i) => role(i));
  const query = querySchema.parse({ specialization: "ai-design-content" });
  const list = vi.fn(async () => page(data));
  const result = await suggestJobSearch({ list }, query, new AbortController().signal);
  expect(result).toMatchObject({
    kind: "relaxed",
    filter: "specialization",
    jobs: data.slice(0, 3),
  });
  expect(list).toHaveBeenCalledTimes(1);
});
