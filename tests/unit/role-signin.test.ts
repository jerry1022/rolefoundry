import { it, expect } from "vitest";
import { roleSignInHref, roleReturnHref } from "../../src/modules/jobs/role-signin";
const id = "00000000-0000-4000-8000-0000000000a1";
it("preserves only the selected public role across sign-in", () => {
  expect(roleSignInHref(id)).toBe(`/account/?returnRole=${id}`);
  expect(roleReturnHref(new URL(roleSignInHref(id), "https://example.invalid").search)).toBe(
    `/roles/${id}/`,
  );
  expect(roleReturnHref(`?returnRole=${id.toUpperCase()}&next=https://external.invalid`)).toBe(
    `/roles/${id}/`,
  );
});
it("rejects missing, duplicate, oversized and URL-shaped return values", () => {
  for (const search of [
    "",
    "?next=https://external.invalid",
    "?returnRole=",
    `?returnRole=${id}&returnRole=${id}`,
    "?returnRole=https%3A%2F%2Fexternal.invalid",
    "?returnRole=%2F%2Fexternal.invalid",
    `?returnRole=${id}%2F..%2Faccount`,
    "?returnRole=javascript%3Aalert(1)",
    "?returnRole=%00" + id,
    "?returnRole=" + "a".repeat(4096),
  ])
    expect(roleReturnHref(search)).toBeNull();
  expect(roleSignInHref("https://external.invalid")).toBe("/account/");
});
