import { test, expect, type Page } from "@playwright/test";

test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true" ||
    process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true",
  "Requires both live identity and public catalog UI; transports are local fixtures.",
);
test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
const id = "00000000-0000-4000-8000-0000000000a1";
async function mockSignIn(page: Page) {
  let signedIn = false;
  const writes: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/\/$/, "");
    if (request.method() !== "GET" && !request.redirectedFrom()) writes.push(path);
    if (path === "/api/v1/identity/signin") {
      await route.fulfill({ json: { data: { message: "Test code prepared." } } });
    } else if (path === "/api/v1/identity/verify") {
      signedIn = true;
      await route.fulfill({ json: { data: {} } });
    } else if (path === "/api/v1/identity/session" && signedIn) {
      await route.fulfill({ json: { data: { userId: id, role: "member" } } });
    } else if (/\/identity\/(policies|consents|usage)$/.test(path)) {
      await route.fulfill({ json: { data: [] } });
    } else {
      await route.fulfill({ status: 401, json: { error: { message: "Sign in to continue." } } });
    }
  });
  return writes;
}

async function enterTestCode(page: Page) {
  await page.getByLabel("Email address", { exact: true }).fill("applicant@example.invalid");
  await page.getByRole("button", { name: "Send sign-in code", exact: true }).click();
  await page.getByLabel("Sign-in code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in", exact: true }).click();
}

test("returns to the exact public mock requirement after signing in", async ({ page }) => {
  const writes = await mockSignIn(page);
  const version = "00000000-0000-4000-8000-0000000000b2";
  const query = `job=${id}&version=${version}&requirement=2`;
  await page.goto(`/account/?returnInterviewRequirement=1&${query}`);
  await expect(
    page.getByText("After signing in, you can practice the requirement you selected."),
  ).toBeVisible();
  await enterTestCode(page);
  await expect.poll(() => {
    const url = new URL(page.url());
    return url.pathname + url.search;
  }).toBe(`/interviews/?${query}`);
  expect(writes).toEqual(["/api/v1/identity/signin", "/api/v1/identity/verify"]);
});

test("returns to the selected career path after signing in", async ({ page }) => {
  const writes = await mockSignIn(page);
  await page.goto("/account/?returnInterviewPath=data-engineering");
  await expect(
    page.getByText("After signing in, you can preview your career focus before starting a mock interview."),
  ).toBeVisible();
  await enterTestCode(page);
  await expect(page).toHaveURL(/\/interviews\/\?path=data-engineering$/);
  expect(writes).toEqual(["/api/v1/identity/signin", "/api/v1/identity/verify"]);
});

test("keeps role return explicit, localized and synchronized with URL and sign-out", async ({
  page,
}) => {
  let signedIn = true;
  const writes: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace(/\/$/, "");
    if (request.method() !== "GET") writes.push(path);
    if (path === "/api/v1/identity/signout") {
      signedIn = false;
      await route.fulfill({ json: { data: {} } });
    } else if (path === "/api/v1/identity/session")
      await route.fulfill(
        signedIn
          ? { json: { data: { userId: id, role: "member" } } }
          : { status: 401, json: { error: { message: "Sign in to continue." } } },
      );
    else if (/\/identity\/(policies|consents|usage)$/.test(path))
      await route.fulfill({ json: { data: [] } });
    else await route.fulfill({ status: 401, json: { error: { message: "Sign in to continue." } } });
  });
  await page.goto(`/account/?returnRole=${id}`);
  for (const [language, label] of [
    ["EN English", "Return to this role"],
    ["中文 繁體中文", "返回這個職缺"],
    ["日本語 日本語", "この求人に戻る"],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "href",
      `/roles/${id}/`,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  expect(writes).toEqual([]);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  const back = page.getByRole("link", { name: "Return to this role", exact: true });
  const other = "00000000-0000-4000-8000-0000000000b2";
  await page.evaluate((id) => history.pushState(null, "", `?returnRole=${id}`), other);
  await expect(back).toHaveAttribute("href", `/roles/${other}/`);
  for (const search of [
    "",
    "?returnRole=https%3A%2F%2Fexternal.invalid",
    `?returnRole=${id}&returnRole=${other}`,
  ]) {
    await page.evaluate((query) => history.replaceState(null, "", "/account/" + query), search);
    await expect(back).toHaveCount(0);
  }
  await page.evaluate((id) => history.replaceState(null, "", `?returnRole=${id}`), id);
  await expect(back).toHaveAttribute("href", `/roles/${id}/`);
  await page.evaluate((id) => history.pushState(null, "", `?returnTrackingRole=${id}`), id);
  for (const [language, label] of [
    ["EN English", "Continue tracking this role"],
    ["中文 繁體中文", "繼續追蹤這個職缺"],
    ["日本語 日本語", "この求人の応募管理を続ける"],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "href",
      `/applications/?job=${id}`,
    );
  }
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  const tracking = page.getByRole("link", { name: "Continue tracking this role", exact: true });
  await page.evaluate(
    (id) => history.replaceState(null, "", `?returnRole=${id}&returnTrackingRole=${id}`),
    id,
  );
  await expect(back).toHaveCount(0);
  await expect(tracking).toHaveCount(0);
  await page.evaluate((id) => history.replaceState(null, "", `?returnTrackingRole=${id}`), id);
  await expect(tracking).toHaveAttribute("href", `/applications/?job=${id}`);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(tracking).toHaveCount(0);
  await expect(
    page.getByText("After signing in, you can continue tracking the opening you selected.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(writes).toEqual(["/api/v1/identity/signout"]);
  expect(new URL(page.url()).pathname).toBe("/account/");
});
