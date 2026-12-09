import { test, expect } from "@playwright/test";

test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Requires connected UI; transports are mocked.",
);
test.use({ timezoneId: "Asia/Tokyo" });

test("reviews UTC dates across browser engines and clears the period when the verified owner changes", async ({
  page,
}) => {
  const ownerA = "00000000-0000-4000-8000-0000000000a1",
    ownerB = "00000000-0000-4000-8000-0000000000b2";
  let owner = ownerA;
  const writes: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace(/\/+$/, "");
    if (request.method() !== "GET") writes.push(path);
    if (path === "/api/v1/outcomes/applications") {
      await route.fulfill({
        json: {
          data: {
            ownerId: owner,
            data:
              owner === ownerA
                ? ["2026-12-05T08:30:00+09:00", "2026-12-05T00:00:00Z", null].map(
                    (appliedAt, i) => ({
                      id: `00000000-0000-4000-8000-00000000000${i + 1}`,
                      title: `Synthetic role ${i}`,
                      company: "Fixture",
                      cycle: 1,
                      appliedAt,
                      interview: false,
                      offer: false,
                      resume: null,
                      attribution: {
                        expectedRevision: 0,
                        channel: "unknown",
                        reply: "unknown",
                        resumeVersionId: null,
                      },
                    }),
                  )
                : [],
          },
        },
      });
      return;
    }
    await route.fulfill({ json: { data: [], nextCursor: null } });
  });
  await page.clock.install({ time: new Date("2026-12-04T12:00:00Z") });
  await page.goto("/outcomes/");
  const total = page
    .locator(".outcome-metrics article")
    .filter({ hasText: "Recorded applications" })
    .locator("strong");
  await expect(total).toHaveText("2");
  await page.getByLabel("Applied from (UTC)", { exact: true }).fill("2026-12-04");
  await page.getByLabel("Applied through (UTC)", { exact: true }).fill("2026-12-04");
  await page.getByRole("button", { name: "Apply review dates", exact: true }).click();
  await expect(total).toHaveText("1");
  await expect(page.locator(".outcome-active-period")).toHaveText(
    "Review period: 2026-12-04 through 2026-12-04 (UTC).",
  );
  await page.getByLabel("Applied from (UTC)", { exact: true }).fill("2026-12-05");
  await page.getByRole("button", { name: "Apply review dates", exact: true }).click();
  await expect(
    page.getByText(
      "Choose valid dates with the start on or before the end. The current statistics are unchanged.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(total).toHaveText("1");
  await page.getByRole("button", { name: "Last 14 UTC days", exact: true }).click();
  await expect(page.locator(".outcome-active-period")).toHaveText(
    "Review period: 2026-11-21 through 2026-12-04 (UTC).",
  );
  await expect(total).toHaveText("1");
  await page.getByLabel("Filter application records").selectOption("unknown");
  await expect(page.locator(".outcome-records button")).toHaveCount(1);
  owner = ownerB;
  const changed = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.replace(/\/+$/, "") === "/api/v1/outcomes/applications" &&
      r.status() === 200,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await changed;
  await expect(page.locator(".outcome-active-period")).toHaveText(
    "Review period: all retained history.",
  );
  await expect(total).toHaveText("0");
  await expect(page.locator(".outcome-records button")).toHaveCount(0);
  await expect(page.getByLabel("Filter application records")).toHaveValue("all");
  await expect(page.getByLabel("Applied from (UTC)", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Applied through (UTC)", { exact: true })).toHaveValue("");
  expect(writes).toEqual([]);
});

test("reviews unanswered or unrecorded replies within the selected dates", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const ownerId = "00000000-0000-4000-8000-0000000000a1";
  const makeRow = (
    n: number,
    title: string,
    appliedAt: string | null,
    reply: "unknown" | "not-yet",
  ) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    title,
    company: "Fixture",
    cycle: 1,
    appliedAt,
    interview: false,
    offer: false,
    resume: null,
    attribution: {
      expectedRevision: 0,
      channel: "unknown",
      reply: reply as "unknown" | "not-yet" | "received",
      resumeVersionId: null,
    },
  });
  const selected = makeRow(1, "Reply to record", "2026-12-04T23:30:00Z", "unknown");
  const data = [
    selected,
    makeRow(2, "Still waiting", "2026-12-04T23:45:00Z", "not-yet"),
    makeRow(3, "Older role", "2026-12-02T10:00:00Z", "unknown"),
    makeRow(4, "Saved role", null, "unknown"),
  ];
  const patches: unknown[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/\/+$/, "");
    if (path === "/api/v1/outcomes/applications")
      return route.fulfill({ json: { data: { ownerId, data } } });
    if (path === `/api/v1/outcomes/applications/${selected.id}` && request.method() === "PATCH") {
      patches.push(request.postDataJSON());
      selected.attribution.reply = "received";
      selected.attribution.expectedRevision++;
      return route.fulfill({ json: { data: { ownerId, data } } });
    }
    return route.fulfill({ json: { data: [], nextCursor: null } });
  });
  await page.goto("/outcomes/");
  const records = page.locator(".outcome-records");
  await expect(records.getByRole("button")).toHaveCount(4);
  await page.getByLabel("Applied from (UTC)", { exact: true }).fill("2026-12-04");
  await page.getByLabel("Applied through (UTC)", { exact: true }).fill("2026-12-04");
  await page.getByRole("button", { name: "Apply review dates", exact: true }).click();
  const filter = page.getByLabel("Filter application records");
  await filter.selectOption("applied");
  await expect(records.getByRole("button")).toHaveCount(2);
  await filter.selectOption("not-yet");
  await expect(records.getByRole("button", { name: /Still waiting/ })).toBeVisible();
  await expect(records.getByRole("button")).toHaveCount(1);
  await filter.selectOption("unknown");
  await expect(records.getByRole("button")).toHaveCount(1);
  await records.getByRole("button", { name: /Reply to record/ }).click();
  const heading = page.getByRole("heading", { name: selected.title, exact: true });
  await expect(heading).toBeFocused();
  const link = page.getByRole("link", { name: /^Open this application/ });
  await expect(link).toHaveAttribute("href", `/applications/?application=${selected.id}`);
  await expect(link).toHaveAttribute("target", "_blank");
  expect(patches).toEqual([]);
  await page.getByLabel("Reply status", { exact: true }).selectOption("received");
  await filter.selectOption("not-yet");
  await expect(heading).toBeVisible();
  await expect(page.getByLabel("Reply status", { exact: true })).toHaveValue("received");
  await filter.selectOption("unknown");
  await page.getByRole("button", { name: "Save reported context" }).click();
  await expect(page.getByText("No application records match this filter.")).toBeVisible();
  await expect(records.getByRole("button")).toHaveCount(0);
  await expect(heading).toBeVisible();
  await expect(
    page
      .locator(".outcome-metrics article")
      .filter({ hasText: "Reported replies" })
      .locator("strong"),
  ).toHaveText("1");
  expect(patches).toEqual([
    { expectedRevision: 0, channel: "unknown", reply: "received", resumeVersionId: null },
  ]);
});
