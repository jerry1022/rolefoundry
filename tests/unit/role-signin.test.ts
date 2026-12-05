import { it, expect } from "vitest";
import {
  comparisonSignInHref,
  roleSignInHref,
  roleReturnTarget,
} from "../../src/modules/jobs/role-signin";
import {
  externalTrackerContext,
  externalTrackerFromCatalog,
  externalTrackerSignIn,
} from "../../src/modules/applications/external-entry";
const id = "00000000-0000-4000-8000-0000000000a1";
it("preserves only the selected public role across sign-in", () => {
  expect(roleSignInHref(id)).toBe(`/account/?returnRole=${id}`);
  expect(roleReturnTarget(new URL(roleSignInHref(id), "https://example.invalid").search)).toEqual({
    kind: "role",
    href: `/roles/${id}/`,
  });
  expect(roleReturnTarget(`?returnRole=${id.toUpperCase()}&next=https://external.invalid`)).toEqual(
    { kind: "role", href: `/roles/${id}/` },
  );
});
it("returns an explicit tracker destination with only the selected public role", () => {
  expect(roleSignInHref(id, "tracking")).toBe(`/account/?returnTrackingRole=${id}`);
  expect(
    roleReturnTarget(`?returnTrackingRole=${id.toUpperCase()}&next=https://external.invalid`),
  ).toEqual({ kind: "tracking", href: `/applications/?job=${id}` });
});
it("returns to the external tracker form without carrying user-provided data", () => {
  expect(roleReturnTarget("?returnExternalRole=1&next=https://external.invalid")).toEqual({
    kind: "external",
    href: "/applications/?add=external",
  });
});
it("carries only an allowed job search through the external tracker handoff", () => {
  const search = { q: "llm", location: "東京", limit: 20, cursor: "not-carried" };
  const tracker = externalTrackerFromCatalog(search);
  const signIn = externalTrackerSignIn(search);
  expect(tracker).toBe(
    "/applications/?add=external&from=job-search&q=llm&location=%E6%9D%B1%E4%BA%AC",
  );
  expect(roleReturnTarget(signIn.split("?")[1])).toEqual({ kind: "external", href: tracker });
  expect(externalTrackerContext(tracker.split("?")[1])).toMatchObject({
    adding: true,
    catalogQuery: { q: "llm", location: "東京" },
  });
  expect(externalTrackerContext(`from=job-search&q=llm&application=${id}`)).toMatchObject({
    adding: false,
    catalogQuery: { q: "llm" },
  });
  for (const suffix of [
    "&q=duplicate",
    "&next=https%3A%2F%2Fexternal.invalid",
    "&from=job-search",
    "&salaryDisclosure=unknown",
  ]) {
    expect(roleReturnTarget(signIn.split("?")[1] + suffix)).toEqual({
      kind: "external",
      href: "/applications/?add=external",
    });
    expect(externalTrackerContext(tracker.split("?")[1] + suffix).catalogQuery).toBeNull();
  }
});
it("rejects missing, duplicate, oversized and URL-shaped return values", () => {
  for (const search of [
    "",
    "?next=https://external.invalid",
    "?returnRole=",
    `?returnRole=${id}&returnRole=${id}`,
    `?returnRole=${id}&returnTrackingRole=${id}`,
    `?returnRole=${id}&returnExternalRole=1`,
    "?returnExternalRole=1&returnExternalRole=1",
    "?returnExternalRole=https%3A%2F%2Fexternal.invalid",
    `?returnTrackingRole=${id}&returnTrackingRole=${id}`,
    "?returnTrackingRole=https%3A%2F%2Fexternal.invalid",
    "?returnRole=https%3A%2F%2Fexternal.invalid",
    "?returnRole=%2F%2Fexternal.invalid",
    `?returnRole=${id}%2F..%2Faccount`,
    "?returnRole=javascript%3Aalert(1)",
    "?returnRole=%00" + id,
    "?returnRole=" + "a".repeat(4096),
  ])
    expect(roleReturnTarget(search)).toBeNull();
  expect(roleSignInHref("https://external.invalid")).toBe("/account/");
});
it("rebuilds a public shortlist after sign-in from distinct role IDs only", () => {
  const other = "00000000-0000-4000-8000-0000000000b2";
  const href = comparisonSignInHref([id, other.toUpperCase()]);
  expect(href).toBe(`/account/?returnComparison=${id},${other}`);
  expect(roleReturnTarget(href.split("?")[1] + "&next=https://external.invalid")).toEqual({
    kind: "comparison",
    href: `/compare/?jobs=${id},${other}`,
  });
  expect(comparisonSignInHref([id, id])).toBe("/account/");
  expect(roleReturnTarget(`?returnComparison=${id},${other}&returnRole=${id}`)).toBeNull();
  expect(roleReturnTarget(`?returnComparison=${id},https://external.invalid`)).toBeNull();
});
