import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Connected profile with local fixture transports only.",
);
test.use({ reducedMotion: "reduce" });
const a = "00000000-0000-4000-8000-0000000000a1",
  b = "00000000-0000-4000-8000-0000000000b2";
async function mock(page: Page) {
  const state = {
    owner: a,
    profileOwner: null as string | null,
    evidenceOwner: null as string | null,
    denied: false,
    paginate: false,
    revision: 1,
    name: "Saved common",
    revisions: [] as number[],
    writes: [] as { owner: string | undefined; name: string }[],
    hold: null as null | ((path: string) => Promise<void>),
  };
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace(/\/$/, "");
    let body: unknown;
    if (path === "/api/v1/skills")
      body = {
        data: {
          version: 1,
          createdAt: "2026-12-01",
          skills: [
            {
              id: "python",
              nameEn: "Python",
              nameZhTw: "Python",
              description: "Authored",
              status: "active",
              redirectTo: null,
            },
          ],
          aliases: [],
          relations: [],
          trackSkills: [],
        },
      };
    else if (state.denied)
      return route.fulfill({
        status: 401,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
    else if (request.method() !== "GET") {
      const owner = request.headers()["x-rolefoundry-expected-owner"],
        input = request.postDataJSON();
      state.writes.push({ owner, name: input.name });
      state.revisions.push(input.expectedRevision);
      if (owner !== state.owner) {
        state.denied = true;
        return route.fulfill({
          status: 401,
          json: {
            error: {
              code: "RF_UNAUTHORIZED",
              message: "Your account changed. Refresh the private tracker.",
            },
          },
        });
      }
      if (input.expectedRevision !== state.revision)
        return route.fulfill({
          status: 409,
          json: {
            error: {
              code: "RF_CONFLICT",
              message: "Your profile changed during loading. Reload to continue.",
            },
          },
        });
      state.revision++;
      state.name = input.name;
      body = {
        data: {
          ownerId: state.owner,
          name: state.name,
          track: "Engineering & data",
          workplaces: [],
          weeklyHours: 5,
          revision: state.revision,
          updatedAt: null,
        },
      };
    } else if (path === "/api/v1/profile")
      body = {
        data: {
          ownerId: state.profileOwner ?? state.owner,
          name: state.name,
          track: "Engineering & data",
          workplaces: [],
          weeklyHours: 5,
          revision: state.revision,
          updatedAt: null,
        },
      };
    else if (path === "/api/v1/evidence")
      body = {
        ownerId: state.evidenceOwner ?? state.owner,
        data: [],
        nextCursor: state.paginate && !url.searchParams.has("cursor") ? "next-page" : null,
        revision: state.revision,
        dictionaryVersion: 1,
      };
    else
      return route.fulfill({
        status: 401,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
    await state.hold?.(path);
    await route.fulfill({ json: body }).catch(() => {});
  });
  return state;
}
const name = (page: Page) => page.getByRole("textbox", { name: "Display name", exact: true });
test("keeps same-owner edits, resets equal-value forms for a new owner and binds a subsequent save", async ({
  page,
}) => {
  const state = await mock(page);
  await page.goto("/skills/");
  await name(page).fill("A private draft");
  let reads = 0;
  page.on("response", (r) => {
    if (new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/profile") reads++;
  });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => reads).toBe(1);
  await expect(name(page)).toHaveValue("A private draft");
  state.owner = b;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(name(page)).toHaveValue("Saved common");
  await name(page).fill("B explicit preference");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect.poll(() => state.writes).toEqual([{ owner: b, name: "B explicit preference" }]);
  await expect(page.getByRole("button", { name: "Save preferences", exact: true })).toBeEnabled();
  const prompts: string[] = [];
  page.on("dialog", async (dialog) => {
    prompts.push(dialog.message());
    await dialog.dismiss();
  });
  await page.locator('.sidebar a[href="/jobs/"]').click();
  await expect(page).toHaveURL(/\/jobs\/?$/);
  expect(prompts).toEqual([]);
});
test("a changed actor rejects the old form and clears its private state", async ({ page }) => {
  const state = await mock(page);
  await page.goto("/skills/");
  await name(page).fill("A old draft");
  state.owner = b;
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(name(page)).toHaveCount(0);
  expect(state.writes).toEqual([{ owner: a, name: "A old draft" }]);
  state.denied = false;
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  await expect(name(page)).toHaveValue("Saved common");
  expect(state.writes).toHaveLength(1);
});
test("rejects mixed profile and evidence owners before rendering private forms", async ({
  page,
}) => {
  const state = await mock(page);
  state.evidenceOwner = b;
  await page.goto("/skills/");
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  await expect(name(page)).toHaveCount(0);
});
test("a delayed prior-owner read cannot replace a new verified profile", async ({ page }) => {
  const state = await mock(page);
  let release!: () => void,
    captured = false;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  state.hold = async (path) => {
    if (path === "/api/v1/profile" && !captured) {
      captured = true;
      await gate;
    }
  };
  await page.goto("/skills/");
  await expect.poll(() => captured).toBe(true);
  state.owner = b;
  state.name = "B verified profile";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(name(page)).toHaveValue("B verified profile");
  const delivered = page.waitForResponse(
    (r) => new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/profile",
  );
  release();
  await delivered;
  await name(page).fill("B retained edit");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect.poll(() => state.writes).toEqual([{ owner: b, name: "B retained edit" }]);
});
test("a late private read cannot restore the form after an owner-changing save is denied", async ({
  page,
}) => {
  const state = await mock(page);
  await page.goto("/skills/");
  await name(page).fill("A retained edit");
  let release!: () => void,
    captured = false;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  state.hold = async (path) => {
    if (path === "/api/v1/profile") {
      captured = true;
      await gate;
    }
  };
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => captured).toBe(true);
  state.owner = b;
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(name(page)).toHaveCount(0);
  const delivered = page.waitForResponse(
    (r) => new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/profile",
  );
  release();
  await delivered;
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  await expect(name(page)).toHaveCount(0);
});
test("evidence pagination cannot join another owner's page", async ({ page }) => {
  const state = await mock(page);
  state.paginate = true;
  await page.goto("/skills/");
  await expect(name(page)).toBeVisible();
  state.evidenceOwner = b;
  await page.getByRole("button", { name: "Load more evidence", exact: true }).click();
  await expect(name(page)).toHaveCount(0);
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
});
test("owner-verified profile remains accessible in three languages and both mobile themes", async ({
  page,
}) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/skills/");
  await expect(name(page)).toBeVisible();
  for (const [language, themes] of [
    ["EN English", ["Light theme", "Dark theme"]],
    ["中文 繁體中文", ["淺色主題", "深色主題"]],
    ["日本語 日本語", ["ライトテーマ", "ダークテーマ"]],
  ] as const) {
    await page.getByRole("button", { name: language, exact: true }).click();
    for (const theme of themes) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  }
});

test("same-owner background changes keep the draft's original revision until explicit reload", async ({
  page,
}) => {
  const state = await mock(page);
  await page.goto("/skills/");
  await name(page).fill("Retained draft based on revision one");
  state.name = "Changed elsewhere";
  state.revision = 2;
  const received = page.waitForResponse(
    (r) => new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/profile",
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await received;
  await expect(name(page)).toHaveValue("Retained draft based on revision one");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  expect(state.revisions).toEqual([1]);
  expect(state.name).toBe("Changed elsewhere");
  let discardSeen = false;
  page.once("dialog", async (dialog) => {
    discardSeen = true;
    expect(dialog.message()).toBe("Discard unsaved changes in My skill profile?");
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  await expect(name(page)).toHaveValue("Changed elsewhere");
  expect(discardSeen).toBe(true);
  await name(page).fill("Explicitly rebased edit");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect.poll(() => state.revisions).toEqual([1, 2]);
  await expect.poll(() => state.name).toBe("Explicitly rebased edit");
});
test("a superseded evidence page releases busy state after a same-owner refresh", async ({
  page,
}) => {
  const state = await mock(page);
  state.paginate = true;
  await page.goto("/skills/");
  await expect(name(page)).toBeVisible();
  let release!: () => void,
    captured = false;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  state.hold = async (path) => {
    if (path === "/api/v1/evidence" && !captured) {
      captured = true;
      await gate;
    }
  };
  await page.getByRole("button", { name: "Load more evidence", exact: true }).click();
  await expect.poll(() => captured).toBe(true);
  const received = page.waitForResponse(
    (r) => new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/profile",
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await received;
  release();
  await expect(page.getByRole("button", { name: "Save preferences", exact: true })).toBeEnabled();
  await expect(name(page)).toHaveValue("Saved common");
});
