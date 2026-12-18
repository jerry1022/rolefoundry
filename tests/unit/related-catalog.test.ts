import { it, expect, vi } from "vitest";
import { ApplicationError } from "../../src/modules/platform/errors";
import { appendCatalogPage } from "../../src/modules/jobs/catalog-sample";
import { expandRelatedCatalog } from "../../src/modules/jobs/related-catalog";
import { exampleOpening } from "../support/example-opening";

const first = () =>
  appendCatalogPage(
    undefined,
    { revision: 9, data: [exampleOpening()], nextCursor: "one" },
    Date.now(),
  )!;
const signal = new AbortController().signal;

it("resumes a failed generic request after its last complete page without duplicating roles", async () => {
  const initial = first(),
    other = exampleOpening();
  const list = vi
    .fn()
    .mockResolvedValueOnce({ revision: 9, nextCursor: "two", data: [initial.jobs[0], other] })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ revision: 9, nextCursor: null, data: [exampleOpening()] });
  const progress = vi.fn();
  const partial = await expandRelatedCatalog({ list }, initial, signal, progress);
  expect(partial.status).toBe("failed");
  expect(partial.sample?.jobs).toEqual([initial.jobs[0], other]);
  expect(progress).toHaveBeenCalledTimes(1);
  const complete = await expandRelatedCatalog({ list }, partial.sample, signal, progress);
  expect(complete.status).toBe("ready");
  expect(complete.sample?.jobs).toHaveLength(3);
  expect(list.mock.calls.map(([q]) => q)).toEqual(
    ["one", "two", "two"].map((cursor) => ({ q: "", limit: 50, cursor })),
  );
  await expandRelatedCatalog({ list }, complete.sample, signal, progress);
  expect(list).toHaveBeenCalledTimes(3);
});

it("never merges a changed revision, a rejected cursor or a looping cursor", async () => {
  const initial = first();
  for (const list of [
    vi.fn().mockResolvedValue({ revision: 10, data: [], nextCursor: null }),
    vi.fn().mockResolvedValue({ revision: 9, data: [], nextCursor: "one" }),
    vi.fn().mockRejectedValue(new ApplicationError("RF_INVALID_INPUT", 400, "changed")),
    vi.fn().mockRejectedValue(new ApplicationError("RF_CONFLICT", 409, "changed")),
  ]) {
    const result = await expandRelatedCatalog({ list }, initial, signal, vi.fn());
    expect(result.status).toBe("changed");
    expect(result.sample).toBe(initial);
    expect(list).toHaveBeenCalledTimes(1);
  }
});

it("caps a fresh scan at six pages and drops a late response after cancellation", async () => {
  let n = 0;
  const list = vi.fn(async () => ({
    revision: 3,
    recipe: "lexical-v1" as const,
    appliedFilters: {},
    counts: {},
    data: [exampleOpening()],
    nextCursor: String(++n),
  }));
  const result = await expandRelatedCatalog({ list }, undefined, signal, vi.fn());
  expect(list).toHaveBeenCalledTimes(6);
  expect(result.sample).toMatchObject({ limited: true, nextCursor: null });
  const controller = new AbortController();
  const progress = vi.fn();
  const request = expandRelatedCatalog({ list }, undefined, controller.signal, progress);
  controller.abort();
  await expect(request).rejects.toMatchObject({ name: "AbortError" });
  expect(progress).not.toHaveBeenCalled();
});
