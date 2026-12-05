import {
  serializePracticeReview,
  type PortablePracticeReview,
} from "../../src/modules/outcomes/portable-review";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import {
  parseWarmupDraft,
  serializeWarmupDraft,
  type PortableWarmup,
} from "../../src/modules/outcomes/portable-warmup";
const owner = "00000000-0000-4000-8000-0000000000a1",
  other = "00000000-0000-4000-8000-0000000000b2";
const fixture = (): PortableWarmup => ({
  format: "rolefoundry-interview-warmup",
  version: 1,
  locale: "en",
  question: "Describe your own contribution to an authored project.",
  role: { title: "Authored practice role", company: "Local fixture" },
  fields: {
    context: "Authored constraint",
    action: "I compared alternatives.",
    evidence: "I documented an observable outcome.",
    next: "Explain one failure more clearly.",
  },
  checked: [0, 2],
});
const reviewedFixture = (): PortablePracticeReview => ({
  format: "rolefoundry-practice-review",
  version: 1,
  locale: "ja",
  warmup: fixture(),
  comments: {
    clarity: "Explain the alternative you rejected.",
    evidence: "Which example supports this outcome?",
    next: "Clarify one constraint.",
  },
});
const upload = (page: Page, raw: string) =>
  page
    .getByLabel("Warm-up draft file", { exact: true })
    .setInputFiles({ name: "warmup.json", mimeType: "application/json", buffer: Buffer.from(raw) });
async function setup(page: Page) {
  const control = {
    owner: owner as string | null,
    actor: owner as string | null,
    posts: [] as Record<string, unknown>[],
    records: [] as Record<string, unknown>[],
  };
  await page.route("**/api/v1/outcomes/feedback**", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill(
        control.owner
          ? {
              json: {
                data: {
                  ownerId: control.owner,
                  data: control.records.filter((r) => r.ownerId === control.owner),
                },
              },
            }
          : {
              status: 401,
              json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
            },
      );
      return;
    }
    const body = route.request().postDataJSON();
    control.posts.push(body);
    if (body.expectedOwnerId !== control.actor) {
      await route.fulfill({
        status: 401,
        json: {
          error: {
            code: "RF_UNAUTHORIZED",
            message: "Your account changed. Refresh the private tracker.",
          },
        },
      });
      return;
    }
    const { expectedOwnerId, ...input } = body;
    void expectedOwnerId;
    const record = {
      ...input,
      id: "00000000-0000-4000-8000-000000000011",
      ownerId: control.actor,
      revision: 1,
      reflection: "",
      nextAnswer: "",
      reviewed: false,
      createdAt: "2026-12-05T00:00:00Z",
      practices: [],
    };
    control.records = [record];
    await route.fulfill({ status: 201, json: { data: record } });
  });
  await page.goto("/feedback/");
  await page.locator("summary").filter({ hasText: "Review a saved warm-up draft" }).click();
  await expect(page.getByLabel("Warm-up draft file", { exact: true })).toBeVisible();
  return control;
}
test.use({ reducedMotion: "reduce" });
test("guest warm-up exports the selected question and text without a write", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(r.method())) writes.push(r.url());
  });
  await page.goto("/warmup/");
  await page.locator("#warmup-context").fill("Authored guest context 🧪");
  await page.locator("#warmup-action").fill("I tested an alternative.");
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)", exact: true }).click();
  const downloaded = await waiting;
  expect(downloaded.suggestedFilename()).toBe("rolefoundry-warmup.json");
  const draft = parseWarmupDraft(await readFile((await downloaded.path())!));
  expect(draft.fields.context).toBe("Authored guest context 🧪");
  expect(draft.fields.action).toBe("I tested an alternative.");
  expect(writes).toEqual([]);
  const link = page.getByRole("link", { name: "Open private practice notes ↗", exact: true });
  if (process.env.ROLEFOUNDRY_IDENTITY_ENABLED === "true")
    await expect(link).toHaveAttribute("target", "_blank");
  else await expect(link).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [language, locale, label, themes] of [
    ["EN English", "en", "Download reusable draft (JSON)", ["Light theme", "Dark theme"]],
    ["中文 繁體中文", "zh-TW", "下載可匯入草稿（JSON）", ["淺色主題", "深色主題"]],
    [
      "日本語 日本語",
      "ja",
      "再利用できる下書きをダウンロード（JSON）",
      ["ライトテーマ", "ダークテーマ"],
    ],
  ] as const) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("button", { name: label, exact: true })).toBeEnabled();
    for (const theme of themes) {
      await page.getByRole("button", { name: theme, exact: true }).click();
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
    }
  }
  const localizedWaiting = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "再利用できる下書きをダウンロード（JSON）", exact: true })
    .click();
  const localized = parseWarmupDraft(await readFile((await (await localizedWaiting).path())!));
  expect(localized.locale).toBe("ja");
  expect(localized.question).toBe(
    await page.locator("main").getByRole("heading", { level: 2 }).first().innerText(),
  );
  expect(localized.fields.context).toBe(draft.fields.context);
  expect(writes).toEqual([]);
});
test.describe("signed-in warm-up transfer", () => {
  test.skip(
    process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
    "Requires connected UI with authored transports.",
  );
  test("previews/applies locally, keeps source text across languages and saves only explicitly", async ({
    page,
  }, info) => {
    const control = await setup(page),
      draft = fixture();
    await upload(page, serializeWarmupDraft(draft));
    await expect(
      page.getByRole("button", { name: "Use this warm-up draft", exact: true }),
    ).toBeVisible();
    expect(control.posts).toEqual([]);
    await page.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Record source", exact: true })).toBeDisabled();
    await expect
      .poll(() =>
        page
          .getByRole("textbox", { name: "Your original answer (optional)", exact: true })
          .inputValue(),
      )
      .toContain(draft.fields.action);
    expect(control.posts).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [language, themes] of [
      ["EN English", ["Light theme", "Dark theme"]],
      ["中文 繁體中文", ["淺色主題", "深色主題"]],
      ["日本語 日本語", ["ライトテーマ", "ダークテーマ"]],
    ] as const) {
      await page.getByRole("button", { name: language, exact: true }).click();
      for (const theme of themes) {
        await page.getByRole("button", { name: theme, exact: true }).click();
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
      }
    }
    if (info.project.name === "chromium") {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: info.outputPath("warmup-transfer-mobile-ja-dark.png"),
        fullPage: true,
      });
    }
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.getByRole("button", { name: "Save recorded question", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Create linked practice", exact: true }),
    ).toBeVisible();
    expect(control.posts).toHaveLength(1);
    expect(control.posts[0].origin).toBe("practice");
    expect(control.posts[0].expectedOwnerId).toBe(owner);
    expect(control.posts[0].question).toBe(draft.question);
  });
  test("returned reader comments are previewed as unverified and saved only as owned practice", async ({
    page,
  }) => {
    const control = await setup(page),
      review = reviewedFixture();
    await upload(page, serializePracticeReview(review));
    const preview = page.getByRole("region", { name: "Reader feedback (unverified)", exact: true });
    await expect(preview).toBeVisible();
    await expect(preview.getByText(review.comments.clarity, { exact: true })).toBeVisible();
    expect(control.posts).toEqual([]);
    await page.getByRole("textbox", { name: "Role title", exact: true }).fill("Keep existing work");
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Role title", exact: true })).toHaveValue(
      "Keep existing work",
    );
    await expect(preview).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    await expect(preview).toHaveCount(0);
    const reflection = page.getByRole("textbox", {
      name: "Feedback you recorded (optional)",
      exact: true,
    });
    await expect.poll(() => reflection.inputValue()).toContain(review.comments.evidence);
    await expect(page.getByRole("combobox", { name: "Record source", exact: true })).toHaveValue(
      "practice",
    );
    await expect(page.getByRole("combobox", { name: "Record source", exact: true })).toBeDisabled();
    expect(control.posts).toEqual([]);
    await page.getByRole("button", { name: "Save recorded question", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Create linked practice", exact: true }),
    ).toBeVisible();
    expect(control.posts).toHaveLength(1);
    expect(control.posts[0].expectedOwnerId).toBe(owner);
    expect(control.posts[0].origin).toBe("practice");
    expect(control.posts[0].feedback).toContain("Reader feedback (unverified)");
    expect(control.posts[0].feedback).toContain(review.comments.clarity);
  });
  test("invalid files and a cancelled replacement preserve the existing form", async ({ page }) => {
    const control = await setup(page);
    await page
      .getByRole("textbox", { name: "Role title", exact: true })
      .fill("Authored existing draft");
    await upload(page, JSON.stringify({ ...fixture(), origin: "real" }));
    await expect(page.locator('.notice[role="alert"]')).toContainText("Choose a valid RoleFoundry");
    await expect(page.getByRole("textbox", { name: "Role title", exact: true })).toHaveValue(
      "Authored existing draft",
    );
    await upload(page, serializeWarmupDraft(fixture()));
    page.on("dialog", async (d) => {
      expect(d.message()).toBe("Replace the current unsaved note with this warm-up draft?");
      await d.dismiss();
    });
    await page.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Role title", exact: true })).toHaveValue(
      "Authored existing draft",
    );
    await expect(
      page.getByRole("button", { name: "Use this warm-up draft", exact: true }),
    ).toBeVisible();
    expect(control.posts).toEqual([]);
  });
  test("long drafts stay complete until the owner condenses both stored fields", async ({
    page,
  }) => {
    const control = await setup(page),
      draft = fixture();
    for (const key of Object.keys(draft.fields) as (keyof typeof draft.fields)[])
      draft.fields[key] = "中".repeat(4000);
    const original = serializePracticeReview({ ...reviewedFixture(), warmup: draft });
    await upload(page, original);
    await page.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    const answer = page.getByRole("textbox", {
        name: "Your original answer (optional)",
        exact: true,
      }),
      reflection = page.getByRole("textbox", {
        name: "Feedback you recorded (optional)",
        exact: true,
      }),
      save = page.getByRole("button", { name: "Save recorded question", exact: true });
    expect((await answer.inputValue()).length).toBeGreaterThan(12000);
    await expect(save).toBeDisabled();
    await answer.fill("Authored condensed answer");
    await expect(save).toBeDisabled();
    await reflection.fill("Authored condensed reflection");
    await expect(save).toBeEnabled();
    expect(JSON.parse(original).warmup.fields.evidence.length).toBe(4000);
    expect(control.posts).toEqual([]);
  });
  test("a delayed file read cannot put the former owner's content in a new owner form", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const base = File.prototype.arrayBuffer,
        shared = window as Window & { warmupStarted?: boolean; releaseWarmup?: () => void };
      File.prototype.arrayBuffer = function () {
        const actual = base.call(this);
        return new Promise((resolve) => {
          shared.warmupStarted = true;
          shared.releaseWarmup = () => {
            void actual.then(resolve);
          };
        });
      };
    });
    const control = await setup(page);
    await upload(page, serializePracticeReview(reviewedFixture()));
    await expect
      .poll(() =>
        page.evaluate(() => (window as Window & { warmupStarted?: boolean }).warmupStarted),
      )
      .toBe(true);
    control.owner = other;
    control.actor = other;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByLabel("Warm-up draft file", { exact: true })).toBeEnabled();
    await page.evaluate(() =>
      (window as Window & { releaseWarmup?: () => void }).releaseWarmup?.(),
    );
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    await expect(
      page.getByRole("button", { name: "Use this warm-up draft", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("textbox", { name: "Your original answer (optional)", exact: true }),
    ).toHaveValue("");
    expect(control.posts).toEqual([]);
  });
  test("an actor change without a refreshed owner rejects saving and clears imported content", async ({
    page,
  }) => {
    const control = await setup(page);
    await upload(page, serializePracticeReview(reviewedFixture()));
    await page.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    control.actor = other;
    await page.getByRole("button", { name: "Save recorded question", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "Your original answer (optional)", exact: true }),
    ).toHaveValue("");
    await expect(page.getByLabel("Warm-up draft file", { exact: true })).toHaveCount(0);
    expect(control.records).toEqual([]);
    expect(control.posts[0].expectedOwnerId).toBe(owner);
  });
});
