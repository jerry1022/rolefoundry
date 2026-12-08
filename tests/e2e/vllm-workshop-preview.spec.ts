import { expect, test } from "@playwright/test";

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
