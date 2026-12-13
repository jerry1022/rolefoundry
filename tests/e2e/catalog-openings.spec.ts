import { expect, test, type Page } from "@playwright/test";
import { authoredJob } from "../support/authored-job";

test.skip(process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true", "Requires catalog routes.");
test.use({ reducedMotion: "reduce", viewport: { width: 320, height: 820 } });

const jobs = Array.from({ length: 7 }, (_, i) => {
  const id = authoredJob.id.slice(0, -1) + i;
  return {
    ...authoredJob,
    id,
    versionId: id,
    company: "Example " + i,
    title: "Analyst " + i + " for machine learning and product experimentation",
    expiresAt: i === 5 ? "2020-01-01T00:00:00Z" : null,
    sources: [
      {
        ...authoredJob.sources[0],
        id,
        isDemo: i === 6,
        url:
          i === 1
            ? "https://example.invalid/job"
            : "https://job-boards.greenhouse.io/example/jobs/110" + i,
      },
    ],
  };
});
async function intercept(page: Page) {
  const calls: string[] = [];
  await page.route("**/api/v1/jobs/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === "/api/v1/jobs/") {
      const data = url.searchParams.has("freshness")
        ? []
        : url.searchParams.get("q") === "different"
          ? [jobs[1]]
          : jobs;
      return route.fulfill({
        json: {
          data,
          nextCursor: null,
          revision: 1,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
        },
      });
    }
    const index = jobs.findIndex((job) => url.pathname === `/api/v1/jobs/${job.id}/availability/`);
    const job = jobs[index];
    if (!job) return route.abort();
    calls.push(req.method() + " " + url.search);
    const retry = calls.filter((call) => call.includes(job.id)).length > 1;
    const status = retry
      ? "listed"
      : index === 2
        ? "not-listed"
        : index === 3
          ? "unavailable"
          : "listed";
    return route.fulfill({
      json: { data: { status, checkedAt: new Date().toISOString(), url: job.sources[0].url } },
    });
  });
  return calls;
}
const expected = (i: number) => `GET ?version=${jobs[i].versionId}&source=${jobs[i].sources[0].id}`;

test("check up to three visible employer listings on demand, share checks with cards and retry one", async ({
  page,
}) => {
  const calls = await intercept(page);
  await page.goto("/jobs/?q=analyst");
  const panel = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Check listings before applying" }) });
  await panel.locator("summary").click();
  await expect(panel).toContainText("0 of 4 checked");
  expect(calls).toEqual([]);
  await panel.getByRole("button", { name: "Check next 3" }).click();
  await expect(panel.getByRole("status")).toHaveText("Found 1 · Not found 1 · Could not check 1");
  expect([...calls].sort()).toEqual([0, 2, 3].map(expected));
  await expect(panel.getByRole("link", { name: /Prepare for this role/ })).toHaveAttribute(
    "href",
    "/prepare/?job=" + jobs[0].id,
  );
  await panel.getByRole("button", { name: "Check next 1" }).click();
  await expect(panel).toContainText("4 of 4 checked");
  expect(calls[3]).toBe(expected(4));
  await expect(panel.getByRole("button", { name: "All checks attempted" })).toBeDisabled();
  await panel.getByRole("button", { name: /Analyst 3/ }).click();
  const anchor = page.locator("#opening-" + jobs[3].id);
  await expect(anchor).toBeFocused();
  const card = page.locator(".catalog-job-card").filter({ has: anchor });
  await expect(card).toContainText("Employer posting could not be checked");
  await card.getByRole("button", { name: /Check the employer’s listing/ }).click();
  await expect(panel.getByRole("status")).toHaveText("Found 3 · Not found 1 · Could not check 0");
  expect(calls.slice(4)).toEqual([expected(3)]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const search = page.locator("#catalog-keyword");
  await search.fill("different");
  await search.press("Enter");
  await expect(page.locator(".catalog-job-card")).toHaveCount(1);
  await expect(panel).toHaveCount(0);
});
test("preview a listing without relaxing verification and reuse its check after removing the filter", async ({
  page,
}) => {
  const calls = await intercept(page);
  await page.goto("/jobs/?freshness=employer-confirmed");
  const button = page.getByRole("button", { name: /Check the employer’s listing.*Analyst 0/ });
  await expect(button).toBeVisible();
  expect(calls).toEqual([]);
  await button.click();
  await expect(
    page.getByText("Posting found at the employer", { exact: false }).first(),
  ).toBeVisible();
  await expect(page).toHaveURL(/freshness=employer-confirmed/);
  await page.getByRole("link", { name: "Remove only the verification filter" }).click();
  await expect(
    page.locator("summary").filter({ hasText: "Check listings before applying" }),
  ).toContainText("1 of 4 checked");
  expect(calls).toEqual([expected(0)]);
});
