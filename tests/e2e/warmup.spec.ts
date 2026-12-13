import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

test("guest warm-up preserves separate drafts, exports self-review and keeps answers local", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const writes: string[] = [],
    privateReads: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(request.url());
    if (/\/api\/v1\/(interviews|applications|outcomes|profile|gateway)/.test(request.url()))
      privateReads.push(request.url());
  });
  await page.goto("/warmup/");
  await expect(page.getByRole("heading", { name: "Interview warm-up", exact: true })).toBeVisible();
  const download = page.getByRole("button", { name: "Download this practice", exact: true });
  await expect(download).toBeDisabled();
  await page
    .getByLabel("Your own actions and reasoning", { exact: true })
    .fill("Private rehearsal: I compared two retrieval approaches.");
  await page
    .getByLabel("One improvement for the next attempt", { exact: true })
    .fill("Explain the held-out evaluation and its limits.");
  await page.getByLabel("I explained my own contribution clearly.", { exact: true }).check();
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("1");
  await expect(page.getByLabel("Your own actions and reasoning", { exact: true })).toBeEmpty();
  await page.getByLabel("Context and constraints", { exact: true }).fill("Second question draft.");
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("0");
  await expect(page.getByLabel("Your own actions and reasoning", { exact: true })).toContainText(
    "Private rehearsal:",
  );
  const downloaded = page.waitForEvent("download");
  await download.click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("interview-warmup.txt");
  const text = await readFile((await file.path())!, "utf8");
  expect(text).toContain("Private rehearsal:");
  expect(text).toContain("Explain the held-out evaluation and its limits.");
  expect(text).toContain("[x] I explained my own contribution clearly.");
  expect(text).toContain("[ ] I can support the outcome");
  expect(text).toContain("This is not an AI assessment");
  expect(text).not.toContain("Second question draft.");
  for (const language of ["EN English", "中文 繁體中文", "日本語 日本語"]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("#warmup-action")).toHaveValue(
      "Private rehearsal: I compared two retrieval approaches.",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await page.getByRole("button", { name: "Dark theme", exact: true }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("warmup-mobile-dark.png"), fullPage: true });
  await page.getByRole("button", { name: "Light theme", exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath("warmup-mobile-light.png"), fullPage: true });
  await page.getByRole("button", { name: "Clear this answer", exact: true }).click();
  await page.getByRole("button", { name: "Keep this answer", exact: true }).click();
  await expect(page.locator("#warmup-action")).not.toBeEmpty();
  await page.getByRole("button", { name: "Clear this answer", exact: true }).click();
  await page.getByRole("button", { name: "Confirm clear", exact: true }).click();
  await expect(page.locator("#warmup-action")).toBeEmpty();
  await expect(
    page.getByLabel("I explained my own contribution clearly.", { exact: true }),
  ).not.toBeChecked();
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("1");
  await expect(page.locator("#warmup-context")).toHaveValue("Second question draft.");
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toContain("Second question draft.");
  expect(page.url()).not.toContain("draft");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.locator("#warmup-context")).toBeEmpty();
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("1");
  await expect(page.locator("#warmup-context")).toBeEmpty();
  expect(writes).toEqual([]);
  expect(privateReads).toEqual([]);
});

test("practices career questions with separate local drafts and exports only the active answer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || r.url().includes("answer-marker")) requests.push(r.method());
  });
  await page.goto("/warmup/?path=data-engineering");
  const path = page.getByLabel("Practice by career path", { exact: true });
  const question = page.getByLabel("Choose a practice question", { exact: true });
  await expect(path.locator("option")).toHaveCount(11);
  await expect(path).toHaveValue("data-engineering");
  await expect(page.getByRole("heading", { name: /A daily import failed halfway/ })).toBeVisible();
  const action = page.getByLabel("Your own actions and reasoning", { exact: true });
  await action.fill("answer-marker first import");
  await question.selectOption("1");
  await action.fill("answer-marker second type");
  await path.selectOption("ai-product-consulting");
  await expect(page).toHaveURL(/\/warmup\/\?path=ai-product-consulting$/);
  await expect(question).toHaveValue("0");
  await expect(action).toHaveValue("");
  await action.fill("answer-marker product");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: /客戶想做 AI 助理/ })).toBeVisible();
  await expect(page.locator("#warmup-action")).toHaveValue("answer-marker product");
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await path.selectOption("data-engineering");
  await expect(question).toHaveValue("1");
  await expect(action).toHaveValue("answer-marker second type");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
  const raw = await readFile((await (await download).path())!, "utf8");
  const result = JSON.parse(raw);
  expect(result.question).toContain("A source changes a column type");
  expect(result.fields.action).toBe("answer-marker second type");
  expect(result.role).toBeNull();
  expect(raw).not.toContain("first import");
  expect(raw).not.toContain("answer-marker product");
  await path.selectOption("");
  await expect(page).toHaveURL(/\/warmup\/$/);
  await expect(action).toHaveValue("");
  await expect(page.getByRole("heading", { name: /Describe a project where/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(requests).toEqual([]);
});

test("keeps duplicate or unrelated path parameters out of practice drafts", async ({ page }) => {
  await page.goto("/warmup/?path=machine-learning&path=data-engineering");
  await expect(page.getByRole("heading", { name: /Describe a project where/ })).toBeVisible();
  await expect(page.locator("#warmup-career")).toHaveCount(0);
  await page.goto("/warmup/?path=unrecognized");
  await expect(page.locator("#warmup-career")).toHaveValue("");
});

test("labels hypothetical career answers on edited resume line downloads", async ({ page }) => {
  await page.goto("/warmup/?path=ai-product-consulting");
  await page.locator("#warmup-action").fill("I would test a small pilot.");
  await page.locator("#warmup-evidence").fill("I would compare time spent editing.");
  const line = page.locator(".warmup-resume-line");
  await line.locator("summary").click();
  await line.getByRole("button", { name: "Combine action and result" }).click();
  await line.getByLabel("Edit resume line").fill("Compared two approaches to a fictional pilot.");
  const pending = page.waitForEvent("download");
  await line.getByRole("button", { name: "Download resume line (TXT)" }).click();
  const text = await readFile((await (await pending).path())!, "utf8");
  expect(text.trim()).toBe("Simulated exercise · Compared two approaches to a fictional pilot.");
});

test("reviews three career drafts, focuses gaps and exports answers only by choice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || r.url().includes("private-marker")) writes.push(r.method());
  });
  await page.goto("/warmup/?path=machine-learning");
  const action = page.locator("#warmup-action");
  await action.fill("private-marker other path");
  await page.locator("#warmup-career").selectOption("data-engineering");
  const plan = page.locator(".warmup-career-review");
  const summary = plan.locator("summary");
  await expect(summary).toContainText("0 of 3 questions started");
  await summary.click();
  await expect(plan.getByRole("listitem")).toHaveCount(3);
  await expect(plan.getByRole("checkbox")).toHaveCount(0);
  const context = page.locator("#warmup-context");
  await context.fill("private-marker first context");
  await action.fill("private-marker first action");
  await expect(plan.getByRole("listitem").first()).toContainText(
    "Add a missing detail · Outcome and supporting evidence",
  );
  const optIn = plan.getByRole("checkbox");
  await optIn.check();
  await plan.getByRole("button", { name: "Practice question 2" }).click();
  await expect(context).toBeFocused();
  await action.fill("private-marker second action");
  await expect(summary).toContainText("2 of 3 questions started");
  await expect(optIn).not.toBeChecked();
  await plan.getByRole("button", { name: "Practice question 1" }).click();
  await expect(page.locator("#warmup-evidence")).toBeFocused();
  await expect(context).toHaveValue("private-marker first context");
  const exportPlan = async (name: string) => {
    const pending = page.waitForEvent("download");
    await plan.getByRole("button", { name }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe("rolefoundry-data-engineering-practice.txt");
    return readFile((await download.path())!, "utf8");
  };
  const plain = await exportPlan("Download plan without answers");
  expect(plain).toContain("Simulated interview practice");
  expect(plain).toContain("Replay the same batch twice");
  expect(plain).toContain("Follow one late event");
  expect(plain).not.toContain("private-marker");
  await optIn.check();
  const withAnswers = await exportPlan("Download plan with answers");
  expect(withAnswers).toContain("private-marker first action");
  expect(withAnswers).toContain("private-marker second action");
  expect(withAnswers).not.toContain("private-marker other path");
  await expect(optIn).not.toBeChecked();
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(summary).toContainText("3 問中 2 問に着手");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(writes).toEqual([]);
});

test("rehearses one example for two audiences with isolated notes, local timers and separate exports", async ({
  page,
}) => {
  await page.clock.install();
  await page.setViewportSize({ width: 320, height: 800 });
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.method() !== "GET" || req.url().includes("private-marker")) requests.push(req.method());
  });
  await page.goto("/warmup/");
  const summary = page.getByText("One example, two audiences", { exact: true });
  await expect(summary).toHaveCount(0);
  await page.locator("#warmup-action").fill("I tested two approaches. private-marker original");
  await page.locator("#warmup-evidence").fill("I tested 80 cases and saved 5 minutes.");
  await summary.click();
  const panel = page.locator("details").filter({ has: summary });
  const manager = page.locator("#rehearsal-manager");
  const peer = page.locator("#rehearsal-peer");
  await manager.fill("private-marker manager 80% of cases");
  await expect(panel.getByText("80%", { exact: true })).toBeVisible();
  await manager.fill("private-marker manager saved ５ minutes");
  await expect(panel.getByText(/Check these figures/)).toHaveCount(0);
  await peer.fill("private-marker engineer 80 cases");
  await page.getByRole("button", { name: "Start 30-second rehearsal" }).click();
  await expect(panel.getByRole("timer")).toBeVisible();
  await page.clock.fastForward(31000);
  await expect(panel.getByText(/What decision would you recommend/)).toBeVisible();
  await panel.getByRole("button", { name: "Reset timer" }).click();
  await page.getByRole("button", { name: "Start 90-second rehearsal" }).click();
  await panel.getByRole("button", { name: "Finish early" }).click();
  await expect(panel.getByText(/Which test would change/)).toBeVisible();
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "下載練習講稿（TXT）" }).click();
  const text = await readFile(await (await download).path(), "utf8");
  expect(text).toContain("用人主管版");
  expect(text).toContain("private-marker manager");
  expect(text).toContain("private-marker engineer");
  expect(text).not.toContain("private-marker original");
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  for (const name of ["Download this practice", "Download reusable draft (JSON)"]) {
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name, exact: true }).click();
    const answer = await readFile(await (await waiting).path(), "utf8");
    expect(answer).toContain("private-marker original");
    expect(answer).not.toContain("private-marker manager");
    expect(answer).not.toContain("private-marker engineer");
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const question = page.locator("#warmup-question");
  await question.selectOption("1");
  await expect(summary).toHaveCount(0);
  await question.selectOption("0");
  await summary.click();
  await expect(peer).toHaveValue("private-marker engineer 80 cases");
  await page.getByRole("button", { name: "Clear this answer" }).click();
  await page.getByRole("button", { name: "Confirm clear" }).click();
  await expect(summary).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("opens a numbered career question and keeps drafts separate across switches", async ({ page }) => {
  await page.goto("/warmup/?path=data-engineering&prompt=2");
  const question = page.locator("#warmup-question");
  const path = page.locator("#warmup-career");
  const action = page.locator("#warmup-action");
  await expect(question).toHaveValue("1");
  await expect(page.getByRole("heading", { name: /A source changes a column type/ })).toBeVisible();
  await action.fill("Keep the last validated table");
  await path.selectOption("ai-research");
  await expect(page).toHaveURL(/warmup\/\?path=ai-research$/);
  await expect(question).toHaveValue("0");
  await path.selectOption("data-engineering");
  await expect(question).toHaveValue("1");
  await expect(action).toHaveValue("Keep the last validated table");
  await page.goto("/warmup/?path=data-engineering&prompt=3");
  await expect(question).toHaveValue("2");
  await question.selectOption("0");
  await expect(page).toHaveURL(/path=data-engineering&prompt=1$/);
  await expect(page.getByRole("heading", { name: /A daily import failed halfway/ })).toBeVisible();
  await page.goto("/warmup/?path=data-engineering&prompt=4");
  await expect(path).toHaveCount(0);
  await expect(question).toHaveValue("0");
});
