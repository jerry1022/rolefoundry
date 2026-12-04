import { it, expect } from "vitest";
import { shareInputSchema, publicEvidenceSchema } from "../../src/modules/outcomes/sharing";
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222";
it("requires explicit publication, nonempty unique selections and pinned project versions", () => {
  const input = {
    packetId: a,
    publicName: " Authored candidate ",
    factIds: [a],
    projectIds: [],
    projectRevisions: {},
    publishConsent: true,
  };
  expect(shareInputSchema.parse(input).publicName).toBe("Authored candidate");
  for (const change of [
    { publishConsent: false },
    { factIds: [] },
    { factIds: [a, a] },
    { projectIds: [b] },
    { projectRevisions: { [b]: 1 } },
  ])
    expect(shareInputSchema.safeParse({ ...input, ...change }).success).toBe(false);
  expect(
    shareInputSchema.safeParse({ ...input, projectIds: [b], projectRevisions: { [b]: 1 } }).success,
  ).toBe(true);
});
it("rejects private fields and unsafe reference URLs in public payloads", () => {
  const value = {
    publicName: "Synthetic",
    title: "Role",
    company: "Fixture",
    facts: [],
    projects: [],
  };
  expect(publicEvidenceSchema.safeParse({ ...value, letter: "Private letter" }).success).toBe(
    false,
  );
  expect(
    publicEvidenceSchema.safeParse({
      ...value,
      projects: [{ title: "Project", url: "javascript:alert(1)", completed: false }],
    }).success,
  ).toBe(false);
});
