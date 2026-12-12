import { beforeAll, afterAll, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures } from "../support/local-fixtures";
import { offlineReportFixture } from "../support/offline-report";
let stack: LocalFixtures;
beforeAll(async () => {
  stack = await LocalFixtures.open();
});
afterAll(async () => {
  await stack?.close();
});
it("downloads a genuine owner's stored report without generating AI or mutating its private source", async () => {
  const owner = await stack.member(),
    other = await stack.member(),
    fixture = offlineReportFixture();
  const created = await stack.request(
    "interviews",
    owner,
    "POST",
    { locale: "ja", level: "mid", weeklyHours: 2 },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(created.status).toBe(201);
  const id = (await created.json()).data.id;
  await stack.sql.query(
    "update public.interview_sessions set state='completed',answers=$2,report=$3,custom_questions=$4,coaching=$5,practice=$6 where id=$1",
    [
      id,
      fixture.answers,
      fixture.report,
      fixture.custom_questions,
      fixture.coaching,
      fixture.practice,
    ],
  );
  const before = (await (await stack.request(`interviews/${id}`, owner)).json()).data;
  expect((await stack.request(`interviews/${id}`, other)).status).toBe(404);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    await context.addCookies(
      owner.cookie.split("; ").map((p) => {
        const at = p.indexOf("=");
        return {
          name: p.slice(0, at),
          value: p.slice(at + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage(),
      writes: string[] = [];
    page.on("request", (r) => {
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(stack.origin + "/interviews/?session=" + id);
    const button = page.getByRole("button", {
      name: "Download practice report (TXT)",
      exact: true,
    });
    await webExpect(button).toBeEnabled();
    const download = page.waitForEvent("download");
    await button.click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("rolefoundry-interview-report.txt");
    const text = await readFile((await file.path())!, "utf8");
    expect(text).toContain(fixture.report!.feedback.reviews[0].quote);
    expect(text).toContain(fixture.report!.plan[0].practice);
    for (const value of [
      id,
      owner.id,
      owner.email,
      "Full answer stays private.",
      fixture.practice["0"].evidenceUrl,
    ])
      expect(text).not.toContain(value);
    await page.getByText("Schedule practice in my calendar", { exact: true }).click();
    const calendar = page.getByRole("button", { name: "Download practice plan (ICS)" });
    const fresh = page.waitForResponse(
      (response) => new URL(response.url()).pathname.includes(id) && response.status() === 200,
    );
    const pending = page.waitForEvent("download");
    await calendar.click();
    await fresh;
    const plan = await pending;
    expect(plan.suggestedFilename()).toBe("rolefoundry-practice-plan.ics");
    const ics = (await readFile(await plan.path(), "utf8")).replace(/\r\n /g, "");
    expect(ics).toContain("DURATION:PT30M");
    expect(ics).toContain("SUMMARY:Practice task 1");
    for (const hidden of [
      id,
      owner.id,
      owner.email,
      fixture.report!.plan[0].practice,
      fixture.report!.feedback.reviews[0].quote,
      fixture.practice["0"].evidenceUrl,
      "Full answer stays private.",
      "https://",
    ])
      expect(ics).not.toContain(hidden);
    expect(writes).toEqual([]);
    expect((await (await stack.request(`interviews/${id}`, owner)).json()).data).toEqual(before);
    await context.clearCookies();
    const errors: string[] = [];
    page.on("download", () => errors.push("unexpected download"));
    const denied = page.waitForResponse(
      (r) => new URL(r.url()).pathname.includes(id) && r.status() === 401,
    );
    await button.click();
    await denied;
    await webExpect(button).toHaveCount(0);
    expect(errors).toEqual([]);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});
