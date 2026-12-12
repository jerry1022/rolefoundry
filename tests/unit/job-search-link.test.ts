import { it, expect } from "vitest";
import {
  jobSearchQuery,
  jobSearchHref,
  radarSearchHref,
  radarCatalogSearch,
  requiredSkillJobsHref,
} from "../../src/modules/jobs/search-link";
import { widerJobSearch } from "../../src/modules/jobs/search-recovery";

it("keeps employer confirmation in public search links without weakening it in radar", () => {
  const query = jobSearchQuery(new URLSearchParams("freshness=employer-confirmed&sort=newest"))!;
  expect(query.freshness).toBe("employer-confirmed");
  expect(widerJobSearch(query).freshness).toBe("employer-confirmed");
  expect(jobSearchHref(query)).toBe("/jobs/?sort=newest&freshness=employer-confirmed");
  expect(radarSearchHref(query)).toBe("/radar/?from=job-search&freshness=employer-confirmed");
  expect(radarCatalogSearch("?from=job-search&freshness=employer-confirmed")?.freshness).toBe(
    "employer-confirmed",
  );
  expect(
    jobSearchQuery(new URLSearchParams("freshness=recent-validation&freshness=employer-confirmed")),
  ).toBeNull();
});
it("normalizes public filters and omits cursors, private state and unknown parameters from links", () => {
  const query = jobSearchQuery(
    new URLSearchParams(
      "q=Python%20AI&location=台北&specialization=ai-llm-applications&workplace=Hybrid&ownerId=private&saved=1&cursor=private&limit=50",
    ),
  );
  expect(query).toMatchObject({
    q: "python ai",
    location: "台北",
    specialization: "ai-llm-applications",
    workplace: "Hybrid",
    limit: 20,
  });
  const href = jobSearchHref({ ...query!, cursor: "private-cursor", limit: 50 });
  expect(href).toContain("q=python+ai");
  expect(href).not.toMatch(/private|ownerId|saved|cursor|limit/);
  expect(jobSearchQuery(new URL(href, "https://example.com").searchParams)).toEqual(query);
});

it("keeps required and preferred skills distinct in job discovery and radar links", () => {
  const href = requiredSkillJobsHref("rag");
  expect(href).toBe("/jobs/?requiredSkill=rag");
  const query = jobSearchQuery(new URL(href, "https://example.com").searchParams)!;
  expect(query.requiredSkill).toBe("rag");
  expect(radarSearchHref({ ...query, q: "engineer" })).toBe(
    "/radar/?from=job-search&q=engineer&requiredSkill=rag",
  );
  expect(jobSearchQuery(new URLSearchParams("requiredSkill=rag&requiredSkill=python"))).toBeNull();
  expect(jobSearchQuery({ requiredSkill: "Retrieval skills" })).toBeNull();
  expect(jobSearchQuery({ requiredSkill: "rag", preferredSkill: "rag" })).toBeNull();
  const preferred = jobSearchQuery({ preferredSkill: "rag", location: "Tokyo" })!;
  expect(jobSearchHref(preferred)).toBe("/jobs/?preferredSkill=rag&location=Tokyo");
  const radar = radarSearchHref(preferred)!;
  expect(radarCatalogSearch(new URL(radar, "https://example.com").search)).toMatchObject({
    preferredSkill: "rag",
    location: "Tokyo",
  });
  expect(radarCatalogSearch("?from=job-search&requiredSkill=rag&preferredSkill=rag")).toBeNull();
});
it("rejects duplicate, malformed and oversized filters while accepting empty native-form fields", () => {
  expect(jobSearchHref(jobSearchQuery({ q: "", track: "", level: "" })!)).toBe("/jobs/");
  for (const input of [
    new URLSearchParams("location=Taipei&location=Singapore"),
    { q: ["one", "two"] },
    { q: "x".repeat(201) },
    { workplace: "Anywhere" },
    { specialization: "invented" },
    { q: "bad\u0000query" },
  ])
    expect(jobSearchQuery(input)).toBeNull();
});

it("hands only compatible and validated public search fields to the radar", () => {
  const query = jobSearchQuery({
    q: "Python AI",
    specialization: "ai-llm-applications",
    workplace: "Hybrid",
    freshness: "recent-validation",
  })!;
  const href = radarSearchHref({ ...query, cursor: "private" })!;
  expect(href).toBe(
    "/radar/?from=job-search&q=python+ai&workplace=Hybrid&freshness=recent-validation",
  );
  expect(radarCatalogSearch(new URL(href, "https://example.com").search)).toMatchObject({
    q: "python ai",
    workplace: "Hybrid",
    freshness: "recent-validation",
  });
  expect(radarSearchHref(jobSearchQuery({ specialization: "ai-llm-applications" })!)).toBeNull();
  for (const search of [
    "?q=python",
    "?from=job-search&from=job-search&q=python",
    "?from=job-search&location=taipei&location=tokyo",
    "?from=job-search&workplace=invented",
    "?from=job-search&freshness=unverified",
  ])
    expect(radarCatalogSearch(search)).toBeNull();
});

it("carries a single learning skill and source freshness into the radar", () => {
  expect(radarCatalogSearch("?from=learning&requiredSkill=sql")).toEqual({
    q: "",
    requiredSkill: "sql",
    freshness: "recent-validation",
  });
  expect(radarCatalogSearch("?from=learning&requiredSkill=product")?.requiredSkill).toBe("product");
  expect(radarCatalogSearch("?from=learning&requiredSkill=agents")?.requiredSkill).toBe("agents");
  expect(radarCatalogSearch("?from=learning&topic=data-pipelines")).toEqual({
    q: "data pipeline",
    freshness: "recent-validation",
  });
  expect(radarCatalogSearch("?from=learning&topic=model-monitoring")?.q).toBe("model monitoring");
  expect(radarCatalogSearch("?from=learning&topic=structured-llm-outputs")).toEqual({
    q: "structured output",
    freshness: "recent-validation",
  });
  expect(radarCatalogSearch("?from=learning&requiredSkill=python")?.requiredSkill).toBe("python");
  expect(radarCatalogSearch("?from=learning&topic=python-files")?.q).toBe("python");
  for (const search of [
    "?from=learning&requiredSkill=unknown",
    "?from=learning&requiredSkill=sql&requiredSkill=rag",
    "?from=learning&requiredSkill=sql&freshness=employer-confirmed",
    "?from=learning&requiredSkill=sql&location=Taipei",
    "?from=learning&topic=data-pipelines&topic=model-monitoring",
    "?from=learning&topic=model-monitoring&requiredSkill=sql",
    "?from=learning&topic=data-pipelines&q=unknown",
    "?from=learning&topic=outside",
  ]) {
    expect(radarCatalogSearch(search)).toBeNull();
  }
});
