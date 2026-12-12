import { expect, it } from "vitest";
import {
  nextReviews,
  parseReviewedVersions,
  reviewLimit,
} from "../../src/components/jobs/reviewed-versions";

it("accepts only bounded publication ids and ignores invalid browser data", () => {
  const id = crypto.randomUUID();
  const snapshot = parseReviewedVersions(JSON.stringify([id, id]));
  expect([...snapshot]).toEqual([id]);
  expect(snapshot.has(crypto.randomUUID())).toBe(false);
  for (const value of [
    null,
    "[",
    JSON.stringify({ id }),
    JSON.stringify([id, "private note"]),
    JSON.stringify(Array(reviewLimit + 1).fill(id)),
  ])
    expect(parseReviewedVersions(value).size).toBe(0);
});

it("retains recent marks, removes only the requested version and bounds storage", () => {
  const old = Array.from({ length: reviewLimit }, () => crypto.randomUUID());
  const id = crypto.randomUUID();
  const marks = new Set(old);
  const recent = nextReviews(marks, id, true);
  expect(recent).toEqual([id, ...old.slice(0, -1)]);
  expect(nextReviews(new Set(recent), id, true)).toEqual(recent);
  expect(nextReviews(new Set(recent), id, false)).toEqual(old.slice(0, -1));
  expect([...marks]).toEqual(old);
});
