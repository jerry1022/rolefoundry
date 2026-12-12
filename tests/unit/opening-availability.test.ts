import { expect, it, vi } from "vitest";
import { createAvailabilityLookup } from "../../src/modules/jobs/adapters/opening-availability";
import type { PublishedJob } from "../../src/modules/jobs/model";

vi.mock("server-only", () => ({}));
const url = "https://job-boards.greenhouse.io/example/jobs/1234";
function role(fields: object = {}) {
  return {
    versionId: "current",
    sources: [{ id: "main", isDemo: false, url, freshness: "current", ...fields }],
  } as PublishedJob;
}
it("checks only the exact selected live version and eligible primary source", async () => {
  const probe = vi.fn(async () => "listed" as const);
  const check = createAvailabilityLookup(probe);
  for (const item of [
    role({ isDemo: true }),
    role({ url: "https://example.invalid/jobs/1234" }),
    role({ id: "other" }),
    { ...role(), versionId: "old" },
    { ...role(), expiresAt: "2021-02-03T00:00:00Z" },
  ])
    await expect(check(item, "current", "main")).rejects.toMatchObject({ status: 404 });
  expect(probe).not.toHaveBeenCalled();
});
it("coalesces simultaneous requests, rechecks failures sooner and never reuses a changed posting", async () => {
  let now = 1_800_000_000_000;
  const probe = vi
    .fn<() => Promise<"listed" | "unavailable">>()
    .mockResolvedValueOnce("unavailable")
    .mockResolvedValue("listed");
  const check = createAvailabilityLookup(probe, () => now);
  const run = (job = role()) => check(job, "current", "main");
  const [a, b] = await Promise.all([run(), run()]);
  expect(a).toEqual({ status: "unavailable", checkedAt: new Date(now).toISOString(), url });
  expect(b).toEqual(a);
  expect(probe).toHaveBeenCalledTimes(1);
  now += 29999;
  expect(await run()).toEqual(a);
  now += 1;
  const result = await run();
  expect(result.status).toBe("listed");
  now += 599999;
  expect(await run()).toEqual(result);
  expect(probe).toHaveBeenCalledTimes(2);
  now += 1;
  expect((await run()).checkedAt).not.toBe(result.checkedAt);
  await run(role({ url: url + "5" }));
  expect(probe).toHaveBeenCalledTimes(4);
});
it("bounds concurrent work without treating overload as a missing posting", async () => {
  const pending = Promise.withResolvers<"listed">();
  const probe = vi.fn(() => pending.promise);
  const check = createAvailabilityLookup(probe);
  const calls = [1, 2, 3].map((n) => check(role({ url: url + n }), "current", "main"));
  await expect(check(role(), "current", "main")).resolves.toMatchObject({ status: "unavailable" });
  expect(probe).toHaveBeenCalledTimes(3);
  pending.resolve("listed");
  await Promise.all(calls);
  await expect(check(role(), "current", "main")).resolves.toMatchObject({ status: "listed" });
});
