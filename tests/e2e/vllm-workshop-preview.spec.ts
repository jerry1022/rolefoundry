import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseWarmupDraft } from "../../src/modules/outcomes/portable-warmup";

test.skip(
  process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true",
  "Checks the standalone workshop in deployments without the connected catalog.",
);

test("opens the standalone vLLM workshop with the live catalog disabled", async ({ page }) => {
  await page.goto("/courses/vllm-benchmark/");
  await expect(
    page.getByRole("heading", { name: "Compare LLM inference configurations" }),
  ).toBeVisible();
  const benchmark = page.getByRole("region", {
    name: "Fictional inference benchmark",
    exact: true,
  });
  await benchmark.getByLabel("Target workload").selectOption("batch");
  await expect(benchmark.getByRole("status")).toContainText("Larger batches");
  await expect(page.getByRole("link", { name: "Course resources", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Find recent roles mentioning vLLM" })).toHaveCount(
    0,
  );
});

test("compares measured vLLM summaries locally and exports only relevant evidence", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.method() !== "HEAD") writes.push(request.url());
  });
  await page.goto("/courses/vllm-benchmark/");
  await page.getByText("Compare your vLLM benchmark files", { exact: true }).click();
  const panel = page.locator('details[aria-label="Compare your vLLM benchmark files"]');
  await panel.getByText("Run a repeatable local benchmark", { exact: true }).click();
  const downloadingScript = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Download local benchmark script (.sh)" }).click();
  const script = await downloadingScript;
  expect(script.suggestedFilename()).toBe("rolefoundry-vllm-benchmark.sh");
  const scriptContents = await readFile((await script.path())!, "utf8");
  expect(scriptContents).toContain("#!/usr/bin/env bash");
  expect(scriptContents).toContain("--host 127.0.0.1");
  expect(scriptContents).toContain("--metric-percentiles 95");
  const baseline = panel.getByRole("group", { name: "Baseline run" });
  const candidate = panel.getByRole("group", { name: "Candidate run" });
  const file = (value: unknown) => ({
    name: "run.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(value)),
  });
  const picker = panel.getByLabel("Benchmark result (JSON)").first();
  await expect(picker).toBeEnabled();
  await picker.setInputFiles(file({ p99_ttft_ms: 420, output_throughput: 86, completed: 100 }));
  await expect(baseline.getByRole("alert")).toContainText("first-token p95");
  await picker.setInputFiles(
    file({
      p95_ttft_ms: 420,
      output_throughput: 86,
      completed: 100,
      failed: 0,
      generated_texts: ["Private prompt reply must not appear"],
    }),
  );
  await candidate.getByLabel("Benchmark result (JSON)").setInputFiles(
    file({
      p95_ttft_ms: 390,
      output_throughput: 125,
      completed: 99,
      failed: 1,
      endpoint: "https://private-benchmark-host.invalid",
    }),
  );
  const download = panel.getByRole("button", { name: "Download portfolio draft (JSON)" });
  await expect(download).toHaveCount(0);
  await baseline.getByLabel("Quality checks passed (%)").fill("98.5");
  await candidate.getByLabel("Quality checks passed (%)").fill("101");
  await expect(candidate.getByRole("alert")).toContainText("0 to 100");
  await expect(download).toHaveCount(0);
  await candidate.getByLabel("Quality checks passed (%)").fill("96.2");
  await expect(panel.getByRole("status")).toContainText("Best fit for these limits: Candidate run");
  const workload = page.getByLabel("Target workload");
  await workload.selectOption("quality");
  await expect(panel.getByRole("status")).toContainText("No configuration meets both limits.");
  await workload.selectOption("chat");
  await expect(panel.getByRole("status")).toContainText("Best fit for these limits: Candidate run");
  const downloading = page.waitForEvent("download");
  await download.click();
  const draft = parseWarmupDraft(await readFile((await (await downloading).path())!));
  expect(draft.fields.evidence).toContain("Self-reported vLLM benchmark comparison");
  expect(draft.fields.evidence).toContain("Quality checks passed: 96.2%");
  expect(draft.fields.evidence).toContain("Completed 99 · Failed 1");
  expect(draft.fields.evidence).not.toContain("Fictional inference benchmark");
  expect(JSON.stringify(draft)).not.toContain("Private prompt reply");
  expect(JSON.stringify(draft)).not.toContain("private-benchmark-host");
  expect(writes).toEqual([]);
});
