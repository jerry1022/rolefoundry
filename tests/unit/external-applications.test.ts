import { expect, it } from "vitest";
import { applicationSchema, externalTrackSchema } from "../../src/modules/applications/model";
import { ApplicationService } from "../../src/modules/applications/service";
import type { ApplicationRepository } from "../../src/modules/applications/ports";
import { applicationAgenda } from "../../src/modules/applications/agenda";
const uuid = () => crypto.randomUUID();
const input = { title: "Role", company: "Company", externalUrl: "https://jobs.test.invalid/role" };
it("bounds external input and rejects credentials, protocols, malformed links and forged fields", () => {
  expect(
    externalTrackSchema.parse({ ...input, externalUrl: "HTTPS://jobs.test.invalid/role" })
      .externalUrl,
  ).toBe(input.externalUrl);
  expect(externalTrackSchema.parse({ ...input, externalUrl: null }).externalUrl).toBeNull();
  for (const externalUrl of [
    "javascript:alert(1)",
    "http://example.com/",
    "https://a:b@example.com/",
    "https://example.com:0/",
    "https://example.com:99999/",
    "https://example.com/has space",
    "https://example.com/\\\\x",
  ])
    expect(externalTrackSchema.safeParse({ ...input, externalUrl }).success).toBe(false);
  for (const value of [
    { ...input, title: " " },
    { ...input, title: "😀".repeat(101) },
    { ...input, company: "\t\n" },
    { ...input, ownerId: uuid() },
    { ...input, stage: "Applied" },
  ])
    expect(externalTrackSchema.safeParse(value).success).toBe(false);
});
it("authorizes owner creation before persistence and keeps normalized input separate from public catalog tracking", async () => {
  let calls = 0;
  const repo = {
    trackExternal: async () => {
      calls++;
      throw Error("unexpected");
    },
  } as unknown as ApplicationRepository;
  const service = new ApplicationService(repo, {
    authorize: async () => {
      throw Error("Denied");
    },
  });
  await expect(
    service.trackExternal({ userId: uuid(), role: "member" }, input, uuid()),
  ).rejects.toThrow("Denied");
  expect(calls).toBe(0);
});
it("does not turn an unverified external target into a missing catalog alert", () => {
  const id = uuid();
  const a = applicationSchema.parse({
    id,
    ownerId: uuid(),
    targetKind: "external",
    jobId: null,
    jobVersionId: null,
    externalUrl: input.externalUrl,
    revision: 1,
    cycle: 1,
    title: input.title,
    company: input.company,
    sources: [],
    available: false,
    stage: "Saved",
    note: "",
    confirmationReference: null,
    resume: null,
    followUps: [
      {
        id: uuid(),
        title: "My next step",
        dueAt: "2026-12-08T00:00:00Z",
        completed: false,
        createdAt: "2026-12-05T00:00:00Z",
      },
    ],
    createdAt: "2026-12-05T00:00:00Z",
    updatedAt: "2026-12-05T00:00:00Z",
  });
  expect(applicationAgenda([a], new Set([id])).map((i) => i.kind)).toEqual(["followup"]);
  expect(applicationSchema.safeParse({ ...a, jobId: uuid() }).success).toBe(false);
  expect(applicationSchema.safeParse({ ...a, targetKind: "catalog" }).success).toBe(false);
});
