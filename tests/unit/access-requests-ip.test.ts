import { it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { accessRequestBucket } from "../../src/modules/identity/access-requests-ip";
const request = (headers: Record<string, string> = {}) =>
  new Request("https://rolefoundry.example/api/v1/identity/access-requests/", { headers });
it("uses the Vercel edge address without retaining raw IPs or accepting a conflicting client header", () => {
  const a = accessRequestBucket(
    request({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "198.51.100.1" }),
    "test-secret",
    "https://rolefoundry.example",
    true,
  );
  expect(a).toMatch(/^[0-9a-f]{64}$/);
  expect(a).toBe(
    accessRequestBucket(
      request({ "x-vercel-forwarded-for": "203.0.113.7" }),
      "test-secret",
      "https://rolefoundry.example",
      true,
    ),
  );
  expect(a).not.toBe(
    accessRequestBucket(
      request({ "x-vercel-forwarded-for": "203.0.113.7" }),
      "different-secret",
      "https://rolefoundry.example",
      true,
    ),
  );
  expect(a).not.toContain("203.0.113.7");
  expect(() =>
    accessRequestBucket(request(), "test-secret", "https://rolefoundry.example", true),
  ).toThrow();
  expect(() =>
    accessRequestBucket(
      request({ "x-forwarded-for": "203.0.113.7, 198.51.100.1" }),
      "test-secret",
      "https://rolefoundry.example",
      true,
    ),
  ).toThrow();
});
it("ignores untrusted forwarded addresses outside Vercel and only permits fixture overrides on loopback", () => {
  expect(
    accessRequestBucket(
      request({ "x-forwarded-for": "203.0.113.7" }),
      "test-secret",
      "https://rolefoundry.example",
      false,
    ),
  ).toBe(
    accessRequestBucket(
      request({ "x-forwarded-for": "198.51.100.1" }),
      "test-secret",
      "https://rolefoundry.example",
      false,
    ),
  );
  expect(
    accessRequestBucket(
      request({ "x-forwarded-for": "203.0.113.7" }),
      "test-secret",
      "http://127.0.0.1:3200",
      false,
    ),
  ).not.toBe(
    accessRequestBucket(
      request({ "x-forwarded-for": "198.51.100.1" }),
      "test-secret",
      "http://127.0.0.1:3200",
      false,
    ),
  );
});
