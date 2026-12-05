import { it, expect } from "vitest";
import { roleSignInHref, roleReturnTarget } from "../../src/modules/jobs/role-signin";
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
