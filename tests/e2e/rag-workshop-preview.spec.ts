import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.skip(
  process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true",
  "Checks previews that have no configured catalog.",
);

test("downloads a RAG README without a connected catalog", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (/^\/api\/v1\/(?:courses|jobs)(?:\/|$)/.test(url.pathname)) requests.push(url.pathname);
  });
  const response = await page.goto("/courses/rag-project/");
  expect(response?.status()).toBe(200);
  await expect(page.locator(".breadcrumb strong")).toHaveText("Learning path");
  await expect(page.getByRole("heading", { name: "Build a RAG portfolio project" })).toBeVisible();
  const guide = page.getByRole("region", { name: "RAG project steps" });
  const courses = [
    ["Building and Evaluating Advanced RAG", "/courses/building-evaluating-advanced-rag"],
    ["Advanced Retrieval for AI with Chroma", "/courses/advanced-retrieval-for-ai"],
    ["Automated Testing for LLMOps", "/courses/automated-testing-llmops"],
  ] as const;
  for (const [title, path] of courses) {
    await expect(guide.getByRole("link", { name: new RegExp(title) })).toHaveAttribute(
      "href",
      "https://www.deeplearning.ai" + path,
    );
  }
  await expect(page.getByRole("link", { name: "Course resources", exact: true })).toHaveCount(0);
  await expect(guide.getByText("Checking reviewed lessons…", { exact: true })).toHaveCount(0);

  const worksheet = guide.locator(".learning-rag-benchmark");
  await worksheet.getByText("RAG benchmark worksheet", { exact: true }).click();
  await worksheet
    .getByRole("combobox", { name: "Question 1 Baseline", exact: true })
    .selectOption("unsupported");
  await worksheet
    .getByRole("combobox", { name: "Question 1 Reranked", exact: true })
    .selectOption("supported");
  await worksheet.getByText("Prepare a GitHub README", { exact: true }).click();
  await worksheet.getByLabel("What changed between the runs?").fill("Added a reranker.");
  await worksheet
    .getByLabel("What failed or remains uncertain? What will you test next?")
    .fill("Check more than one case.");
  const downloading = page.waitForEvent("download");
  await worksheet.getByRole("button", { name: "Download GitHub README (.md)" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("README.md");
  const markdown = await readFile((await download.path())!, "utf8");
  expect(markdown).toContain("Baseline passed 0 of 1. Reranked passed 1 of 1.");
  expect(markdown).toContain("Check more than one case.");
  const checkpoint = worksheet.locator("details.learning-rag-checkpoint");
  await checkpoint.getByText("Resume this worksheet later", { exact: true }).click();
  const checkpointDownload = page.waitForEvent("download");
  await checkpoint.getByRole("button", { name: "Download worksheet checkpoint (JSON)" }).click();
  const file = await readFile((await (await checkpointDownload).path())!);
  expect(JSON.parse(file.toString())).toMatchObject({
    version: 2,
    notes: { setup: "Added a reranker.", next: "Check more than one case." },
  });
  const setupNote = worksheet.getByLabel("What changed between the runs?");
  const baseline = worksheet.getByRole("combobox", { name: "Question 1 Baseline", exact: true });
  await setupNote.fill("Keep this unsaved note until confirming.");
  await baseline.selectOption("supported");
  await checkpoint.getByLabel("Worksheet checkpoint file").setInputFiles({
    name: "checkpoint.json",
    mimeType: "application/json",
    buffer: file,
  });
  await expect(checkpoint.getByRole("status")).toContainText("Includes worksheet notes");
  await expect(setupNote).toHaveValue("Keep this unsaved note until confirming.");
  await expect(baseline).toHaveValue("supported");
  await checkpoint.getByRole("button", { name: "Replace worksheet with checkpoint" }).click();
  await expect(checkpoint.getByRole("status")).toHaveText("Worksheet ratings and notes restored.");
  await expect(setupNote).toHaveValue("Added a reranker.");
  await expect(baseline).toHaveValue("unsupported");
  await worksheet.getByText("Practice a one-minute answer", { exact: true }).click();
  const rehearsal = worksheet.locator(".learning-rag-rehearsal");
  await expect(rehearsal.getByText("Setup and change · 15 sec", { exact: true })).toBeVisible();
  await expect(rehearsal.getByText("Results and coverage · 25 sec", { exact: true })).toBeVisible();
  await expect(
    rehearsal.getByText("Limitation and next test · 20 sec", { exact: true }),
  ).toBeVisible();
  const notesDownload = page.waitForEvent("download");
  await rehearsal.getByRole("button", { name: "Download speaking notes (TXT)" }).click();
  const notes = await notesDownload;
  expect(notes.suggestedFilename()).toBe("rolefoundry-rag-interview-notes.txt");
  const notesText = await readFile((await notes.path())!, "utf8");
  expect(notesText).toContain("Self-recorded practice ratings");
  expect(notesText).toContain("1 of 6 questions scored in both versions");
  expect(notesText).toContain("Baseline passed 0 of 1. Reranked passed 1 of 1.");
  expect(notesText).toContain("Added a reranker.");
  expect(notesText).toContain("Check more than one case.");

  await page.clock.install({ time: new Date("2026-12-05T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-05T00:01:00Z"));
  const timer = rehearsal.getByRole("timer", { name: "Rehearsal time remaining" });
  const start = rehearsal.getByRole("button", { name: "Start the one-minute timer" });
  await start.click();
  await page.clock.fastForward(15_000);
  await expect(timer).toHaveText("45 seconds remaining");
  await rehearsal.getByRole("button", { name: "Stop rehearsal timer" }).click();
  await page.clock.fastForward(5_000);
  await expect(timer).toHaveText("45 seconds remaining");
  await start.focus();
  await start.press("Enter");
  await page.clock.fastForward(60_000);
  await expect(timer).toHaveText("0 seconds remaining");
  await expect(rehearsal.getByRole("status")).toContainText("Time is up.");
  await expect(start).toBeFocused();
  expect(requests).toEqual([]);
});
