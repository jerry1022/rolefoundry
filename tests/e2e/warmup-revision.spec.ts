import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const draft = {
  format: "rolefoundry-interview-warmup",
  version: 1,
  locale: "zh-TW",
  role: null,
  question: "上游資料源未通知就更改欄位型別。哪些檢查可以發現這項變動？你會如何保護下游報表？",
  fields: {
    context: "marker-review context",
    action: "marker-review original",
    evidence: "marker-review evidence",
    next: "",
  },
  checked: [0, 1],
};
const feedback = "<b>marker-review feedback</b>";
const review = {
  format: "rolefoundry-practice-review",
  version: 1,
  locale: "en",
  warmup: draft,
  comments: { clarity: "", evidence: feedback, next: "" },
};
function file(data: unknown) {
  return {
    name: "draft.json",
    mimeType: "application/json",
    buffer: Buffer.from(typeof data === "string" ? data : JSON.stringify(data)),
  };
}

test("continues the exact career prompt across languages and keeps comments out of downloads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const unexpected: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || r.url().includes("marker-review")) unexpected.push(r.url());
  });
  await page.goto("/warmup/");
  const open = page.getByText("Continue a saved answer", { exact: true });
  const input = page.getByLabel("Draft or review file (JSON)");
  const action = page.locator("#warmup-action");
  await action.fill("marker-review general");
  await open.click();
  await input.setInputFiles(file(review));
  const resume = page.getByRole("button", { name: "Continue editing this answer" });
  await expect(resume).toBeVisible();
  await expect(action).toHaveValue("marker-review general");
  await resume.click();
  await expect(page.locator("#warmup-career")).toHaveValue("data-engineering");
  await expect(page.locator("#warmup-question")).toHaveValue("1");
  await expect(action).toHaveValue(draft.fields.action);
  const checked = page.getByLabel("I explained my own contribution clearly.", { exact: true });
  await expect(checked).not.toBeChecked();
  await checked.check();
  await action.fill("marker-review updated");
  await page.getByText("Compare with the original and reader feedback", { exact: true }).click();
  await expect(page.getByText(feedback, { exact: true })).toBeVisible();
  await expect(page.getByText("Unchanged", { exact: true })).toHaveCount(2);
  await expect(page.locator("p").getByText(draft.fields.action, { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
  const exported = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(exported).toEqual({
    ...draft,
    locale: "en",
    question: expect.stringContaining("A source changes a column type"),
    fields: { ...draft.fields, action: "marker-review updated" },
    checked: [0],
  });
  await page.locator("#warmup-career").selectOption("");
  await expect(action).toHaveValue("marker-review general");
  await open.click();
  await input.setInputFiles(file(draft));
  await expect(page.getByText(/already has a draft/)).toBeVisible();
  await expect(resume).toHaveCount(0);
  await page.getByRole("button", { name: "Compare without copying" }).click();
  await expect(action).toHaveValue("marker-review updated");
  await expect(checked).toBeChecked();
  await page.getByText("Compare with the earlier answer", { exact: true }).click();
  await page.getByRole("button", { name: "Remove the comparison and keep my draft" }).click();
  await expect(action).toHaveValue("marker-review updated");
  await expect(page.getByText("Compare with the earlier answer", { exact: true })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test("declines unrelated, corrupt and oversized files without changing the active answer", async ({
  page,
}) => {
  await page.goto("/warmup/");
  await page.locator("#warmup-action").fill("unsaved text");
  await page.getByText("Continue a saved answer", { exact: true }).click();
  const input = page.getByLabel("Draft or review file (JSON)");
  for (const data of [
    { ...draft, role: { title: "Example", company: "Example" } },
    ...(process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true"
      ? []
      : [{ ...draft, version: 2, course: { title: "Unknown course" } }]),
    { ...draft, question: "Unknown question" },
  ]) {
    await input.setInputFiles(file(data));
    await expect(page.getByText(/does not match a current/)).toBeVisible();
  }
  for (const data of ["{", JSON.stringify(draft) + " ".repeat(65536)]) {
    await input.setInputFiles(file(data));
    await expect(page.getByText(/Choose a valid RoleFoundry/)).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Compare without copying" })).toHaveCount(0);
  await expect(page.locator("#warmup-action")).toHaveValue("unsaved text");
});
