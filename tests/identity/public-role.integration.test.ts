import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { publicationFields, type JobDraft } from "../../src/modules/jobs/model";
import { roleShareCardContent } from "../../src/modules/jobs/share-card";
import AxeBuilder from "@axe-core/playwright";
let stack: LocalFixtures,
  admin: LocalMember,
  role: string,
  demo: string,
  draft: string,
  expired: string;
const prefix = `rf-public-${crypto.randomUUID()}`,
  ids: string[] = [];
async function create(
  isDemo = false,
  publish = true,
  extraRequirement?: string,
  details: {
    employerUrl?: string;
    publisher?: string;
    title?: string;
    location?: string;
    requirements?: JobDraft["requirements"];
    experienceYears?: number;
  } = {},
) {
  const source = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-${crypto.randomUUID()}`,
    publisher: details.publisher ?? "Authored publisher",
    authorizationBasis:
      "Authored isolated fixture exercising public-source behavior, not a real opening.",
    rightsSummary: "Authored local fixture only",
    allowedHosts: [
      details.employerUrl ? new URL(details.employerUrl).hostname : "jobs.test.invalid",
    ],
    permittedFields: publicationFields,
    isDemo,
  });
  expect(source.status).toBe(201);
  const sourceId = (await source.json()).data.id;
  const response = await stack.request("admin/catalog/jobs", admin, "POST", {
    job: {
      canonicalKey: `${prefix}-${crypto.randomUUID()}`,
      company: prefix,
      title: details.title ?? "Authored AI engineer <review>",
      track: "Engineering & data",
      specialization: "ai-llm-applications",
      location: details.location ?? "Singapore",
      workplace: "Remote",
      level: "Mid",
      salary: null,
      summary: "An authored local fixture for independent public job pages.",
      responsibilities: ["Build a documented evaluation"],
      requirements: details.requirements ?? [
        {
          text: "Authored Python requirement with failure analysis",
          priority: "mandatory",
          skills: ["python"],
        },
        ...(extraRequirement
          ? [{ text: extraRequirement, priority: "preferred", skills: [] }]
          : []),
      ],
      conditions: {
        workAuthorization: null,
        education: null,
        experienceYears: details.experienceYears ?? null,
      },
      expiresAt: null,
    },
    source: {
      sourceId,
      externalId: crypto.randomUUID(),
      url: details.employerUrl ?? "https://jobs.test.invalid/authored",
    },
  });
  expect(response.status).toBe(201);
  const record = (await response.json()).data;
  ids.push(record.id);
  if (publish)
    for (const status of ["review", "published"]) {
      const r = await stack.request(`admin/catalog/jobs/${record.id}/status`, admin, "POST", {
        status,
        expectedRevision: record.revision,
      });
      expect(r.status).toBe(200);
      record.revision = (await r.json()).data.revision;
    }
  return record.id as string;
}
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
  role = await create();
  demo = await create(true);
  draft = await create(false, false);
  expired = await create();
  await stack.sql.query("update public.jobs set expires_at=now()-interval '1 day' where id=$1", [
    expired,
  ]);
});
afterAll(async () => {
  if (!stack) return;
  try {
    await stack.sql.query("delete from public.bookmarks where job_id=any($1::uuid[])", [ids]);
    await stack.sql.query(
      "delete from public.job_skill_links where requirement_id in(select r.id from public.job_requirements r join public.job_versions v on v.id=r.job_version_id where v.job_id=any($1::uuid[]))",
      [ids],
    );
    await stack.sql.query(
      "delete from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[]))",
      [ids],
    );
    await stack.sql.query("delete from public.job_versions where job_id=any($1::uuid[])", [ids]);
    await stack.sql.query("delete from public.job_sources where job_id=any($1::uuid[])", [ids]);
    await stack.sql.query("delete from public.jobs where id=any($1::uuid[])", [ids]);
    await stack.sql.query("delete from public.catalog_audit where actor_id=$1", [admin.id]);
    await stack.sql.query("delete from public.sources where name like $1", [prefix + "%"]);
    await stack.sql.query("delete from public.companies where name=$1", [prefix]);
  } finally {
    await stack.close();
  }
});
it("serves complete anonymous HTML and canonical share metadata without rendering source markup", async () => {
  const response = await fetch(`${stack.origin}/roles/${role}/`, {
      headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" },
    }),
    html = await response.text();
  expect(response.status).toBe(200);
  expect(html).toContain("Authored Python requirement with failure analysis");
  expect(html).toContain("Build a documented evaluation");
  expect(html).toContain("Authored AI engineer &lt;review&gt;");
  expect(html).not.toContain("<review>");
  expect(html).toContain(`https://rolefoundry.vercel.app/roles/${role}/`);
  expect(html).toContain('property="og:title"');
  const head = html.split("</head>")[0];
  expect(head).toContain(
    `property="og:image" content="https://rolefoundry.vercel.app/roles/${role}/share-card/"`,
  );
  expect(head).toContain('name="twitter:card" content="summary_large_image"');
  expect(head).toContain('property="og:image:width" content="1200"');
  expect(head).toContain('property="og:image:height" content="630"');

  expect(html).toContain('rel="canonical"');
});
it("renders a social image from the current public role without relying on remote fonts", async () => {
  const extraRoles: string[] = [];
  try {
    const title = "機器學習工程師";
    const international = await create(false, true, undefined, { title, location: "台北" });
    extraRoles.push(international);
    const internationalResponse = await stack.request(`jobs/${international}`);
    const { data: translatedRole } = await internationalResponse.json();
    expect(roleShareCardContent(translatedRole)).toMatchObject({
      title: "AI / LLM application engineering",
      facts: "Remote",
    });
    const internationalPage = await fetch(`${stack.origin}/roles/${international}/`, {
      headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" },
    });
    expect(await internationalPage.text()).toContain(
      `property="og:image:alt" content="${title} at`,
    );

    const longTitle =
      "Senior Engineer for production language-model evaluation, reliability, data quality and model monitoring";
    const long = await create(false, true, undefined, { title: longTitle });
    extraRoles.push(long);
    for (const id of [role, international, long]) {
      const image = await fetch(`${stack.origin}/roles/${id}/share-card/`);
      expect(image.status).toBe(200);
      expect(image.headers.get("content-type")).toBe("image/png");
      expect(image.headers.get("cache-control")).toBe("no-store");
      const png = Buffer.from(await image.arrayBuffer());
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBe(630);
      expect(png.length).toBeGreaterThan(10000);
    }
  } finally {
    await stack.sql.query(
      "update public.jobs set expires_at=now()-interval '1 day' where id=any($1::uuid[])",
      [extraRoles],
    );
  }

  for (const id of [demo, draft, expired, crypto.randomUUID(), "invalid"]) {
    const image = await fetch(`${stack.origin}/roles/${id}/share-card/`);
    expect(image.status).toBe(404);
    expect(image.headers.get("cache-control")).toBe("no-store");
    expect(await image.text()).toBe("");
  }
});
it("returns unavailable for private, missing and expired jobs, and keeps demos out of search metadata and sitemaps", async () => {
  for (const id of [draft, expired, crypto.randomUUID(), "invalid"]) {
    const response = await fetch(`${stack.origin}/roles/${id}/`, {
      headers: { "User-Agent": "Googlebot" },
    });
    expect(response.status).toBe(404);
    // Non-streaming bot errors can use Next's RSC fallback shell. The browser recovery UI
    // is verified independently below; bots must receive 404/noindex and no private job text.
    const unavailableHtml = await response.text();
    expect(unavailableHtml).toContain('name="robots" content="noindex');
    expect(unavailableHtml).not.toContain("Authored AI engineer");
  }
  const demoResponse = await fetch(`${stack.origin}/roles/${demo}/`),
    demoHtml = await demoResponse.text();
  expect(demoResponse.status).toBe(200);
  expect(demoHtml).toContain("noindex");
  expect(demoHtml).not.toContain('property="og:image"');
  const response = await fetch(`${stack.origin}/sitemap.xml`),
    xml = await response.text();
  expect(response.status).toBe(200);
  expect(xml).toContain(`/roles/${role}/`);
  for (const suffix of ["", "zh-tw/", "ja/"])
    expect(xml).toContain(`/interviews/sample/${suffix}</loc>`);
  for (const id of [draft, expired, demo]) expect(xml).not.toContain(`/roles/${id}/`);
  const robots = await fetch(`${stack.origin}/robots.txt`);
  expect(await robots.text()).toContain("Sitemap: https://rolefoundry.vercel.app/sitemap.xml");
});
it("supports mobile source review, safe clipboard fallback and all interface languages without signing in", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw Error("Blocked fixture clipboard");
          },
        },
      });
    });
    await page.goto(`${stack.origin}/roles/${role}/`);
    await webExpect(
      page.getByRole("heading", { name: "Authored AI engineer <review>", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Copy public role link", exact: true }).click();
    await webExpect(page.getByLabel("Public role link", { exact: true })).toHaveValue(
      `https://rolefoundry.vercel.app/roles/${role}/`,
    );
    await webExpect(
      page.getByRole("link", { name: "Visit original source ↗", exact: true }),
    ).toHaveAttribute("rel", "noopener noreferrer");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: /繁體中文/ }).click();
    await webExpect(page.getByRole("heading", { name: "來源與時效", exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: /日本語/ }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: ".local/public-role-mobile.png", fullPage: true });
  } finally {
    await context.close();
    await browser.close();
  }
});
it("takes a public role into an explicit guest preparation draft without writes", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage(),
    writes: string[] = [];
  try {
    page.on("request", (r) => {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(`${stack.origin}/roles/${role}/`);
    await webExpect(
      page.getByRole("link", { name: "Prepare a tracking record", exact: true }),
    ).toHaveAttribute("href", `/applications/?job=${role}`);
    await page.getByRole("link", { name: "Prepare for this role", exact: true }).click();
    await webExpect(page).toHaveURL(`${stack.origin}/prepare/?job=${role}`);
    await webExpect(page.getByRole("button", { name: "Use this role", exact: true })).toBeVisible();
    await page.getByLabel("Role title", { exact: true }).fill("Existing unsaved draft");
    await page
      .getByLabel("Job description", { exact: true })
      .fill("Keep this personal draft until I choose to replace it.");
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Existing unsaved draft",
    );
    await page.getByRole("button", { name: "Use this role", exact: true }).click();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Authored AI engineer <review>",
    );
    const description = await page.getByLabel("Job description", { exact: true }).inputValue();
    expect(description).toContain("Mandatory: Authored Python requirement with failure analysis");
    expect(description).toContain("Original source: https://jobs.test.invalid/authored");
    expect(description).toContain(`RoleFoundry reference: /roles/${role}/ (version 1)`);
    expect(description).toContain("Work authorization: Not supplied by the source");
    const openTracker = page.getByRole("link", { name: /^Open in application tracker/ });
    await webExpect(openTracker).toHaveAttribute("href", `/applications/?job=${role}`);
    await webExpect(openTracker).toHaveAttribute("rel", "noopener noreferrer");
    const opening = page.waitForEvent("popup");
    await openTracker.click();
    const tracker = await opening;
    await webExpect(tracker).toHaveURL(`${stack.origin}/applications/?job=${role}`);
    await webExpect(
      tracker.getByRole("link", { name: "Account and sign in", exact: true }),
    ).toHaveAttribute("href", `/account/?returnTrackingRole=${role}`);
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(description);
    await tracker.close();
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "Requirements and evidence", exact: true }),
    ).toBeVisible();
    await webExpect(
      page.getByRole("button", { name: "Save preparation", exact: true }),
    ).toBeDisabled();
    for (const language of ["中文 繁體中文", "日本語 日本語"]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.getByLabel("Company", { exact: true }).fill("A different employer");
    await webExpect(openTracker).toHaveCount(0);
    expect(writes).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("stages delayed public-role responses without replacing typed text and recovers invalid or unavailable links", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext(),
    page = await context.newPage();
  let release = () => {};
  let arrived = () => {};
  const held = new Promise<void>((resolve) => {
      release = resolve;
    }),
    requested = new Promise<void>((resolve) => {
      arrived = resolve;
    });
  try {
    await page.route(new RegExp(`/api/v1/jobs/${role}/?$`), async (route) => {
      const response = await route.fetch();
      arrived();
      await held;
      await route.fulfill({ response });
    });
    await page.goto(`${stack.origin}/prepare/?job=${role}`);
    await requested;
    await page.getByLabel("Role title", { exact: true }).fill("Typed during a delayed lookup");
    release();
    await webExpect(page.getByRole("button", { name: "Use this role", exact: true })).toBeVisible();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Typed during a delayed lookup",
    );
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Typed during a delayed lookup",
    );
    for (const search of [
      `?job=invalid`,
      `?job=${role}&job=${role}`,
      `?job=${role}&record=${crypto.randomUUID()}`,
      `?job=${expired}`,
    ]) {
      await page.evaluate((search) => history.pushState(null, "", "/prepare/" + search), search);
      await webExpect(
        page.getByRole("alert").filter({ hasText: "This public role could not be loaded." }),
      ).toBeVisible();
      await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
        "Typed during a delayed lookup",
      );
    }
  } finally {
    release();
    await context.close();
    await browser.close();
  }
});
it("does not auto-open a private packet when a public-role link conflicts with a saved-record link", async () => {
  const created = await stack.request(
    "outcomes/packets",
    admin,
    "POST",
    {
      title: "Private saved packet",
      company: "Authored fixture",
      description: "Keep this saved private packet separate from a public-role import.",
      resumeVersionId: null,
      locale: "en",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(created.status).toBe(201);
  const packet = (await created.json()).data;
  const browser = await chromium.launch(),
    context = await browser.newContext(),
    page = await context.newPage();
  try {
    await context.addCookies(
      admin.cookie.split("; ").map((part) => {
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
    await page.goto(`${stack.origin}/prepare/?job=${role}&record=${packet.id}`);
    await webExpect(
      page.getByRole("alert").filter({ hasText: "This public role could not be loaded." }),
    ).toBeVisible();
    await webExpect(page.getByRole("button", { name: /^Private saved packet/ })).toBeVisible();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue("");
    await page.evaluate(
      (search) => history.pushState(null, "", "/prepare/" + search),
      `?job=${role}`,
    );
    await webExpect(page.getByRole("button", { name: "Use this role", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Use this role", exact: true }).click();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Authored AI engineer <review>",
    );
    const refresh = page.waitForResponse(
      (r) => r.url().includes("/outcomes/packets/") && r.request().method() === "GET" && r.ok(),
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await refresh;
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Authored AI engineer <review>",
    );
    await webExpect(
      page.getByRole("button", { name: "Delete preparation", exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("renders the unavailable-role recovery view in the actual browser", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const id of [draft, expired, crypto.randomUUID(), "invalid"]) {
      await page.goto(`${stack.origin}/roles/${id}/`);
      await webExpect(
        page.getByRole("heading", { name: "This public role is unavailable.", exact: true }),
      ).toBeVisible();
      await webExpect(page.getByRole("link", { name: "Browse roles", exact: true })).toBeVisible();
    }
  } finally {
    await browser.close();
  }
});
it("saves a public role only after genuine sign-in", async () => {
  const member = await stack.member();
  const browser = await chromium.launch(),
    context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${stack.origin}/roles/${role}/`);
    await page.getByRole("button", { name: "Save role", exact: true }).click();
    await webExpect(
      page.getByRole("link", { name: "Sign in to save roles", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Sign in to save roles", exact: true }).click();
    await webExpect(page).toHaveURL(`${stack.origin}/account/?returnRole=${role}`);
    await webExpect(
      page.getByText("After signing in, you can return to the opening you selected.", {
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(
      page.getByRole("link", { name: "Return to this role", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("textbox", { name: "Email address", exact: true }).fill(member.email);
    await page.getByRole("button", { name: "Send sign-in code", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Sign-in code", exact: true })
      .fill(await stack.mailCode(member));
    await page.getByRole("button", { name: "Verify and sign in", exact: true }).click();
    const back = page.getByRole("link", { name: "Return to this role", exact: true });
    await webExpect(back).toHaveAttribute("href", `/roles/${role}/`);
    const before = await stack.request("bookmarks?limit=50", member);
    expect(before.status).toBe(200);
    expect((await before.json()).data).toEqual([]);
    await back.click();
    await webExpect(page).toHaveURL(`${stack.origin}/roles/${role}/`);
    await page.getByRole("button", { name: "Save role", exact: true }).click();
    await webExpect(page.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
    const response = await stack.request("bookmarks?limit=50", member);
    expect(response.status).toBe(200);
    expect((await response.json()).data.some((b: { jobId: string }) => b.jobId === role)).toBe(
      true,
    );
  } finally {
    await context.close();
    await browser.close();
  }
});
it("gives a new visitor public value before sign-in, without private workspace requests", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      reducedMotion: "reduce",
    });
  try {
    await stack.sql.query(
      "update public.job_sources set last_validated_at=now()-interval '1 minute' where job_id=$1",
      [role],
    );
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const privateRequests: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/v1/") && !path.startsWith("/api/v1/jobs"))
        privateRequests.push(path);
    });
    const response = await page.goto(stack.origin + "/");
    expect(response?.status()).toBe(200);
    const highlights = page.locator(".search-highlights");
    const remote = highlights.locator('a[href*="workplace=Remote"]');
    await webExpect(remote.locator("strong")).toHaveText(/^[1-9][0-9]*[+]?$/);
    await webExpect(remote).toHaveAttribute(
      "href",
      "/jobs/?workplace=Remote&sort=newest&freshness=recent-validation",
    );
    await webExpect(highlights.locator("time")).toContainText("UTC");
    await webExpect(
      page.getByRole("heading", { name: "Find AI roles worth your time.", exact: true }),
    ).toBeVisible();
    await webExpect(page.locator("article.landing-role").filter({ hasText: prefix })).toHaveCount(
      1,
    );
    await webExpect(page.getByRole("link", { name: "Browse by company", exact: true })).toHaveAttribute(
      "href",
      "/jobs/companies/",
    );
    await page.getByRole("link", { name: "Browse roles", exact: true }).click();
    await webExpect(page.locator("article.landing-role").first()).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
    const html = await response!.text();
    expect(html).not.toContain("Authored Python requirement with failure analysis");
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      for (const theme of ["Light", "Dark"]) {
        await page.getByRole("button", { name: `${theme} theme`, exact: true }).click();
        await webExpect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      }
    }
    await page.screenshot({ path: ".local/public-home-mobile.png", fullPage: true });
    await page.getByRole("button", { name: /繁體中文/ }).click();
    await webExpect(
      page.getByRole("heading", { name: "找到值得投入的 AI 職缺。", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: /日本語/ }).click();
    await webExpect(
      page.getByRole("heading", { name: "時間をかける価値のあるAI求人を。", exact: true }),
    ).toBeVisible();
    await webExpect(remote).toContainText("リモート求人");
    expect(privateRequests).toEqual([]);
    await page.getByRole("button", { name: /English/ }).click();
    await page.getByRole("link", { name: "Paste a job description", exact: true }).click();
    await page.getByLabel("Role title", { exact: true }).fill("Authored visitor target role");
    await page
      .getByLabel("Job description", { exact: true })
      .fill("Evaluate a Python data workflow. Describe failed inputs and verify the results.");
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "Requirements and evidence", exact: true }),
    ).toBeVisible();
    await webExpect(
      page.getByRole("button", { name: "Save preparation", exact: true }),
    ).toBeDisabled();
  } finally {
    await stack.sql.query("update public.job_sources set last_validated_at=null where job_id=$1", [
      role,
    ]);
    await context.close();
    await browser.close();
  }
});
it("shows verified and missing employer postings on each landing version without private reads", async () => {
  const roleResult = await stack.request(`jobs/${role}`);
  const { sources: [source], versionId } = (await roleResult.json()).data;
  const checkedAt = new Date(Date.now() - 60_000).toISOString();
  await stack.sql.query(
    "update public.job_sources set last_validated_at=$2,freshness='current' where id=$1",
    [source.id, checkedAt],
  );
  const validatedAt = (await (await stack.request(`jobs/${role}`)).json()).data.sources[0]
    .lastValidatedAt;
  const configure = (url: string | null) =>
    stack.request(`admin/catalog/employer-checks/${source.id}`, admin, "PATCH", {
      jobId: role,
      url,
    });
  expect((await configure("https://job-boards.greenhouse.io/authored/jobs/1234")).status).toBe(200);
  async function observe(status: string) {
    await stack.sql.query(
      "update public.job_employer_checks set next_check_at=now() where source_link_id=$1",
      [source.id],
    );
    const claim = await stack.privileged.rpc("catalog_employer_claim");
    expect(claim.error).toBeNull();
    expect(claim.data.id).toBe(source.id);
    const settled = await stack.privileged.rpc("catalog_employer_settle", {
      p_id: source.id,
      p_token: claim.data.token,
      p_status: status,
    });
    expect(settled.error).toBeNull();
    expect(settled.data).toBe(true);
  }
  const browser = await chromium.launch();
  let replacement: string | undefined;
  try {
    await observe("listed");
    const pages = [
      [
        "/",
        "Browse verified roles",
        "Source verified in the past 7 days",
        "Posting found at the employer",
      ],
      ["/zh-tw/", "瀏覽已驗證職缺", "來源在過去 7 天內通過驗證", "在雇主端找到這筆職缺"],
      ["/ja/", "確認済み求人を見る", "過去7日以内に確認された掲載元", "雇用主の掲載を確認済み"],
    ] as const;
    for (const [path, cta, verified, listed] of pages) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const api: string[] = [];
      page.on("request", (request) => {
        const requestPath = new URL(request.url()).pathname;
        if (requestPath.startsWith("/api/v1/")) api.push(requestPath);
      });
      const response = await page.goto(stack.origin + path);
      expect(response?.status()).toBe(200);
      const card = page
        .locator("article.landing-role:visible")
        .filter({ has: page.locator(`a[href="/roles/${role}/"]`) });
      await webExpect(card.getByText(verified, { exact: true })).toBeVisible();
      await webExpect(card.getByText(listed, { exact: false })).toBeVisible();
      await webExpect(card.locator(".landing-source-date time")).toHaveAttribute(
        "datetime",
        validatedAt,
      );
      await webExpect(page.getByRole("link", { name: cta, exact: true })).toHaveAttribute(
        "href",
        "/jobs/?sort=newest&freshness=recent-validation",
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect(api).toEqual([]);
      expect(await response!.text()).not.toContain("/authored/jobs/1234");
      await context.close();
    }
    await observe("not-listed");
    replacement = await create(false, true, undefined, {
      title: "Verified Python alternative",
      employerUrl: "https://jobs.test.invalid/replacement",
      requirements: [
        { text: "Optional Python", priority: "preferred", skills: ["python"] },
        { text: "Python data quality", priority: "mandatory", skills: ["python"] },
      ],
    });
    await stack.sql.query(
      "update public.job_sources set last_validated_at=$2,freshness='current' where job_id=$1",
      [replacement, checkedAt],
    );
    const version = (await (await stack.request(`jobs/${replacement}`)).json()).data.versionId;
    const page = await browser.newPage();
    await page.goto(stack.origin + "/");
    const card = page
      .locator("article.landing-role:visible")
      .filter({ has: page.locator(`a[href="/roles/${role}/"]`) });
    await webExpect(
      card.getByText("Posting was not found at the employer", { exact: false }),
    ).toBeVisible();
    await webExpect(
      card.getByText("Source verified in the past 7 days", { exact: true }),
    ).toHaveCount(0);

    await page.goto(`${stack.origin}/roles/${role}/#requirement-${versionId}-0`);
    const requirement = page.locator(".requirement-context");
    await webExpect(requirement.getByRole("link", { name: "Role overview" })).toBeVisible();
    await webExpect(requirement.locator('a[target="_blank"]')).toHaveCount(0);
    const suggestions = page.locator(".opening-alternatives");
    await webExpect(suggestions).toContainText("Both require Python");
    await webExpect(
      suggestions.getByRole("link", { name: "Verified Python alternative", exact: true }),
    ).toHaveAttribute("href", `/roles/${replacement}/#requirement-${version}-1`);
    await webExpect(suggestions.locator(`a[href*="job=${replacement}"]`)).toHaveAttribute(
      "href",
      `/warmup/?job=${replacement}&version=${version}&requirement=1`,
    );
    const verifiedRoles = page.getByRole("link", { name: "Browse verified roles", exact: true });
    await webExpect(verifiedRoles).toHaveAttribute(
      "href",
      "/jobs/?sort=newest&freshness=recent-validation",
    );

    const alternative = await stack.request("admin/catalog/sources", admin, "POST", {
      name: `${prefix}-alternative`,
      publisher: "Authored alternative source",
      authorizationBasis: "Authored local fixture for comparing multiple sources.",
      rightsSummary: "Authored local fixture only",
      allowedHosts: ["jobs.test.invalid"],
      permittedFields: publicationFields,
      isDemo: false,
    });
    expect(alternative.status).toBe(201);
    const alternativeSourceId = (await alternative.json()).data.id;
    const alternativeUrl = "https://jobs.test.invalid/verified-alternative";
    await stack.sql.query(
      `insert into public.job_sources(job_id,source_id,external_id,original_url,last_validated_at)
       values($1,$2,$3,$4,$5)`,
      [role, alternativeSourceId, crypto.randomUUID(), alternativeUrl, checkedAt],
    );
    try {
      await page.goto(`${stack.origin}/roles/${role}/`);
      const original = page.getByRole("link", { name: "View original opening", exact: true });
      await webExpect(original).toHaveAttribute("href", alternativeUrl);
      await webExpect(original).toHaveAttribute("rel", "noopener noreferrer");
      await webExpect(verifiedRoles).toHaveCount(0);
      await webExpect(page.getByText(/Posting was not found at the employer/).first()).toBeVisible();
    } finally {
      await stack.sql.query("delete from public.job_sources where job_id=$1 and source_id=$2", [
        role, alternativeSourceId,
      ]);
    }
  } finally {
    await browser.close();
    if (replacement) {
      await stack.sql.query("update public.jobs set expires_at=now()-interval '1 day' where id=$1", [
        replacement,
      ]);
    }
    expect((await configure(null)).status).toBe(200);
    await stack.sql.query("update public.job_sources set last_validated_at=null where id=$1", [
      source.id,
    ]);
  }
});

it("serves localized landing content and reciprocal metadata before JavaScript runs", async () => {
  const browser = await chromium.launch();
  try {
    for (const [path, heading, lang] of [
      ["/zh-tw/", "找到值得投入的 AI 職缺。", "zh-Hant"],
      ["/ja/", "時間をかける価値のあるAI求人を。", "ja"],
    ]) {
      const context = await browser.newContext({
          javaScriptEnabled: false,
          viewport: { width: 390, height: 844 },
        }),
        page = await context.newPage();
      try {
        const response = await page.goto(stack.origin + path);
        expect(response?.status()).toBe(200);
        await webExpect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
        const exercises = page.getByRole("region", {
          name: path === "/ja/" ? "実践課題に取り組む" : "動手做一項練習",
        });
        await webExpect(exercises).toBeVisible();
        for (const href of [
          "/courses/rag-project/",
          "/courses/agent-evaluation/",
          "/courses/sql-join-check/",
        ])
          await webExpect(exercises.locator(`a[href="${href}"]`)).toBeVisible();
        await webExpect(page.locator(".career-landing")).toHaveAttribute("lang", lang);
        await webExpect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          "https://rolefoundry.vercel.app" + path,
        );
        for (const [code, target] of [
          ["en", "/"],
          ["zh-TW", "/zh-tw/"],
          ["ja", "/ja/"],
        ])
          await webExpect(
            page.locator(`link[rel="alternate"][hreflang="${code}"]`),
          ).toHaveAttribute("href", "https://rolefoundry.vercel.app" + target);
        await webExpect(
          page.getByRole("link", {
            name: path === "/ja/" ? "公開済みの求人を見る" : "查看已發布職缺",
            exact: true,
          }),
        ).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  const sitemap = await fetch(stack.origin + "/sitemap.xml"),
    xml = await sitemap.text();
  expect(xml).toContain("/zh-tw/");
  expect(xml).toContain("/ja/");
  expect(xml).not.toContain("/workspace/");
});

it("keeps public language URLs, preferences and original job text consistent", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage();
  try {
    const privateCalls: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/v1/"))
        privateCalls.push(new URL(r.url()).pathname);
    });
    await page.goto(stack.origin + "/ja/");
    await webExpect(page.locator("html")).toHaveAttribute("lang", "ja");
    await webExpect(page.locator("article.landing-role").filter({ hasText: prefix })).toHaveCount(
      1,
    );
    await webExpect(
      page
        .locator("article.landing-role")
        .filter({ hasText: prefix })
        .getByRole("link", { name: "Authored AI engineer <review>", exact: true }),
    ).toHaveAttribute("lang", "en");
    expect(privateCalls).toEqual([]);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: ".local/localized-home-ja-mobile.png", fullPage: true });
    await page.getByRole("button", { name: /繁體中文/ }).click();
    await webExpect(page).toHaveURL(stack.origin + "/zh-tw/");
    await webExpect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
    const openings = page.locator("#openings");
    await webExpect(openings).toHaveCount(1);
    await webExpect(openings.getByRole("region")).toHaveAttribute("aria-busy", "false");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("link", { name: "English", exact: true }).click();
    await webExpect(page).toHaveURL(stack.origin + "/");
    await webExpect(page.locator("html")).toHaveAttribute("lang", "en");
    await webExpect(
      page.getByRole("heading", { name: "Find AI roles worth your time.", exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
    await browser.close();
  }
});

it("carries the posting requirement through mock interview sign-in and selects it for the owner", async () => {
  const member = await stack.member();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7_000);
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/v1/") && request.method() !== "GET") writes.push(path);
    });
    await page.goto(`${stack.origin}/roles/${role}/`);
    const requirement = page.locator(".public-role-requirement").filter({
      hasText: "Authored Python requirement with failure analysis",
    });
    const mock = requirement.getByRole("link", {
      name: "Mock interview for this requirement",
      exact: true,
    });
    await webExpect(mock).toHaveAttribute(
      "href",
      new RegExp(`^/interviews/\\?job=${role}&version=[0-9a-f-]{36}&requirement=0$`),
    );
    const destination = new URL((await mock.getAttribute("href"))!, stack.origin);
    await mock.click();
    const signIn = page.getByRole("link", { name: "Sign in to practice this requirement", exact: true });
    await signIn.click();
    await webExpect(page).toHaveURL(
      `${stack.origin}/account/?returnInterviewRequirement=1&${destination.searchParams}`,
    );
    await webExpect(
      page.getByText("After signing in, you can practice the requirement you selected.", { exact: true }),
    ).toBeVisible();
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
    await page.reload();
    await page.getByRole("link", { name: "Continue to this mock interview", exact: true }).click();
    await webExpect(page).toHaveURL(destination.href);
    const offer = page.locator(".interview-role-offer");
    const checkbox = offer.getByRole("checkbox", {
      name: /Authored Python requirement with failure analysis/,
    });
    await webExpect(checkbox).toBeChecked();
    await webExpect(offer.getByRole("checkbox", { checked: true })).toHaveCount(1);
    const jobContext = page.getByLabel("Target role or job description (optional)", { exact: true });
    await webExpect(jobContext).toHaveValue("");
    await offer.getByRole("button", { name: "Use selected requirements", exact: true }).click();
    await webExpect(jobContext).toHaveValue(/Authored Python requirement with failure analysis/);
    expect(writes).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});

it("anchors guest rehearsal to an explicitly chosen public requirement and exports source context without writes", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage(),
    writes: string[] = [],
    privateCalls: string[] = [];
  try {
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (["POST", "PATCH", "PUT", "DELETE"].includes(request.method())) writes.push(path);
      if (path.startsWith("/api/v1/") && !path.startsWith("/api/v1/jobs/")) privateCalls.push(path);
    });
    await page.goto(`${stack.origin}/roles/${role}/`);
    await webExpect(
      page.getByRole("link", { name: "Practice for this role", exact: true }),
    ).toHaveAttribute("href", `/warmup/?job=${role}`);
    const requirementLink = page
      .locator(".public-role-requirement")
      .filter({
        hasText: "Authored Python requirement with failure analysis",
      })
      .getByRole("link", { name: "Practice this requirement", exact: true });
    await webExpect(requirementLink).toHaveAttribute(
      "href",
      new RegExp(`^/warmup/\\?job=${role}&version=[0-9a-f-]{36}&requirement=0$`),
    );
    await requirementLink.click();
    await webExpect(page.locator(".warmup-role-offer")).toContainText(
      "Authored Python requirement with failure analysis",
    );
    await webExpect(
      page.getByRole("button", { name: "Use this role for practice", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("Your own actions and reasoning", { exact: true })
      .fill("My own evaluation example stays local.");
    await webExpect(page.locator(".warmup-role-context")).toHaveCount(0);
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.getByLabel("Your own actions and reasoning", { exact: true })).toHaveValue(
      "My own evaluation example stays local.",
    );
    await webExpect(
      page.getByLabel("Focus on one published requirement", { exact: true }),
    ).toHaveValue("0");
    await webExpect(page.locator(".warmup-role-requirement")).toHaveText(
      "Authored Python requirement with failure analysis",
    );
    const courseLink = page.locator('.warmup-resources a[href="/courses/?skill=python"]');
    await webExpect(courseLink).toHaveAttribute("target", "_blank");
    await webExpect(courseLink).toHaveAttribute("rel", "noopener noreferrer");
    const courseResponse = await stack.request("courses?skill=python");
    expect(courseResponse.status).toBe(200);
    const courseData = (await courseResponse.json()).data;
    expect(Array.isArray(courseData)).toBe(true);
    expect(
      courseData.every((course: { skills: string[] }) => course.skills.includes("python")),
    ).toBe(true);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const downloaded = await download,
      text = await readFile((await downloaded.path())!, "utf8");
    expect(text).toContain("Authored AI engineer <review>");
    expect(text).toContain(prefix);
    expect(text).toContain("https://jobs.test.invalid/authored");
    expect(text).toContain("Mandatory: Authored Python requirement with failure analysis");
    expect(text).toContain("Education: Not specified");
    expect(text).toContain("Minimum experience (years): Not specified");
    expect(text).toContain("Work authorization: Not specified");
    expect(text).toContain("RoleFoundry version: 1");
    expect(text).toContain("My own evaluation example stays local.");
    expect(text).toContain("not an eligibility assessment");
    expect(text).toContain(`${stack.origin}/courses/?skill=python`);
    expect(text).toContain("an observable result and a limitation");
    for (const [language, locale] of [
      ["EN English", "en"],
      ["中文 繁體中文", "zh-TW"],
      ["日本語 日本語", "ja"],
    ]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await webExpect(page.locator("html")).toHaveAttribute("lang", locale);
      await webExpect(page.locator("#warmup-action")).toHaveValue(
        "My own evaluation example stays local.",
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
    await page
      .locator(".warmup-role-context")
      .screenshot({ path: ".local/role-linked-warmup-mobile.png" });
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.evaluate(() => history.pushState(null, "", "?job=invalid"));
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(page.locator(".warmup-role-requirement")).toHaveText(
      "Authored Python requirement with failure analysis",
    );
    await page.getByRole("button", { name: "Remove role context", exact: true }).click();
    await webExpect(page.locator(".warmup-role-context")).toHaveCount(0);
    await webExpect(page.locator("#warmup-action")).toHaveValue(
      "My own evaluation example stays local.",
    );
    expect(writes).toEqual([]);
    expect(privateCalls).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});

it("ignores delayed role suggestions after query changes and keeps rehearsal on invalid, duplicate and demo links", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({ reducedMotion: "reduce" }),
    page = await context.newPage();
  let loads = 0,
    release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await page.route(`**/api/v1/jobs/${role}/`, async (route) => {
      loads++;
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    await page.goto(stack.origin + "/warmup/");
    await page.locator("#warmup-action").fill("Keep this answer through query changes.");
    await page.evaluate((id) => history.pushState(null, "", `?job=${id}`), role);
    await webExpect.poll(() => loads).toBe(1);
    await page.evaluate(() => history.pushState(null, "", "?job=invalid"));
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    const response = page.waitForResponse((r) =>
      new URL(r.url()).pathname.includes(`/jobs/${role}`),
    );
    release();
    await (await response).finished();
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    await webExpect(
      page.getByRole("button", { name: "Use this role for practice", exact: true }),
    ).toHaveCount(0);
    await page.evaluate(() => history.pushState(null, "", "/warmup/"));
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toHaveCount(0);
    await page.evaluate((id) => history.pushState(null, "", `?job=${id}&job=${id}`), role);
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    expect(loads).toBe(1);
    const demoResponse = page.waitForResponse((r) =>
      new URL(r.url()).pathname.includes(`/jobs/${demo}`),
    );
    await page.evaluate((id) => history.pushState(null, "", `?job=${id}`), demo);
    await (await demoResponse).finished();
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.evaluate(() => history.pushState(null, "", "/warmup/"));
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toHaveCount(0);
    const expiredResponse = page.waitForResponse(
      (r) => new URL(r.url()).pathname.includes(`/jobs/${expired}`) && r.status() === 404,
    );
    await page.evaluate((id) => history.pushState(null, "", `?job=${id}`), expired);
    await (await expiredResponse).finished();
    await webExpect(
      page.getByText(
        "The linked public role is unavailable. Your answers and current practice context are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(page.locator("#warmup-action")).toHaveValue(
      "Keep this answer through query changes.",
    );
    await webExpect(page.locator(".warmup-role-context")).toHaveCount(0);
  } finally {
    release?.();
    await context.close();
    await browser.close();
  }
});

it("opens preparation and rehearsal for the tracked role without writing or losing a draft", async () => {
  const member = await stack.member();
  const response = await stack.request(
    "applications",
    member,
    "POST",
    { jobId: role },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(response.status).toBe(201);
  const { data: record } = await response.json();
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
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/v1/") && request.method() !== "GET") writes.push(path);
    });

    const tracker = `${stack.origin}/applications/?application=${record.id}`;
    await page.goto(tracker);
    const note = page.getByLabel("Application note", { exact: true });
    const prepare = page.getByRole("link", { name: "Prepare for this role", exact: true });
    const practice = page.getByRole("link", { name: "Practice for this role", exact: true });
    const preparation = `/prepare/?job=${role}&fromApplication=${record.id}`;
    const warmup = `/warmup/?job=${role}&fromApplication=${record.id}`;
    await webExpect(prepare).toHaveAttribute("href", preparation);
    await webExpect(practice).toHaveAttribute("href", warmup);
    await note.fill("A private draft to keep");
    const dialog = page.waitForEvent("dialog").then(async (prompt) => {
      expect(prompt.message()).toContain("Your application changes have not been saved");
      await prompt.dismiss();
    });
    await Promise.all([dialog, prepare.click()]);
    await webExpect(page).toHaveURL(tracker);
    await webExpect(note).toHaveValue("A private draft to keep");
    const discard = page.waitForEvent("dialog").then((prompt) => prompt.accept());
    await Promise.all([discard, prepare.click()]);
    await webExpect(page).toHaveURL(`${stack.origin}${preparation}`);
    await webExpect(page.getByRole("button", { name: "Use this role", exact: true })).toBeVisible();
    await webExpect(
      page.getByRole("heading", { name: "Authored AI engineer <review>" }),
    ).toBeVisible();
    const back = page.getByRole("link", { name: "Back to tracked application", exact: true });
    await webExpect(back).toHaveAttribute("href", `/applications/?application=${record.id}`);
    await page.getByRole("button", { name: "Use this role", exact: true }).click();
    const keep = page.waitForEvent("dialog").then(async (prompt) => {
      expect(prompt.message()).toContain("You have unsaved application preparation");
      await prompt.dismiss();
    });
    await Promise.all([keep, back.click()]);
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Authored AI engineer <review>",
    );
    const resumeTracking = page.waitForEvent("dialog").then((prompt) => prompt.accept());
    await Promise.all([resumeTracking, back.click()]);
    await webExpect(page).toHaveURL(tracker);
    await webExpect(note).toHaveValue("");
    await practice.click();
    await webExpect(page).toHaveURL(stack.origin + warmup);
    await webExpect(page.locator(".warmup-role-offer")).toContainText(
      "Authored AI engineer <review>",
    );
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    const returnFromPractice = page.getByRole("link", {
      name: "Back to tracked application",
      exact: true,
    });
    const studyPath = `/applications/?application=${record.id}#application-study`;
    await webExpect(returnFromPractice).toHaveAttribute("href", studyPath);
    const answer = page.locator("#warmup-context");
    await answer.fill("Keep this warm-up draft open.");
    const keepWarmup = page.waitForEvent("dialog").then((prompt) => prompt.dismiss());
    await Promise.all([keepWarmup, returnFromPractice.click()]);
    await webExpect(page).toHaveURL(stack.origin + warmup);
    await webExpect(answer).toHaveValue("Keep this warm-up draft open.");
    const exitWarmup = page.waitForEvent("dialog").then((prompt) => prompt.accept());
    await Promise.all([exitWarmup, returnFromPractice.click()]);
    await webExpect(page).toHaveURL(stack.origin + studyPath);
    await webExpect(page.locator("#application-study")).toBeFocused();
    expect(writes).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
    await stack.request(`applications/${record.id}`, member, "DELETE", {
      expectedRevision: record.revision,
    });
  }
});

it("copies only selected requirements into mock interview setup and starts only on request", async () => {
  const extraRequirement = "Optional authored monitoring requirement for the fixture";
  const job = await create(false, true, extraRequirement);
  const member = await stack.member();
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
    const writes: string[] = [];
    const jobReads: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/v1/") && request.method() !== "GET") writes.push(path);
      if (path.startsWith("/api/v1/jobs/")) jobReads.push(path);
    });
    await page.goto(`${stack.origin}/roles/${job}/`);
    await page.getByRole("link",{name:"Application tools",exact:true}).click();
    const tools=page.getByRole("region",{name:"Application tools",exact:true});
    await webExpect(tools).toBeFocused();
    await webExpect(tools.getByRole("link",{name:"Review resume for this role"})).toHaveAttribute("href",`/resume/?job=${job}`);
    const interview = page.getByRole("link", { name: "Mock interview for this role", exact: true });
    await webExpect(interview).toHaveAttribute("href", `/interviews/?job=${job}`);
    await interview.click();
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?job=${job}`);
    const contextField = page.getByLabel("Target role or job description (optional)", {
      exact: true,
    });
    const choose = page.getByRole("button", { name: "Use selected requirements", exact: true });
    await webExpect(choose).toBeDisabled();
    await webExpect(contextField).toHaveValue("");
    const level = page.getByRole("combobox", { name: "Experience level", exact: true });
    await level.selectOption("senior");
    await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    const leaveSetup = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toBe("Your interview setup is unsaved. Leave this page?");
      await dialog.dismiss();
    });
    await Promise.all([leaveSetup, page.locator('.sidebar a[href="/jobs/"]').click()]);
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?job=${job}`);
    await webExpect(level).toHaveValue("senior");
    await webExpect(page.locator(".mobile-menu")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    expect(
      await page.evaluate(() =>
        window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
      ),
    ).toBe(false);
    await level.selectOption("mid");
    expect(
      await page.evaluate(() =>
        window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
      ),
    ).toBe(true);
    const requirement = "Authored Python requirement with failure analysis";
    await page.getByRole("checkbox", { name: new RegExp(requirement) }).check();
    await webExpect(
      page.getByRole("checkbox", { name: new RegExp(extraRequirement) }),
    ).not.toBeChecked();
    await contextField.fill("Existing custom practice context");
    const keep = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([keep, choose.click()]);
    await webExpect(contextField).toHaveValue("Existing custom practice context");
    const replace = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([replace, choose.click()]);
    const applied = await contextField.inputValue();
    expect(applied).toContain(requirement);
    expect(applied).not.toContain(extraRequirement);
    expect(writes).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const response = page.waitForResponse(
      (item) =>
        new URL(item.url()).pathname.replace(/\/$/, "") === "/api/v1/interviews" &&
        item.request().method() === "POST" &&
        item.ok(),
    );
    await page.getByRole("button", { name: "Start practice", exact: true }).click();
    expect((await (await response).json()).data.role_context).toBe(applied);
    await webExpect(
      page.getByRole("heading", { name: "Your conversation", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
      ),
    ).toBe(true);
    expect(writes.every((path) => path.replace(/\/$/, "") === "/api/v1/interviews")).toBe(true);

    jobReads.length = 0;
    await page.goto(`${stack.origin}/interviews/?job=${job}&job=${job}`);
    await webExpect(
      page.getByText("This job could not be loaded. You can enter interview context yourself."),
    ).toBeVisible();
    await webExpect(contextField).toHaveValue("");
    expect(jobReads).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});

it("keeps long published role metadata inside mobile landing and catalog cards", async () => {
  const details = {
    publisher: "SourcePublisherIdentifier".repeat(6),
    title: "RoleTitle".repeat(13),
    location: "LocationIdentifier".repeat(7),
  };
  const id = await create(false, true, undefined, details);
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const practiceHref = `/warmup/?job=${id}&version=${job.versionId}&requirement=0`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(path);
    });
    for (const [path, label] of [
      ["/", "Practice for this role"],
      ["/zh-tw/", "為這份職缺練習"],
      ["/ja/", "この求人に向けて練習する"],
    ]) {
      await page.goto(stack.origin + path);
      const card = page.locator("article.landing-role:visible").filter({
        has: page.locator(`a[href="/roles/${id}/"]`),
      });
      await webExpect(card).toBeVisible();
      await webExpect(card.getByRole("link", { name: details.title, exact: true })).toBeVisible();
      await webExpect(card.locator(".landing-source")).toContainText(details.publisher);
      await webExpect(card.locator(".tags")).toContainText(details.location);
      const practice = card.getByRole("link", { name: `${label} · ${details.title}`, exact: true });
      await webExpect(practice).toHaveAttribute("href", practiceHref);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      expect(await card.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        await card.evaluate((element) => element.clientWidth),
      );
      if (path === "/") {
        await practice.click();
        await webExpect(page).toHaveURL(stack.origin + practiceHref);
        const offer = page.locator(".warmup-role-offer");
        await webExpect(offer).toContainText("Authored Python requirement with failure analysis");
        await webExpect(page.getByLabel("Outcome and supporting evidence")).toHaveValue("");
        await offer.getByRole("button", { name: "Use this role for practice" }).click();
        await webExpect(page.getByLabel("Focus on one published requirement")).toHaveValue("0");
      }
    }
    await page.goto(`${stack.origin}/jobs/?${new URLSearchParams({ q: details.title })}`);
    const catalogCard = page.locator("article.catalog-job-card").filter({ hasText: details.title });
    await webExpect(
      catalogCard.getByRole("button", { name: details.title, exact: true }),
    ).toBeVisible();
    await webExpect(catalogCard.locator(".tags")).toContainText(details.location);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    expect(await catalogCard.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
      await catalogCard.evaluate((element) => element.clientWidth),
    );
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("publishes a canonical standalone RAG project with all three steps before JavaScript", async () => {
  const response = await fetch(`${stack.origin}/courses/rag-project/`);
  const html = await response.text();
  expect(response.status).toBe(200);
  const canonical = "https://rolefoundry.vercel.app/courses/rag-project/";
  expect(html).toContain(`rel="canonical" href="${canonical}"`);
  expect(html).toContain(`property="og:url" content="${canonical}"`);
  expect(html).toContain("Build a baseline with citations");
  expect(html).toContain("Measure what reranking changes");
  expect(html).toContain("Turn a failure into a regression check");
  expect(html).not.toContain('name="robots" content="noindex');
  const sitemap = await fetch(`${stack.origin}/sitemap.xml`);
  expect(sitemap.status).toBe(200);
  expect(await sitemap.text()).toContain(`<loc>${canonical}</loc>`);
});

it("publishes the standalone agent worksheet and lists it in the sitemap", async () => {
  const canonical = "https://rolefoundry.vercel.app/courses/agent-evaluation/";
  const response = await fetch(`${stack.origin}/courses/agent-evaluation/`);
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain(`rel="canonical" href="${canonical}"`);
  expect(html).toContain("Practice evaluating AI agents");
  expect(html).toContain("The agent should report opening hours only when a lookup confirms them.");
  const sitemap = await fetch(`${stack.origin}/sitemap.xml`);
  expect(await sitemap.text()).toContain(`<loc>${canonical}</loc>`);
});

it("publishes the AI product pilot scenario and worksheet route", async () => {
  const canonical = "https://rolefoundry.vercel.app/courses/ai-product-pilot/";
  const response = await fetch(`${stack.origin}/courses/ai-product-pilot/`);
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain(`rel="canonical" href="${canonical}"`);
  expect(html).toContain("Fictional pilot.");
  expect(html).toContain("AI suggestions with human confirmation");
  const sitemap = await fetch(`${stack.origin}/sitemap.xml`);
  expect(await sitemap.text()).toContain(`<loc>${canonical}</loc>`);
});

it("lets guests choose exact requirements when a published job is too long to copy in full", async () => {
  const title = "Authored role with a long posting";
  const requirements: JobDraft["requirements"] = Array.from({ length: 20 }, (_, index) => ({
    text: (`Requirement ${index + 1} says: ` + "Review the evidence before publishing. ".repeat(29))
      .slice(0, 999)
      .trim(),
    priority: index === 1 ? "preferred" : "mandatory",
    skills: index === 0 ? ["python"] : [],
  }));
  const id = await create(false, true, undefined, { title, requirements });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/")) {
        writes.push(request.url());
      }
    });
    await page.goto(`${stack.origin}/roles/${id}/`);
    await page.getByRole("link", { name: "Prepare for this role", exact: true }).click();
    const selection = page.getByRole("group", { name: "Choose published requirements" });
    const use = selection.getByRole("button", { name: "Use selected requirements" });
    const description = page.getByLabel("Job description", { exact: true });
    await description.fill("Preserve my current draft until I confirm.");
    await webExpect(use).toBeDisabled();
    await selection.getByRole("checkbox", { name: /^Mandatory · Requirement 1 says/ }).check();
    await selection.getByRole("checkbox", { name: /^Preferred · Requirement 2 says/ }).check();
    await webExpect(use).toBeEnabled();
    await webExpect(description).toHaveValue("Preserve my current draft until I confirm.");
    for (const [language, legend] of [
      ["中文 繁體中文", "選擇職缺公告中的要求"],
      ["日本語 日本語", "公開されている要件を選ぶ"],
    ]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await webExpect(page.getByRole("group", { name: legend })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
    }
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await use.click();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(title);
    const copied = await description.inputValue();
    expect(copied).toContain(`Mandatory: ${requirements[0].text}`);
    expect(copied).toContain(`Preferred: ${requirements[1].text}`);
    expect(copied).not.toContain("Requirement 3 says");
    expect(copied).toContain("Scope: selected published requirements");
    expect(copied).toContain("Original source: https://jobs.test.invalid/authored");
    expect(copied).toContain(`RoleFoundry reference: /roles/${id}/ (version 1)`);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    await webExpect(page.getByRole("heading", { name: "Requirements and evidence" })).toBeVisible();
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("checks only the requested search card and keeps local filters when finding alternatives", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/78231";
  const keyword = `Check card ${crypto.randomUUID()}`;
  const id = await create(false, true, undefined, { employerUrl, title: keyword });
  await create(false, true, undefined, { title: keyword + " unsupported" });
  await create(true, true, undefined, { title: keyword + " demo", employerUrl });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const calls: string[] = [];
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      calls.push(route.request().url());
      await route.fulfill({
        json: { data: {
          status: calls.length === 1 ? "not-listed" : "listed",
          url: calls.length === 2 ? "https://example.invalid/wrong" : employerUrl,
          checkedAt: "2026-12-12T00:01:00.000Z",
        } },
      });
    });
    const params = new URLSearchParams({ q: keyword, location: "Singapore", workplace: "Remote" });
    await page.goto(stack.origin + "/jobs/?" + params);
    const card = page.locator(".catalog-job-card").filter({ has: page.locator(`a[href="/roles/${id}/"]`) });
    const button = card.getByRole("button", { name: /Check the employer’s listing/ });
    await webExpect(button).toBeVisible();
    await webExpect(page.locator(".catalog-job-card")).toHaveCount(3);
    await webExpect(page.locator(".opening-status")).toHaveCount(1);
    const skills = page.locator("details.catalog-skills");
    await skills.locator("summary").click();
    await webExpect(skills).toContainText("Based on 2 loaded public roles");
    await skills.getByRole("button", {name:"Find roles I can discuss"}).click();
    await skills.getByRole("checkbox",{name:"Python"}).check();
    await webExpect(skills.getByRole("article")).toHaveCount(2);
    expect(calls).toEqual([]);
    await button.click();
    await webExpect(card).toContainText("Posting was not found at the employer");
    const compact = page.getByRole("button", { name: "Compact list" });
    await compact.click();
    await webExpect(card.getByText(job.summary, { exact: true })).toBeHidden();
    await webExpect(card.locator(".opening-observation")).toContainText("Posting was not found");
    await webExpect(card.locator(".catalog-skill-links")).toContainText("Python");
    await webExpect(page.getByText("Demonstration listing", { exact: true }).first()).toBeVisible();
    await card.getByRole("button", { name: /^Summary/ }).click();
    await webExpect(card.getByText(job.summary, { exact: true })).toBeVisible();
    await webExpect(page.locator(".catalog-job-card[data-compact]")).toHaveCount(2);
    await compact.click();
    await webExpect(card).toContainText("Posting was not found at the employer");
    await webExpect(skills.getByRole("article")).toHaveCount(1);
    await webExpect(skills.getByRole("article")).toContainText("unsupported");
    await webExpect(skills).toContainText("Based on 1 loaded public roles");
    await webExpect(skills).toContainText("Roles missing from employer listings");
    expect(calls).toHaveLength(1);
    const check = new URL(calls[0]);
    expect(check.pathname).toMatch(new RegExp("/jobs/" + id + "/availability/?$"));
    expect(Object.fromEntries(check.searchParams)).toEqual({ version: job.versionId, source: job.sources[0].id });
    const alternatives = card.getByRole("link", { name: /Find similar roles/ });
    await webExpect(alternatives).toHaveAttribute("target", "_blank");
    await webExpect(alternatives).toHaveAttribute("rel", "noopener noreferrer");
    const href = new URL((await alternatives.getAttribute("href"))!, stack.origin);
    expect(Object.fromEntries(href.searchParams)).toEqual({
      specialization: "ai-llm-applications", sort: "newest", location: "Singapore", workplace: "Remote",
    });
    await button.click();
    await webExpect(card).toContainText("Employer posting could not be checked");
    await webExpect(alternatives).toHaveCount(0);
    await webExpect(skills.getByRole("article")).toHaveCount(1);
    const original = card.getByRole("link", { name: /View original opening/ });
    await webExpect(original).toHaveAttribute("href", employerUrl);
    await webExpect(original).toHaveAttribute("rel", "noopener noreferrer");
    await button.click();
    await webExpect(card).toContainText("Posting found at the employer");
    await webExpect(skills.getByRole("article")).toHaveCount(2);
    await webExpect(skills).not.toContainText("Roles missing from employer listings");
    for (const [name, lang] of [["中文 繁體中文", "zh-TW"], ["日本語 日本語", "ja"]]) {
      await page.getByRole("button", { name, exact: true }).click();
      await webExpect(page.locator("html")).toHaveAttribute("lang", lang);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    expect(calls).toHaveLength(3);
    expect(new URL(page.url()).searchParams.get("q")).toBe(keyword);
  } finally {
    await browser.close();
  }
});

it("checks a supported public opening only on demand and keeps missing and unknown distinct", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/123456";
  const id = await create(false, true, undefined, { employerUrl });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const params = new URLSearchParams({ version: job.versionId, source: job.sources[0].id });
  const path = `jobs/${id}/availability`;
  expect((await stack.request(`${path}?${params}&url=https://example.invalid`)).status).toBe(400);
  expect((await stack.request(`${path}?${params}&source=${crypto.randomUUID()}`)).status).toBe(400);
  expect(
    (await stack.request(`${path}?version=${crypto.randomUUID()}&source=${job.sources[0].id}`))
      .status,
  ).toBe(404);
  for (const other of [role, draft, expired, demo]) {
    expect((await stack.request(`jobs/${other}/availability?${params}`)).status).toBe(404);
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let calls = 0;
    const statuses = ["not-listed", "unavailable", "listed"];
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      const status = statuses[calls++];
      expect(route.request().method()).toBe("GET");
      expect(new URL(route.request().url()).searchParams.toString()).toBe(params.toString());
      await route.fulfill({
        json: { data: { status, url: employerUrl, checkedAt: "2026-12-12T00:01:00.000Z" } },
      });
    });
    await page.goto(stack.origin + "/roles/" + id + "/");
    const button = page.getByRole("button", { name: "Check the employer’s listing" });
    const panel = page.locator(".opening-status");
    await webExpect(button).toBeVisible();
    expect(calls).toBe(0);
    await button.click();
    await webExpect(panel).toContainText("Posting was not found at the employer");
    await webExpect(page.locator(".opening-alternatives")).toBeVisible();
    await webExpect(panel.getByRole("link", { name: "Find similar roles" })).toHaveAttribute(
      "href",
      "/jobs/?specialization=ai-llm-applications&sort=newest",
    );
    await button.click();
    await webExpect(panel).toContainText("Employer posting could not be checked");
    await webExpect(panel.getByRole("link")).toHaveCount(0);
    await button.click();
    await webExpect(panel).toContainText("Posting found at the employer");
    await webExpect(page.locator(".opening-alternatives")).toHaveCount(0);
    await webExpect(panel.locator("time")).toHaveAttribute("datetime", "2026-12-12T00:01:00.000Z");
    await webExpect(page.getByRole("link", { name: "View original opening" })).toHaveAttribute(
      "href",
      employerUrl,
    );
    expect(calls).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.goto(stack.origin + "/roles/" + role + "/");
    await webExpect(button).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("builds a local preparation checklist, prioritizes mandatory practice and exports exact project links", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Optional Python", skills: ["python"], priority: "preferred" },
      { text: "Write SQL joins and audit duplicate keys.", skills: ["sql"], priority: "mandatory" },
      { text: "Discuss team priorities", skills: [], priority: "mandatory" },
      { text: "Explain previous experience", skills: [], priority: "mandatory" },
    ],
  });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const api: string[] = [];
    await page.goto(stack.origin + "/roles/" + id + "/");
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/v1/")) api.push(r.url());
    });
    await page.getByRole("link", { name: "Requirements · 4", exact: true }).click();
    const list = page.locator(".role-prep-list");
    const summary = list.locator("summary");
    await summary.click();
    const fields = list.getByRole("combobox");
    await webExpect(fields).toHaveCount(4);
    await fields.nth(0).selectOption("practice");
    const next = list.getByRole("link");
    await webExpect(next).toHaveAttribute(
      "href",
      `/warmup/?job=${id}&version=${job.versionId}&requirement=0`,
    );
    await fields.nth(1).selectOption("practice");
    await fields.nth(2).selectOption("clarify");
    await fields.nth(3).selectOption("example");
    const project = `/courses/practice/sql-analytics/?job=${id}&version=${job.versionId}&requirement=1`;
    await webExpect(next).toHaveAttribute("href", project);
    await webExpect(next).toHaveAttribute("target", "_blank");
    await webExpect(list.getByRole("status")).toHaveText("4 of 4 reviewed · 2 to practice");
    await summary.click();
    await summary.click();
    await webExpect(fields.nth(2)).toHaveValue("clarify");
    const exportButton = list.locator(":scope > button");
    for (const [language, label, action] of [
      ["EN English", "Preparation checklist", "Download my checklist"],
      ["中文 繁體中文", "準備檢查清單", "下載我的準備清單"],
      ["日本語 日本語", "準備チェックリスト", "準備リストをダウンロード"],
    ]) {
      const switcher = page.getByRole("button", { name: language, exact: true });
      if (language === "日本語 日本語") {
        // Hold the first Japanese catalogue load while the Chinese checklist is still rendered.
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
          await gate;
          await route.continue();
        });
        try {
          await switcher.click();
          await webExpect(switcher).toHaveAttribute("aria-busy", "true");
          await webExpect(exportButton).toBeDisabled();
          await webExpect(fields.nth(2)).toHaveValue("clarify");
        } finally {
          release();
        }
      } else {
        await switcher.click();
      }
      await webExpect(exportButton).toHaveText(action);
      await webExpect(exportButton).toBeEnabled();
      const download = page.waitForEvent("download");
      await exportButton.click();
      const file = await download;
      const text = await readFile(await file.path(), "utf8");
      expect(text).toContain(label);
      expect(text).toContain(project);
      expect(text.indexOf("Write SQL joins")).toBeLessThan(text.indexOf("Optional Python"));
      expect(text).toContain(`/roles/${id}/#requirement-${job.versionId}-2`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    expect(api).toEqual([]);
    await page.reload();
    await summary.click();
    await webExpect(fields.nth(1)).toHaveValue("later");
    await page.goto(stack.origin + "/roles/" + demo + "/");
    await webExpect(list).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("compares the same required skills on demand and keeps existing comparison choices untouched", async () => {
  const reference = await create(false, true, undefined, {
    employerUrl: "https://jobs.test.invalid/reference",
  });
  const second = await create(false, true, undefined, {
    employerUrl: "https://jobs.test.invalid/sibling",
    title: "Related Python role",
    requirements: [
      { text: "Preferred spreadsheet skills", priority: "preferred", skills: [] },
      { text: "Build Python and SQL pipelines", priority: "mandatory", skills: ["python", "sql"] },
    ],
  });
  const data = (await (await stack.request(`jobs/${second}`)).json()).data;
  const catalog = await (await stack.request("jobs?requiredSkill=python")).json();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const reads: URL[] = [];
    let partial = true;
    await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
      const url = new URL(route.request().url());
      reads.push(url);
      if (partial && url.searchParams.has("specialization")) return route.abort();
      return route.fulfill({ json: { ...catalog, data: [data], nextCursor: null } });
    });
    await page.goto(`${stack.origin}/roles/${reference}/`);
    const panel = page.locator("details.role-alternatives");
    const summary = panel.locator("summary");
    await webExpect(summary).toBeVisible();
    expect(reads).toHaveLength(0);
    await summary.focus();
    await page.keyboard.press("Enter");
    await webExpect(panel.getByRole("listitem")).toHaveCount(1);
    await webExpect(panel).toContainText("Some related searches could not be loaded.");
    partial = false;
    await panel.getByRole("button", { name: "Try again" }).click();
    await webExpect(panel.getByRole("listitem")).toHaveCount(1);
    await webExpect(panel).not.toContainText("Some related searches could not be loaded.");
    await webExpect(panel).toContainText("Also required in this posting");
    await webExpect(panel.getByRole("link", { name: /^Python/ })).toHaveAttribute(
      "href",
      `/roles/${second}/#requirement-${data.versionId}-1`,
    );
    await webExpect(panel.getByRole("link", { name: /^Compare these two roles/ })).toHaveAttribute(
      "href",
      `/compare/?jobs=${reference},${second}`,
    );
    const [study] = await Promise.all([
      page.waitForEvent("popup"),
      panel.getByRole("link", { name: /^Practice for both roles/ }).click(),
    ]);
    await webExpect(study.locator("#shared-role-study")).toHaveAttribute("open", "");
    await webExpect(study.getByLabel("Role for Python practice")).toHaveValue(reference);
    await study.close();
    await webExpect(page.locator(".public-role-comparison-toggle input")).not.toBeChecked();
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(panel).toContainText("兩個職缺都要求");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    expect(reads).toHaveLength(4);
  } finally {
    await browser.close();
  }
});

it("pages through direct postings with the original query and no automatic changes", async () => {
  const { exampleOpening } = await import("../support/example-opening");
  const recent = exampleOpening({ title: "Current posting" });
  const older = exampleOpening({ title: "Older posting" });
  recent.sources[0].lastValidatedAt = new Date(Date.now() - 3600000).toISOString();
  recent.sources[0].url = "https://job-boards.greenhouse.io/example/jobs/12345";
  older.sources[0].url = "https://job-boards.greenhouse.io/example/jobs/12346";
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 850 } });
    await page.context().addCookies(
      admin.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return { name: part.slice(0, i), value: part.slice(i + 1), url: stack.origin };
      }),
    );
    const writes: string[] = [],
      checks: string[] = [],
      queries: (string | null)[] = [];
    page.on("request", (r) => {
      if (r.url().includes("employer-checks/") && r.method() !== "GET") writes.push(r.method());
    });
    await page.route("**/api/v1/jobs/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/availability/")) {
        checks.push(url.pathname);
        return route.fulfill({
          json: {
            data: {
              status: "not-listed",
              checkedAt: new Date().toISOString(),
              url: older.sources[0].url,
            },
          },
        });
      }
      if (url.pathname !== "/api/v1/jobs/" || url.searchParams.get("sort") !== "newest")
        return route.fallback();
      const cursor = url.searchParams.get("cursor");
      queries.push(url.searchParams.get("q"));
      return route.fulfill({
        json: {
          data: cursor === "older" ? [recent, older] : [recent],
          nextCursor: cursor ? "third" : "older",
          revision: cursor === "third" ? 2 : 1,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
        },
      });
    });
    await page.goto(stack.origin + "/admin/");
    await page.getByText("Employer posting checks", { exact: true }).click();
    const input = page.getByLabel("Find a published job", { exact: true });
    await input.fill("original");
    const load = page.getByRole("button", {
      name: "Find direct postings without scheduled checks",
    });
    const results = page.getByRole("region", { name: "Direct postings to review" });
    const more = results.getByRole("button", { name: "Search the next 50 postings" });
    const cards = results.getByRole("article");
    await load.click();
    await webExpect(cards).toHaveCount(1);
    await input.fill("changed");
    await more.click();
    await webExpect(cards).toHaveCount(2);
    await webExpect(results).toContainText("Search used for this list · original");
    await results.getByRole("button", { name: /Only links without a check in 7 days · 1/ }).click();
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards).toContainText("Older posting");
    expect(checks).toEqual([]);
    await cards.getByRole("button", { name: /Check the employer/ }).click();
    await webExpect(cards).toContainText("Posting was not found at the employer");
    expect(checks).toEqual(["/api/v1/jobs/" + older.id + "/availability/"]);
    await more.click();
    await webExpect(results).toContainText("The catalog changed.");
    await webExpect(more).toHaveCount(0);
    await load.click();
    await webExpect(cards).toContainText("Current posting");
    await webExpect(more).toBeVisible();
    expect(queries).toEqual(["original", "original", "original", "changed"]);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("reviews only eligible direct postings and rechecks a scheduled link before saving", async () => {
  const keyword = "review" + crypto.randomUUID().slice(0, 8);
  const url = "https://job-boards.greenhouse.io/example/jobs/12345";
  const details = { title: keyword + " direct", employerUrl: url + "?utm_source=test" };
  const id = await create(false, true, undefined, details);
  await create(true, true, undefined, { ...details, title: keyword + " demo" });
  await create(false, true, undefined, { title: keyword + " other" });
  const { data: job } = await (await stack.request(`jobs/${id}`)).json();
  const endpoint = `admin/catalog/employer-checks/${job.sources[0].id}`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.context().addCookies(
      admin.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return { name: part.slice(0, i), value: part.slice(i + 1), url: stack.origin };
      }),
    );
    const writes: string[] = [];
    page.on("response", (response) => {
      const r = response.request();
      if (
        r.url().includes("employer-checks/") &&
        r.method() !== "GET" &&
        ![307, 308].includes(response.status())
      )
        writes.push(r.method());
    });
    await page.goto(stack.origin + "/admin/");
    await page.getByText("Employer posting checks", { exact: true }).click();
    await page.getByLabel("Find a published job", { exact: true }).fill(keyword);
    const load = page.getByRole("button", {
      name: "Find direct postings without scheduled checks",
    });
    const results = page.getByRole("region", { name: "Direct postings to review" });
    await load.click();
    await webExpect(results).toContainText("Reviewed 3 search results");
    await webExpect(results.getByRole("article")).toHaveCount(1);
    await webExpect(results.getByRole("link")).toHaveAttribute("href", url);
    await webExpect(results.getByRole("link")).toHaveAttribute("rel", "noopener noreferrer");
    const review = results.getByRole("button", { name: "Review this posting" });
    const save = page.getByRole("button", { name: "Save employer posting" });
    await review.click();
    const input = page.getByLabel("Employer posting URL");
    await webExpect(input).toHaveValue(url);
    await webExpect(input).not.toBeEditable();
    expect(writes).toEqual([]);
    const configure = (value: string | null) =>
      stack.request(endpoint, admin, "PATCH", { jobId: id, url: value });
    expect((await configure(url + "6")).status).toBe(200);
    await save.click();
    await webExpect(
      page.getByText("This posting changed. Reload the review list before continuing."),
    ).toBeVisible();
    expect(writes).toEqual([]);
    expect((await configure(null)).status).toBe(200);
    await load.click();
    await review.click();
    await save.click();
    await webExpect(page.getByText("Employer posting check saved.")).toBeVisible();
    expect(writes).toEqual(["PATCH"]);
    await load.click();
    await webExpect(load).toBeEnabled();
    await webExpect(results).toContainText("without scheduled checks · 0");
    const check = (await (await stack.request(endpoint, admin)).json()).data;
    expect(check).toMatchObject({ status: "pending", posting: { postingId: "12345" } });
    expect((await configure(null)).status).toBe(200);
  } finally {
    await browser.close();
  }
});

it("checks only the chosen employer from a comparison and clears superseded observations in notes", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/7474";
  const id = await create(false, true, undefined, {
    title: "Employer check in comparisons",
    employerUrl,
  });
  const example = await create(true, true, undefined, {
    title: "Demonstration posting",
    employerUrl,
  });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    const calls: string[] = [];
    const checkedAt = "2026-12-12T03:55:00.000Z";
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      calls.push(route.request().url());
      await route.fulfill({
        json: {
          data: {
            status: calls.length === 1 ? "not-listed" : "listed",
            url: calls.length === 2 ? "https://example.invalid/unrelated" : employerUrl,
            checkedAt,
          },
        },
      });
    });
    const url = stack.origin + "/compare/?jobs=" + [id, role, example].join(",");
    await page.goto(url);
    const cards = page.locator(".role-comparison-grid article");
    await webExpect(cards).toHaveCount(3);
    const button = cards.getByRole("button", { name: /Check the employer’s listing/ });
    await webExpect(button).toHaveCount(1);
    await webExpect(button).toHaveAccessibleName(/Employer check in comparisons/);
    const notes = async () => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Download comparison notes" }).click(),
      ]);
      return readFile(await file.path(), "utf8");
    };
    expect(await notes()).not.toContain(checkedAt);
    expect(calls).toEqual([]);
    await button.click();
    await webExpect(cards.first()).toContainText("Posting was not found at the employer");
    expect(calls).toHaveLength(1);
    expect(Object.fromEntries(new URL(calls[0]).searchParams)).toEqual({
      source: job.sources[0].id,
      version: job.versionId,
    });
    const alternative = cards.first().getByRole("link", { name: /Find similar roles/ });
    await webExpect(alternative).toHaveAttribute("rel", "noopener noreferrer");
    const missing = await notes();
    expect(missing).toContain("Posting was not found at the employer · " + checkedAt);
    await button.click();
    await webExpect(cards.first()).toContainText("Employer posting could not be checked");
    const changed = await notes();
    expect(changed).not.toContain(checkedAt);
    expect(changed).not.toContain("example.invalid/unrelated");
    await button.click();
    await webExpect(cards.first()).toContainText("Posting found at the employer");
    expect(await notes()).toContain("Posting found at the employer · " + checkedAt);
    expect(page.url()).toBe(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(calls).toHaveLength(3);
  } finally {
    await browser.close();
  }
});
it("schedules the selected workshop in local time and keeps checklist choices out of the calendar", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Build an AI prototype", skills: [], priority: "mandatory" },
      { text: "Discuss confidential planning", skills: [], priority: "preferred" },
    ],
  });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 844 },
      timezoneId: "Asia/Taipei",
    });
    await page.goto(stack.origin + "/roles/" + id + "/");
    const requests: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/v1/")) requests.push(r.url());
    });
    const list = page.locator(".role-prep-list");
    await list.locator("summary").click();
    const fields = list.getByRole("combobox");
    const date = list.locator("input[type=datetime-local]");
    await webExpect(date).toHaveCount(0);
    await fields.nth(1).selectOption("practice");
    await date.fill("2090-02-01T07:15");
    await fields.nth(0).selectOption("practice");
    await webExpect(date).toHaveValue("");
    const target = `/courses/ai-product-pilot/?job=${id}&version=${job.versionId}&requirement=0`;
    await webExpect(list.getByRole("link", { name: /Try a practice scenario/ })).toHaveAttribute(
      "href",
      target,
    );
    const [checklist] = await Promise.all([
      page.waitForEvent("download"),
      list.getByRole("button", { name: "Download my checklist" }).click(),
    ]);
    expect(await readFile(await checklist.path(), "utf8")).toContain(stack.origin + target);
    const button = list.getByRole("button", { name: /Download practice session/ });
    await date.fill("2020-01-01T09:00");
    await button.click();
    await webExpect(list.getByRole("alert")).toContainText("future time");
    await date.fill("2090-02-01T07:15");
    await webExpect(list.getByRole("alert")).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    const text = (await readFile(await download.path(), "utf8")).replace(/\r\n /g, "");
    expect(download.suggestedFilename()).toBe("rolefoundry-practice.ics");
    expect(text).toContain("DTSTART:20900131T231500Z");
    expect(text).toContain("DURATION:PT25M");
    expect(text).toContain("CLASS:PRIVATE");
    expect(text).toContain("SUMMARY:Practice session");
    expect(text).toContain(stack.origin + target);
    expect(text).toContain(stack.origin + `/roles/${id}/#requirement-${job.versionId}-0`);
    expect(text).not.toMatch(
      /Build an AI prototype|confidential planning|ATTENDEE|ORGANIZER|BEGIN:VALARM/,
    );
    expect(text).not.toContain(job.company);
    expect(text).not.toContain(job.title);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(requests).toEqual([]);
    await fields.nth(1).selectOption("clarify");
    await fields.nth(0).selectOption("later");
    await webExpect(date).toHaveCount(0);
  } finally {
    await browser.close();
  }
});
it("surfaces late mandatory application rules with original anchors and preserves every cohort date", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Fluent Japanese preferred", skills: [], priority: "preferred" },
      { text: "Proficiency in a programming language", skills: ["python"], priority: "mandatory" },
      { text: "Fluent English and Mandarin", skills: [], priority: "mandatory" },
      { text: "Review other systems", skills: [], priority: "mandatory" },
      { text: "Experience in machine learning", skills: [], priority: "mandatory" },
      { text: "Work on systems", skills: [], priority: "mandatory" },
      {
        text: "June cohort deadlines (JST) depend on work permit status.",
        skills: [],
        priority: "mandatory",
      },
      { text: "August cohort deadlines vary by group.", skills: [], priority: "mandatory" },
    ],
  });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const target = `#requirement-${job.versionId}-6`;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      timezoneId: "Asia/Taipei",
    });
    const page = await context.newPage();
    await page.goto(stack.origin + "/roles/" + id + "/");
    const panel = page.locator(".application-mentions");
    await webExpect(panel.locator("summary")).toContainText("Check before applying · 3");
    await panel.locator("summary").click();
    await webExpect(panel.getByRole("listitem")).toHaveCount(3);
    await webExpect(panel).not.toContainText("Fluent Japanese preferred");
    await panel.getByRole("button", { name: "Application deadlines" }).click();
    await webExpect(panel.getByRole("listitem")).toHaveCount(2);
    await webExpect(panel).toContainText("June cohort");
    await webExpect(panel).toContainText("August cohort");
    await panel.getByRole("button", { name: "Add a deadline to my calendar" }).first().click();
    const calendar = panel.getByRole("group", { name: "Application deadline", exact: true });
    const cutoff = calendar.getByLabel("Deadline date");
    const zone = calendar.getByLabel("Posting time zone");
    const download = calendar.getByRole("button", { name: "Download deadline (ICS)" });
    await webExpect(cutoff).toHaveValue("");
    await webExpect(zone).toHaveValue("");
    await cutoff.fill("2090-06-03");
    await calendar.getByLabel("Deadline time").fill("17:45");
    await download.click();
    await webExpect(calendar.getByRole("alert")).toContainText("Check the time zone");
    await zone.selectOption("Asia/Tokyo");
    await webExpect(calendar.getByRole("status")).toContainText("4:45 PM");
    await webExpect(calendar.getByRole("status")).toContainText("Jun 2, 2090");
    const [downloaded] = await Promise.all([page.waitForEvent("download"), download.click()]);
    const ics = (await readFile(await downloaded.path(), "utf8")).replace(/\r\n /g, "");
    expect(ics).toContain("DTSTART:20900603T084500Z");
    expect(ics).toContain("TRIGGER:-PT1440M");
    expect(ics).toContain(stack.origin + "/roles/" + id + "/" + target);
    expect(ics).toContain("SUMMARY:Application deadline · " + prefix);
    expect(ics).not.toContain("cohort deadlines");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(
      (await new AxeBuilder({ page }).include(".deadline-calendar").analyze()).violations,
    ).toEqual([]);
    await panel.getByRole("button", { name: "Work permits and relocation" }).click();
    await webExpect(panel.getByRole("listitem")).toHaveCount(1);
    await webExpect(panel.getByRole("link")).toHaveAttribute("href", target);
    await webExpect(page).toHaveURL(stack.origin + "/roles/" + id + "/");
    expect(
      (await new AxeBuilder({ page }).include(".application-mentions").analyze()).violations,
    ).toEqual([]);
    await panel.getByRole("link").click();
    await webExpect(page.locator(target)).toBeFocused();
    await webExpect(page.locator(target)).toHaveAttribute("aria-current", "location");
    await page.goto(stack.origin + "/compare/?jobs=" + role + "," + id);
    await webExpect(panel).toHaveCount(1);
    await panel.locator("summary").click();
    await panel.getByRole("button", { name: "Application deadlines" }).click();
    await webExpect(panel.getByRole("link").first()).toHaveAttribute(
      "href",
      "/roles/" + id + "/" + target,
    );
    await webExpect(panel.getByRole("link").first()).toHaveAttribute("target", "_blank");
    await panel.getByRole("button", { name: "All topics" }).click();
    await webExpect(panel.getByRole("listitem")).toHaveCount(3);
    await webExpect(page.locator(".comparison-more")).not.toHaveAttribute("open", "");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});
it("keeps a guest resume review on the public role and guards local example text", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Write SQL reports", priority: "preferred", skills: ["sql"] },
      { text: "Analyze CSV files with Python", priority: "mandatory", skills: ["python"] },
    ],
  });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("example-marker")) sent.push(r.url());
    });
    await page.goto(stack.origin + "/roles/" + id + "/");
    await page.getByRole("link", { name: "Review resume for this role" }).click();
    const section = page.getByRole("region", { name: "Review examples without signing in" });
    await webExpect(section).toContainText(job.title);
    await section.locator("summary").click();
    const area = section.getByRole("textbox");
    await area.fill("Query results with SQL\nBuilt a Python report example-marker");
    await section.getByRole("button", { name: "Compare examples" }).click();
    await section.getByRole("checkbox", { name: /Show only required/ }).check();
    await webExpect(section.getByRole("combobox")).toHaveCount(1);
    await section.getByRole("combobox").selectOption("1");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      section.getByRole("button", { name: /Download selected pairs/ }).click(),
    ]);
    const notes = await readFile(await file.path(), "utf8");
    expect(notes).toContain("example-marker");
    expect(notes).toContain(
      stack.origin + "/roles/" + id + "/#requirement-" + job.versionId + "-1",
    );
    expect(notes).not.toContain("SQL");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const account = page.getByRole("link", { name: "Sign in to your private workspace" });
    page.once("dialog", (d) => d.dismiss());
    await account.click();
    await webExpect(area).toHaveValue(/example-marker/);
    await section.getByRole("button", { name: "Clear examples and pairings" }).click();
    await section.getByRole("link", { name: "Review public role" }).click();
    await webExpect(page).toHaveURL(stack.origin + "/roles/" + id + "/");
    for (const suffix of ["", "?job=" + draft, "?job=" + demo, "?job=" + id + "&job=" + id]) {
      await page.goto(stack.origin + "/resume/" + suffix);
      await webExpect(
        page.getByRole("link", { name: /Compare examples with a pasted/ }),
      ).toHaveAttribute("href", "/prepare/");
      await webExpect(section).toHaveCount(0);
    }
    expect(sent).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("preserves native checklist and condition toggles opened before hydration", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      {
        text: "Fluent English and Mandarin with Python",
        skills: ["python"],
        priority: "mandatory",
      },
    ],
  });
  // The first render is Dec 4 in UTC, then Dec 5 for this visitor in UTC+14.
  await stack.sql.query(
    "update public.job_sources set last_validated_at=$2 where job_id=$1",
    [id, "2025-12-04T12:45:00Z"],
  );
  const browser = await chromium.launch();
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  try {
    const page = await browser.newPage({ timezoneId: "Pacific/Kiritimati" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/_next/static/**", async (route) => {
      if (route.request().resourceType() === "script") await gate;
      await route.continue();
    });
    await page.goto(stack.origin + "/roles/" + id + "/", { waitUntil: "commit" });
    const checklist = page.locator(".role-prep-list"),
      mentions = page.locator(".application-mentions");
    for (const panel of [checklist, mentions]) {
      await panel.locator("summary").click();
      await webExpect(panel).toHaveJSProperty("open", true);
    }
    await webExpect(page.locator("[aria-keyshortcuts]")).toHaveCount(0);
    await webExpect(page.locator(".public-role")).toContainText("Dec 4, 2025");
    resume();
    await webExpect(page.locator(".command-trigger")).toHaveAttribute(
      "aria-keyshortcuts",
      /Control/,
    );
    await webExpect(checklist.getByRole("combobox")).toBeVisible();
    await webExpect(mentions.getByRole("listitem")).toHaveCount(1);
    await webExpect(page.locator(".public-role")).toContainText("Dec 5, 2025");
    expect(errors).toEqual([]);
    await checklist.locator("summary").click();
    await webExpect(checklist.getByRole("combobox")).toHaveCount(0);
    await checklist.locator("summary").click();
    await webExpect(checklist.getByRole("combobox")).toBeVisible();
  } finally {
    resume();
    await browser.close();
  }
});

it("discovers roles locally from resume lines with no sign-in alert and keeps pairings separate", async () => {
  const make = async (title: string, location?: string) =>
    create(false, true, undefined, {
      title,
      location,
      requirements: [
        { text: "Write SQL queries", priority: "preferred", skills: ["sql"] },
        { text: "Develop the Python data pipelines", priority: "mandatory", skills: ["python"] },
      ],
    });
  const ids = [await make("Data pipeline developer"), await make("Pipeline maintainer", "Taipei, Taiwan")];
  const roles = await Promise.all(
    [...ids, demo].map(async (id) => (await (await stack.request("jobs/" + id)).json()).data),
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), data: [...roles, roles[0]] },
      });
    });
    const writes: string[] = [];
    page.on("request", (req) => {
      if (req.method() !== "GET" || req.url().includes("private-marker")) writes.push(req.url());
    });
    await page.goto(stack.origin + "/resume/");
    const section = page.getByRole("region", { name: "Find roles from my examples" });
    const area = section.getByRole("textbox");
    const search = section.getByRole("button", { name: "Find roles from my examples" });
    await webExpect(area).toBeVisible();
    await webExpect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await area.fill("SQLで集計 private-marker");
    await search.click();
    await webExpect(section.getByRole("status")).toContainText("No required skill tags matched");
    await area.fill("SQLで集計 private-marker\n使用Python輸出報表");
    await search.click();
    const cards = section.getByRole("article");
    await webExpect(cards).toHaveCount(2);
    await webExpect(section).toContainText("Compared 2 public roles");
    for (const [i, id] of ids.entries()) {
      const card = cards.nth(i);
      await webExpect(card.getByRole("link")).toHaveAttribute(
        "href",
        "/roles/" + id + "/#requirement-" + roles[i].versionId + "-1",
      );
      await card.locator("summary").click();
      const project = card.locator('a[href^="/courses/practice/sql-analytics/"]');
      await webExpect(project).toHaveAttribute(
        "href",
        `/courses/practice/sql-analytics/?job=${id}&version=${roles[i].versionId}&requirement=0`,
      );
      await webExpect(project).toHaveAttribute("target", "_blank");
      await card.getByRole("checkbox").check();
      await webExpect(project).toHaveCount(0);
      await webExpect(card.locator("li a")).toHaveAttribute(
        "href",
        new RegExp(`^/courses/[^?]+\\?job=${id}&version=${roles[i].versionId}&requirement=1$`),
      );
      await webExpect(card.getByRole("combobox")).toHaveValue("-1");
      await card.getByRole("combobox").selectOption(String(1 - i));
    }
    await section.getByText("Filter by location or workplace", { exact: true }).click();
    const location = section.getByRole("searchbox", { name: "Location" });
    await location.fill("臺北");
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards).toContainText("Pipeline maintainer");
    await webExpect(cards.getByRole("combobox")).toHaveValue("0");
    await webExpect(section.getByRole("link", { name: /Compare these roles/ })).toHaveCount(0);
    await section.getByRole("combobox", { name: "Workplace" }).selectOption("Hybrid");
    await webExpect(cards).toHaveCount(0);
    await webExpect(section.getByRole("status")).toContainText("No matching roles with these filters");
    await section.getByRole("button", { name: "Reset filters" }).click();
    await webExpect(cards).toHaveCount(2);
    await webExpect(cards.first().getByRole("combobox")).toHaveValue("1");
    await cards.first().locator("summary").click();
    await cards.first().locator("summary").click();
    await webExpect(cards.first().getByRole("combobox")).toHaveValue("1");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      cards
        .first()
        .getByRole("button", { name: /Download selected/ })
        .click(),
    ]);
    const notes = await readFile(await file.path(), "utf8");
    expect(notes).toContain("使用Python輸出報表");
    expect(notes).not.toContain("private-marker");
    expect(notes).not.toContain(ids[1]);
    expect(notes).toContain(ids[0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await webExpect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("link", { name: /Compare examples with a pasted/ }).click();
    await webExpect(area).toHaveValue(/private-marker/);
    await area.fill("Python");
    await webExpect(cards).toHaveCount(0);
    await search.click();
    await cards.first().locator("summary").click();
    await webExpect(cards.first().getByRole("combobox").first()).toHaveValue("-1");
    await section.getByRole("button", { name: "Clear examples and pairings" }).click();
    await webExpect(area).toHaveValue("");
    await webExpect(cards).toHaveCount(0);
    expect(writes).toEqual([]);
    await page.unrouteAll({ behavior: "wait" });
    await page.goto(stack.origin + "/resume/?document=" + crypto.randomUUID());
    await webExpect(page.getByRole("main").getByRole("alert")).toContainText("Sign in");
    await webExpect(section).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("compares a pasted JD with public tags on demand without sending private search terms", async () => {
  const sql = await create(false, true, undefined, {
    title: "Data analyst",
    requirements: [{ text: "Prepare reports with SQL", priority: "mandatory", skills: ["sql"] }],
  });
  const ids = [role, sql, demo];
  const items = await Promise.all(
    ids.map(async (id) => (await (await stack.request("jobs/" + id)).json()).data),
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const writes: string[] = [],
      requests: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("jd-marker")) writes.push(r.url());
    });
    await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
      requests.push(new URL(route.request().url()).search);
      if (requests.length === 1)
        return route.fulfill({ status: 503, json: { error: { message: "unavailable" } } });
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), data: items } });
    });
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill("Demo jd-marker");
    const field = page.getByLabel("Job description", { exact: true });
    await field.fill("Required: Use Python to audit data jd-marker\nPreferred: SQL reporting");
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    await letter.fill("private jd-marker");
    const box = page
      .locator("details")
      .filter({
        has: page.locator("summary", { hasText: "Find public jobs with similar requirements" }),
      });
    await webExpect(box).toBeVisible();
    expect(requests).toEqual([]);
    await box.locator(":scope > summary").click();
    await box.getByRole("button", { name: /Retry search/ }).click();
    const cards = box.getByRole("article");
    await webExpect(cards).toHaveCount(2);
    const compare = box.getByRole("link", { name: /Compare these roles/ });
    await webExpect(compare).toHaveAttribute("href", "/compare/?jobs=" + role + "," + sql);
    await webExpect(compare).toHaveAttribute("target", "_blank");
    await webExpect(cards.last().getByRole("link")).toHaveAttribute(
      "href",
      "/roles/" + sql + "/#requirement-" + items[1].versionId + "-0",
    );
    await webExpect(box.getByRole("link", { name: /Practice shared skills/ })).toHaveCount(0);
    const required = page.getByRole("checkbox", { name: /Show only required/ });
    await required.check();
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards).toContainText("Python");
    await webExpect(compare).toHaveCount(0);
    await required.uncheck();
    await webExpect(cards).toHaveCount(2);
    await cards.first().getByRole("button", { name: /Skip this suggestion/ }).click();
    await webExpect(cards).toHaveCount(1);
    await box.locator(":scope > summary").click();
    await box.locator(":scope > summary").click();
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards).toContainText("Data analyst");
    await box.getByRole("button", { name: /Restore skipped suggestions/ }).click();
    await webExpect(cards).toHaveCount(2);
    expect(requests).toEqual(["?limit=50", "?limit=50"]);
    await webExpect(letter).toHaveValue("private jd-marker");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include(".preparation-result").analyze()).violations,
    ).toEqual([]);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("searches the public catalog directly from all home languages with and without scripts", async () => {
  const browser = await chromium.launch();
  try {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({
        javaScriptEnabled,
        viewport: { width: 320, height: 844 },
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const requests: string[] = [];
      page.on("request", (r) => {
        if (r.method() !== "GET") requests.push(r.url());
      });
      for (const [path, place] of [
        ["/", "Singapore"],
        ["/zh-tw/", "新加坡"],
        ["/ja/", "シンガポール"],
      ]) {
        await page.goto(stack.origin + path);
        const search = page.locator("form.landing-search");
        await webExpect(search).toBeVisible();
        await webExpect(search).toHaveAttribute("action", "/jobs/");
        await webExpect(page.locator('.landing-flow a[href="/resume/"]')).toBeVisible();
        await webExpect(page.locator('.landing-shortcuts a[href="/prepare/"]')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        await search.locator('[name="q"]').fill(prefix);
        await search.locator('[name="location"]').fill(place);
        if (javaScriptEnabled) await search.locator('[name="location"]').press("Enter");
        else await search.getByRole("button").click();
        await webExpect(page).toHaveURL(
          stack.origin + "/jobs/?" + new URLSearchParams({ q: prefix, location: place }),
        );
        await webExpect(page.locator(".catalog-query input[name=q]")).toHaveValue(prefix);
        await webExpect(page.locator(".catalog-query input[name=location]")).toHaveValue(place);
        await webExpect(page.locator("main")).toContainText("Authored AI engineer");
      }
      expect(requests).toEqual([]);
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

it("checks a suggested posting only on request and retains exclusions and pairs through skips", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/78354";
  const candidateIds = await Promise.all(
    ["First", "Second", "Third", "Fourth"].map((title, index) =>
      create(false, true, undefined, {
        title: title + " Python role",
        employerUrl: index === 0 ? employerUrl : undefined,
        location: index === 0 ? "Taipei" : "Singapore",
      }),
    ),
  );
  const jobs = await Promise.all(
    candidateIds.map(async (id) => (await (await stack.request("jobs/" + id)).json()).data),
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const requests: string[] = [];
    const leaked: string[] = [];
    page.on("request", (req) => {
      if (req.method() !== "GET" || req.url().includes("private-marker")) leaked.push(req.url());
    });
    await page.route(/\/api\/v1\/jobs\/\?/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), data: jobs } });
    });
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        json: {
          data: {
            status: ["not-listed", "unavailable", "listed"][requests.length - 1],
            checkedAt: "2026-12-12T00:01:00.000Z",
            url: employerUrl,
          },
        },
      });
    });

    await page.goto(stack.origin + "/resume/");
    const section = page.getByRole("region", { name: "Find roles from my examples" });
    await section.getByRole("textbox").fill("A Python example private-marker");
    await section.getByRole("button", { name: "Find roles from my examples" }).click();
    const cards = section.getByRole("article");
    const study = section.getByRole("link", { name: /Practice shared skills · Python/ });
    const check = cards.getByRole("button", { name: /Check the employer’s listing/ });
    const compare = section.getByRole("link", { name: /Compare these roles/ });
    const first = cards.first();
    const skip = first.getByRole("button", { name: /Skip this suggestion/ });
    const restore = section.getByRole("button", { name: /Restore skipped suggestions/ });
    const excluded = first.getByText(/Excluded from comparison/);
    await webExpect(cards).toHaveCount(3);
    await webExpect(check).toHaveCount(1);
    await webExpect(first).toContainText("No recent verification");
    await first.locator("summary").click();
    const pair = first.getByRole("combobox");
    await pair.selectOption("0");
    const compareUrl = (ids: string[]) => "/compare/?jobs=" + ids.join(",");
    await webExpect(compare).toHaveAttribute("href", compareUrl(candidateIds.slice(0, 3)));
    await webExpect(study).toHaveAttribute(
      "href",
      compareUrl(candidateIds.slice(0, 3)) + "&study=1#shared-role-study",
    );
    expect(requests).toEqual([]);
    await check.click();
    await webExpect(excluded).toBeVisible();
    await webExpect(compare).toHaveAttribute("href", compareUrl(candidateIds.slice(1, 3)));
    await webExpect(study).toHaveAttribute(
      "href",
      compareUrl(candidateIds.slice(1, 3)) + "&study=1#shared-role-study",
    );
    const original = first.getByRole("link", { name: /View original opening/ });
    await webExpect(original).toHaveAttribute("href", employerUrl);
    await webExpect(original).toHaveAttribute("rel", "noopener noreferrer");
    await skip.click();
    await webExpect(first.getByRole("heading")).toBeFocused();
    await webExpect(first).toContainText("Second Python role");
    await webExpect(compare).toHaveAttribute("href", compareUrl(candidateIds.slice(1)));
    await restore.click();
    await webExpect(first.getByRole("heading")).toBeFocused();
    await webExpect(pair).toHaveValue("0");
    await webExpect(excluded).toBeVisible();
    await section.getByText("Filter by location or workplace").click();
    const location = section.getByRole("searchbox");
    await location.fill("Singapore");
    await webExpect(check).toHaveCount(0);
    await location.fill("臺北");
    await webExpect(cards).toHaveCount(1);
    await webExpect(study).toHaveCount(0);
    await skip.click();
    await webExpect(restore).toBeFocused();
    await webExpect(section.getByRole("status")).toContainText(
      "You skipped all matching suggestions.",
    );
    await restore.click();
    await section.getByRole("button", { name: "Reset filters" }).click();
    await webExpect(pair).toHaveValue("0");
    await check.click();
    await webExpect(first).toContainText("Employer posting could not be checked");
    await webExpect(excluded).toBeVisible();
    await webExpect(compare).toHaveAttribute("href", compareUrl(candidateIds.slice(1, 3)));
    await check.click();
    await webExpect(first).toContainText("Posting found at the employer");
    await webExpect(excluded).toHaveCount(0);
    await webExpect(compare).toHaveAttribute("href", compareUrl(candidateIds.slice(0, 3)));
    const params = new URLSearchParams({
      version: jobs[0].versionId,
      source: jobs[0].sources[0].id,
    });
    expect(requests).toEqual(
      Array(3).fill(stack.origin + "/api/v1/jobs/" + candidateIds[0] + "/availability/?" + params),
    );
    expect(leaked).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("opens the saved list in the practice language without replacing the browser preference", async () => {
  const { exampleOpening } = await import("../support/example-opening");
  const job = exampleOpening({
    requirements: [
      {
        text: "Maintain data pipelines",
        priority: "mandatory",
        skills: [],
        sourceSkills: [],
        skillLabels: {},
      },
    ],
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 840 } });
    await page.addInitScript(() => localStorage.setItem("rolefoundry.locale.v1", "ja"));
    await page.route("**/api/v1/jobs/**", (route) =>
      route.fulfill({
        json: {
          data: [job],
          nextCursor: null,
          revision: 1,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
        },
      }),
    );
    await page.goto(stack.origin + "/courses/role-practice/zh-tw/");
    const area = page.locator("article[aria-labelledby=practice-title]");
    await webExpect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
    await area.locator("textarea").first().fill("private-note");
    await area.locator('[aria-controls="practice-job-results"]').click();
    await area.locator("#practice-job-results li button.button").first().click();
    await area.getByRole("button", { name: "儲存在此瀏覽器", exact: true }).click();
    const link = area.locator('a[href="/jobs/#browser-roles/zh-tw"]');
    const [tab] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await webExpect(tab).toHaveURL(stack.origin + "/jobs/#browser-roles/zh-tw");
    await webExpect(tab.locator("#browser-roles")).toContainText("此瀏覽器收藏的職缺");
    expect(await tab.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("ja");
    await tab.getByRole("button", { name: "瀏覽職缺", exact: true }).click();
    await webExpect(tab).toHaveURL(stack.origin + "/jobs/");
    await webExpect(area.locator("textarea").first()).toHaveValue("private-note");
  } finally {
    await browser.close();
  }
});

it("matches older saved roles in anonymous batches and keeps explicit lookups on retry", async () => {
  const { exampleOpening } = await import("../support/example-opening");
  const recent = exampleOpening({ title: "Recent position" }),
    older = exampleOpening({ title: "Later match" }),
    manual = exampleOpening({ title: "Individually checked" });
  const rows = [recent, older, manual].map(({ id, versionId, company }, i) => ({
    id,
    versionId,
    company,
    title: "Local role " + i,
  }));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 840 } });
    await page.addInitScript(
      (data) => localStorage.setItem("rolefoundry:browser-roles:v1", JSON.stringify(data)),
      rows,
    );
    const reads: string[] = [],
      lookups: string[] = [];
    await page.route("**/api/v1/jobs/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== "/api/v1/jobs/") {
        lookups.push(url.pathname);
        return route.fulfill({ json: { data: manual } });
      }
      reads.push(url.search);
      if (reads.length === 2) return route.fulfill({ status: 503, json: {} });
      const cursor = url.searchParams.get("cursor");
      return route.fulfill({
        json: {
          data: cursor === "third" ? [manual] : cursor ? [recent, older] : [recent],
          nextCursor: cursor ? "third" : "second",
          revision: cursor === "third" ? 2 : 1,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
        },
      });
    });
    await page.goto(stack.origin + "/jobs/#browser-roles");
    const list = page.locator("#browser-roles");
    const start = list.getByRole("button", { name: "Check for roles to compare" });
    const more = list.getByRole("button", { name: "Search the next 50 postings" });
    const link = (name: string) => list.getByRole("link", { name, exact: true });
    await webExpect(start).toBeVisible();
    expect(reads).toEqual([]);
    await start.click();
    await webExpect(link(recent.title)).toBeVisible();
    expect(lookups).toEqual([]);
    await list.getByRole("button", { name: /Look up this role.*Local role 2/ }).click();
    await webExpect(link(manual.title)).toBeVisible();
    await more.click();
    await webExpect(list).toContainText("Could not load the next postings");
    await webExpect(link(recent.title)).toBeVisible();
    await more.click();
    await webExpect(list).toContainText("Checked 2 public openings");
    await webExpect(link(older.title)).toBeVisible();
    await webExpect(link(manual.title)).toBeVisible();
    await webExpect(list.locator(".comparison-learning summary").first()).toContainText(
      "3 of 3 included",
    );
    await more.click();
    await webExpect(list).toContainText("The catalog changed.");
    await webExpect(more).toHaveCount(0);
    await webExpect(list).toContainText("Checked 2 public openings");
    expect(lookups).toEqual(["/api/v1/jobs/" + manual.id + "/"]);
    expect(reads.map((q) => Object.fromEntries(new URLSearchParams(q)))).toEqual(
      [undefined, "second", "second", "third"].map((cursor) => ({
        sort: "newest",
        limit: "50",
        ...(cursor && { cursor }),
      })),
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await start.click();
    await webExpect(more).toBeVisible();
    await webExpect(link("Local role 2")).toBeVisible();
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem("rolefoundry:browser-roles:v1")!)),
    ).toEqual(rows);
  } finally {
    await browser.close();
  }
});

it("looks up only the requested saved opening outside the sample and distinguishes missing, failed and updated versions", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/87933";
  const target = await create(false, true, undefined, {
    employerUrl,
    title: "Revised remote opening",
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const key = "rolefoundry:browser-roles:v1";
    const entries = [target, expired, demo].map((id, i) => ({
      id,
      versionId: crypto.randomUUID(),
      company: "Saved company",
      title: "Saved opening " + i,
    }));
    await page.addInitScript(
      ({ key, entries }) => localStorage.setItem(key, JSON.stringify(entries)),
      { key, entries },
    );
    const reads: string[] = [];
    const writes: string[] = [];
    const checks: string[] = [];
    const empty = await (await stack.request("jobs/?q=" + crypto.randomUUID())).json();
    expect(empty.data).toHaveLength(0);
    await page.route("**/api/v1/jobs/**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/v1/jobs/") {
        reads.push(url.search);
        return route.fulfill({ json: empty });
      }
      if (url.pathname.includes("availability")) {
        checks.push(url.pathname);
        return route.fulfill({
          json: {
            data: {
              status: checks.length === 1 ? "not-listed" : "listed",
              url: employerUrl,
              checkedAt: "2026-12-12T01:01:00.000Z",
            },
          },
        });
      }
      reads.push(url.pathname);
      if (reads.length === 2) return route.fulfill({ status: 503, json: {} });
      if (reads.length === 3)
        return route.fulfill({ json: await (await stack.request("jobs/" + role)).json() });
      return route.continue();
    });
    page.on("request", (req) => {
      if (req.method() !== "GET") writes.push(req.method());
    });
    await page.goto(stack.origin + "/jobs/#browser-roles");
    const list = page.locator("#browser-roles");
    await webExpect(list.locator("li")).toHaveCount(3);
    expect(reads).toEqual([]);
    await list.getByRole("button", { name: "Check for roles to compare" }).click();
    await webExpect(list.getByRole("status")).toContainText("0 of 3");
    expect(reads).toEqual(["?sort=newest&limit=50"]);
    const item = list.locator("li").first();
    await item.getByRole("button", { name: /Look up this role/ }).click();
    const retry = item.getByRole("button", { name: /Check this role again/ });
    await webExpect(item).toContainText("This role could not load.");
    await retry.click();
    await webExpect(retry).toBeEnabled();
    await webExpect(item).toContainText("This role could not load.");
    await retry.click();
    await webExpect(item).toContainText("Updated since you saved it.");
    await webExpect(item).toContainText("Singapore");
    await webExpect(item.getByRole("link", { name: "Revised remote opening" })).toBeVisible();
    expect(reads.slice(1)).toEqual(Array(3).fill("/api/v1/jobs/" + target + "/"));
    expect(checks).toEqual([]);
    const verify = item.getByRole("button", { name: /Check the employer/ });
    await verify.click();
    await webExpect(item.getByRole("checkbox")).toBeDisabled();
    await webExpect(item.getByRole("link", { name: /Find similar roles/ })).toBeVisible();
    await verify.click();
    await webExpect(item.getByRole("checkbox")).toBeEnabled();
    await item.getByRole("checkbox").check();
    for (const [i, message] of [
      [1, "no longer publicly available"],
      [2, "needs a source review"],
    ] as const) {
      const row = list.locator("li").nth(i);
      await row.getByRole("button", { name: /Look up this role/ }).click();
      await webExpect(row).toContainText(message);
      await webExpect(row.getByRole("checkbox")).toHaveCount(0);
    }
    await webExpect(item.getByRole("checkbox")).toBeChecked();
    expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key))!)).toEqual(
      entries,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await item.getByRole("button", { name: /Replace saved version in this browser/ }).click();
    await webExpect(item).not.toContainText("Updated since you saved it.");
    const updated = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key))!);
    expect(updated).toHaveLength(3);
    expect(updated[0].id).toBe(target);
    expect(updated[0].title).toBe("Revised remote opening");
    expect(updated[0].versionId).not.toBe(entries[0].versionId);
    expect(updated.slice(1)).toEqual(entries.slice(1));
    await webExpect(verify).toBeVisible();
    await webExpect(item.getByRole("checkbox")).toBeChecked();
    expect(writes).toEqual([]);
    expect(checks).toHaveLength(2);
  } finally {
    await browser.close();
  }
});

it("checks only supported employer listings in a comparison and retries failed rows independently", async () => {
  const urls = [8911, 8912, 8913].map((n) => "https://job-boards.greenhouse.io/example/jobs/" + n);
  const ids: string[] = [];
  for (const [i, employerUrl] of urls.entries()) {
    ids.push(
      await create(false, true, undefined, { title: "Comparison posting " + i, employerUrl }),
    );
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 812 } });
    const requests: number[] = [];
    const checkedAt = "2026-12-12T04:05:00.000Z";
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const i = ids.findIndex((id) => path.endsWith("/" + id + "/availability/"));
      requests.push(i);
      if (i === 1) await waiting;
      const retry = requests.length > 3;
      await route.fulfill({
        json: {
          data: {
            url: i === 2 && !retry ? urls[0] : urls[i],
            status: i === 1 ? "not-listed" : "listed",
            checkedAt,
          },
        },
      });
    });
    const href = stack.origin + "/compare/?jobs=" + ids.join(",");
    await page.goto(href);
    const group = page.getByRole("region", { name: "Published role comparison" });
    const all = group.getByRole("button", { name: "Check employer listings · 3 of 3" });
    const cards = page.locator(".role-comparison-grid article");
    const buttons = cards.getByRole("button", { name: /Check the employer’s listing/ });
    await webExpect(all).toBeVisible();
    expect(requests).toEqual([]);
    await all.click();
    await webExpect(all).toBeDisabled();
    await webExpect(buttons.nth(1)).toBeDisabled();
    await webExpect(cards.first()).toContainText("Posting found at the employer");
    await webExpect(cards.last()).toContainText("Employer posting could not be checked");
    release();
    await webExpect(group.getByRole("status")).toHaveText(
      "Found 1 · Not found 1 · Could not check 1",
    );
    await webExpect(cards.nth(1)).toContainText("Posting was not found at the employer");
    expect([...requests].sort()).toEqual([0, 1, 2]);
    await buttons.last().click();
    await webExpect(group.getByRole("status")).toHaveText(
      "Found 2 · Not found 1 · Could not check 0",
    );
    expect(requests.slice(3)).toEqual([2]);
    const file = page.waitForEvent("download");
    await group.getByRole("button", { name: "Download comparison notes" }).click();
    const notes = await readFile(await (await file).path(), "utf8");
    expect(notes.split(checkedAt)).toHaveLength(4);
    expect(page.url()).toBe(href);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const missing = group.getByRole("link", { name: /Comparison posting 1/ });
    await webExpect(missing).toContainText("Posting was not found at the employer");
    await missing.click();
    await webExpect(cards.nth(1)).toBeFocused();
    await webExpect(cards.nth(1)).toBeInViewport();
    await page.goto(stack.origin + "/compare/?jobs=" + [...ids.slice(0, 2), role].join(","));
    await webExpect(
      group.getByRole("button", { name: "Check employer listings · 2 of 3" }),
    ).toBeVisible();
    await webExpect(buttons).toHaveCount(2);
    expect(requests).toHaveLength(4);
  } finally {
    await browser.close();
  }
});

it("pairs local examples with saved versions even without skill overlap and looks up older roles only on request", async () => {
  const requirement = "Explain project decisions to partners";
  const untagged = await create(false, true, undefined, {
    title: "Delivery lead",
    requirements: [{ text: requirement, priority: "mandatory", skills: [] }],
  });
  const older = await create(false, true, undefined, { title: "ML engineer outside the sample" });
  const jobs = await Promise.all(
    [untagged, role, older].map(
      async (id) => (await (await stack.request("jobs/" + id)).json()).data,
    ),
  );
  const key = "rolefoundry:browser-roles:v1";
  const saved = jobs.map(({ id, versionId, title, company }, i) => ({
    id,
    versionId: i === 1 ? crypto.randomUUID() : versionId,
    title,
    company,
  }));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const other = await context.newPage();
    await other.goto(stack.origin + "/jobs/");
    await other.evaluate(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), {
      key,
      saved,
    });
    const page = await context.newPage();
    const lookups: string[] = [],
      leaks: string[] = [];
    const note = "Private-example-123";
    page.on("request", (request) => {
      if (request.method() !== "GET" || request.url().includes(note)) leaks.push(request.url());
      const path = new URL(request.url()).pathname;
      if (path.match(/\/api\/v1\/jobs\/[a-f0-9-]+\/?$/)) lookups.push(path);
    });
    await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), data: jobs.slice(0, 2) },
      });
    });
    await page.goto(stack.origin + "/resume/#saved-role-examples");
    const mode = page.getByRole("checkbox", { name: /Review saved roles with my resume examples/ });
    await webExpect(mode).toBeChecked();
    await webExpect(mode).toBeFocused();
    const area = page.getByRole("textbox", { name: "One example per line" });
    await area.fill(note + "\nPresented a case study");
    await page.getByRole("button", { name: "Compare examples", exact: true }).click();
    const matches = page.getByRole("region", { name: "Roles saved in this browser" });
    const rows = matches.locator("details");
    await webExpect(rows).toHaveCount(3);
    await rows.first().locator("summary").click();
    const pair = rows.first().getByRole("combobox");
    await webExpect(rows.first()).toContainText(requirement);
    await webExpect(rows.first()).toContainText("No shared skill terms");
    await pair.selectOption("1");
    await rows.nth(1).locator("summary").click();
    await webExpect(rows.nth(1)).toContainText("Updated since you saved it");
    await webExpect(rows.nth(1).getByRole("combobox")).toHaveCount(0);
    await webExpect(rows.nth(1).getByRole("link")).toHaveAttribute("href", "/jobs/#browser-roles");
    await rows.last().locator("summary").click();
    expect(lookups).toEqual([]);
    await rows
      .last()
      .getByRole("button", { name: /Look up this role/ })
      .click();
    await webExpect(rows.last().getByRole("combobox")).toHaveValue("-1");
    expect(lookups.map((x) => x.replace(/\/$/, ""))).toEqual(["/api/v1/jobs/" + older]);
    await mode.uncheck();
    await webExpect(matches).toHaveCount(0);
    await mode.check();
    await webExpect(pair).toHaveValue("1");
    const file = page.waitForEvent("download");
    await rows.first().getByRole("button", { name: "Download selected pairs (TXT)" }).click();
    const text = await readFile(await (await file).path(), "utf8");
    expect(text).toContain("Presented a case study");
    expect(text).toContain("/roles/" + untagged + "/#requirement-" + jobs[0].versionId + "-0");
    expect(text).not.toContain(note);
    expect(text).not.toContain(older);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(note);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await area.fill(note + " edited");
    await webExpect(matches).toHaveCount(0);
    await page.getByRole("button", { name: "Compare examples", exact: true }).click();
    await rows.first().locator("summary").click();
    await webExpect(pair).toHaveValue("-1");
    await other.evaluate((key) => localStorage.removeItem(key), key);
    await webExpect(mode).toHaveCount(0);
    await webExpect(matches).toHaveCount(0);
    await webExpect(area).toHaveValue(note + " edited");
    expect(leaks).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("prioritizes unpaired mandatory requirements and exports public practice without the resume", async () => {
  const requirements: JobDraft["requirements"] = [
    { text: "Write SQL reports", priority: "preferred", skills: ["sql"] },
    { text: "Analyze CSV files with Python", priority: "mandatory", skills: ["python"] },
    { text: "Share findings in weekly meetings", priority: "mandatory", skills: [] },
  ];
  const id = await create(false, true, undefined, { requirements });
  const job = (await (await stack.request("jobs/" + id)).json()).data;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const writes: string[] = [];
    page.on("request", (req) => {
      if (req.method() !== "GET" || req.url().includes("private-line")) writes.push(req.url());
    });
    await page.goto(stack.origin + "/resume/?job=" + id);
    const section = page.getByRole("region", { name: "Review examples without signing in" });
    await section.locator("summary").click();
    await section.getByRole("textbox").fill("Python private-line-1\nSQL private-line-2");
    await section.getByRole("button", { name: "Compare examples" }).click();
    const jump = section.getByRole("button", { name: "Go to the next unpaired requirement" });
    const list = section.getByRole("button", { name: "Download practice list (TXT)" });
    const download = async () => {
      const file = page.waitForEvent("download");
      await list.click();
      const data = await file;
      expect(data.suggestedFilename()).toBe("rolefoundry-requirement-practice.txt");
      const text = await readFile(await data.path(), "utf8");
      expect(text).not.toContain("private-line");
      return text;
    };
    const rows = section.getByRole("listitem");
    await webExpect(section).toContainText("Still to pair · 2 mandatory · 1 preferred");
    await jump.click();
    await webExpect(rows.nth(1)).toBeFocused();
    const all = await download();
    for (const [index, row] of requirements.entries()) {
      expect(all).toContain(row.text);
      expect(all).toContain(
        stack.origin + "/roles/" + id + "/#requirement-" + job.versionId + "-" + index,
      );
      expect(all).toContain(
        stack.origin + (await rows.nth(index).getByRole("link").getAttribute("href")),
      );
    }
    expect(all.indexOf(requirements[1].text)).toBeLessThan(all.indexOf(requirements[0].text));
    expect(all).toContain("/courses/?skill=python");
    await rows.nth(1).getByRole("combobox").selectOption("0");
    await jump.click();
    await webExpect(rows.last()).toBeFocused();
    const only = section.getByRole("checkbox", { name: /Show only required/ });
    await only.check();
    const one = await download();
    expect(one).not.toContain(requirements[1].text);
    expect(one).not.toContain(requirements[0].text);
    expect(one).not.toContain("/courses/?skill=");
    expect(one).toContain("/warmup/?job=" + id + "&version=" + job.versionId + "&requirement=2");
    await rows.last().getByRole("combobox").selectOption("1");
    await webExpect(list).toHaveCount(0);
    await only.uncheck();
    await jump.click();
    await webExpect(rows.first()).toBeFocused();
    await rows.first().getByRole("combobox").selectOption("1");
    await webExpect(jump).toHaveCount(0);
    await rows.first().getByRole("combobox").selectOption("-1");
    await webExpect(jump).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("previews a career focus after sign-in without transferring answers or replacing edits", async () => {
  const member = await stack.member();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const writes: string[] = [];
    context.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        (path.startsWith("/api/v1/") && request.method() !== "GET") ||
        request.url().includes("warmup-private-marker")
      )
        writes.push(path);
    });
    await page.goto(`${stack.origin}/warmup/?path=data-engineering`);
    const answer = page.locator("#warmup-action");
    await answer.fill("warmup-private-marker");
    const popup = context.waitForEvent("page");
    await page.getByRole("link", { name: /Mock interview for this career path/ }).click();
    const interview = await popup;
    interview.setDefaultTimeout(8000);
    const target = `${stack.origin}/interviews/?path=data-engineering`;
    await webExpect(interview).toHaveURL(target);
    await interview.getByRole("link", { name: "Sign in to practice this career path" }).click();
    await webExpect(interview).toHaveURL(`${stack.origin}/account/?returnInterviewPath=data-engineering`);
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
    await interview.reload();
    await interview.getByRole("link", { name: "Continue to this mock interview" }).click();
    await webExpect(interview).toHaveURL(target);
    const roleText = interview.getByLabel("Target role or job description (optional)", { exact: true });
    const preview = interview.locator(".interview-career-offer");
    const language = interview.getByRole("combobox", { name: "Interview language", exact: true });
    await webExpect(preview).toContainText("Data modeling and storage design");
    await webExpect(roleText).toHaveValue("");
    await language.selectOption("ja");
    await webExpect(preview).toContainText("データモデリングと保存設計");
    const apply = preview.getByRole("button", { name: "Use this career focus" });
    await apply.click();
    await webExpect(roleText).toHaveValue(/データモデリングと保存設計/);
    await language.selectOption("zh-TW");
    await webExpect(preview).toContainText("資料建模與儲存設計");
    await webExpect(roleText).toHaveValue(/データモデリングと保存設計/);
    await roleText.fill("My existing description");
    interview.once("dialog", (dialog) => dialog.dismiss());
    await apply.click();
    await webExpect(roleText).toHaveValue("My existing description");
    interview.once("dialog", (dialog) => dialog.accept());
    await apply.click();
    await webExpect(roleText).toHaveValue(/資料建模與儲存設計/);
    expect(await roleText.inputValue()).not.toContain("warmup-private-marker");
    await webExpect(answer).toHaveValue("warmup-private-marker");
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("shares one exact employer observation across a search and its role until a retry or expiry", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/900347";
  const keyword = "Continuity-" + crypto.randomUUID();
  const id = await create(false, true, undefined, { title: keyword, employerUrl });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
    await page.clock.install();
    const calls: string[] = [];
    let unblock!: () => void;
    const gate = new Promise<void>((resolve) => {
      unblock = resolve;
    });
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      calls.push(route.request().url());
      if (calls.length === 1) await gate;
      await route.fulfill({
        json: {
          data: {
            url: calls.length === 3 ? "https://example.invalid/moved" : employerUrl,
            status: calls.length === 2 ? "not-listed" : "listed",
            checkedAt: new Date().toISOString(),
          },
        },
      });
    });
    const search = stack.origin + "/jobs/?q=" + keyword;
    await page.goto(search);
    const card = page.locator("#opening-" + id);
    const details = page.locator(`.catalog-job-card a[href="/roles/${id}/"]`).last();
    await webExpect(card).toBeVisible();
    const check = page.getByRole("button", { name: /Check the employer’s listing/ });
    const badge = page.locator(".opening-status .opening-observation");
    await check.click();
    await webExpect(check).toBeDisabled();
    await details.click();
    await webExpect(page).toHaveURL(stack.origin + "/roles/" + id + "/");
    await webExpect(check).toBeDisabled();
    unblock();
    await webExpect(badge).toContainText("Posting found at the employer");
    expect(calls).toHaveLength(1);
    const observed = await badge.locator("time").getAttribute("datetime");
    const back = page.getByRole("link", { name: "Back to my search" });
    await back.click();
    await webExpect(card).toBeFocused();
    await webExpect(badge.locator("time")).toHaveAttribute("datetime", observed!);
    await check.click();
    await webExpect(badge).toContainText("Posting was not found");
    await details.click();
    await webExpect(back).toBeVisible();
    await webExpect(badge).toContainText("Posting was not found");
    await check.click();
    await webExpect(badge).toContainText("Employer posting could not be checked");
    await back.click();
    await webExpect(card).toBeVisible();
    await webExpect(badge).toContainText("Employer posting could not be checked");
    await page.clock.fastForward(31_000);
    await webExpect(badge).toHaveCount(0);
    await check.click();
    await webExpect(badge).toContainText("Posting found at the employer");
    await page.clock.fastForward(601_000);
    await webExpect(badge).toHaveCount(0);
    await check.click();
    await webExpect(badge).toContainText("Posting found at the employer");
    await page.reload();
    await webExpect(card).toBeVisible();
    await webExpect(badge).toHaveCount(0);
    expect(calls).toHaveLength(5);
    expect(
      await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])),
    ).not.toContain(employerUrl);
  } finally {
    await browser.close();
  }
});

it("keeps quick view on the selected version and returns to the submitted search", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/900643";
  const title = "Quickview-" + crypto.randomUUID();
  const id = await create(false, true, undefined, { employerUrl, title });
  const job = (await (await stack.request("jobs/" + id)).json()).data;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
    const calls: string[] = [];
    await page.route("**/api/v1/jobs/**/availability**", async (route) => {
      calls.push(route.request().url());
      await route.fulfill({
        json: { data: { url: employerUrl, status: "listed", checkedAt: new Date().toISOString() } },
      });
    });
    await page.goto(stack.origin + "/jobs/?q=" + title);
    const button = page.locator("#opening-" + id);
    const dialog = page.getByRole("dialog");
    await button.click();
    await webExpect(dialog).toBeVisible();
    await webExpect(dialog.getByRole("link", { name: /View original opening/ })).toHaveAttribute(
      "href",
      employerUrl,
    );
    await dialog.getByText("Prepare for this role", { exact: true }).click();
    await webExpect(
      dialog.getByRole("link", { name: "Review resume for this role" }),
    ).toHaveAttribute("href", "/resume/?job=" + id);
    const practice = dialog.getByRole("link", { name: /Practice this requirement/ });
    await webExpect(practice).toHaveCount(job.requirements.length);
    await webExpect(practice.first()).toHaveAttribute(
      "href",
      `/warmup/?job=${id}&version=${job.versionId}&requirement=0`,
    );
    const popup = page.waitForEvent("popup");
    await practice.first().click();
    const rehearsal = await popup;
    await webExpect(rehearsal.locator(".warmup-role-offer")).toContainText(
      job.requirements[0].text,
    );
    await rehearsal.close();
    expect(calls).toHaveLength(0);
    await webExpect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Check the employer/ }).click();
    await webExpect(dialog.locator(".opening-observation")).toContainText("Posting found");
    await page.keyboard.press("Escape");
    await webExpect(dialog).toHaveCount(0);
    await webExpect(button).toBeFocused();
    await button.click();
    await dialog.getByRole("link", { name: "Open public role page" }).click();
    await webExpect(page).toHaveURL(stack.origin + "/roles/" + id + "/");
    await webExpect(page.locator(".opening-observation")).toContainText("Posting found");
    await page.getByRole("link", { name: "Back to my search" }).click();
    await webExpect(button).toBeFocused();
    expect(new URL(page.url()).searchParams.get("q")).toBe(title.toLowerCase());
    expect(calls).toHaveLength(1);
  } finally {
    await browser.close();
  }
});

it("keeps writing available but defers warm-up exports until the selected language is ready", async () => {
  const browser = await chromium.launch();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    await page.goto(stack.origin + "/warmup/");
    const action = page.locator("#warmup-action");
    const download = page.getByRole("button", { name: "Download reusable draft (JSON)" });
    const chinese = page.getByRole("button", { name: "中文 繁體中文" });
    await action.fill("Local rehearsal");
    await webExpect(download).toBeEnabled();
    await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
      await gate;
      await route.continue();
    });
    await chinese.click();
    await webExpect(chinese).toHaveAttribute("aria-busy", "true");
    await webExpect(download).toBeDisabled();
    await webExpect(
      page.getByRole("button", { name: "Copy reusable draft (JSON)" }),
    ).toBeDisabled();
    await webExpect(page.getByRole("button", { name: "Download this practice" })).toBeDisabled();
    await action.fill("Revised during translation");
    await page.getByRole("button", { name: "EN English" }).click();
    await webExpect(download).toBeEnabled();
    await chinese.click();
    await webExpect(download).toBeDisabled();
    release();
    await webExpect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
    const file = page.waitForEvent("download");
    await page.getByRole("button", { name: "下載可匯入草稿（JSON）" }).click();
    const data = JSON.parse(await readFile(await (await file).path(), "utf8"));
    expect(data).toMatchObject({
      locale: "zh-TW",
      fields: { action: "Revised during translation" },
    });
  } finally {
    release();
    await browser.close();
  }
});

it("keeps employer questions separate by requirement and language and out of checklist exports", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Optional Python", skills: ["python"], priority: "preferred" },
      { text: "Write SQL joins and audit duplicate keys.", skills: ["sql"], priority: "mandatory" },
    ],
  });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw new Error("not available");
          },
        },
      });
    });
    const requests: string[] = [];
    const marker = "unsent-private-inquiry";
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes(marker)) requests.push(r.url());
    });
    await page.goto(stack.origin + "/roles/" + id + "/");
    const list = page.locator(".role-prep-list");
    const summary = list.locator("summary");
    await summary.click();
    const fields = list.getByRole("combobox");
    await fields.last().selectOption("clarify");
    const panel = list.locator(".role-inquiry").last();
    await panel.locator("button[aria-expanded]").click();
    const text = panel.getByRole("textbox");
    await webExpect(text).toHaveValue(/Write SQL joins.*[\s\S]*work sample/);
    expect(await text.inputValue()).not.toContain("Optional Python");
    await text.fill(marker);
    await panel.getByRole("button", { name: "Copy question" }).click();
    await webExpect(panel.getByRole("status")).toContainText("Copy is unavailable");
    await fields.first().selectOption("clarify");
    const first = list.locator(".role-inquiry").first();
    await first.locator("button[aria-expanded]").click();
    await webExpect(first.getByRole("textbox")).toHaveValue(/Optional Python[\s\S]*after joining/);
    await webExpect(text).toHaveValue(marker);
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(text).toHaveValue(/作品範例/);
    expect((await new AxeBuilder({ page }).include(".role-inquiry").analyze()).violations).toEqual([]);
    await text.fill("繁體中文草稿");
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(text).toHaveValue(/どのような実績/);
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await webExpect(text).toHaveValue(marker);
    const checklist = page.waitForEvent("download");
    await list.getByRole("button", { name: "Download my checklist" }).click();
    expect(await readFile(await (await checklist).path(), "utf8")).not.toMatch(
      /繁體中文草稿|unsent-private-inquiry/,
    );
    await summary.click();
    await summary.click();
    await panel.locator("button[aria-expanded]").click();
    await webExpect(text).toHaveValue(marker);
    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download question (TXT)" }).click();
    expect(await readFile(await (await download).path(), "utf8")).toBe(marker);
    await text.fill(" ");
    await webExpect(panel.getByRole("button", { name: "Copy question" })).toBeDisabled();
    await webExpect(panel.getByRole("button", { name: "Download question (TXT)" })).toBeDisabled();
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.reload();
    await summary.click();
    await webExpect(panel).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("starts a preparation preview from a chosen opening only while the packet is empty", async () => {
  const id = await create(false, true, undefined, {
    title: "Published preview role",
    requirements: [
      { text: "Write Python scripts for CSV files.", priority: "mandatory", skills: ["python"] },
    ],
  });
  const job = (await (await stack.request("jobs/" + id)).json()).data;
  const sample = (await (await stack.request("jobs/" + demo)).json()).data;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 730 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const sent: string[] = [],
      reads: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("draft-marker")) sent.push(r.url());
      if (r.url().includes("/api/v1/jobs/")) reads.push(r.url());
    });
    await page.goto(stack.origin + "/prepare/");
    const panel = page.locator(".packet-picker");
    const title = page.getByLabel("Role title", { exact: true });
    const description = page.getByLabel("Job description", { exact: true });
    await webExpect(panel).toBeVisible();
    expect(reads).toEqual([]);
    await title.fill("draft-marker");
    await webExpect(panel).toHaveCount(0);
    await title.clear();
    await panel.locator("summary").click();
    const select = panel.getByRole("combobox");
    await select.selectOption(job.versionId);
    await webExpect(select.locator(`option[value="${sample.versionId}"]`)).toHaveCount(0);
    await webExpect(panel.getByRole("link", { name: /Review public role/ })).toHaveAttribute(
      "href",
      "/roles/" + id + "/",
    );
    await webExpect(description).toHaveValue("");
    await webExpect(title).toHaveValue("");
    expect((await new AxeBuilder({ page }).include(".packet-picker").analyze()).violations).toEqual(
      [],
    );
    await panel.getByRole("button", { name: "Preview this application packet" }).click();
    await webExpect(
      page.getByRole("heading", { name: "Requirements and evidence", exact: true }),
    ).toBeFocused();
    await webExpect(panel).toHaveCount(0);
    await webExpect(title).toHaveValue(job.title);
    await webExpect(description).toHaveValue(/Mandatory: Write Python scripts for CSV files\./);
    expect(await description.inputValue()).toContain(job.sources[0].url);
    await webExpect(page.getByLabel("Confirmed resume version", { exact: true })).toHaveValue("");
    expect(sent).toEqual([]);
    expect(reads).toHaveLength(1);
    expect(page.url()).toBe(stack.origin + "/prepare/");
  } finally {
    await browser.close();
  }
});

it("checks older direct listings on request and keeps missing roles out of company skill practice", async () => {
  const employerUrl = "https://job-boards.greenhouse.io/example/jobs/668881";
  const title = "Review old link " + crypto.randomUUID();
  const id = await create(false, true, undefined, { employerUrl, title });
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now()-interval '9 days' where job_id=$1",
    [id],
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 820 },
      reducedMotion: "reduce",
    });
    const statuses = ["not-listed", "unavailable", "listed"];
    let index = 0;
    await page.route("**/api/v1/jobs/**/availability**", (route) =>
      route.fulfill({
        json: {
          data: {
            url: employerUrl,
            status: statuses[index++],
            checkedAt: "2026-12-13T00:02:00.000Z",
          },
        },
      }),
    );
    await page.goto(stack.origin + "/jobs/companies/?" + new URLSearchParams({ q: title }));
    const main = page.locator("main");
    const check = main.getByRole("button", { name: /Check the employer’s listing/ });
    const skills = main.getByText("Which skills do these companies require?");
    await webExpect(check).toBeVisible();
    await webExpect(skills).toBeVisible();
    expect(index).toBe(0);
    await check.click();
    await webExpect(skills).toHaveCount(0);
    await webExpect(main.getByText(/Listings absent from employer boards/)).toBeVisible();
    await webExpect(main.getByRole("link", { name: title, exact: true })).toHaveAttribute(
      "href",
      "/roles/" + id + "/",
    );
    await check.click();
    await webExpect(check).toBeEnabled();
    await webExpect(skills).toHaveCount(0);
    await check.click();
    await webExpect(skills).toBeVisible();
    expect(index).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});

it("expands local matching across anonymous pages and preserves private examples through revisions", async () => {
  const seed = (await (await stack.request("jobs/" + role)).json()).data;
  const jobs = Array.from({ length: 6 }, (_, i) => ({
    ...seed,
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    title: "Pipeline developer " + i,
    location: i === 5 ? "Taipei, Taiwan" : "Tokyo",
    requirements: [
      {
        ...seed.requirements.find((r: { skills: string[] }) => r.skills.includes("python")),
        priority: "mandatory",
        text: "Use Python for reporting",
        skills: i === 3 ? ["python", "sql"] : ["python"],
        skillLabels: { python: "Python", sql: "SQL" },
      },
    ],
  }));
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await ctx.newPage();
    const requests: string[] = [],
      leaks: string[] = [];
    page.on("request", (req) => {
      if (req.method() !== "GET" || req.url().includes("private-marker")) leaks.push(req.url());
    });
    let step = 0;
    await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
      const url = new URL(route.request().url());
      requests.push(url.search);
      step++;
      if (step === 2)
        return route.fulfill({
          status: 503,
          json: { error: { code: "RF_UNAVAILABLE", message: "Fixture outage" } },
        });
      const data =
        step === 1
          ? jobs.slice(0, 1)
          : step === 3
            ? [jobs[1]]
            : step === 4
              ? jobs.slice(0, 3)
              : [jobs[2], ...jobs.slice(3)];
      return route.fulfill({
        json: {
          data,
          revision: step === 1 ? 10 : 11,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
          nextCursor: step === 1 ? "initial" : step === 4 ? "next" : null,
        },
      });
    });
    await page.goto(stack.origin + "/resume/");
    const area = page.getByRole("region", { name: "Find roles from my examples" });
    const field = area.getByRole("textbox");
    await field.fill("Automated reports with Python private-marker");
    await area.getByRole("button", { name: "Find roles from my examples" }).click();
    const cards = area.getByRole("article");
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards.first()).toContainText("Pipeline developer 0");
    expect(requests).toEqual(["?limit=20"]);
    await area.getByText("Filter by location or workplace").click();
    const location = area.getByRole("searchbox");
    await location.fill("臺北");
    await webExpect(cards).toHaveCount(0);
    await area.getByRole("button", { name: "Compare more public jobs" }).click();
    await area.getByRole("button", { name: "Retry loading jobs" }).click();
    await webExpect(area).toContainText("The catalog changed");
    await webExpect(area).toContainText("Compared 1 public roles");
    await area.getByRole("button", { name: "Restart job search" }).click();
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards.first()).toContainText("Pipeline developer 5");
    await webExpect(area).toContainText("Compared 6 public roles");
    await webExpect(location).toHaveValue("臺北");
    await area.getByRole("button", { name: "Reset filters" }).click();
    await webExpect(cards).toHaveCount(3);
    await cards.first().locator("summary").click();
    await webExpect(cards.first().getByRole("checkbox")).toHaveCount(0);
    await cards.first().getByRole("combobox").first().selectOption("0");
    await area.getByRole("button", { name: "Next matches" }).click();
    await webExpect(cards.first()).toContainText("Pipeline developer 3");
    await webExpect(cards.first()).toContainText("Other required tags · SQL");
    await webExpect(area.getByRole("link", { name: /Compare these roles/ })).toHaveAttribute(
      "href",
      "/compare/?jobs=" +
        jobs
          .slice(3)
          .map((j) => j.id)
          .join(","),
    );
    await area.getByRole("button", { name: "Previous matches" }).click();
    await webExpect(cards.first().getByRole("combobox").first()).toHaveValue("0");
    await webExpect(area.getByRole("textbox")).toHaveValue(
      "Automated reports with Python private-marker",
    );
    expect(requests.map((q) => Object.fromEntries(new URLSearchParams(q)))).toEqual([
      { limit: "20" },
      { limit: "50", cursor: "initial" },
      { limit: "50", cursor: "initial" },
      { limit: "50" },
      { limit: "50", cursor: "next" },
    ]);
    expect(leaks).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
}, 60000);

it("resumes the saved checklist from home without persisting typed questions or overwriting a newer tab", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Build a Python package", skills: ["python"], priority: "mandatory" },
      { text: "Ask about rotating shifts", skills: [], priority: "preferred" },
    ],
  });
  const job = (await (await stack.request(`jobs/${id}`)).json()).data;
  const path = "/roles/" + id + "/#preparation-checklist";
  const key = "rolefoundry:browser-roles:v1";
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    const read = () => page.evaluate((k) => localStorage.getItem(k), key);
    const marker = "private-checklist-draft";
    const api: string[] = [];
    await page.goto(stack.origin + path);
    const list = page.locator("#preparation-checklist");
    const fields = list.getByRole("combobox");
    await webExpect(fields).toHaveCount(2);
    page.on("request", (request) => {
      if (request.url().includes(marker) || new URL(request.url()).pathname.startsWith("/api/v1/"))
        api.push(request.url());
    });
    await fields.first().selectOption("practice");
    await fields.last().selectOption("clarify");
    const inquiry = list.locator(".role-inquiry");
    await inquiry.locator("button[aria-expanded]").click();
    await inquiry.getByRole("textbox").fill(marker);
    expect(await read()).toBeNull();
    await list.getByRole("button", { name: "Save role and choices in this browser" }).click();
    await webExpect(list).toContainText("Choices saved in this browser");
    expect(JSON.parse((await read())!)).toEqual([
      {
        id,
        versionId: job.versionId,
        title: job.title,
        company: job.company,
        checklist: ["practice", "clarify"],
      },
    ]);
    expect(api).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.goto(stack.origin + "/");
    await page.getByRole("link", { name: "Continue saved preparation" }).click();
    const saved = page.locator("#browser-roles");
    await webExpect(saved).toContainText("2 of 2 reviewed · 1 to practice");
    const resume = saved.getByRole("link", { name: /Resume checklist/ });
    await webExpect(resume).toHaveAttribute("href", path);
    await resume.click();
    await webExpect(fields.first()).toHaveValue("practice");
    await webExpect(fields.last()).toHaveValue("clarify");
    await inquiry.locator("button[aria-expanded]").click();
    await webExpect(inquiry.getByRole("textbox")).not.toHaveValue(marker);
    await fields.first().selectOption("example");
    const other = await context.newPage();
    await other.goto(stack.origin + path);
    const second = other.locator("#preparation-checklist");
    await webExpect(second.getByRole("combobox").first()).toHaveValue("practice");
    await second.getByRole("combobox").first().selectOption("clarify");
    await second.getByRole("button", { name: "Update saved choices" }).click();
    await webExpect(list.getByRole("button", { name: "Load latest choices" })).toBeVisible();
    await webExpect(fields.first()).toHaveValue("example");
    await list.getByRole("button", { name: "Load latest choices" }).click();
    await webExpect(fields.first()).toHaveValue("clarify");
    page.once("dialog", (d) => d.accept());
    await list.getByRole("button", { name: "Clear saved choices" }).click();
    await webExpect(fields.first()).toHaveValue("later");
    expect(JSON.parse((await read())!)).toEqual([
      { id, versionId: job.versionId, title: job.title, company: job.company },
    ]);
    await page.goto(stack.origin + "/");
    await webExpect(page.getByRole("link", { name: "Continue saved preparation" })).toHaveCount(0);
  } finally {
    await browser.close();
  }
}, 60000);

it("updates only the saved practice choice from a confirmed rehearsal and opens the next required item", async () => {
  const id = await create(false, true, undefined, {
    requirements: [
      { text: "Write SQL joins and audit duplicate keys.", skills: ["sql"], priority: "preferred" },
      { text: "Discuss project tradeoffs", skills: [], priority: "mandatory" },
      { text: "Build an AI prototype", skills: [], priority: "mandatory" },
      { text: "Confirm availability", skills: [], priority: "mandatory" },
    ],
  });
  const job = (await (await stack.request("jobs/" + id)).json()).data;
  const key = "rolefoundry:browser-roles:v1";
  const target = (i: number) => "?job=" + id + "&version=" + job.versionId + "&requirement=" + i;
  const path = "/roles/" + id + "/#preparation-checklist";
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const listing = await context.newPage();
    await listing.goto(stack.origin + path);
    const fields = listing.locator("#preparation-checklist ol select");
    for (const i of [0, 1, 2]) await fields.nth(i).selectOption("practice");
    await fields.nth(3).selectOption("clarify");
    await listing.getByRole("button", { name: "Save role and choices in this browser" }).click();
    const read = async () =>
      JSON.parse((await listing.evaluate((k) => localStorage.getItem(k), key))!)[0];
    const original = await read();
    const page = await context.newPage();
    for (const href of [
      "/courses/practice/sql-analytics/" + target(0),
      "/courses/ai-product-pilot/" + target(2),
    ]) {
      await page.goto(stack.origin + href);
      const back = page.getByRole("link", { name: /Resume checklist/ });
      await webExpect(back).toHaveAttribute("href", path);
      await webExpect(back).toHaveAttribute("target", "_blank");
    }
    await page.goto(stack.origin + "/warmup/" + target(1));
    const panel = page.getByRole("region", { name: "Preparation checklist" });
    const accept = page.getByRole("button", { name: "Use this role for practice" });
    await webExpect(accept).toBeVisible();
    await webExpect(panel).toHaveCount(0);
    await accept.click();
    const mark = panel.getByRole("button", { name: "Mark this requirement as having an example" });
    await webExpect(mark).toBeDisabled();
    const requests: string[] = [];
    page.on("request", (r) => {
      if (
        r.method() !== "GET" ||
        r.url().includes("local-answer-") ||
        new URL(r.url()).pathname.startsWith("/api/v1/")
      )
        requests.push(r.url());
    });
    await page.locator("#warmup-action").fill("local-answer-action");
    await webExpect(mark).toBeDisabled();
    await page.locator("#warmup-evidence").fill("local-answer-evidence");
    await webExpect(mark).toBeEnabled();
    expect(await read()).toEqual(original);
    await mark.click();
    await webExpect(fields.nth(1)).toHaveValue("example");
    await webExpect(panel).toContainText("Still to practice: 2");
    expect(await read()).toEqual({
      ...original,
      checklist: ["practice", "example", "practice", "clarify"],
    });
    await webExpect(panel.getByRole("link", { name: /Practice this requirement/ })).toHaveAttribute(
      "href",
      "/warmup/" + target(2),
    );
    await webExpect(panel.getByRole("link", { name: /Resume checklist/ })).toHaveAttribute(
      "href",
      path,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (
        await new AxeBuilder({ page })
          .include('section[aria-label="Preparation checklist"]')
          .analyze()
      ).violations,
    ).toEqual([]);
    await panel.getByRole("button", { name: "Move back to practice" }).click();
    await webExpect(fields.nth(1)).toHaveValue("practice");
    expect(await read()).toEqual(original);
    await webExpect(page.locator("#warmup-evidence")).toHaveValue("local-answer-evidence");
    await page.getByLabel("Focus on one published requirement").selectOption("3");
    await webExpect(panel).toHaveCount(0);
    await page.getByLabel("Focus on one published requirement").selectOption("1");
    await webExpect(panel).toHaveCount(1);
    await listing.evaluate((k) => {
      const rows = JSON.parse(localStorage.getItem(k)!);
      rows[0].versionId = crypto.randomUUID();
      localStorage.setItem(k, JSON.stringify(rows));
    }, key);
    await webExpect(panel).toHaveCount(0);
    expect(requests).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60000);

it("displays concurrent experience floors and links alternatives to their exact wording", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    for (const [text, years] of [
      ["7+ years of ML experience, including 2 years as a technical lead", 7],
      ["2 years of industry experience or a PhD", null],
    ] as const) {
      const id = await create(false, true, undefined, {
        experienceYears: 2,
        requirements: [
          { text: "10 years of management is preferred", skills: [], priority: "preferred" },
          { text, skills: [], priority: "mandatory" },
        ],
      });
      const job = (await (await stack.request("jobs/" + id)).json()).data;
      expect(job.conditions.experienceYears).toBe(years);
      await page.goto(stack.origin + "/roles/" + id + "/");
      const link = page.getByRole("link", { name: "Read experience requirement 2" });
      const term = page.locator("dd").filter({ has: link });
      await webExpect(term).toContainText(
        years === null ? "Check the original wording" : "7 years stated by the source",
      );
      const anchor = "#requirement-" + job.versionId + "-1";
      await webExpect(link).toHaveAttribute("href", anchor);
      await webExpect(
        page.getByRole("link", { name: "Read experience requirement 1" }),
      ).toHaveCount(0);
      await link.click();
      await webExpect(page.locator(anchor)).toContainText(text);
      await webExpect(page.locator(anchor)).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  } finally {
    await browser.close();
  }
}, 60000);

it("shares just one public requirement and keeps the job and posting within reach on mobile", async () => {
  const id = await create(false, true, "Review model drift with a team");
  const job = (await (await stack.request("jobs/" + id)).json()).data;
  const fragment = "#requirement-" + job.versionId + "-1";
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 740 },
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    page.setDefaultTimeout(8000);
    await page.goto(stack.origin + "/roles/" + id + "/?q=private" + fragment);
    const target = page.locator(fragment);
    await webExpect(target).toBeFocused();
    const context = target.locator(".requirement-context");
    await webExpect(context).toContainText(prefix);
    await webExpect(context).toContainText(job.title);
    await webExpect(page.locator(".requirement-context")).toHaveCount(1);
    const source = context.getByRole("link", { name: /Open source posting/ });
    await webExpect(source).toHaveAttribute("href", "https://jobs.test.invalid/authored");
    await webExpect(source).toHaveAttribute("rel", "noopener noreferrer");
    await webExpect(source).toBeInViewport();
    await target.getByRole("button", { name: "Copy link to this requirement" }).click();
    await webExpect(target.getByRole("status")).toHaveText("Requirement link copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "https://rolefoundry.vercel.app/roles/" + id + "/" + fragment,
    );
    await context.getByRole("link", { name: "Role overview" }).click();
    await webExpect(page.locator("#role-overview")).toBeFocused();
    await webExpect(page.locator(".requirement-context")).toHaveCount(0);
    await page.goBack();
    await webExpect(target).toBeFocused();
    await webExpect(context).toBeInViewport();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    const first = page.locator(".public-role-requirement").first();
    await first.getByRole("button", { name: "Copy link to this requirement" }).click();
    const manual = first.getByLabel("Copy this requirement link manually");
    await webExpect(manual).toBeFocused();
    await webExpect(manual).toHaveValue(
      "https://rolefoundry.vercel.app/roles/" + id + "/#requirement-" + job.versionId + "-0",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.goto(stack.origin + "/roles/" + id + "/#requirement-" + crypto.randomUUID() + "-1");
    await webExpect(page.locator("#requirements")).toBeFocused();
    await webExpect(page.locator(".requirement-context")).toHaveCount(0);
    await page.goto(stack.origin + "/roles/" + demo + "/");
    await webExpect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await webExpect(
      page.getByRole("button", { name: "Copy link to this requirement" }),
    ).toHaveCount(0);
  } finally {
    await browser.close();
  }
}, 45000);
