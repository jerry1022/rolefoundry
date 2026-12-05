import { beforeAll, afterAll, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { LocalFixtures } from "../support/local-fixtures";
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
