import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const id = "00000000-0000-4000-8000-000000000001";
const taskId = "00000000-0000-4000-8000-000000000002";
test.beforeEach(async () => {
  test.skip(
    process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
    "Requires connected UI flag; transport mocked.",
  );
});
test("command center renders private actions, calendar and a keyboard-selectable skill graph", async ({
  page,
}, info) => {
  const writes: string[] = [];
  const reads: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/api/")) return;
    if (request.method() === "GET") reads.push(path);
    else writes.push(path);
  });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = { data: [] };
    if (path.includes("/applications")) {
      const record = {
        id,
        ownerId: id,
        revision: 1,
        cycle: 1,
        targetKind: "external",
        externalUrl: null,
        jobId: null,
        jobVersionId: null,
        title: "RAG engineer",
        company: "Example",
        sources: [],
        available: false,
        stage: "Saved",
        note: "",
        confirmationReference: null,
        resume: null,
        followUps: [
          {
            id: taskId,
            title: "Ask about timeline",
            dueAt: "2026-12-03T00:00:00Z",
            completed: false,
            createdAt: "2026-12-01T00:00:00Z",
          },
        ],
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      };
      const applicationPath = path.replace(/\/$/, "");
      json = applicationPath.endsWith(`/applications/${id}`)
        ? { data: record }
        : {
            ownerId: id,
            data: applicationPath.endsWith("/applications") ? [record] : [],
            nextCursor: null,
          };
    }
    if (path.includes("/interviews"))
      json = {
        data: {
          ownerId: id,
          sessions: [],
          reportEnabled: false,
          recipients: [],
        },
      };
    if (path.includes("/evidence"))
      json = {
        ownerId: id,
        data: [
          {
            id,
            versionId: id,
            version: 1,
            source: "portfolio-reference",
            label: "My retrieval demo",
            context: "Compared retrieval approaches",
            observedAt: "2026-12-01T00:00:00Z",
            createdAt: "2026-12-01T00:00:00Z",
            skills: ["rag"],
            claimedLevel: null,
            url: "https://example.com/demo",
            sourceRef: null,
            sourceVersion: "1",
            rubricVersion: null,
            outcome: null,
            reviewState: "unreviewed",
          },
        ],
        nextCursor: null,
        revision: 1,
        dictionaryVersion: 1,
      };
    if (path.includes("/notifications"))
      json = {
        data: {
          ownerId: id,
          revision: 0,
          enabled: false,
          locale: "en",
          followups: true,
          jobChanges: true,
          newJobs: false,
          history: [],
        },
      };
    if (path.includes("/learning-plans")) json = { ownerId: id, data: [], nextCursor: null };
    if (path.includes("/outcomes/daily"))
      json = {
        data: {
          ownerId: id,
          weeklyHours: 5,
          packets: [],
          projects: [],
          feedback: [],
          radar: { hasPreferences: false, lastReviewedAt: null },
        },
      };
    await route.fulfill({ json });
  });
  await page.goto("/workspace/");
  await expect(page.getByRole("heading", { name: "Today's three actions" })).toBeVisible();
  await expect(page.getByText("My retrieval demo", { exact: true })).toBeVisible();
  await expect(
    page
      .locator(".career-reminders")
      .getByRole("link", { name: "Ask about timeline", exact: true }),
  ).toHaveAttribute("href", `/applications/?application=${id}&followup=${taskId}`);
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export calendar reminders" }).click();
  expect((await download).suggestedFilename()).toBe("rolefoundry-reminders.ics");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 });
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: `${theme} theme`, exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
      await page.evaluate(async () => {
        await Promise.allSettled(
          document
            .getAnimations()
            .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
            .map((a) => a.finished),
        );
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.evaluate(() => {
        (document.activeElement as HTMLElement)?.blur();
        window.scrollTo(0, 0);
      });
      await page.screenshot({
        path: info.outputPath(`career-${width}-${theme}.png`),
        fullPage: true,
      });
    }
  }
  await page.getByRole("button", { name: /^Python/ }).click();
  await expect(
    page.getByText("No saved evidence for this skill yet.", { exact: true }),
  ).toBeVisible();

  const agendaLink = page.locator(".career-reminders").getByRole("link", {
    name: "Ask about timeline",
    exact: true,
  });
  await agendaLink.click();
  const tasks = page.getByRole("region", { name: "Follow-up tasks", exact: true });
  await expect(tasks.getByRole("listitem").filter({ hasText: "Ask about timeline" })).toBeFocused();
  await expect(tasks.getByRole("button", { name: "Edit follow-up", exact: true })).toBeVisible();
  await expect(tasks.getByRole("textbox", { name: "Edit next step", exact: true })).toHaveCount(0);
  expect(reads.some((path) => path.includes("/follow-ups/"))).toBe(false);

  const missing = "00000000-0000-4000-8000-000000000003";
  await page.goto(`/applications/?application=${id}&followup=${missing}`);
  await expect(tasks).toBeFocused();
  await expect(tasks.getByRole("status")).toHaveText(
    "This follow-up is unavailable. Review the current tasks for this application.",
  );
  await expect(tasks.getByText("Ask about timeline", { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});
test("showcase requires a matching preview before publishing and can revoke its link", async ({
  page,
}) => {
  let revision = 0,
    published = false;
  let releaseSave!: () => void;
  const saveGate = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route("**/api/v1/profile/showcase**", async (route) => {
    if (route.request().method() === "POST") {
      const input = route.request().postDataJSON();
      expect(input.expectedRevision).toBe(revision);
      revision++;
      published = input.publish;
      if (input.publish) await saveGate;
      await route.fulfill({
        json: {
          data: { revision, content: input.content, published, token: published ? id : null },
        },
      });
    } else
      await route.fulfill({ json: { data: { revision, content: null, published, token: null } } });
  });
  await page.goto("/showcase/");
  await page
    .getByRole("textbox", { name: "Showcase title", exact: true })
    .fill("My engineering projects");
  const publish = page.getByRole("button", { name: "Publish this preview", exact: true });
  await expect(publish).toBeDisabled();
  await page.getByRole("button", { name: "Preview selected content", exact: true }).click();
  await expect(publish).toBeEnabled();
  await page
    .getByRole("textbox", { name: "About your work", exact: true })
    .fill("I build retrieval demos.");
  await expect(publish).toBeDisabled();
  await page.getByRole("button", { name: "Preview selected content", exact: true }).click();
  await publish.click();
  await expect(page.getByRole("textbox", { name: "Showcase title", exact: true })).toBeDisabled();
  releaseSave();
  await expect(page.getByRole("link", { name: "Open published showcase" })).toHaveAttribute(
    "href",
    new RegExp(`view=${id}`),
  );
  // Revocation must remain possible even while the unsaved draft is invalid.
  await page.getByRole("textbox", { name: "Showcase title", exact: true }).fill("");
  await page.getByRole("button", { name: "Withdraw published showcase" }).click();
  await expect(page.getByRole("link", { name: "Open published showcase" })).toHaveCount(0);
  expect(published).toBe(false);
  await expect(page.getByRole("textbox", { name: "Showcase title", exact: true })).toHaveValue("");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("email summary saves explicit opt-in and can be disabled after reload", async ({ page }) => {
  let state = {
    ownerId: id,
    revision: 0,
    enabled: false,
    locale: "en",
    followups: true,
    jobChanges: true,
    newJobs: false,
    history: [],
  };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/notifications")) {
      if (route.request().method() === "PATCH") {
        const input = route.request().postDataJSON();
        expect(input.expectedRevision).toBe(state.revision);
        expect(input.expectedOwnerId).toBe(id);
        expect(input).not.toHaveProperty("email");
        const { expectedRevision: _expected, expectedOwnerId: _owner, ...preferences } = input;
        state = { ...state, ...preferences, revision: state.revision + 1 };
      }
      await route.fulfill({ json: { data: state } });
    } else if (path.includes("/interviews"))
      await route.fulfill({
        json: {
          data: {
            ownerId: id,
            sessions: [],
            reportEnabled: false,
            recipients: [],
          },
        },
      });
    else if (path.includes("/applications"))
      await route.fulfill({ json: { ownerId: id, data: [], nextCursor: null } });
    else if (path.includes("/evidence"))
      await route.fulfill({
        json: { ownerId: id, data: [], nextCursor: null, revision: 0, dictionaryVersion: 1 },
      });
    else if (path.includes("/learning-plans"))
      await route.fulfill({ json: { ownerId: id, data: [], nextCursor: null } });
    else if (path.includes("/outcomes/daily"))
      await route.fulfill({
        json: {
          data: {
            ownerId: id,
            weeklyHours: 5,
            packets: [],
            projects: [],
            feedback: [],
            radar: { hasPreferences: false, lastReviewedAt: null },
          },
        },
      });
    else await route.fulfill({ json: { data: [], nextCursor: null } });
  });
  await page.goto("/workspace/");
  const enabled = page.getByRole("checkbox", { name: "Enable daily email summary", exact: true });
  await expect(enabled).not.toBeChecked();
  await enabled.check();
  await page.getByRole("button", { name: "Save email preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Email reminder preferences saved.");
  await page.reload();
  await expect(enabled).toBeChecked();
  await enabled.uncheck();
  await page.getByRole("button", { name: "Save email preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Email reminder preferences saved.");
  expect(state.enabled).toBe(false);
});
