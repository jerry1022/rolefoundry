import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";

test("uses a saved role locally, protects edits and downloads a thank-you without private tracking data", async ({
  page,
}) => {
  const role = {
    id: "00000000-0000-4000-8000-000000000001",
    versionId: "00000000-0000-4000-8000-000000000002",
    title: "ML engineer",
    company: "OrchidFixture",
    progress: { stage: "Interview", applied: "2026-01-01", followUp: "2026-01-14" },
  };
  const calls: string[] = [];
  page.on("request", (r) => {
    if (
      r.url().includes(role.company) ||
      r.postData()?.includes(role.company) ||
      r.url().includes("EditFixture")
    )
      calls.push(r.method());
  });
  await page.addInitScript(
    (row) => localStorage.setItem("rolefoundry:browser-roles:v1", JSON.stringify([row])),
    role,
  );
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto("/follow-up/#role=" + role.id);
  const main = page.locator("main");
  await expect(main.getByLabel("Company", { exact: true })).toHaveValue(role.company);
  await main.getByLabel("Message purpose").selectOption("thanks");
  await main.getByLabel("Message language").selectOption("ja");
  await main.getByRole("button", { name: "Create message draft" }).click();
  const body = main.getByLabel("Recruiter message", { exact: true });
  await expect(body).toHaveValue(/採用ご担当者様/);
  await expect(body).toHaveValue(/OrchidFixture/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(main.getByLabel("Role title", { exact: true })).toBeDisabled();
  await body.fill("EditFixture");
  page.once("dialog", (dialog) => dialog.dismiss());
  await main.getByRole("link", { name: "Open interview warm-up" }).click();
  await expect(body).toHaveValue("EditFixture");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("button", { name: "Download message draft" }).click(),
  ]);
  const text = await readFile(await file.path(), "utf8");
  expect(text).toContain("EditFixture");
  expect(text).not.toContain(role.id);
  expect(text).not.toContain(role.progress.followUp);
  expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain(
    "EditFixture",
  );
  expect(calls).toEqual([]);
  page.once("dialog", (dialog) => dialog.accept());
  await main.getByRole("button", { name: "Clear message draft" }).click();
  await expect(body).toHaveCount(0);
});

test("creates an interview confirmation for an external job and requires the interview time", async ({
  page,
}) => {
  await page.goto("/follow-up/");
  const main = page.locator("main");
  const create = main.getByRole("button", { name: "Create message draft" });
  await expect(create).toBeDisabled();
  await main.getByLabel("Role title", { exact: true }).fill("Data engineer");
  await main.getByLabel("Company", { exact: true }).fill("Example");
  await main.getByLabel("Application stage").selectOption("Interview");
  await main.getByLabel("Message purpose").selectOption("confirm");
  await expect(create).toBeDisabled();
  await main.getByLabel("Interview time and time zone").fill("Friday 14:00 JST");
  await create.click();
  await expect(main.getByLabel("Recruiter message", { exact: true })).toHaveValue(
    /Friday 14:00 JST/,
  );
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations.map((v) => v.id),
  ).toEqual([]);
});

test("a role saved without progress starts with an inquiry before applying", async ({ page }) => {
  const job = {
    id: "00000000-0000-4000-8000-000000000003",
    versionId: "00000000-0000-4000-8000-000000000004",
    title: "Data Platform",
    company: "Example",
  };
  await page.addInitScript(
    (item) => localStorage.setItem("rolefoundry:browser-roles:v1", JSON.stringify([item])),
    job,
  );
  await page.goto("/follow-up/");
  const main = page.locator("main");
  await main.getByLabel("Use a role saved in this browser").selectOption(job.id);
  await expect(main.getByLabel("Application stage")).toHaveValue("Saved");
  await main.getByRole("button", { name: "Create message draft" }).click();
  await expect(main.getByLabel("Message subject")).toHaveValue(/^Question about Data Platform/);
});
