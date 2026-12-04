import { it, expect } from "vitest";
import { jobSearchQuery, jobSearchHref } from "../../src/modules/jobs/search-link";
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
