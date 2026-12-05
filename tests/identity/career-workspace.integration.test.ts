import { beforeAll, afterAll, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { LocalFixtures } from "../support/local-fixtures";
import { offlineLessonReportFixture } from "../support/offline-report";
import { applicationSchema } from "../../src/modules/applications/model";
import { sessionSchema } from "../../src/modules/interview/model";
import { chromium, expect as webExpect } from "@playwright/test";
let stack: LocalFixtures;
beforeAll(async () => {
  stack = await LocalFixtures.open();
});
it("opens the reminded application beyond the first tracker page without changing it", async () => {
  const owner = await stack.member(),
    id = crypto.randomUUID(),
    taskId = crypto.randomUUID();
  await stack.sql.query(
    "insert into public.applications(id,user_id,job_key,job_snapshot,cycle,stage) values($1,$2,$3,$4,1,'Saved')",
    [
      id,
      owner.id,
      crypto.randomUUID(),
      { targetKind: "external", title: "Synthetic older target", company: "Fixture", sources: [] },
    ],
  );
  await stack.sql.query(
    "insert into public.follow_up_tasks(application_id,id,title,due_at) values($1,$2,'Synthetic target follow-up',clock_timestamp()-interval '1 hour')",
    [id, taskId],
  );
  for (let i = 0; i < 21; i++)
    await stack.sql.query(
      "insert into public.applications(user_id,job_key,job_snapshot,cycle,stage) values($1,$2,$3,1,'Saved')",
      [
        owner.id,
        crypto.randomUUID(),
        { targetKind: "external", title: `Synthetic newer ${i}`, company: "Fixture", sources: [] },
      ],
    );
  const first = await stack.request("applications", owner);
  expect(first.status).toBe(200);
  expect((await first.json()).data.some((r: { id: string }) => r.id === id)).toBe(false);
  const baseline = await stack.request(`applications/${id}`, owner);
  expect(baseline.status).toBe(200);
  const before = await baseline.json();
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage(),
    writes: string[] = [];
  try {
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return {
          name: part.slice(0, i),
          value: part.slice(i + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    page.on("request", (r) => {
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(`${stack.origin}/workspace/`);
    const reminder = page
      .locator(".career-reminders")
      .getByRole("link", { name: "Synthetic target follow-up", exact: true });
    const destination = `/applications/?application=${id}&followup=${taskId}`;
    await webExpect(reminder).toHaveAttribute("href", destination);
    await reminder.click();
    await webExpect(page).toHaveURL(stack.origin + destination);
    await webExpect(
      page.getByRole("heading", { name: "Synthetic older target", exact: true }),
    ).toBeVisible();
    const task = page
      .getByRole("region", { name: "Follow-up tasks", exact: true })
      .getByRole("listitem")
      .filter({ hasText: "Synthetic target follow-up" });
    await webExpect(task).toBeFocused();
    expect(writes).toEqual([]);
    const after = await stack.request(`applications/${id}`, owner);
    expect(await after.json()).toEqual(before);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("returns to the chosen daily budget and offers the next task after a lesson review", async () => {
  const owner = await stack.member();
  const started = await stack.request(
    "interviews",
    owner,
    "POST",
    { locale: "en", level: "mid", weeklyHours: 2 },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(started.status).toBe(201);
  const { id } = sessionSchema.parse((await started.json()).data);
  const fixture = offlineLessonReportFixture();
  const report = fixture.report!;
  const shortPrompt = "Compare the model on five fixed cases.";
  const short = { ...report.plan[0], minutes: 14, practice: shortPrompt };
  const nextPrompt = "Rehearse a different failure example.";
  const now = Date.now();
  report.generatedAt = new Date(now - 2 * 86400000).toISOString();
  report.plan = [
    ...Array.from({ length: 3 }, (_, index) => ({
      week: 1,
      answerRef: "project",
      practice: `Longer task ${index + 1}`,
      minutes: 30,
      courseId: null,
    })),
    short,
    { week: 1, answerRef: "project", practice: nextPrompt, minutes: 10, courseId: null },
  ];
  await stack.sql.query(
    "update public.interview_sessions set state='completed',report=$2,answers=$3,practice=$4 where id=$1",
    [
      id,
      report,
      fixture.answers,
      {
        "3": {
          evidenceUrl: "",
          reviews: 1,
          reviewedAt: report.generatedAt,
          nextDue: new Date(now - 86400000).toISOString(),
        },
        "4": {
          evidenceUrl: "",
          reviews: 1,
          reviewedAt: report.generatedAt,
          nextDue: new Date(now - 43200000).toISOString(),
        },
      },
    ],
  );
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
        const split = part.indexOf("=");
        return { name: part.slice(0, split), value: part.slice(split + 1), url: stack.origin };
      }),
    );
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.pathname.startsWith("/api/") &&
        request.method() !== "GET" &&
        !request.redirectedFrom()
      )
        writes.push(url.pathname);
    });
    await page.goto(`${stack.origin}/workspace/`);
    const daily = page.getByRole("region", { name: "Today's three actions" });
    await webExpect(daily.getByText("Longer task 1", { exact: true })).toBeVisible();
    const lesson = daily.getByRole("link", { name: "Review Adding structure to your evaluations" });
    await webExpect(lesson).toHaveCount(0);
    await daily.getByRole("combobox", { name: "Available time today" }).selectOption("15");
    await webExpect(lesson).toBeVisible();
    await webExpect(lesson).toHaveAccessibleDescription(`${shortPrompt} About 14 minutes`);
    await webExpect(daily.getByText("Longer task 1", { exact: true })).toHaveCount(0);
    const href = `/interviews/?session=${id}&returnDailyMinutes=15#interview-practice-3`;
    await webExpect(lesson).toHaveAttribute("href", href);
    await lesson.click();
    await webExpect(page).toHaveURL(stack.origin + href);
    const task = page.getByRole("article", { name: shortPrompt, exact: true });
    await webExpect(task).toBeFocused();
    await webExpect(task.getByText("Adding structure to your evaluations")).toBeVisible();
    expect(writes).toEqual([]);
    const back = task.getByRole("link", { name: "Back to today's actions", exact: true });
    await webExpect(back).toHaveAttribute("href", "/workspace/?dailyMinutes=15#daily-actions");
    await task.getByRole("button", { name: "Mark practice reviewed", exact: true }).click();
    await webExpect(task.getByText("Practice reviews: 2", { exact: false })).toBeVisible();
    await back.click();
    await webExpect(page).toHaveURL(`${stack.origin}/workspace/?dailyMinutes=15#daily-actions`);
    await webExpect(daily).toBeFocused();
    await webExpect(daily.getByRole("combobox", { name: "Available time today" })).toHaveValue(
      "15",
    );
    await webExpect(lesson).toHaveCount(0);
    const next = daily.getByRole("link", { name: "Review a practice task", exact: true });
    await webExpect(next).toHaveAccessibleDescription(`${nextPrompt} About 10 minutes`);
    await webExpect(next).toHaveAttribute(
      "href",
      `/interviews/?session=${id}&returnDailyMinutes=15#interview-practice-4`,
    );
    expect(writes.map((path) => path.replace(/\/$/, ""))).toEqual([
      `/api/v1/interviews/${id}/practice`,
    ]);

    await page.goto(
      `${stack.origin}/interviews/?session=${id}&returnDailyMinutes=15&returnDailyMinutes=30#interview-practice-3`,
    );
    await webExpect(task).toBeFocused();
    await webExpect(back).toHaveCount(0);
  } finally {
    await context.close();
    await browser.close();
  }
});

it("keeps two interview practice plans linked to their own tracked applications", async () => {
  const owner = await stack.member();
  const other = await stack.member();
  const seedRolePractice = async (title: string, company: string, minutes: number, due: string) => {
    const tracked = await stack.request(
      "applications/external",
      owner,
      "POST",
      { title, company, externalUrl: null },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(tracked.status).toBe(201);
    const application = applicationSchema.parse((await tracked.json()).data);
    const started = await stack.request(
      "interviews",
      owner,
      "POST",
      { locale: "en", level: "mid", weeklyHours: 2, applicationId: application.id },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(started.status).toBe(201);
    const { id, application_id } = sessionSchema.parse((await started.json()).data);
    expect(application_id).toBe(application.id);
    const fixture = offlineLessonReportFixture();
    const report = fixture.report!;
    report.generatedAt = due;
    report.plan[0].minutes = minutes;
    await stack.sql.query(
      "update public.interview_sessions set state='completed',report=$2,answers=$3 where id=$1",
      [id, report, fixture.answers],
    );
    return { sessionId: id, application };
  };

  const now = Date.now();
  const first = await seedRolePractice(
    "Retrieval Engineer",
    "Longer Task Co",
    30,
    new Date(now - 2 * 86400000).toISOString(),
  );
  const second = await seedRolePractice(
    "Evaluation Engineer",
    "Shorter Task Co",
    14,
    new Date(now - 86400000).toISOString(),
  );
  const browser = await chromium.launch();
  try {
    for (const member of [owner, other]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        await context.addCookies(
          member.cookie.split("; ").map((part) => {
            const split = part.indexOf("=");
            return { name: part.slice(0, split), value: part.slice(split + 1), url: stack.origin };
          }),
        );
        const page = await context.newPage();
        await page.goto(`${stack.origin}/workspace/`);
        const daily = page.getByRole("region", { name: "Today's three actions" });
        const firstRole = daily.getByRole("link", {
          name: "Open application for Retrieval Engineer · Longer Task Co",
          exact: true,
        });
        const secondRole = daily.getByRole("link", {
          name: "Open application for Evaluation Engineer · Shorter Task Co",
          exact: true,
        });
        if (member.id === other.id) {
          await webExpect(daily.getByText("Choose one target role", { exact: true })).toBeVisible();
          await webExpect(firstRole).toHaveCount(0);
          await webExpect(secondRole).toHaveCount(0);
          continue;
        }
        const lesson = daily.getByRole("link", {
          name: "Review Adding structure to your evaluations",
        });
        await webExpect(firstRole).toHaveAttribute(
          "href",
          `/applications/?application=${first.application.id}`,
        );
        await webExpect(lesson).toHaveAttribute(
          "href",
          `/interviews/?session=${first.sessionId}&returnDailyMinutes=30#interview-practice-0`,
        );
        await webExpect(secondRole).toHaveCount(0);
        await daily.getByRole("combobox", { name: "Available time today" }).selectOption("15");
        await webExpect(secondRole).toHaveAttribute(
          "href",
          `/applications/?application=${second.application.id}`,
        );
        await webExpect(lesson).toHaveAttribute(
          "href",
          `/interviews/?session=${second.sessionId}&returnDailyMinutes=15#interview-practice-0`,
        );
        await webExpect(firstRole).toHaveCount(0);
        await secondRole.click();
        await webExpect(page).toHaveURL(
          `${stack.origin}/applications/?application=${second.application.id}`,
        );
        await webExpect(
          page.getByRole("heading", { name: "Evaluation Engineer", exact: true }),
        ).toBeVisible();
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});

afterAll(async () => {
  if (stack) await stack.close();
});
it("enforces coaching leases and showcase revocation in the actual database", async () => {
  const client = await stack.sql.connect();
  try {
    await client.query("begin");
    await client.query(await readFile("tests/interview/career-workspace.sql", "utf8"));
    await client.query(await readFile("tests/interview/retakes.sql", "utf8"));
    await client.query(await readFile("tests/interview/notifications.sql", "utf8"));
    const result = await client.query(`select
      has_table_privilege('anon','public.profile_showcases','select') as table_read,
      has_function_privilege('anon','public.profile_showcase_read()','execute') as private_read,
      has_function_privilege('anon','public.profile_showcase_public(uuid)','execute') as public_read,
      has_function_privilege('authenticated','public.interview_coach_claim(uuid,uuid,integer,text,text)','execute') as claim`);
    expect(result.rows[0]).toEqual({
      table_read: false,
      private_read: false,
      public_read: true,
      claim: false,
    });
  } finally {
    await client.query("rollback");
    client.release();
  }
});

it("identifies the verified owner of empty and populated private summary pages", async () => {
  const first = await stack.member(),
    second = await stack.member();
  for (const member of [first, second]) {
    for (const path of ["evidence?limit=1", "learning-plans"]) {
      const response = await stack.request(path, member);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      const page = await response.json();
      expect(page.ownerId).toBe(member.id);
      expect(page.data).toEqual([]);
    }
  }
  const profile = await (await stack.request("profile", first)).json();
  const label = `Owned fixture ${crypto.randomUUID()}`;
  const created = await stack.request("evidence", first, "POST", {
    expectedRevision: profile.data.revision,
    evidence: {
      source: "self-report",
      label,
      context: "Isolated owner metadata check",
      observedAt: "2026-11-01T00:00:00Z",
      skills: ["python"],
      claimedLevel: 1,
    },
  });
  expect(created.status).toBe(201);
  const own = await (await stack.request("evidence?limit=1", first)).json();
  expect(own.ownerId).toBe(first.id);
  expect(own.data.map((item: { label: string }) => item.label)).toEqual([label]);
  const other = await (await stack.request("evidence?limit=1", second)).json();
  expect(other.ownerId).toBe(second.id);
  expect(other.data).toEqual([]);
  expect((await stack.request("evidence?limit=50", first)).status).toBe(200);
  expect((await stack.request("evidence?limit=100", first)).status).toBe(400);
  for (const path of ["evidence", "learning-plans"]) {
    expect((await stack.request(path)).status).toBe(401);
    expect((await stack.request(`${path}?ownerId=${second.id}`, first)).status).toBe(400);
  }
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const writes: string[] = [];
  try {
    await context.addCookies(
      first.cookie.split("; ").map((part) => {
        const at = part.indexOf("=");
        return {
          name: part.slice(0, at),
          value: part.slice(at + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    page.on("request", (r) => {
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(stack.origin + "/workspace/");
    await webExpect(
      page.getByRole("button", { name: "Refresh activity", exact: true }),
    ).toBeEnabled();
    await webExpect(page.locator(".career-stats strong")).toHaveText(["0", "0", "1"]);
    await webExpect(
      page.getByText("Skill evidence could not be loaded.", { exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /^Python/ }).click();
    await webExpect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});
