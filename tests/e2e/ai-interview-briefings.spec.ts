import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseWarmupDraft } from "../../src/modules/outcomes/portable-warmup";

test("keeps briefing answers separate and exports the case, reading and course", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method())) requests.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.goto("/courses/interview-briefing/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "AI interview briefings" })).toBeVisible();
  const choose = page.getByLabel("Choose an interview case");
  const article = page.getByRole("link", { name: /Read the original article in The Batch/ });
  const baseline = page.getByLabel("Choose a baseline and name two cases to test");
  const criterion = page.getByLabel("Define a pass criterion and one failure that blocks release");
  const decision = page.getByLabel("State a rollout decision and what would change it");
  const download = page.getByRole("button", { name: "Download reusable draft (JSON)" });
  const supportArticle =
    "https://www.deeplearning.ai/the-batch/toward-agent-benchmarks-that-reflect-human-work";
  await expect(article).toHaveAttribute("href", supportArticle);
  await expect(download).toBeDisabled();
  await baseline.fill(
    "Compare with manual triage using a policy exception and an unclear request.",
  );
  await choose.selectOption("coding-agent");
  await expect(baseline).toHaveValue("");
  await expect(article).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/the-batch/agentic-tests-beyond-the-bug-hunt",
  );
  await expect(page.getByRole("link", { name: /Automated Testing for LLMOps/ })).toBeVisible();

  await choose.selectOption("support-agent");
  await expect(baseline).toHaveValue(/manual triage/);
  await criterion.fill(
    "Route both requests correctly. Block release if it changes an account without approval.",
  );
  await decision.fill(
    "Pilot only if held-out edge cases pass and a human can review flagged requests.",
  );
  const downloading = page.waitForEvent("download");
  await download.click();
  const draft = parseWarmupDraft(await readFile((await (await downloading).path())!));
  expect(draft).toMatchObject({
    version: 2,
    role: null,
    course: { title: "Evaluating AI Agents" },
    fields: {
      context: expect.stringContaining(supportArticle),
      action: expect.stringContaining("manual triage"),
      evidence: expect.stringContaining("Block release"),
    },
  });
  expect(draft.fields.context).toContain("Fictional interview case");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: "AI 時事面試練習" })).toBeVisible();
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: "AI ニュースで面接練習" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/courses/interview-briefing/?case=coding-agent");
  await expect(page.locator(".learning-briefing-field select")).toHaveValue("coding-agent");
  await page.goto("/courses/interview-briefing/?case=coding-agent&case=support-agent");
  await expect(page.locator(".learning-briefing-field select")).toHaveValue("support-agent");
  expect(requests).toEqual([]);
});

test("opens the briefings from the connected course workspace", async ({ page }) => {
  test.skip(process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true", "Requires the course workspace.");
  await page.goto("/courses/");
  await page.getByRole("link", { name: "AI interview briefings", exact: true }).click();
  await expect(page).toHaveURL(/\/courses\/interview-briefing\/$/);
  await expect(page.getByRole("heading", { name: "AI interview briefings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Course resources", exact: true })).toHaveAttribute(
    "href",
    "/courses/",
  );
});

test("opens a public agent worksheet from the support-agent briefing", async ({ page }) => {
  await page.goto("/courses/interview-briefing/?case=support-agent");
  const link = page.getByRole("link", { name: /^Practice evaluating AI agents/ });
  await expect(link).toHaveAttribute("href", "/courses/agent-evaluation/");
  const opened = page.waitForEvent("popup");
  await link.click();
  const workshop = await opened;
  await expect(
    workshop.getByRole("heading", { name: "Practice evaluating AI agents" }),
  ).toBeVisible();
  for (const [index, choice] of ["route", "argument", "claim", "pass"].entries()) {
    await workshop.getByLabel(`First issue in trace ${index + 1}`).selectOption(choice);
  }
  await workshop.getByRole("button", { name: "Check trace labels" }).click();
  await expect(workshop.getByRole("status")).toContainText("4 of 4 trace labels match the rubric.");
  const waiting = workshop.waitForEvent("download");
  await workshop.getByRole("button", { name: "Download trace checkpoint (JSON)" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-agent-trace-checkpoint.json");
  await expect(workshop.getByRole("link", { name: "Back to interview practice task" })).toHaveCount(
    0,
  );
});
