import { it, expect } from "vitest";
import { readCourseLinkPolicies } from "../../src/modules/course-links/config";
it("keeps optional admission empty and bounds deployment-owned source policy", () => {
  const policy = { sourceId: crypto.randomUUID(), allowedHosts: ["www.deeplearning.ai"] };
  expect(readCourseLinkPolicies()).toEqual([]);
  expect(readCourseLinkPolicies("")).toEqual([]);
  expect(readCourseLinkPolicies(JSON.stringify([policy]))).toEqual([policy]);
  for (const raw of [
    "private-invalid-value",
    JSON.stringify([policy, policy]),
    JSON.stringify({ ...policy }),
    "x".repeat(32769),
    JSON.stringify(
      Array.from({ length: 21 }, () => ({ ...policy, sourceId: crypto.randomUUID() })),
    ),
  ]) {
    expect(() => readCourseLinkPolicies(raw)).toThrow(
      "Course link policy is invalid; no configuration is printed.",
    );
  }
});
