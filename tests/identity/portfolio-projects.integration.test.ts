import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { portfolioProjectSchema, projectPageSchema } from "../../src/modules/outcomes/projects";
import type { LearningCourse } from "../../src/modules/learning/model";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember, packetId: string;
const requirement = "Build a Python data-validation pipeline.";
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
  const response = await stack.request(
    "outcomes/packets",
    owner,
    "POST",
    {
      title: "Authored portfolio role",
      company: "Fixture",
      description: requirement + "\nRecord evaluation failures and limitations.",
      resumeVersionId: null,
      locale: "en",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(response.status).toBe(201);
  packetId = (await response.json()).data.id;
});
afterAll(async () => {
  await stack?.close();
});
const input = () => ({ packetId, requirement, locale: "en" });
it("grounds proposals in an owned source and snapshots the real positive profile budget", async () => {
  expect((await stack.request("outcomes/projects")).status).toBe(401);
  const key = crypto.randomUUID();
  const response = await stack.request("outcomes/projects", owner, "POST", input(), {
    "Idempotency-Key": key,
  });
  expect(response.status).toBe(201);
  const p = portfolioProjectSchema.parse((await response.json()).data);
  expect(p.weeklyHours).toBe(5);
  expect(p.requirement).toBe(requirement);
  const repeated = await stack.request("outcomes/projects", owner, "POST", input(), {
    "Idempotency-Key": key,
  });
  expect((await repeated.json()).data.id).toBe(p.id);
  expect(
    (
      await stack.request("outcomes/projects", other, "POST", input(), {
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await stack.request(
        "outcomes/projects",
        owner,
        "POST",
        { ...input(), requirement: "Invented qualification not in the source" },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);
  await stack.sql.query(
    "insert into public.career_preferences(user_id,weekly_hours) values($1,0) on conflict(user_id) do update set weekly_hours=0",
    [owner.id],
  );
  expect(
    (
      await stack.request("outcomes/projects", owner, "POST", input(), {
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(409);
  await stack.sql.query("update public.career_preferences set weekly_hours=1 where user_id=$1", [
    owner.id,
  ]);
  const second = await stack.request("outcomes/projects", owner, "POST", input(), {
    "Idempotency-Key": crypto.randomUUID(),
  });
  expect((await second.json()).data.weeklyHours).toBe(1);
});
it("isolates progress, rejects stale edits and includes projects in private exports", async () => {
  const list = await stack.request("outcomes/projects", owner);
  const page = projectPageSchema.parse((await list.json()).data),
    p = page.data[0];
  const edit = {
    expectedRevision: p.revision,
    completed: ["baseline"],
    evidenceUrl: "https://example.com/authored-project",
    note: "Self-reported synthetic progress",
  };
  expect((await stack.request(`outcomes/projects/${p.id}`, other, "PATCH", edit)).status).toBe(404);
  expect((await stack.request(`outcomes/projects/${p.id}`, owner, "PATCH", edit)).status).toBe(200);
  expect((await stack.request(`outcomes/projects/${p.id}`, owner, "PATCH", edit)).status).toBe(409);
  expect(
    (
      await stack.request(`outcomes/projects/${p.id}`, owner, "PATCH", {
        ...edit,
        expectedRevision: 2,
        evidenceUrl: "javascript:alert(1)",
      })
    ).status,
  ).toBe(400);
  const evidence = await stack.sql.query("select count(*) from public.evidence where user_id=$1", [
    owner.id,
  ]);
  expect(Number(evidence.rows[0].count)).toBe(0);
  const snapshot = await stack.sql.query("select public.account_export_snapshot($1) as payload", [
    owner.id,
  ]);
  expect(snapshot.rows[0].payload.data.portfolioProjects.length).toBe(2);
  const direct = await owner.client.from("portfolio_projects").select("*");
  expect(direct.error).not.toBeNull();
});
it("supports mobile project creation, progress reload and README download", async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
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
    const page = await context.newPage();
    const course: LearningCourse = {
      id: crypto.randomUUID(),
      versionId: crypto.randomUUID(),
      providerId: "deeplearning-ai",
      providerName: "DeepLearning.AI",
      title: "AI Python for Beginners",
      url: "https://www.deeplearning.ai/courses/ai-python-for-beginners",
      summary: "Fixture for reviewed Python practice.",
      skills: ["python"],
      prerequisiteSkills: [],
      prerequisiteCourseIds: [],
      language: "English",
      difficulty: "Beginner",
      format: "Course",
      officialMinutes: 620,
      editorialMinutes: null,
      durationNote: "Official course duration",
      practice: { prompt: "Use Python.", completionCriteria: "Save a test result.", minutes: 15 },
      version: 1,
      revision: 1,
      dictionaryVersion: 1,
      availability: "available",
      lastReviewedAt: null,
      source: {
        id: crypto.randomUUID(),
        name: "Reviewed Python fixture",
        publisher: "DeepLearning.AI",
        rightsSummary: "Public course reference",
        isDemo: false,
      },
    };
    await context.route(/\/api\/v1\/courses\/?(?:\?|$)/, async (route) => {
      const skill = new URL(route.request().url()).searchParams.get("skill");
      if (skill !== "python") return route.continue();
      await route.fulfill({
        json: { data: [course], nextCursor: null, revision: 1, dictionaryVersion: 1 },
      });
    });
    await context.route(new RegExp(`/api/v1/courses/${course.id}/?$`), (route) =>
      route.fulfill({ json: { data: course } }),
    );
    page.on("pageerror", (error) => console.error("Project UI error:", error.message));
    page.setDefaultTimeout(7000);
    await page.goto(`${stack.origin}/projects/`);
    await page.getByLabel("Saved preparation packets", { exact: true }).selectOption(packetId);
    await page.getByLabel("Requirement to demonstrate", { exact: true }).selectOption(requirement);
    await page.getByRole("button", { name: "Create portfolio project", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "One reproducible demonstration" }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download README scaffold", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("README.md");
    await page
      .getByLabel("Project observations", { exact: true })
      .fill("Actual observation placeholder; synthetic fixture.");
    const saved = page.waitForResponse(
      (r) =>
        r.status() === 200 &&
        r.request().method() === "PATCH" &&
        r.url().includes("/outcomes/projects/"),
    );
    await page.getByRole("button", { name: "Save project progress", exact: true }).click();
    await saved;
    await page.reload();
    await page
      .getByRole("button", {
        name: new RegExp("Authored portfolio role.*Build a Python data-validation pipeline"),
      })
      .first()
      .click();
    await page.screenshot({ path: ".local/projects-mobile.png", fullPage: true });
    await webExpect(page.getByLabel("Project observations", { exact: true })).toHaveValue(
      "Actual observation placeholder; synthetic fixture.",
    );
    const practice = page.getByRole("region", { name: "Course practice for this project" });
    await webExpect(
      practice.getByRole("link", { name: course.title, exact: true }),
    ).toHaveAttribute("href", course.url);
    const note = page.getByLabel("Project observations", { exact: true });
    await note.fill("Keep this unsaved while I practice.");
    const opened = page.waitForEvent("popup");
    await practice.getByRole("link", { name: /^Practice Using files in Python/ }).click();
    const exercise = await opened;
    await webExpect(
      exercise.getByRole("region", { name: "Reviewed course exercise" }),
    ).toContainText("Write a Python script that summarizes a text file.");
    const exerciseUrl = new URL(exercise.url());
    expect(exerciseUrl.searchParams.get("lesson")).toBe("python-file-handling");
    expect(exerciseUrl.searchParams.has("portfolioProject")).toBe(false);
    const projects = projectPageSchema.parse(
      (await (await stack.request("outcomes/projects", owner)).json()).data,
    );
    const savedProject = projects.data.find(
      (project) => project.note === "Actual observation placeholder; synthetic fixture.",
    );
    if (!savedProject) throw Error("Expected the project saved by this test");
    const original = exercise.getByRole("link", { name: "Back to this portfolio project" });
    const originalPath = `/projects/?record=${savedProject.id}`;
    await webExpect(original).toHaveAttribute("href", originalPath);
    const result = exercise.getByLabel("Outcome and supporting evidence");
    await result.fill("Three local cases tested.");
    exercise.once("dialog", (dialog) => void dialog.dismiss());
    await original.click();
    await webExpect(result).toHaveValue("Three local cases tested.");
    exercise.once("dialog", (dialog) => void dialog.accept());
    await original.click();
    await webExpect(exercise).toHaveURL(stack.origin + originalPath);
    await webExpect(
      exercise.getByRole("heading", { name: "One reproducible demonstration" }),
    ).toBeFocused();
    await webExpect(exercise.getByLabel("Project observations", { exact: true })).toHaveValue(
      "Actual observation placeholder; synthetic fixture.",
    );
    await webExpect(note).toHaveValue("Keep this unsaved while I practice.");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("purges linked projects when a private packet is deleted", async () => {
  const response = await stack.request(`outcomes/packets/${packetId}`, owner, "DELETE", {
    expectedRevision: 1,
  });
  expect(response.status).toBe(200);
  const list = await stack.request("outcomes/projects", owner);
  expect((await list.json()).data.data).toEqual([]);
});
