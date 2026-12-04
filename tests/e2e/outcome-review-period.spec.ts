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
  await expect(page.getByLabel("Applied from (UTC)", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Applied through (UTC)", { exact: true })).toHaveValue("");
  expect(writes).toEqual([]);
});
