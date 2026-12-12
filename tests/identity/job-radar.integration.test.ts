import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { emptyRadarPreferences, radarStateSchema } from "../../src/modules/outcomes/radar";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember;
const prefs = { ...emptyRadarPreferences, location: "Taiwan", workplaces: ["Remote"] };
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
it("keeps the previous radar response readable after saving new filters", async () => {
  const member = await stack.member();
  const withFilters = { ...prefs, recentValidation: true, salaryDisclosed: true };
  const saved = await stack.request("outcomes/radar", member, "PATCH", {
    operation: "save",
    expectedRevision: 0,
    preferences: withFilters,
  });
  expect(saved.status).toBe(200);
  expect((await saved.json()).data.preferences).toEqual(withFilters);
  const legacy = await member.client.rpc("job_radar_read");
  expect(legacy.error).toBeNull();
  expect(legacy.data.preferences).toEqual(prefs);
  expect(legacy.data).not.toHaveProperty("savedSearches");
  const review = await member.client.rpc("job_radar_change", {
    p_data: { operation: "review", expectedRevision: 1 },
  });
  expect(review.error).toBeNull();
  expect(review.data).toMatchObject({ revision: 2, preferences: prefs });
  const response = await stack.request("outcomes/radar", member);
  expect(response.status).toBe(200);
  expect((await response.json()).data.preferences).toEqual(withFilters);
  const strict = { ...prefs, employerConfirmed: true };
  const strictSave = await stack.request("outcomes/radar", member, "PATCH", {
    operation: "save",
    expectedRevision: 2,
    preferences: strict,
  });
  expect(strictSave.status).toBe(200);
  const named = await stack.request("outcomes/radar", member, "PATCH", {
    operation: "save-search",
    expectedRevision: 3,
    searchId: null,
    name: "Confirmed employer preference",
    preferences: strict,
  });
  expect(named.status).toBe(200);
  expect((await named.json()).data).toMatchObject({
    preferences: strict,
    savedSearches: [{ preferences: strict }],
  });
  const previous = await member.client.rpc("job_radar_read_v2");
  expect(previous.error).toBeNull();
  expect(previous.data).toMatchObject({ revision: 4, preferences: null, savedSearches: [] });
  const required = { ...prefs, requiredSkill: "python" };
  const restricted = await stack.request("outcomes/radar", member, "PATCH", {
    operation: "save",
    expectedRevision: 4,
    preferences: required,
  });
  expect(restricted.status).toBe(200);
  const restrictedSearch = await stack.request("outcomes/radar", member, "PATCH", {
    operation: "save-search",
    expectedRevision: 5,
    searchId: null,
    name: "Required Python",
    preferences: required,
  });
  expect(restrictedSearch.status).toBe(200);
  const older = await member.client.rpc("job_radar_read_v3");
  expect(older.error).toBeNull();
  expect(older.data).toMatchObject({
    revision: 6,
    preferences: null,
    savedSearches: [{ preferences: strict }],
  });
  const newest = await member.client.rpc("job_radar_read_v4");
  expect(newest.error).toBeNull();
  expect(newest.data).toMatchObject({
    preferences: required,
    savedSearches: [{ preferences: strict }, { preferences: required }],
  });
});
it("requires genuine identity, isolates owners and rejects stale or foreign-owner writes", async () => {
  expect((await stack.request("outcomes/radar")).status).toBe(401);
  const fresh = await stack.request("outcomes/radar", owner);
  expect(fresh.headers.get("cache-control")).toContain("no-store");
  expect(radarStateSchema.parse((await fresh.json()).data)).toMatchObject({
    revision: 0,
    preferences: null,
    ownerId: owner.id,
  });
  const input = { operation: "save", expectedRevision: 0, preferences: prefs };
  const saved = await stack.request("outcomes/radar", owner, "PATCH", input);
  expect(saved.status).toBe(200);
  expect((await saved.json()).data.preferences).toEqual(prefs);
  expect((await stack.request("outcomes/radar", owner, "PATCH", input)).status).toBe(409);
  expect((await (await stack.request("outcomes/radar", other)).json()).data.preferences).toBeNull();
  expect(
    (await stack.request("outcomes/radar", owner, "PATCH", { ...input, ownerId: other.id })).status,
  ).toBe(400);
  const direct = await other.client.from("job_radar_preferences").select();
  expect(direct.error).not.toBeNull();
  const malformed = await owner.client.rpc("job_radar_change", {
    p_data: { ...input, expectedRevision: 1, preferences: { ...prefs, workplaces: ["Anywhere"] } },
  });
  expect(malformed.error?.message).toContain("RF_INVALID_INPUT");
  const crossOrigin = await stack.request(
    "outcomes/radar",
    owner,
    "PATCH",
    { ...input, expectedRevision: 1 },
    { Origin: "https://unrelated.example" },
  );
  expect(crossOrigin.status).toBe(403);
});
it("exports only the owner's preferences; clearing retains concurrency protection and purges exported content", async () => {
  const exported = await stack.privileged.rpc("account_export_snapshot", { u: owner.id });
  expect(exported.error).toBeNull();
  expect(exported.data.data.jobRadar[0].preferences).toEqual(prefs);
  const otherExport = await stack.privileged.rpc("account_export_snapshot", { u: other.id });
  expect(otherExport.data.data.jobRadar).toEqual([]);
  const review = await stack.request("outcomes/radar", owner, "PATCH", {
    operation: "review",
    expectedRevision: 1,
  });
  expect(review.status).toBe(200);
  expect((await review.json()).data.lastReviewedAt).toBeTruthy();
  const archive = await stack.request(
    "account/exports",
    owner,
    "POST",
    {},
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(archive.status).toBe(202);
  const archiveId = (await archive.json()).data.id;
  const cleared = await stack.request("outcomes/radar", owner, "PATCH", {
    operation: "clear",
    expectedRevision: 2,
  });
  expect((await cleared.json()).data).toMatchObject({
    revision: 3,
    preferences: null,
    lastReviewedAt: null,
  });
  expect(
    (
      await stack.request("outcomes/radar", owner, "PATCH", {
        operation: "save",
        expectedRevision: 0,
        preferences: prefs,
      })
    ).status,
  ).toBe(409);
  const after = await stack.privileged.rpc("account_export_snapshot", { u: owner.id });
  expect(after.data.data.jobRadar).toEqual([]);
  const invalidation = await stack.sql.query(
    "select invalidated_at from public.account_exports where id=$1 and user_id=$2",
    [archiveId, owner.id],
  );
  expect(invalidation.rows[0].invalidated_at).not.toBeNull();
});
it("supports private mobile save/reload and clears loaded preferences after session loss", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
  try {
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return {
          name: part.slice(0, i),
          value: part.slice(i + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(`${stack.origin}/radar/`);
    await webExpect(
      page.getByRole("button", { name: "Save radar preferences", exact: true }),
    ).toBeEnabled();
    await page.getByLabel("Preferred location phrase", { exact: true }).fill("Singapore");
    const skill = page.getByLabel("Skill to match", { exact: true });
    const priority = page.getByLabel("Skill priority", { exact: true });
    await webExpect(priority).toBeDisabled();
    await skill.selectOption("rag");
    await webExpect(priority).toHaveValue("mandatory");
    await priority.selectOption("preferred");
    const preview = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        /\/api\/v1\/jobs\/?$/.test(url.pathname) &&
        url.searchParams.get("preferredSkill") === "rag" &&
        response.ok()
      );
    });
    await page.getByRole("button", { name: "Find my shortlist", exact: true }).click();
    expect(new URL((await preview).url()).searchParams.has("requiredSkill")).toBe(false);
    const saved = page.waitForResponse(
      (r) =>
        r.url().includes("/outcomes/radar") &&
        r.request().method() === "PATCH" &&
        r.status() !== 308,
    );
    await page.getByRole("button", { name: "Save radar preferences", exact: true }).click();
    const result = await saved;
    expect(result.status()).toBe(200);
    const preferences = (await result.json()).data.preferences;
    expect(preferences.preferredSkill).toBe("rag");
    expect(preferences).not.toHaveProperty("requiredSkill");
    await page.reload();
    await webExpect(page.getByLabel("Preferred location phrase", { exact: true })).toHaveValue(
      "Singapore",
    );
    await webExpect(skill).toHaveValue("rag");
    await webExpect(priority).toHaveValue("preferred");
    await page.getByRole("button", { name: /繁體中文/ }).click();
    await page.getByLabel("職涯方向", { exact: true }).selectOption("Engineering & data");
    const localizedSave = page.waitForResponse(
      (r) =>
        r.url().includes("/outcomes/radar") &&
        r.request().method() === "PATCH" &&
        r.status() === 200,
    );
    await page.getByRole("button", { name: "儲存雷達偏好", exact: true }).click();
    expect((await (await localizedSave).json()).data.preferences.track).toBe("Engineering & data");
    await page.getByRole("button", { name: /日本語/ }).click();
    await webExpect(
      page.getByRole("heading", { name: "パーソナル求人レーダー", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: /English/ }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: ".local/radar-mobile.png", fullPage: true });
    await context.clearCookies();
    await page.getByRole("button", { name: "Refresh radar", exact: true }).click();
    await webExpect(page.getByLabel("Preferred location phrase", { exact: true })).toHaveValue("");
    await webExpect(skill).toHaveValue("");
    await webExpect(priority).toBeDisabled();
    await webExpect(
      page.getByRole("button", { name: "Save radar preferences", exact: true }),
    ).toBeDisabled();
  } finally {
    await context.close();
    await browser.close();
  }
});
it("preserves an anonymous draft when an initial unauthorized response arrives late", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext();
  let release!: () => void;
  try {
    const page = await context.newPage();
    await page.route("**/api/v1/outcomes/radar**", async (route) => {
      const response = await route.fetch();
      await new Promise<void>((r) => {
        release = r;
      });
      await route.fulfill({ response });
    });
    await page.goto(`${stack.origin}/radar/`);
    await page.getByLabel("Preferred location phrase", { exact: true }).fill("Taiwan");
    await webExpect.poll(() => typeof release).toBe("function");
    release();
    await webExpect(page.getByLabel("Preferred location phrase", { exact: true })).toHaveValue(
      "Taiwan",
    );
    await page.getByRole("button", { name: "Find my shortlist", exact: true }).click();
    await webExpect(
      page.getByRole("button", { name: "Save radar preferences", exact: true }),
    ).toBeDisabled();
  } finally {
    release?.();
    await context.close();
    await browser.close();
  }
});

it("previews applied catalog filters in radar and persists them only with an explicit save", async () => {
  const member = await stack.member();
  const baseline = {
    ...emptyRadarPreferences,
    query: "previous query",
    location: "Japan",
    experienceYears: 4,
    minimumSalary: 60000,
  };
  expect(
    (
      await stack.request("outcomes/radar", member, "PATCH", {
        operation: "save",
        expectedRevision: 0,
        preferences: baseline,
      })
    ).status,
  ).toBe(200);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const heldSave = Promise.withResolvers<void>();
  const releaseSave = Promise.withResolvers<void>();
  try {
    await context.addCookies(
      member.cookie.split("; ").map((cookie) => {
        const separator = cookie.indexOf("=");
        return {
          name: cookie.slice(0, separator),
          value: cookie.slice(separator + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const params = new URLSearchParams({
      q: "Python AI",
      track: "Engineering & data",
      location: "Taipei",
      workplace: "Hybrid",
      level: "Entry",
      specialization: "ai-llm-applications",
      freshness: "employer-confirmed",
      requiredSkill: "python",
    });
    let writes = 0;
    page.on("request", (r) => {
      if (r.url().includes("/outcomes/radar") && r.method() === "PATCH") writes++;
    });
    await page.goto(`${stack.origin}/jobs/?${params}`);
    const handoff = page.getByRole("link", {
      name: "Preview in job radar",
    });
    const href = await handoff.getAttribute("href");
    expect(href).not.toContain("specialization");
    expect(href).toContain("freshness=employer-confirmed");
    expect(href).toContain("requiredSkill=python");
    expect(href).not.toMatch(/salary|experience|Japan/);
    await handoff.click();
    await webExpect(page).toHaveURL(`${stack.origin}${href}`);
    const offer = page.getByRole("region", { name: "Filters from your job search", exact: true });
    const apply = offer.getByRole("button", { name: "Use these filters", exact: true });
    await webExpect(apply).toBeEnabled();
    const search = page.getByLabel("Search jobs", { exact: true });
    await webExpect(search).toHaveValue("previous query");
    await search.fill("my unsaved draft");
    const dismiss = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([dismiss, apply.click()]);
    await webExpect(search).toHaveValue("my unsaved draft");
    const accept = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    const employerScan = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname.replace(/\/$/, "") === "/api/v1/jobs" &&
        url.searchParams.get("freshness") === "employer-confirmed" &&
        url.searchParams.get("requiredSkill") === "python" &&
        url.searchParams.get("limit") === "50" &&
        response.ok()
      );
    });
    await Promise.all([accept, apply.click()]);
    const scanUrl = new URL((await employerScan).url());
    expect(scanUrl.searchParams.get("sort")).toBe("newest");
    expect(scanUrl.searchParams.has("ownerId")).toBe(false);
    await webExpect(offer).toHaveCount(0);
    await webExpect(search).toHaveValue("python ai");
    await webExpect(page.getByLabel("Preferred location phrase", { exact: true })).toHaveValue(
      "Taipei",
    );
    await webExpect(page.getByRole("checkbox", { name: "Hybrid", exact: true })).toBeChecked();
    await webExpect(page.getByRole("checkbox", { name: "Entry", exact: true })).toBeChecked();
    await webExpect(
      page.getByLabel("My relevant years of experience", { exact: true }),
    ).toHaveValue("4");
    await webExpect(page.getByLabel("Minimum advertised salary", { exact: true })).toHaveValue(
      "60000",
    );
    await webExpect(
      page.getByRole("checkbox", { name: "Employer posting found in the past 7 days" }),
    ).toBeChecked();
    expect(writes).toBe(0);
    const unchanged = await (await stack.request("outcomes/radar", member)).json();
    expect(unchanged.data.preferences).toEqual(baseline);

    const draftWarning = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toBe("Your radar preferences are unsaved. Leave this page?");
      await dialog.dismiss();
    });
    await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    await Promise.all([draftWarning, page.locator('.sidebar a[href="/jobs/"]').click()]);
    await webExpect(page).toHaveURL(`${stack.origin}${href}`);
    await webExpect(search).toHaveValue("python ai");
    await webExpect(page.locator(".mobile-menu")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");

    await page.route("**/api/v1/outcomes/radar**", async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      const response = await route.fetch();
      heldSave.resolve();
      await releaseSave.promise;
      await route.fulfill({ response });
    });
    const saved = page.waitForResponse(
      (r) => r.url().includes("/outcomes/radar") && r.request().method() === "PATCH" && r.ok(),
    );
    const saveButton = page.getByRole("button", { name: "Save radar preferences", exact: true });
    await saveButton.click();
    await heldSave.promise;
    await search.fill("newer pending query");
    releaseSave.resolve();
    expect((await (await saved).json()).data.preferences).toMatchObject({
      query: "python ai",
      location: "Taipei",
      workplaces: ["Hybrid"],
      levels: ["Entry"],
      experienceYears: 4,
      minimumSalary: 60000,
      employerConfirmed: true,
      requiredSkill: "python",
    });
    await webExpect(
      page.getByText("Radar preferences saved privately.", { exact: true }),
    ).toBeVisible();
    await webExpect(search).toHaveValue("newer pending query");
    const allowsReload = () =>
      page.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
    expect(await allowsReload()).toBe(false);

    const beforeClear = writes;
    const clearWarning = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toBe("Clear saved preferences and discard your radar draft?");
      await dialog.dismiss();
    });
    await Promise.all([
      clearWarning,
      page.getByRole("button", { name: "Clear saved preferences", exact: true }).click(),
    ]);
    await webExpect(search).toHaveValue("newer pending query");
    expect(writes).toBe(beforeClear);
    await page.unroute("**/api/v1/outcomes/radar**");

    const nextSave = page.waitForResponse(
      (r) => r.url().includes("/outcomes/radar") && r.request().method() === "PATCH" && r.ok(),
    );
    await saveButton.click();
    expect((await (await nextSave).json()).data.preferences.query).toBe("newer pending query");
    await webExpect(saveButton).toBeEnabled();
    expect(await allowsReload()).toBe(true);
    await page.goto(`${stack.origin}/radar/`);
    await webExpect(search).toHaveValue("newer pending query");
  } finally {
    releaseSave.resolve();
    await context.close();
    await browser.close();
  }
});

it("keeps named radar searches owner-scoped, bounded and revision checked", async () => {
  const member = await stack.member();
  const withFreshness = { ...prefs, recentValidation: true as const };
  const write = (body: Record<string, unknown>, user = member) =>
    stack.request("outcomes/radar", user, "PATCH", body);
  const make = (name: string, revision: number) =>
    write({
      operation: "save-search",
      expectedRevision: revision,
      name,
      searchId: null,
      preferences: withFreshness,
    });

  const created = await make("Hybrid roles", 0);
  expect(created.status).toBe(200);
  const current = radarStateSchema.parse((await created.json()).data);
  const id = current.savedSearches![0].id;
  expect(current.preferences).toBeNull();
  expect(current.savedSearches).toEqual([{ id, name: "Hybrid roles", preferences: withFreshness }]);
  expect((await make("hybrid roles", 1)).status).toBe(409);
  expect((await make("Remote roles", 0)).status).toBe(409);
  expect(
    (await write({ operation: "delete-search", expectedRevision: 0, searchId: id }, other)).status,
  ).toBe(404);
  const invalid = await member.client.rpc("job_radar_change", {
    p_data: {
      operation: "save-search",
      expectedRevision: 1,
      name: "Injected",
      searchId: null,
      preferences: { ...prefs, workplaces: ["invented"] },
    },
  });
  expect(invalid.error?.message).toContain("RF_INVALID_INPUT");

  for (let revision = 1; revision < 8; revision++) {
    expect((await make(`Radar ${revision}`, revision)).status).toBe(200);
  }
  expect((await make("Ninth search", 8)).status).toBe(409);
  const updated = await write({
    operation: "save-search",
    expectedRevision: 8,
    searchId: id,
    name: "Different direction",
    preferences: { ...prefs, query: "applied ai" },
  });
  expect(updated.status).toBe(200);
  expect(radarStateSchema.parse((await updated.json()).data).savedSearches?.[0]).toMatchObject({
    id,
    name: "Different direction",
    preferences: { query: "applied ai" },
  });
  const ownerExport = await stack.privileged.rpc("account_export_snapshot", { u: member.id });
  expect(ownerExport.data.data.jobRadarSearches).toHaveLength(8);
  expect(ownerExport.data.data.jobRadarSearches[1].preferences.recentValidation).toBe(true);
  const otherExport = await stack.privileged.rpc("account_export_snapshot", { u: other.id });
  expect(otherExport.data.data.jobRadarSearches).toEqual([]);

  const clearedActive = await write({ operation: "clear", expectedRevision: 9 });
  expect(radarStateSchema.parse((await clearedActive.json()).data).savedSearches).toHaveLength(8);
  const deleted = await write({ operation: "delete-search", expectedRevision: 10, searchId: id });
  expect(radarStateSchema.parse((await deleted.json()).data).savedSearches).toHaveLength(7);
  const after = await stack.privileged.rpc("account_export_snapshot", { u: member.id });
  expect(after.data.data.jobRadarSearches).not.toContainEqual(expect.objectContaining({ id }));
});

it("opens named search snapshots on mobile without replacing the active radar preferences", async () => {
  const member = await stack.member();
  const active = { ...emptyRadarPreferences, query: "previous active search" };
  expect(
    (
      await stack.request("outcomes/radar", member, "PATCH", {
        operation: "save",
        expectedRevision: 0,
        preferences: active,
      })
    ).status,
  ).toBe(200);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies(
      member.cookie.split("; ").map((cookie) => {
        const separator = cookie.indexOf("=");
        return {
          name: cookie.slice(0, separator),
          value: cookie.slice(separator + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    await page.goto(`${stack.origin}/radar/`);
    const name = page.getByLabel("Search name", { exact: true });
    const query = page.getByLabel("Search jobs", { exact: true });
    const select = page.getByLabel("Choose a radar search", { exact: true });
    await name.fill("Taipei research");
    await query.fill("applied ml");
    await page.getByRole("button", { name: "Save as new search", exact: true }).click();
    await webExpect(page.getByText("Radar search saved.", { exact: true })).toBeVisible();
    await webExpect(select.locator("option:checked")).toContainText("Taipei research");
    const saved = radarStateSchema.parse(
      (await (await stack.request("outcomes/radar", member)).json()).data,
    );
    const id = saved.savedSearches![0].id;
    expect(saved.preferences).toEqual(active);
    await page.reload();
    await select.selectOption(id);
    const markReviewed = page.getByRole("button", { name: "Mark radar reviewed", exact: true });
    await webExpect(markReviewed).toBeEnabled();
    await query.fill("my other unsaved query");
    const open = page.getByRole("button", { name: "Open saved search", exact: true });
    const cancel = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([cancel, open.click()]);
    await webExpect(query).toHaveValue("my other unsaved query");
    const confirm = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([confirm, open.click()]);
    await webExpect(query).toHaveValue("applied ml");
    expect(
      await page.evaluate(() =>
        window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
      ),
    ).toBe(true);
    const afterOpen = radarStateSchema.parse(
      (await (await stack.request("outcomes/radar", member)).json()).data,
    );
    expect(afterOpen.revision).toBe(saved.revision);
    expect(afterOpen.preferences).toEqual(active);
    await webExpect(markReviewed).toBeDisabled();
    const remove = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([
      remove,
      page.getByRole("button", { name: "Delete saved search", exact: true }).click(),
    ]);
    await webExpect(select.locator(`option[value="${id}"]`)).toHaveCount(0);
    await webExpect(query).toHaveValue("applied ml");
    expect(
      await page.evaluate(() =>
        window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
      ),
    ).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await context.close();
    await browser.close();
  }
});

it.each([
  {
    path: "rag-project",
    link: "Use this skill in job radar",
    parameter: "requiredSkill=rag",
    returnValue: "rag",
    summary: "Required skill · RAG & retrieval",
    query: "",
    skill: "rag",
  },
  {
    path: "recommendation-review",
    link: "Use this topic in job radar",
    parameter: "topic=recommendation-systems",
    returnValue: "recommendation-systems",
    summary: "recommendation systems",
    query: "recommendation systems",
    skill: "",
  },
  {
    path: "ml-monitoring",
    link: "Use this topic in job radar",
    parameter: "topic=model-monitoring",
    returnValue: "model-monitoring",
    summary: "model monitoring",
    query: "model monitoring",
    skill: "",
  },
  {
    path: "llm-regression",
    link: "Use this topic in job radar",
    parameter: "topic=llm-evaluation",
    returnValue: "llm-evaluation",
    summary: "llm evaluation",
    query: "llm evaluation",
    skill: "",
  },
])("keeps the $path search through guest sign-in and saves only on request", async (entry) => {
  const learner = await stack.member();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "PATCH" && request.url().includes("/outcomes/radar")) {
        writes.push(request.url());
      }
    });
    await page.goto(`${stack.origin}/courses/${entry.path}/`);
    const matches = page.locator("details.learning-role-matches");
    await matches.locator(":scope > summary").click();
    await matches.getByRole("link", { name: entry.link }).click();
    const destination = `${stack.origin}/radar/?from=learning&${entry.parameter}`;
    await webExpect(page).toHaveURL(destination);
    await webExpect(page.getByRole("region", { name: "Filters from your practice" })).toBeVisible();
    const signIn = page.getByRole("link", { name: "Sign in to keep this radar search" });
    await webExpect(signIn).toHaveAttribute("href", `/account/?returnLearningRadar=${entry.returnValue}`);
    await signIn.click();
    await webExpect(
      page.getByText("After signing in, you can preview these practice filters in your job radar."),
    ).toBeVisible();
    await page.getByLabel("Email address").fill(learner.email);
    await page.getByRole("button", { name: "Send sign-in code" }).click();
    await page.getByLabel("Sign-in code").fill(await stack.mailCode(learner));
    await page.getByRole("button", { name: "Verify and sign in" }).click();

    await webExpect(page).toHaveURL(destination);
    const offer = page.getByRole("region", { name: "Filters from your practice" });
    await webExpect(offer).toContainText(entry.summary);
    await offer.getByRole("button", { name: "Use these filters" }).click();
    await webExpect(page.getByLabel("Skill to match")).toHaveValue(entry.skill);
    await webExpect(page.getByLabel("Search jobs", { exact: true })).toHaveValue(entry.query);
    await webExpect(
      page.getByRole("checkbox", { name: "Source verified in the past 7 days" }),
    ).toBeChecked();
    expect(writes).toEqual([]);
    expect(
      (await (await stack.request("outcomes/radar", learner)).json()).data.preferences,
    ).toBeNull();
    await page.getByRole("button", { name: "Save radar preferences" }).click();
    await webExpect(page.getByText("Radar preferences saved privately.")).toBeVisible();
    expect(writes).toHaveLength(1);
    expect(
      (await (await stack.request("outcomes/radar", learner)).json()).data.preferences,
    ).toMatchObject({
      query: entry.query,
      ...(entry.skill ? { requiredSkill: entry.skill } : {}),
      recentValidation: true,
    });
  } finally {
    await browser.close();
  }
});
