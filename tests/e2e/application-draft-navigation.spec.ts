import { test, expect, type Page } from "@playwright/test";
import { applicationSchema } from "../../src/modules/applications/model";
test.skip(process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true", "Requires connected UI.");
test.use({ reducedMotion: "reduce" });
const owner = "00000000-0000-4000-8000-000000000099";
const ids = ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"];
async function setup(page: Page, withResume = false, withFollowUps = false) {
  const records = ids.map((id, index) =>
    applicationSchema.parse({
      id,
      ownerId: owner,
      revision: 1,
      cycle: 1,
      targetKind: "external",
      externalUrl: null,
      jobId: null,
      jobVersionId: null,
      title: `Authored role ${index + 1}`,
      company: "Local fixture",
      sources: [],
      available: false,
      stage: "Saved",
      note: "",
      confirmationReference: null,
      resume:
        withResume && index === 0
          ? {
              id: "00000000-0000-4000-8000-000000000077",
              documentId: "00000000-0000-4000-8000-000000000066",
              version: 1,
              filename: "Authored fixture",
              createdAt: "2026-12-05T00:00:00Z",
            }
          : null,
      followUps:
        withFollowUps && index === 0
          ? ids.map((id, i) => ({
              id,
              title: `Authored follow-up ${i + 1}`,
              completed: false,
              dueAt: "2026-12-06T12:00:00Z",
              createdAt: "2026-12-05T00:00:00Z",
            }))
          : [],
      createdAt: "2026-12-05T00:00:00Z",
      updatedAt: "2026-12-05T00:00:00Z",
    }),
  );
  const control = {
    records,
    writes: [] as string[],
    reads: [] as string[],
    denied: false,
    conflict: false,
  };
  await page.route("**/api/v1/applications**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace(/\/$/, "");
    if (request.method() !== "GET") control.writes.push(request.method() + " " + path);
    else control.reads.push(path);
    if (control.denied) {
      await route.fulfill({
        status: 401,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
      return;
    }
    if (path === "/api/v1/applications/resume-choices") {
      await route.fulfill({
        json: {
          data: control.records.flatMap((r) => (r.resume ? [r.resume] : [])),
          nextCursor: null,
        },
      });
      return;
    }
    if (path.endsWith("/events")) {
      await route.fulfill({ json: { data: [], nextCursor: null } });
      return;
    }
    if (path === "/api/v1/applications") {
      await route.fulfill({
        json: { ownerId: control.records[0].ownerId, data: control.records, nextCursor: null },
      });
      return;
    }
    const item = control.records.find((r) => path.endsWith("/" + r.id));
    if (item) {
      if (request.method() === "PATCH") {
        if (control.conflict) {
          await route.fulfill({
            status: 409,
            json: { error: { code: "RF_REVISION_CONFLICT", message: "The record changed." } },
          });
          return;
        }
        const input = request.postDataJSON();
        Object.assign(item, {
          stage: input.stage,
          note: input.note,
          confirmationReference: input.confirmationReference,
          revision: item.revision + 1,
        });
      }
      await route.fulfill({ json: { data: item } });
      return;
    }
    await route.fulfill({
      status: 404,
      json: { error: { code: "RF_NOT_FOUND", message: "Authored fixture not found." } },
    });
  });
  await page.goto(`/applications/?application=${ids[0]}`);
  await expect(page.getByRole("textbox", { name: "Application note", exact: true })).toBeVisible();
  return control;
}
test("cancelled record switching retains the note without a save or request for the other record", async ({
  page,
}) => {
  const control = await setup(page),
    messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  await page
    .getByRole("textbox", { name: "Application note", exact: true })
    .fill("Authored unsaved note");
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  expect(messages).toEqual(["Your application changes have not been saved. Leave this draft?"]);
  await expect(page.getByRole("textbox", { name: "Application note", exact: true })).toHaveValue(
    "Authored unsaved note",
  );
  expect(new URL(page.url()).searchParams.get("application")).toBe(ids[0]);
  expect(control.reads.some((p) => p.endsWith("/" + ids[1]))).toBe(false);
  expect(control.writes).toEqual([]);
});

const note = (page: Page) => page.getByRole("textbox", { name: "Application note", exact: true });
const blockedUnload = (page: Page) =>
  page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
test("saving clears record and shell navigation protection without an automatic write", async ({
  page,
}) => {
  const control = await setup(page),
    messages: string[] = [];
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await note(page).fill("Authored saved note");
  expect(await blockedUnload(page)).toBe(true);
  const saving = page.waitForResponse(
    (r) =>
      r.request().method() === "PATCH" &&
      (r.status() < 300 || r.status() >= 400) &&
      new URL(r.url()).pathname.replace(/\/$/, "") === `/api/v1/applications/${ids[0]}`,
  );
  await page.getByRole("button", { name: "Save application record", exact: true }).click();
  await (await saving).finished();
  await expect(
    page.getByRole("button", { name: "Save application record", exact: true }),
  ).toBeDisabled();
  expect(await blockedUnload(page)).toBe(false);
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  await expect(note(page)).toHaveValue("");
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 1" }).click();
  await expect(note(page)).toHaveValue("Authored saved note");
  await page.locator('.sidebar a[href="/jobs/"]').click();
  await expect(page).toHaveURL(/\/jobs\/$/);
  expect(messages).toEqual([]);
  expect(control.writes).toEqual([`PATCH /api/v1/applications/${ids[0]}`]);
});
test("failed saves keep the draft protected until the owner explicitly loads latest fields", async ({
  page,
}) => {
  const control = await setup(page),
    messages: string[] = [];
  control.conflict = true;
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await note(page).fill("Authored conflicting note");
  await page.getByRole("button", { name: "Save application record", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toContainText("The record changed.");
  expect(await blockedUnload(page)).toBe(true);
  await page.locator('.sidebar a[href="/jobs/"]').click();
  await expect(note(page)).toHaveValue("Authored conflicting note");
  control.records[0].revision++;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByRole("button", { name: "Load latest saved fields", exact: true }).click();
  await expect(note(page)).toHaveValue("");
  expect(await blockedUnload(page)).toBe(false);
  await page.locator('.sidebar a[href="/jobs/"]').click();
  await expect(page).toHaveURL(/\/jobs\/$/);
  expect(messages).toHaveLength(1);
  expect(control.writes).toHaveLength(1);
});
test("the selected fixed-resume link also protects unsaved application fields", async ({
  page,
}) => {
  const control = await setup(page, true),
    messages: string[] = [];
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await note(page).fill("Authored note before reviewing a resume");
  await page
    .getByRole("link", { name: "View selected fixed resume version ↗", exact: true })
    .click();
  await expect(note(page)).toHaveValue("Authored note before reviewing a resume");
  expect(new URL(page.url()).pathname).toBe("/applications/");
  expect(messages).toHaveLength(1);
  expect(control.writes).toEqual([]);
});
test("confirmed slow record switching prevents edits from racing the replacement", async ({
  page,
}) => {
  const control = await setup(page);
  page.on("dialog", async (d) => {
    await d.accept();
  });
  let release: () => Promise<void> = async () => {
      throw Error("No held record");
    },
    started!: () => void;
  const waiting = new Promise<void>((r) => {
    started = r;
  });
  await page.route(`**/api/v1/applications/${ids[1]}**`, async (route) => {
    if (!new URL(route.request().url()).pathname.replace(/\/$/, "").endsWith(ids[1])) {
      await route.fallback();
      return;
    }
    await new Promise<void>((done) => {
      release = async () => {
        await route.fulfill({ json: { data: control.records[1] } });
        done();
      };
      started();
    });
  });
  await note(page).fill("Authored discard choice");
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  await waiting;
  await expect(note(page)).toBeDisabled();
  await release();
  await expect(note(page)).toBeEditable();
  await expect(note(page)).toHaveValue("");
  expect(await blockedUnload(page)).toBe(false);
  expect(control.writes).toEqual([]);
});
test("owner loss during a delayed selection clears the draft before the old reply arrives", async ({
  page,
}) => {
  const control = await setup(page),
    oldReply = structuredClone(control.records[1]);
  page.on("dialog", async (d) => {
    await d.accept();
  });
  let release: () => Promise<void> = async () => {
      throw Error("No held record");
    },
    started!: () => void;
  const waiting = new Promise<void>((r) => {
    started = r;
  });
  await page.route(`**/api/v1/applications/${ids[1]}**`, async (route) => {
    if (!new URL(route.request().url()).pathname.replace(/\/$/, "").endsWith(ids[1])) {
      await route.fallback();
      return;
    }
    await new Promise<void>((done) => {
      release = async () => {
        await route.fulfill({ json: { data: oldReply } });
        done();
      };
      started();
    });
  });
  await note(page).fill("Authored former-owner note before a delayed read");
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  await waiting;
  control.denied = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(note(page)).toHaveCount(0);
  expect(await blockedUnload(page)).toBe(false);
  const reply = page.waitForResponse(
    (r) =>
      r.request().method() === "GET" &&
      new URL(r.url()).pathname.replace(/\/$/, "").endsWith(ids[1]),
  );
  await release();
  await (await reply).finished();
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
  await expect(note(page)).toHaveCount(0);
  expect(await blockedUnload(page)).toBe(false);
  expect(control.writes).toEqual([]);
});
test("confirming record replacement discards only the local draft and cleans its guard", async ({
  page,
}) => {
  const control = await setup(page),
    messages: string[] = [];
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.accept();
  });
  await note(page).fill("Authored discarded note");
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  await expect(note(page)).toHaveValue("");
  expect(await blockedUnload(page)).toBe(false);
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 1" }).click();
  await expect(note(page)).toHaveValue("");
  await page.locator('.sidebar a[href="/jobs/"]').click();
  await expect(page).toHaveURL(/\/jobs\/$/);
  expect(messages).toHaveLength(1);
  expect(control.writes).toEqual([]);
});
test("cancelling a new external target sends no request and retains both forms", async ({
  page,
}) => {
  const control = await setup(page),
    messages: string[] = [];
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await note(page).fill("Authored current note");
  await page.getByText("Track a role from elsewhere", { exact: true }).click();
  await page
    .getByRole("textbox", { name: "External role title", exact: true })
    .fill("Authored next role");
  await page.getByRole("textbox", { name: "External company", exact: true }).fill("Local fixture");
  await page.getByRole("button", { name: "Save private external role", exact: true }).click();
  await expect(note(page)).toHaveValue("Authored current note");
  await expect(page.getByRole("textbox", { name: "External role title", exact: true })).toHaveValue(
    "Authored next role",
  );
  expect(messages).toHaveLength(1);
  expect(control.writes).toEqual([]);
});
test("starting a new application cycle asks before replacing unsaved record fields", async ({
  page,
}) => {
  const control = await setup(page),
    messages: string[] = [];
  control.records[0].stage = "Closed";
  control.records[0].revision++;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const create = page.getByRole("button", { name: "Start a new application cycle", exact: true });
  await expect(create).toBeVisible();
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await note(page).fill("Authored note before a new cycle");
  await create.click();
  await expect(note(page)).toHaveValue("Authored note before a new cycle");
  expect(messages).toHaveLength(1);
  expect(control.writes).toEqual([]);
});
test("mobile shell protection follows the current UI language without quoting private notes", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const messages: string[] = [];
  page.on("dialog", async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await note(page).fill("Authored private note, never used in a dialog");
  for (const [lang, open, message] of [
    [
      "EN English",
      "Open navigation",
      "Your application changes have not been saved. Leave this draft?",
    ],
    ["中文 繁體中文", "開啟導覽", "應徵紀錄的變更尚未儲存。要離開這份草稿嗎？"],
    [
      "日本語 日本語",
      "ナビゲーションを開く",
      "応募記録の変更はまだ保存されていません。この下書きを離れますか？",
    ],
  ]) {
    await page.getByRole("button", { name: lang, exact: true }).click();
    await page.getByRole("button", { name: open, exact: true }).click();
    await page.locator('.sidebar a[href="/jobs/"]').click();
    expect(messages.at(-1)).toBe(message);
    await expect(page.locator(".application-editor textarea")).toHaveValue(
      "Authored private note, never used in a dialog",
    );
    expect(await blockedUnload(page)).toBe(true);
    await expect(page.locator(".mobile-menu")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
  }
  expect(messages).toHaveLength(3);
});
for (const boundary of ["denied", "different owner"] as const)
  test(`owner boundary (${boundary}) clears the draft and guard without confirmation`, async ({
    page,
  }) => {
    const control = await setup(page),
      messages: string[] = [];
    page.on("dialog", async (d) => {
      messages.push(d.message());
      await d.dismiss();
    });
    await note(page).fill("Authored former-owner note");
    if (boundary === "denied") control.denied = true;
    else
      control.records.forEach((r) => {
        r.ownerId = "00000000-0000-4000-8000-000000000088";
      });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(note(page)).toHaveCount(0);
    expect(await blockedUnload(page)).toBe(false);
    await page.locator('.sidebar a[href="/jobs/"]').click();
    await expect(page).toHaveURL(/\/jobs\/$/);
    expect(messages).toEqual([]);
    expect(control.writes).toEqual([]);
  });

test("separate follow-up drafts guard record and task switches until discarded or reverted", async ({
  page,
}) => {
  const control = await setup(page, false, true);
  const add = page.getByRole("textbox", { name: "Next step", exact: true });
  const edit = page.getByRole("textbox", { name: "Edit next step", exact: true });
  const tasks = page.getByRole("region", { name: "Follow-up tasks", exact: true });
  const task = (title: string) => tasks.getByRole("listitem").filter({ hasText: title });
  await add.fill("Prepare a work sample");
  await task("Authored follow-up 1")
    .getByRole("button", { name: "Edit follow-up", exact: true })
    .click();
  await edit.fill("Review the technical prompt");
  expect(await blockedUnload(page)).toBe(true);

  let warnings = 0;
  const dismiss = async (dialog: import("@playwright/test").Dialog) => {
    expect(dialog.message()).toBe(
      "Your application changes have not been saved. Leave this draft?",
    );
    warnings++;
    await dialog.dismiss();
  };
  page.on("dialog", dismiss);
  await task("Authored follow-up 2")
    .getByRole("button", { name: "Edit follow-up", exact: true })
    .click();
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  expect(warnings).toBe(2);
  await expect(edit).toHaveValue("Review the technical prompt");
  await expect(add).toHaveValue("Prepare a work sample");
  expect(control.reads.some((path) => path.endsWith("/" + ids[1]))).toBe(false);

  page.off("dialog", dismiss);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Cancel follow-up edit", exact: true }).click();
  await expect(edit).toHaveCount(0);
  expect(await blockedUnload(page)).toBe(true);
  await expect(add).toHaveValue("Prepare a work sample");
  await add.fill("");
  expect(await blockedUnload(page)).toBe(false);
  await page.locator(".application-record-choice").filter({ hasText: "Authored role 2" }).click();
  await expect(page).toHaveURL(new RegExp(ids[1]));
  expect(control.writes).toEqual([]);
});
