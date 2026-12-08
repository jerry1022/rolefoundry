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
  expect(requests).toEqual([]);
});
