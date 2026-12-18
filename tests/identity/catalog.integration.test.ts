import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { readFile } from "node:fs/promises";
import { chromium, expect as webExpect, type Page } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { applicationAgenda } from "../../src/modules/applications/agenda";
import { applicationSchema } from "../../src/modules/applications/model";
import { publicationFields, type JobDraft, type PublishedJob } from "../../src/modules/jobs/model";
import locationAliases from "../../src/modules/jobs/location-aliases.json";
import { locationMatches } from "../../src/modules/jobs/location";
import { careerPaths } from "../../src/modules/jobs/specializations";
import { emptyRadarPreferences } from "../../src/modules/outcomes/radar";
vi.mock("server-only", () => ({}));
let stack: LocalFixtures, admin: LocalMember, owner: LocalMember, other: LocalMember;
const prefix = `rf-cat-${crypto.randomUUID()}`;

// These two flows assert exact counts for newly published fixtures. Other suites can
// add unrelated rows to the same DB. Avoid depending on where they fall in the scan.
// Restrict only broad scans to this fixture set while retaining real list requests,
// cursor validation, source metadata and the client-side preference checks.
async function scopeRadarFixtures(page: Page, fixture: string) {
  await page.route(
    (url) =>
      /^\/api\/v1\/jobs\/?$/.test(url.pathname) &&
      url.searchParams.get("limit") === "50" &&
      !url.searchParams.has("q"),
    (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set("q", fixture);
      return route.continue({ url: url.href });
    },
  );
}

let sequence = 0;
const baseJob: JobDraft = {
  canonicalKey: "",
  company: prefix,
  title: "AI application engineer",
  track: "Engineering & data",
  specialization: "ai-llm-applications",
  location: "Taipei",
  workplace: "Remote",
  level: "Mid",
  salary: null,
  summary: "A fictional local test opening for retrieval work.",
  responsibilities: ["Build reliable retrieval workflows"],
  requirements: [
    { text: "Use Python to build an API", priority: "mandatory", skills: ["python"] },
    { text: "Explore retrieval evaluation", priority: "preferred", skills: ["rag", "evaluation"] },
  ],
  conditions: { workAuthorization: null, education: null, experienceYears: null },
  expiresAt: null,
};
async function source(fields: readonly string[] = publicationFields, isDemo = true) {
  const response = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-${++sequence}`,
    publisher: "Local fixture publisher",
    authorizationBasis: "Authored fictional data for isolated integration tests; no live openings.",
    rightsSummary: "Fictional test fixture, not a real recruiting opportunity.",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: fields,
    isDemo,
  });
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}
async function draft(overrides: Partial<JobDraft> = {}, sourceId?: string) {
  const job = {
    ...baseJob,
    ...overrides,
    canonicalKey: overrides.canonicalKey || `${prefix}-${++sequence}`,
  };
  const id = sourceId || (await source());
  const response = await stack.request("admin/catalog/jobs", admin, "POST", {
    job,
    source: {
      sourceId: id,
      externalId: `external-${++sequence}`,
      url: `https://jobs.test.invalid/${sequence}`,
    },
  });
  expect(response.status).toBe(201);
  return { ...(await response.json()).data, job, sourceId: id } as {
    id: string;
    revision: number;
    job: JobDraft;
    sourceId: string;
  };
}
async function transition(job: { id: string; revision: number }, status: string) {
  const response = await stack.request(`admin/catalog/jobs/${job.id}/status`, admin, "POST", {
    expectedRevision: job.revision,
    status,
  });
  expect(response.status).toBe(200);
  const result = (await response.json()).data;
  job.revision = result.revision;
  return result;
}
async function published(overrides: Partial<JobDraft> = {}, sourceId?: string) {
  const job = await draft(overrides, sourceId);
  await transition(job, "review");
  await transition(job, "published");
  return job;
}
async function find(id: string) {
  return stack.request(`jobs/${id}`);
}
async function search(input: Record<string, string | number> = {}) {
  return stack.request(
    `jobs?${new URLSearchParams(Object.entries({ q: prefix, ...input }).map(([key, value]) => [key, String(value)]))}`,
  );
}
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
  owner = await stack.member();
  other = await stack.member(true);
});
afterAll(async () => {
  if (!stack) return;
  const { rows } = await stack.sql.query("select id from public.jobs where canonical_key like $1", [
    `${prefix}%`,
  ]);
  const ids = rows.map((row) => row.id);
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
  await stack.sql.query("delete from public.catalog_audit where actor_id=any($1::uuid[])", [
    stack.users.map((user) => user.id),
  ]);
  await stack.sql.query("delete from public.sources where name like $1", [`${prefix}%`]);
  await stack.sql.query(
    "delete from public.companies where name=$1 and not exists(select 1 from public.jobs where company_id=public.companies.id)",
    [prefix],
  );
  await stack.close();
});
describe("module 03 published catalog and private bookmarks", () => {
  it("widens only the skill in an empty Radar preview without saving it", async () => {
    const query = `Radar skill recovery ${crypto.randomUUID()}`;
    const publisher = await source(publicationFields, false);
    const requirements = [
      { text: "Prototype a retrieval pipeline", priority: "preferred", skills: ["rag"] },
    ] satisfies JobDraft["requirements"];
    const salary = { min: 100000, max: 120000, currency: "USD", interval: "year" } as const;
    const fit = `${query} Taiwan match`;
    await published({ title: fit, requirements, location: "Taipei, Taiwan", salary }, publisher);
    await published(
      { title: `${query} other location`, requirements, location: "Tokyo, Japan", salary },
      publisher,
    );
    await published(
      {
        title: `${query} lower salary`,
        requirements,
        location: "Taipei, Taiwan",
        salary: { ...salary, min: 70000, max: 80000 },
      },
      publisher,
    );
    const member = await stack.member();
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addCookies(
        member.cookie.split("; ").map((entry) => {
          const separator = entry.indexOf("=");
          return {
            name: entry.slice(0, separator),
            value: entry.slice(separator + 1),
            url: stack.origin,
          };
        }),
      );
      const page = await context.newPage();
      const params = new URLSearchParams({
        from: "job-search",
        q: query,
        location: "Taiwan",
        requiredSkill: "rag",
      });
      await page.goto(`${stack.origin}/radar/?${params}`);
      await page.getByRole("button", { name: "Use these filters", exact: true }).click();
      const location = page.getByLabel("Preferred location phrase");
      const minimum = page.getByLabel("Minimum advertised salary");
      await minimum.fill("90000");
      await page.getByRole("button", { name: "Find my shortlist", exact: true }).click();
      const shortlist = page.getByRole("region", { name: "Radar shortlist" });
      const alternative = shortlist.getByRole("button", {
        name: "Search roles with this preferred skill",
        exact: true,
      });
      await webExpect(alternative).toBeVisible();
      await webExpect(shortlist.locator(".catalog-job-card")).toHaveCount(0);

      await location.fill("Kyoto");
      const keep = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
      await Promise.all([keep, alternative.click()]);
      await webExpect(location).toHaveValue("Kyoto");
      const replace = page.waitForEvent("dialog").then((dialog) => dialog.accept());
      await Promise.all([replace, alternative.click()]);
      await webExpect(shortlist).toBeFocused();
      await webExpect(location).toHaveValue("Taiwan");
      await webExpect(minimum).toHaveValue("90000");
      await webExpect(page.getByLabel("Skill to match", { exact: true })).toHaveValue("rag");
      await webExpect(page.getByLabel("Skill priority", { exact: true })).toHaveValue("preferred");
      await webExpect(shortlist.locator(".catalog-job-card")).toHaveCount(1);
      await webExpect(shortlist.getByRole("button", { name: fit, exact: true })).toBeVisible();
      const stored = await stack.request("outcomes/radar", member);
      expect((await stored.json()).data).toMatchObject({ preferences: null, revision: 0 });
    } finally {
      await browser.close();
    }
  });

  it("opens the exact published requirement for a Radar skill in a fresh practice tab", async () => {
    const title = `Radar practice ${crypto.randomUUID()}`;
    const requirements = [
      { text: "Optimize a SQL query", priority: "mandatory", skills: ["sql"] },
      { text: "Optional RAG experiments", priority: "preferred", skills: ["rag"] },
      { text: "Validate retrieval and citation accuracy", priority: "mandatory", skills: ["rag"] },
      { text: "Build an evaluation dashboard", priority: "preferred", skills: ["evaluation"] },
    ] satisfies JobDraft["requirements"];
    const fixture = await published(
      { title, requirements },
      await source(publicationFields, false),
    );
    const role = (await (await find(fixture.id)).json()).data as PublishedJob;
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      for (const [key, skill, index, label] of [
        ["requiredSkill", "rag", 2, "RAG & retrieval"],
        ["preferredSkill", "evaluation", 3, "AI evaluation"],
      ] as const) {
        const page = await context.newPage();
        const search = new URLSearchParams({ q: title, [key]: skill });
        await page.goto(`${stack.origin}/jobs/?${search}`);
        await page.getByRole("link", { name: "Preview in job radar", exact: true }).click();
        await page.getByRole("button", { name: "Use these filters", exact: true }).click();
        const shortlist = page.getByRole("region", { name: "Radar shortlist" });
        await webExpect(shortlist.locator(".catalog-job-card")).toHaveCount(1);
        const practice = shortlist.getByRole("link", {
          name: `Practice ${label} for this role · Opens in a new tab`,
        });
        const href = `/warmup/?job=${role.id}&version=${role.versionId}&requirement=${index}`;
        await webExpect(practice).toHaveAttribute("href", href);
        await webExpect(practice).toHaveAttribute("rel", "noopener noreferrer");
        const radarUrl = page.url();
        const opened = page.waitForEvent("popup");
        await practice.click();
        const warmup = await opened;
        await webExpect(warmup).toHaveURL(stack.origin + href);
        await warmup
          .getByRole("button", { name: "Use this role for practice", exact: true })
          .click();
        await webExpect(warmup.getByLabel("Focus on one published requirement")).toHaveValue(
          String(index),
        );
        await webExpect(warmup.locator("p.warmup-role-requirement")).toHaveText(
          requirements[index].text,
        );
        await webExpect(
          warmup
            .getByRole("region", { name: "Learn for this requirement" })
            .locator(`a[href="/courses/?skill=${skill}"]`),
        ).toBeVisible();
        await webExpect(page).toHaveURL(radarUrl);
        const notes = warmup.getByLabel("Outcome and supporting evidence", { exact: true });
        const personal = "I kept these notes in the rehearsal tab.";
        await notes.fill(personal);
        const returnLink = warmup.getByRole("link", {
          name: "View this requirement in the posting",
          exact: true,
        });
        const exactHash = `#requirement-${role.versionId}-${index}`;
        await webExpect(returnLink).toHaveAttribute("href", `/roles/${role.id}/${exactHash}`);
        const returnTab = warmup.waitForEvent("popup");
        await returnLink.click();
        const posting = await returnTab;
        await webExpect(posting).toHaveURL(`${stack.origin}/roles/${role.id}/${exactHash}`);
        const postingRequirement = posting.getByRole("group", {
          name: requirements[index].text,
          exact: true,
        });
        await webExpect(postingRequirement).toHaveAttribute("aria-current", "location");
        await webExpect(postingRequirement).toBeFocused();

        const staleHash = `#requirement-${crypto.randomUUID()}-${index}`;
        const fallback = posting.getByText(
          /This link no longer identifies a published requirement/,
        );
        const heading = posting.getByRole("heading", { name: "Requirements", exact: true });
        await posting.bringToFront();
        await posting.evaluate((hash) => {
          location.hash = hash;
        }, staleHash);
        await webExpect(posting).toHaveURL(`${stack.origin}/roles/${role.id}/${staleHash}`);
        await webExpect(fallback).toBeVisible();
        await webExpect(heading).toBeFocused();
        await posting.goBack();
        await webExpect(postingRequirement).toHaveAttribute("aria-current", "location");

        const staleBookmark = await context.newPage();
        await staleBookmark.goto(`${stack.origin}/roles/${role.id}/${staleHash}`);
        await webExpect(
          staleBookmark.getByText(/This link no longer identifies a published requirement/),
        ).toBeVisible();
        await webExpect(
          staleBookmark.getByRole("heading", { name: "Requirements", exact: true }),
        ).toBeFocused();
        await staleBookmark.close();
        await webExpect(notes).toHaveValue(personal);
        await posting.close();
        await warmup.close();
        await page.close();
      }
    } finally {
      await browser.close();
    }
  });

  it("prepares private interviewer questions for an exact published requirement", async () => {
    const title = `Interviewer questions ${crypto.randomUUID()}`;
    const fixture = await published({ title }, await source(publicationFields, false));
    const role = (await (await find(fixture.id)).json()).data as PublishedJob;
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.grantPermissions(["clipboard-read", "clipboard-write"], {
        origin: stack.origin,
      });
      const page = await context.newPage();
      const writes: string[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith("/api/v1/") && request.method() !== "GET")
          writes.push(request.url());
      });
      await page.goto(`${stack.origin}/roles/${role.id}/#requirement-${role.versionId}-1`);
      const panel = page.locator("details.interviewer-questions");
      await panel.locator("summary").click();
      const selected = panel.getByLabel("Requirement to discuss");
      await webExpect(selected).toHaveValue("1");
      const success = panel.getByLabel("Success in the role");
      await webExpect(success).toHaveValue(/preferred skill/);
      const privateDraft = "What is one evaluation decision a new engineer would own?";
      await success.fill(privateDraft);
      await selected.selectOption("0");
      await webExpect(success).toHaveValue(/first 90 days/);
      await panel.getByRole("button", { name: "Copy questions" }).click();
      await webExpect(panel.getByRole("status")).toHaveText("Questions copied.");
      const clipboard = await page.evaluate(() => navigator.clipboard.readText());
      expect(clipboard).toContain(baseJob.requirements[0].text);
      expect(clipboard).not.toContain(privateDraft);
      await selected.selectOption("1");
      await webExpect(success).toHaveValue(privateDraft);
      const download = page.waitForEvent("download");
      await panel.getByRole("button", { name: "Download questions" }).click();
      const artifact = await download;
      expect(artifact.suggestedFilename()).toBe("rolefoundry-interviewer-questions.txt");
      const text = await readFile((await artifact.path())!, "utf8");
      expect(text).toContain(title);
      expect(text).toContain(baseJob.requirements[1].text);
      expect(text).toContain(privateDraft);
      expect(text).not.toContain(baseJob.requirements[0].text);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.reload();
      await panel.locator("summary").click();
      await webExpect(success).toHaveValue(/preferred skill/);
      expect(writes).toEqual([]);
    } finally {
      await browser.close();
    }
  });

  it("filters by canonical skills on mandatory published requirements before paging", async () => {
    const title = `Required skill focus ${crypto.randomUUID()}`;
    const fixture = { title, company: "Required skill fixture" };
    const required = { text: "Build a retriever", priority: "mandatory" as const, skills: ["rag"] };
    const preferred = { ...required, priority: "preferred" as const };
    const first = await published({ ...fixture, requirements: [required] });
    const second = await published({ ...fixture, requirements: [required, preferred] });
    const preferredOnly = await published({ ...fixture, requirements: [preferred] });
    await draft({ ...fixture, requirements: [required] });
    const request = { q: title, requiredSkill: "rag", limit: 1 };
    const response = await search(request);
    expect(response.status).toBe(200);
    const page = await response.json();
    expect(page.appliedFilters.requiredSkill).toBe("rag");
    expect(page.data).toHaveLength(1);
    expect(page.counts["ai-llm-applications"]).toBe(2);
    expect(page.nextCursor).toBeTruthy();
    const end = await (await search({ ...request, cursor: page.nextCursor })).json();
    expect(new Set([...page.data, ...end.data].map((item: PublishedJob) => item.id))).toEqual(
      new Set([first.id, second.id]),
    );
    expect(end.nextCursor).toBeNull();
    expect(
      (await search({ ...request, requiredSkill: "python", cursor: page.nextCursor })).status,
    ).toBe(400);
    expect((await search({ ...request, requiredSkill: "invalid skill" })).status).toBe(400);
    expect(
      (await (await search({ ...request, requiredSkill: "missing.canonical.skill" })).json()).data,
    ).toEqual([]);
    const invalid = await stack.privileged.rpc("catalog_search_jobs", {
      p_filters: { requiredSkill: 42 },
    });
    expect(invalid.error?.message).toContain("RF_INVALID_INPUT");
    const preferredPage = await (await search({ q: title, preferredSkill: "rag" })).json();
    expect(preferredPage.appliedFilters.preferredSkill).toBe("rag");
    expect(preferredPage.data.map((item: PublishedJob) => item.id)).toEqual([preferredOnly.id]);
    expect((await search({ q: title, requiredSkill: "rag", preferredSkill: "rag" })).status).toBe(
      400,
    );
    const both = await stack.privileged.rpc("catalog_search_jobs", {
      p_filters: { requiredSkill: "rag", preferredSkill: "rag" },
    });
    expect(both.error?.message).toContain("RF_INVALID_INPUT");
  });

  it("offers a preferred-skill result from an empty mandatory search without changing location or level", async () => {
    const title = `Skill recovery ${crypto.randomUUID()}`;
    const fixture = { title, company: "Preferred skill recovery fixture" };
    const policy = await source(publicationFields, false);
    const preferred = {
      text: "Agent workflows are a plus",
      priority: "preferred" as const,
      skills: ["agents"],
    };
    const required = {
      ...preferred,
      text: "Build agent workflows",
      priority: "mandatory" as const,
    };
    const match = await published(
      { ...fixture, location: "Tokyo", requirements: [preferred] },
      policy,
    );
    const elsewhere = await published(
      { ...fixture, location: "Singapore", requirements: [preferred] },
      policy,
    );
    const mandatory = await published(
      { ...fixture, location: "Singapore", requirements: [required] },
      policy,
    );
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const writes: string[] = [];
      page.on("request", (request) => {
        if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method()))
          writes.push(request.url());
      });
      await page.goto(
        `${stack.origin}/jobs/?${new URLSearchParams({
          q: title,
          requiredSkill: "agents",
          location: "Tokyo",
          level: "Mid",
        })}`,
      );
      await webExpect(
        page.getByRole("heading", { name: "No published roles match these filters" }),
      ).toBeVisible();
      const recovery = page.getByRole("region", { name: "Other published roles" });
      await webExpect(
        recovery.getByRole("heading", { name: "Roles listing this skill as a plus" }),
      ).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${match.id}/"]`)).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${elsewhere.id}/"]`)).toHaveCount(0);
      await webExpect(recovery.locator(`a[href="/roles/${mandatory.id}/"]`)).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get("requiredSkill")).toBe("agents");
      await recovery.getByRole("link", { name: "Search roles with this preferred skill" }).click();
      await webExpect(page.getByLabel("Preferred skill", { exact: true })).toHaveValue("agents");
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("Tokyo");
      await webExpect(page.getByLabel("Level", { exact: true })).toHaveValue("Mid");
      await webExpect(
        page.locator(`.catalog-job-card a[href="/roles/${match.id}/"]`),
      ).toBeVisible();
      const filters = new URL(page.url()).searchParams;
      expect(filters.get("preferredSkill")).toBe("agents");
      const row = page.locator(".catalog-job-card .catalog-skill-links");
      await webExpect(row.getByText("Preferred skill", { exact: true })).toBeVisible();
      await webExpect(row.getByText("Required skills", { exact: true })).toHaveCount(0);
      await webExpect(row.getByRole("link")).toHaveAttribute(
        "href",
        new RegExp(`^/roles/${match.id}/#requirement-[a-f0-9-]+-0$`),
      );
      expect(filters.has("requiredSkill")).toBe(false);
      expect(writes).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    } finally {
      await browser.close();
    }
  });

  it("surfaces the searched skill on compact cards and jumps to the first exact mandatory requirement", async () => {
    const title = "Discover skills " + crypto.randomUUID();
    const role = await published(
      {
        title,
        requirements: [
          { text: "Optional SQL experience", skills: ["sql"], priority: "preferred" },
          {
            text: "Implement the API",
            skills: ["python", "rag", "evaluation"],
            priority: "mandatory",
          },
          { text: "Check a SQL data pipeline", skills: ["sql"], priority: "mandatory" },
          { text: "Maintain the SQL tables", skills: ["sql"], priority: "mandatory" },
        ],
      },
      await source(publicationFields, false),
    );
    const item = (await (await find(role.id)).json()).data;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto(
        stack.origin + "/jobs/?" + new URLSearchParams({ q: title, requiredSkill: "sql" }),
      );
      const skills = page.locator(".catalog-job-card .catalog-skill-links");
      await webExpect(skills.getByText("Required skills", { exact: true })).toBeVisible();
      await webExpect(skills.getByRole("link")).toHaveCount(3);
      const sql = skills.getByRole("link").first();
      await webExpect(sql).toHaveText("SQL");
      const href = `/roles/${role.id}/#requirement-${item.versionId}-2`;
      await webExpect(sql).toHaveAttribute("href", href);
      await page.locator("#catalog-keyword").fill("unsubmitted-draft");
      await sql.click();
      await webExpect(page).toHaveURL(stack.origin + href);
      const row = page.getByRole("group", { name: "Check a SQL data pipeline" });
      await webExpect(row).toBeFocused();
      await webExpect(row).toHaveCSS("outline-style", "solid");
      const back = row.getByRole("link", { name: "Back to results" });
      await webExpect(back).toBeInViewport();
      await back.click();
      await webExpect(page.locator("#opening-" + role.id)).toBeFocused();
      const restored = new URL(page.url());
      expect(restored.hash).toBe("#opening-" + role.id);
      expect(restored.searchParams.get("q")?.toLowerCase()).toBe(title.toLowerCase());
      expect(restored.searchParams.get("requiredSkill")).toBe("sql");
      await webExpect(page.locator(restored.hash)).toBeInViewport();

      // A fresh visit to the same shared URL must not inherit the previous search.
      await page.goto(stack.origin + href);
      await webExpect(row).toBeFocused();
      await webExpect(row).toHaveCSS("outline-style", "solid");
      await webExpect(back).toHaveCount(0);
      await webExpect(page.locator(".role-topbar a").first()).toHaveAttribute("href", "/jobs/");
    } finally {
      await browser.close();
    }
  });

  it("offers a locally required skill when the chosen skill has no matches", async () => {
    const keyword = `skillprobe${crypto.randomUUID().slice(0, 8)}`;
    const title = `Application engineer ${keyword}`;
    const company = "Local skill recovery fixture";
    const policy = await source(publicationFields, false);
    const requirements = [
      { text: "Build Python services", priority: "mandatory" as const, skills: ["python"] },
      { text: "RAG experience helps", priority: "preferred" as const, skills: ["rag"] },
    ];
    const same = await published(
      {
        title,
        company,
        location: "Tokyo",
        requirements,
        salary: { min: 70000, max: null, currency: "USD", interval: "year" },
      },
      policy,
    );
    const elsewhere = await published(
      { title, company, location: "Singapore", requirements },
      policy,
    );
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto(
        `${stack.origin}/jobs/?${new URLSearchParams({ q: keyword, requiredSkill: "evaluation", location: "Tokyo", workplace: "Remote", salaryDisclosure: "stated" })}`,
      );
      await webExpect(
        page.getByRole("heading", { name: "No published roles match these filters" }),
      ).toBeVisible();
      const recovery = page.getByRole("region", { name: "Other published roles" });
      await webExpect(
        recovery.getByRole("heading", { name: "Roles that require Python" }),
      ).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${same.id}/"]`)).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${elsewhere.id}/"]`)).toHaveCount(0);
      await recovery.getByRole("link", { name: "Search for this required skill" }).click();
      await webExpect(page.locator(`.catalog-job-card a[href="/roles/${same.id}/"]`)).toBeVisible();
      const filters = new URL(page.url()).searchParams;
      expect(filters.get("requiredSkill")).toBe("python");
      expect(filters.get("q")).toBe(keyword);
      expect(filters.get("location")).toBe("Tokyo");
      expect(filters.get("workplace")).toBe("Remote");
      expect(filters.get("salaryDisclosure")).toBe("stated");
    } finally {
      await browser.close();
    }
  });

  it("offers regional job boards below matched roles and keeps the search when preparing elsewhere", async () => {
    const title = `Local search ${crypto.randomUUID()}`;
    const job = await published({ title, location: "Taipei" }, await source(publicationFields, false));
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const search = `${stack.origin}/jobs/?${new URLSearchParams({ q: title, location: "Taipei" })}`;
      await page.goto(search);
      await webExpect(page.locator(`.catalog-job-card a[href="/roles/${job.id}/"]`)).toBeVisible();
      const panels = page.locator(".regional-options");
      const board = panels.getByRole("link", { name: /104 AI jobs in Taipei/ });
      await webExpect(panels.locator("summary")).toBeVisible();
      await webExpect(board).toBeHidden();
      await panels.locator("summary").click();
      await webExpect(board).toBeVisible();
      await webExpect(board).toHaveAttribute("href", "https://www.104.com.tw/jobs/search/?area=6001001000&keyword=AI");
      await webExpect(board).toHaveAttribute("rel", "noopener noreferrer");
      await webExpect(panels.getByRole("link", { name: /104 AI software/ })).toHaveAttribute("href", "https://www.104.com.tw/jobs/search/?jobcat=2007001000&keyword=AI");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const opened = context.waitForEvent("page");
      await panels.getByRole("link", { name: /Paste a job description/ }).click();
      const prepare = await opened;
      await webExpect(prepare).toHaveURL(stack.origin + "/prepare/");
      await webExpect(prepare.getByLabel("Job description", { exact: true })).toHaveValue("");
      expect(await prepare.evaluate(() => document.referrer)).toBe("");
      expect(new URL(page.url()).searchParams.get("q")).toBe(title);
      await page.goto(`${stack.origin}/jobs/?${new URLSearchParams({ q: title, location: "高雄市" })}`);
      await webExpect(page.getByRole("link", { name: /104 AI software/ })).toBeVisible();
      await webExpect(page.getByRole("link", { name: /104 AI jobs in Taipei/ })).toHaveCount(0);
    } finally {
      await browser.close();
    }
  });

  it("opens relevant regional job boards without sharing the candidate's search", async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const keyword = `${prefix}-unmatched-candidate-keyword`;
      const external: { url: string; referer?: string }[] = [];
      await context.route("https://www.yourator.co/**", (route) => {
        const request = route.request();
        external.push({ url: request.url(), referer: request.headers().referer });
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<title>Read-only board fixture</title>",
        });
      });
      const search = (location: string) =>
        `${stack.origin}/jobs/?${new URLSearchParams({ q: keyword, location, workplace: "Hybrid", salaryDisclosure: "stated" })}`;
      const taiwan = page.getByRole("region", { name: "Job boards covering Taiwan", exact: true });
      const japan = page.getByRole("region", { name: "Job boards covering Japan", exact: true });
      await page.goto(search("臺北市"));
      await webExpect(taiwan).toBeVisible();
      await webExpect(japan).toHaveCount(0);
      const board = taiwan.getByRole("link", { name: /Yourator AI jobs/ });
      await webExpect(board).toHaveAttribute("rel", "noopener noreferrer");
      await webExpect(taiwan.getByRole("link", { name: /Cake AI jobs in Taiwan/ })).toHaveAttribute(
        "href",
        "https://www.cake.me/jobs/ai/in-Taiwan",
      );
      await webExpect(taiwan.getByRole("link", { name: /Appier careers/ })).toHaveAttribute(
        "href",
        "https://job-boards.greenhouse.io/appier",
      );
      expect(external).toEqual([]);
      const opened = context.waitForEvent("page");
      await board.click();
      const popup = await opened;
      await popup.waitForLoadState("domcontentloaded");
      expect(external).toEqual([
        { url: "https://www.yourator.co/events/-ai-jobs", referer: undefined },
      ]);
      expect(new URL(page.url()).searchParams.get("q")).toBe(keyword);
      await popup.close();

      await page.goto(search("東京都"));
      await webExpect(japan).toBeVisible();
      await webExpect(taiwan).toHaveCount(0);
      await webExpect(japan.getByRole("link", { name: /Japan Dev AI jobs/ })).toHaveAttribute(
        "href",
        "https://japan-dev.com/ai-jobs-in-japan",
      );
      await webExpect(japan.getByRole("link", { name: /Woven by Toyota careers/ })).toHaveAttribute(
        "href",
        "https://woven.toyota/en/careers",
      );
      await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
      await webExpect(
        page.getByRole("region", { name: "日本の求人サイト", exact: true }),
      ).toBeVisible();
      const shortcuts = page.getByRole("group", { name: "勤務地のクイック絞り込み" });
      const singapore = shortcuts.getByRole("button", { name: "シンガポール", exact: true });
      await singapore.click();
      await webExpect(singapore).toHaveAttribute("aria-pressed", "true");
      const applied = new URL(page.url()).searchParams;
      expect(applied.get("location")).toBe("Singapore");
      expect(applied.get("q")).toBe(keyword);
      expect(applied.get("workplace")).toBe("Hybrid");
      expect(applied.get("salaryDisclosure")).toBe("stated");
      const singaporeBoards = page.getByRole("region", { name: "シンガポールの求人サイト" });
      await webExpect(singaporeBoards).toBeVisible();
      await webExpect(
        singaporeBoards.getByRole("link", { name: /MyCareersFuture/ }),
      ).toHaveAttribute("href", "https://www.mycareersfuture.gov.sg/");
      await webExpect(singaporeBoards.getByRole("link", { name: /GovTech/ })).toHaveAttribute(
        "rel",
        "noopener noreferrer",
      );
      await webExpect(page.getByRole("region", { name: "日本の求人サイト" })).toHaveCount(0);
      await page.goBack();
      await webExpect(page.getByRole("region", { name: "日本の求人サイト" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await page.goto(search("Unknown location"));
      await webExpect(
        page.getByRole("heading", { name: "No published roles match these filters" }),
      ).toBeVisible();
      await webExpect(taiwan).toHaveCount(0);
      await webExpect(japan).toHaveCount(0);
      await webExpect(
        page.getByRole("region", { name: "Job boards covering Singapore" }),
      ).toHaveCount(0);
    } finally {
      await browser.close();
    }
  });

  it("offers a related English topic only after finding a matching opening", async () => {
    const location = "Tokyo " + crypto.randomUUID();
    const policy = await source(publicationFields, false);
    const target = await published({ title: "Prompt engineer", location }, policy);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
      const filters = { location, workplace: "Remote", level: "Mid" };
      const q = "提示詞";
      await page.goto(stack.origin + "/jobs/?" + new URLSearchParams({ q, ...filters }));
      const recovery = page.getByRole("region", { name: "Other published roles" });
      await webExpect(recovery.getByText("Openings found with a related English term")).toBeVisible();
      await webExpect(recovery.getByText(/Try “prompt” in English/)).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${target.id}/"]`)).toBeVisible();
      expect(new URL(page.url()).searchParams.get("q")).toBe(q);
      await recovery.getByRole("link", { name: "Search with this change" }).click();
      await webExpect(
        page.locator(`.catalog-job-card a[href="/roles/${target.id}/"]`),
      ).toBeVisible();
      const applied = new URL(page.url()).searchParams;
      for (const [key, value] of Object.entries({ q: "prompt", ...filters }))
        expect(applied.get(key)).toBe(value);
    } finally {
      await browser.close();
    }
  });

  it("previews structured terms before dropping keywords and applies them only on request", async () => {
    const location = "Tokyo, Japan (Nihonbashi) " + crypto.randomUUID();
    const policy = await source(publicationFields, false);
    const target = await published({ title: "Prompt engineer " + "x".repeat(80), location }, policy);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
      const q = "遠端 提示詞";
      const url = stack.origin + "/jobs/?" + new URLSearchParams({ q, location, level: "Mid" });
      const reads: string[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/v1/jobs/") reads.push(request.url());
      });
      await page.goto(url);
      const region = page.getByRole("region", { name: "Other published roles" });
      await webExpect(region.getByText("Matches using your search terms as filters")).toBeVisible();
      await webExpect(region.locator(`a[href="/roles/${target.id}/"]`)).toBeVisible();
      await webExpect(region.getByText("Workplace · Remote")).toBeVisible();
      await webExpect(region.getByText("Search jobs · prompt")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(reads).toHaveLength(1);
      expect(page.url()).toBe(url);
      await region.getByRole("link", { name: "Search with this change" }).click();
      await webExpect(page.locator(`.catalog-job-card a[href="/roles/${target.id}/"]`)).toBeVisible();
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
        q: "prompt", location, level: "Mid", workplace: "Remote",
      });
      await page.goBack();
      await webExpect(region.getByText("Workplace · Remote")).toBeVisible();
      await webExpect(page.getByRole("textbox", { name: "Search jobs" })).toHaveValue(q);
    } finally {
      await browser.close();
    }
  });

  it("offers one fewer keyword while preserving the location, workplace and disclosures", async () => {
    const title = `Retrieval engineer ${crypto.randomUUID()}`;
    const fixture = {
      title,
      location: "Tokyo",
      workplace: "Hybrid" as const,
      salary: { min: 70000, max: null, currency: "USD", interval: "year" as const },
      conditions: { ...baseJob.conditions, workAuthorization: "Sponsorship available." },
    };
    const policy = await source(publicationFields, false);
    const match = await published(fixture, policy);
    const elsewhere = await published({ ...fixture, location: "Singapore" }, policy);
    const withoutSalary = await published({ ...fixture, salary: null }, policy);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const q = title.toLowerCase();
      const filters = {
        location: "Tokyo",
        workplace: "Hybrid",
        salaryDisclosure: "stated",
        workAuthorizationDisclosure: "stated",
      };
      await page.goto(
        `${stack.origin}/jobs/?${new URLSearchParams({ q: `${q} enginer`, ...filters })}`,
      );
      const recovery = page.getByRole("region", { name: "Other published roles" });
      await webExpect(
        recovery.getByRole("heading", { name: "Search with one fewer keyword" }),
      ).toBeVisible();
      await webExpect(
        recovery.getByText(`Try “${q}” without “enginer”.`, { exact: false }),
      ).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${match.id}/"]`)).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${elsewhere.id}/"]`)).toHaveCount(0);
      await webExpect(recovery.locator(`a[href="/roles/${withoutSalary.id}/"]`)).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get("q")).toBe(`${q} enginer`);
      await recovery.getByRole("link", { name: "Search with this change" }).click();
      await webExpect(
        page.locator(`.catalog-job-card a[href="/roles/${match.id}/"]`),
      ).toBeVisible();
      const applied = new URL(page.url()).searchParams;
      expect(applied.get("q")).toBe(q);
      for (const [key, value] of Object.entries(filters)) expect(applied.get(key)).toBe(value);
    } finally {
      await browser.close();
    }
  });

  it("offers a verified search adjustment and recovers unavailable role links without private reads", async () => {
    const title = "Search recovery evaluation engineer";
    const role = await published(
      {
        title,
        location: "Taipei",
        salary: { min: 70000, max: null, currency: "USD", interval: "year" },
        conditions: {
          ...baseJob.conditions,
          workAuthorization: "Employer states sponsorship is available.",
        },
      },
      await source(publicationFields, false),
    );
    const unchecked = await published({
      title: "Search recovery evaluation engineer demo",
    });
    const hidden = await draft({ title: "Private search recovery evaluation engineer draft" });
    await stack.sql.query(
      "update public.job_sources set last_validated_at=now(),freshness='current' where job_id=$1",
      [role.id],
    );

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const privateReads: string[] = [];
      page.on("request", (request) => {
        const path = new URL(request.url()).pathname;
        if (/^\/api\/v1\/(?:identity|evidence|profile|outcomes|bookmarks)\b/.test(path))
          privateReads.push(path);
      });
      const query = new URLSearchParams({
        q: `${prefix} search recovery evaluation engineer`,
        location: "Unmatched local test city",
        freshness: "recent-validation",
        salaryDisclosure: "stated",
        workAuthorizationDisclosure: "stated",
      });
      await page.goto(`${stack.origin}/jobs/?${query}`);
      await webExpect(
        page.getByRole("heading", { name: "No published roles match these filters" }),
      ).toBeVisible();
      const recovery = page.getByRole("region", { name: "Other published roles" });
      await webExpect(
        recovery.getByRole("heading", { name: "Remove the location filter" }),
      ).toBeVisible();
      await webExpect(recovery.getByRole("link", { name: title, exact: true })).toHaveAttribute(
        "href",
        `/roles/${role.id}/`,
      );
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue(
        query.get("location")!,
      );
      expect(new URL(page.url()).searchParams.get("location")).toBe(query.get("location"));
      await recovery.getByRole("link", { name: "Search with this change" }).click();
      await webExpect(page.getByRole("button", { name: title, exact: true })).toBeVisible();
      expect(new URL(page.url()).searchParams.get("location")).toBeNull();
      for (const field of ["q", "freshness", "salaryDisclosure", "workAuthorizationDisclosure"])
        expect(new URL(page.url()).searchParams.get(field)).toBe(query.get(field));
      await page.goBack();
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue(
        query.get("location")!,
      );

      privateReads.length = 0;
      const unavailable = `${stack.origin}/roles/${hidden.id}/`;
      const bot = await fetch(unavailable, { headers: { "User-Agent": "Googlebot" } });
      expect(bot.status).toBe(404);
      await page.goto(unavailable);
      await webExpect(
        page.getByRole("heading", { name: "This public role is unavailable." }),
      ).toBeVisible();
      await webExpect(recovery.getByRole("link", { name: title, exact: true })).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${unchecked.id}/"]`)).toHaveCount(0);
      await webExpect(page.getByText(hidden.job.title, { exact: true })).toHaveCount(0);
      await webExpect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        /noindex/,
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect(privateReads).toEqual([]);
    } finally {
      await browser.close();
    }
  });

  it("accepts member source reports privately and lets administrators review a bounded batch", async () => {
    const job = await published(
      { title: "Candidate source report example" },
      await source(publicationFields, false),
    );
    const demo = await published({ title: "Unreportable demonstration listing" });
    const original = ((await (await find(job.id)).json()).data as PublishedJob).sources[0];
    const example = ((await (await find(demo.id)).json()).data as PublishedJob).sources[0];
    const path = `jobs/${job.id}/reports`;
    const queue = "admin/catalog/source-reports";
    const reason = { sourceId: original.id, reason: "link-broken" };
    expect((await stack.request(path, undefined, "POST", reason)).status).toBe(401);
    expect(
      (await stack.request(path, owner, "POST", reason, { Origin: "https://outside.test.invalid" }))
        .status,
    ).toBe(403);
    expect(
      (await stack.request(path, owner, "POST", { ...reason, reporterId: other.id })).status,
    ).toBe(400);
    expect(
      (await stack.request(path, owner, "POST", { ...reason, sourceId: example.id })).status,
    ).toBe(404);
    expect(
      (
        await stack.request(`jobs/${demo.id}/reports`, owner, "POST", {
          ...reason,
          sourceId: example.id,
        })
      ).status,
    ).toBe(404);
    expect((await stack.request(queue, owner)).status).toBe(403);
    expect((await owner.client.from("job_source_reports").select()).error).toBeTruthy();

    const browser = await chromium.launch();
    try {
      const asUser = async (member: LocalMember) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await context.addCookies(
          member.cookie
            .split("; ")
            .filter(Boolean)
            .map((entry) => {
              const separator = entry.indexOf("=");
              return {
                name: entry.slice(0, separator),
                value: entry.slice(separator + 1),
                url: stack.origin,
              };
            }),
        );
        return context.newPage();
      };
      const publicPage = await asUser(owner);
      await publicPage.goto(`${stack.origin}/roles/${job.id}/`);
      await publicPage.getByText("Report a problem with this source", { exact: true }).click();
      await publicPage.getByLabel("Reason for report").selectOption("link-broken");
      await publicPage.getByRole("button", { name: "Send report" }).click();
      await webExpect(publicPage.getByText("Report received for review.")).toBeVisible();
      const repeat = await stack.request(path, owner, "POST", {
        ...reason,
        reason: "posting-closed",
      });
      expect((await repeat.json()).data).toBe("already-reported");
      const second = await stack.request(path, other, "POST", {
        ...reason,
        reason: "details-mismatch",
      });
      expect((await second.json()).data).toBe("received");
      const firstQueue = await stack.request(queue, admin);
      expect(firstQueue.status).toBe(200);
      const batches = (await firstQueue.json()).data as {
        sourceId: string;
        latestReportAt: string;
      }[];
      const batch = batches.find((entry) => entry.sourceId === original.id)!;
      expect(batch).toMatchObject({
        title: "Candidate source report example",
        url: original.url,
        freshness: original.freshness,
        counts: { "link-broken": 1, "posting-closed": 0, "details-mismatch": 1 },
      });
      expect(JSON.stringify(batch)).not.toContain(owner.id);
      expect(JSON.stringify(batch)).not.toContain(owner.email);
      expect(
        (await stack.request(path, admin, "POST", { ...reason, reason: "posting-closed" })).status,
      ).toBe(200);
      const review = { sourceId: batch.sourceId, latestReportAt: batch.latestReportAt };
      expect((await stack.request(queue, owner, "PATCH", review)).status).toBe(403);
      expect((await (await stack.request(queue, admin, "PATCH", review)).json()).data).toBe(true);
      expect((await (await stack.request(queue, admin, "PATCH", review)).json()).data).toBe(false);

      const staff = await asUser(admin);
      await staff.goto(`${stack.origin}/admin/`);
      await staff.getByText("Job source reports", { exact: true }).click();
      await staff.getByRole("button", { name: "Load pending job reports" }).click();
      const report = staff
        .getByRole("heading", { name: /Candidate source report example/ })
        .locator("..");
      await webExpect(
        report.getByText("The employer is no longer accepting applications · 1"),
      ).toBeVisible();
      await webExpect(
        report.getByText("The application link is broken", { exact: false }),
      ).toHaveCount(0);
      await report.getByRole("button", { name: "Mark reports reviewed" }).click();
      await webExpect(staff.getByText("Reports marked reviewed.")).toBeVisible();
      await webExpect(report).toHaveCount(0);

      const after = await find(job.id);
      expect(after.status).toBe(200);
      const data = (await after.json()).data as PublishedJob;
      expect(data.sources[0]).toEqual(original);
    } finally {
      await browser.close();
    }
  });

  it("shows employer observations on saved and tracked roles without changing application history", async () => {
    const member = await stack.member();
    const title = "Tracked employer observation opening";
    const job = await published({ title }, await source(publicationFields, false));
    const original = ((await (await find(job.id)).json()).data as PublishedJob).sources[0];
    expect((await stack.request(`bookmarks/${job.id}`, member, "PUT", {})).status).toBe(200);
    const tracking = await stack.request(
      "applications",
      member,
      "POST",
      { jobId: job.id },
      {
        "Idempotency-Key": crypto.randomUUID(),
      },
    );
    expect(tracking.status).toBe(201);
    const record = applicationSchema.parse((await tracking.json()).data);
    expect(record.ownerId).toBe(member.id);
    expect(record.sources[0].employerCheck).toBeUndefined();
    const endpoint = `applications/${record.id}`;
    const bookmark = async () => {
      const result = await stack.request("bookmarks", member);
      expect(result.status).toBe(200);
      return (await result.json()).data.find((item: { jobId: string }) => item.jobId === job.id);
    };
    expect((await bookmark()).employerCheck).toBeUndefined();
    const otherBookmarks = await stack.request("bookmarks", other);
    expect((await otherBookmarks.json()).data).toEqual([]);
    expect((await stack.request(endpoint, other)).status).toBe(404);

    const configured = await stack.request(
      `admin/catalog/employer-checks/${original.id}`,
      admin,
      "PATCH",
      {
        jobId: job.id,
        url: "https://job-boards.greenhouse.io/example/jobs/9423",
      },
    );
    expect(configured.status).toBe(200);
    const claim = await stack.privileged.rpc("catalog_employer_claim");
    expect(claim.error).toBeNull();
    expect(claim.data.id).toBe(original.id);
    const observation = await stack.privileged.rpc("catalog_employer_settle", {
      p_id: claim.data.id,
      p_token: claim.data.token,
      p_status: "not-listed",
    });
    expect(observation.error).toBeNull();
    expect(observation.data).toBe(true);

    const watched = await bookmark();
    const latest = applicationSchema.parse(
      (await (await stack.request(endpoint, member)).json()).data,
    );
    expect(watched.employerCheck).toEqual(latest.sources[0].employerCheck);
    expect(latest.sources[0].employerCheck).toEqual({
      status: "not-listed",
      checkedAt: expect.any(String),
    });
    expect(latest).toMatchObject({
      stage: record.stage,
      note: record.note,
      revision: record.revision,
      available: true,
    });
    expect(latest.sources[0]).toMatchObject({ url: original.url, available: true });
    expect(await bookmark()).not.toHaveProperty("posting");
    expect(applicationAgenda([latest])).toMatchObject([
      {
        kind: "employer",
        href: `/applications/?application=${record.id}`,
        due: null,
      },
    ]);

    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addCookies(
        member.cookie
          .split("; ")
          .filter(Boolean)
          .map((entry) => {
            const separator = entry.indexOf("=");
            return {
              name: entry.slice(0, separator),
              value: entry.slice(separator + 1),
              url: stack.origin,
            };
          }),
      );
      const page = await context.newPage();
      await page.goto(`${stack.origin}/jobs/`);
      await page.getByRole("button", { name: "My saved roles" }).click();
      const savedRole = page
        .locator(".catalog-results article")
        .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await webExpect(
        savedRole.getByText("Posting was not found at the employer", { exact: false }),
      ).toBeVisible();
      await webExpect(savedRole.getByRole("checkbox", { name: /^Compare / })).toHaveCount(0);
      await webExpect(
        savedRole.getByRole("link", { name: "Browse verified roles" }),
      ).toHaveAttribute("href", "/jobs/?sort=newest&freshness=recent-validation");

      await page.goto(`${stack.origin}/applications/?application=${record.id}`);
      const detail = page.getByRole("article", { name: "Selected application record" });
      await webExpect(
        detail.getByText("Posting was not found at the employer", { exact: false }),
      ).toBeVisible();
      await webExpect(
        detail.getByRole("link", { name: "Visit original source ↗" }),
      ).toHaveAttribute("href", original.url);
      await webExpect(detail.getByRole("link", { name: "Browse verified roles" })).toBeVisible();
    } finally {
      await browser.close();
    }

    expect(
      (
        await stack.request(`admin/catalog/observations/${original.id}/record`, admin, "POST", {
          event: "confirmed_closed",
        })
      ).status,
    ).toBe(200);
    expect(await bookmark()).toMatchObject({ title, available: false });
    expect((await bookmark()).employerCheck).toBeUndefined();
    const archived = applicationSchema.parse(
      (await (await stack.request(endpoint, member)).json()).data,
    );
    expect(archived).toMatchObject({
      title,
      stage: record.stage,
      revision: record.revision,
      available: false,
    });
    expect(archived.sources[0].employerCheck).toBeUndefined();
  });

  it("shares one Ashby response across due links while fencing changed links and other boards", async () => {
    const { runEmployerCheck } = await import("../../src/modules/jobs/adapters/employer-check");
    const signal = new AbortController().signal;
    const sourceId = await source(publicationFields, false);
    const board = "fixture-" + crypto.randomUUID();
    const register = async (name: string) => {
      const job = await published({ title: "Board check " + crypto.randomUUID() }, sourceId);
      const read = async () =>
        ((await (await find(job.id)).json()).data as PublishedJob).sources[0];
      const link = await read();
      const url = `https://jobs.ashbyhq.com/${name}/${crypto.randomUUID()}`;
      const set = async (target: string | null) => {
        const response = await stack.request(
          `admin/catalog/employer-checks/${link.id}`,
          admin,
          "PATCH",
          {
            jobId: job.id,
            url: target,
          },
        );
        expect(response.status).toBe(200);
      };
      await set(url);
      return { read, set, url, link };
    };
    const listed = await register(board);
    const otherBoard = await register(board + "-other");
    const missing = await register(board);
    const edited = await register(board);
    const later = await register(board);
    const all = [listed, otherBoard, missing, edited, later];
    try {
      await stack.sql.query(
        "update public.job_employer_checks set next_check_at=now()+interval '1 day' where source_link_id=$1",
        [later.link.id],
      );
      expect((await owner.client.rpc("catalog_employer_claim_batch")).error).not.toBeNull();
      expect(
        (await admin.client.rpc("catalog_employer_settle_batch", { p_results: [] })).error?.code,
      ).toBe("42501");
      const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => {
        await edited.set(`https://jobs.ashbyhq.com/${board}/${crypto.randomUUID()}`);
        return Response.json({
          jobs: [
            { jobUrl: listed.url },
            { jobUrl: missing.url, isListed: false },
            { jobUrl: edited.url },
          ],
        });
      });
      expect(await runEmployerCheck(stack.privileged, signal, fetcher)).toBe(2);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher).toHaveBeenCalledWith(
        `https://api.ashbyhq.com/posting-api/job-board/${board}`,
        expect.objectContaining({ redirect: "error" }),
      );
      expect((await listed.read()).employerCheck?.status).toBe("listed");
      expect((await missing.read()).employerCheck?.status).toBe("not-listed");
      for (const row of [edited, otherBoard, later]) {
        expect((await row.read()).employerCheck).toEqual({ status: "pending", checkedAt: null });
      }
      const next = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ jobs: [{ jobUrl: otherBoard.url }] }));
      expect(await runEmployerCheck(stack.privileged, signal, next)).toBe(1);
      expect((await otherBoard.read()).employerCheck?.status).toBe("listed");
      expect((await listed.read()).lastValidatedAt).toBe(listed.link.lastValidatedAt);
    } finally {
      for (const row of all) await row.set(null);
    }
  });

  it("checks an employer posting independently of its public source and recent-validation filter", async () => {
    const title = "Employer posting verification case";
    const job = await published({ title }, await source(publicationFields, false));
    const original: PublishedJob = (await (await find(job.id)).json()).data;
    const { id: sourceLink, url: sourceUrl } = original.sources[0];
    const path = `admin/catalog/employer-checks/${sourceLink}`;
    await stack.sql.query(
      "update public.job_sources set last_validated_at=now(), freshness='current' where id=$1",
      [sourceLink],
    );

    const recent = async (freshness = "recent-validation") => {
      const result = await search({ q: `${prefix} ${title}`, freshness });
      expect(result.status).toBe(200);
      const body = await result.json();
      expect(body.appliedFilters.freshness).toBe(freshness);
      return (body.data as PublishedJob[]).map(({ id }) => id);
    };
    expect(await recent()).toContain(job.id);
    expect(await recent("employer-confirmed")).not.toContain(job.id);
    expect((await stack.request(path, owner)).status).toBe(403);
    expect(
      (
        await stack.request(path, admin, "PATCH", {
          jobId: job.id,
          url: "https://example.invalid/posting/1234",
        })
      ).status,
    ).toBe(400);

    const configure = (posting: string | null) =>
      stack.request(path, admin, "PATCH", {
        jobId: job.id,
        url: posting && `https://job-boards.greenhouse.io/example/jobs/${posting}`,
      });
    const configured = await configure("1234");
    expect(configured.status).toBe(200);
    expect((await configured.json()).data).toMatchObject({ status: "pending", checkedAt: null });
    const registered = await stack.request(path, admin);
    expect(registered.status).toBe(200);
    expect((await registered.json()).data).toMatchObject({
      posting: { provider: "greenhouse", board: "example", postingId: "1234" },
      status: "pending",
    });
    expect(await recent()).not.toContain(job.id);
    expect(await recent("employer-confirmed")).not.toContain(job.id);

    const claimed = await stack.privileged.rpc("catalog_employer_claim");
    expect(claimed.error).toBeNull();
    expect(claimed.data.id).toBe(sourceLink);
    expect((await configure("1235")).status).toBe(200);
    const settle = (claim: { id: string; token: string }, status: string) =>
      stack.privileged.rpc("catalog_employer_settle", {
        p_id: claim.id,
        p_token: claim.token,
        p_status: status,
      });
    expect((await settle(claimed.data, "listed")).data).toBe(false);
    const active = await stack.privileged.rpc("catalog_employer_claim");
    expect(active.error).toBeNull();
    expect(active.data.posting.postingId).toBe("1235");
    expect((await settle(active.data, "not-listed")).data).toBe(true);

    const result = await find(job.id);
    expect(result.status).toBe(200);
    const updated = (await result.json()).data as PublishedJob;
    expect(updated.sources[0]).toMatchObject({
      url: sourceUrl,
      freshness: "current",
      employerCheck: { status: "not-listed", checkedAt: expect.any(String) },
    });
    expect(Object.keys(updated.sources[0].employerCheck!)).toEqual(
      expect.arrayContaining(["status", "checkedAt"]),
    );
    expect(Object.keys(updated.sources[0].employerCheck!)).toHaveLength(2);
    expect(await recent()).not.toContain(job.id);

    // An outage is not evidence of a reopening. Do not refresh the negative timestamp.
    await stack.sql.query(
      "update public.job_employer_checks set next_check_at=now() where source_link_id=$1",
      [sourceLink],
    );
    const retry = await stack.privileged.rpc("catalog_employer_claim");
    expect(retry.error).toBeNull();
    expect(retry.data.id).toBe(sourceLink);
    expect((await settle(retry.data, "unavailable")).data).toBe(true);
    expect((await settle(retry.data, "listed")).data).toBe(false);
    expect(((await (await find(job.id)).json()).data as PublishedJob).sources).toEqual(
      updated.sources,
    );
    expect(await recent("employer-confirmed")).not.toContain(job.id);
    const schedule = await stack.sql.query(
      `select lease_token, lease_until, next_check_at between now() + interval '5 hours'
         and now() + interval '6 hours' as retry_due
       from public.job_employer_checks where source_link_id=$1`,
      [sourceLink],
    );
    expect(schedule.rows).toEqual([{ lease_token: null, lease_until: null, retry_due: true }]);

    const otherJob = await published({ title: "Independent comparison opening" });
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto(`${stack.origin}/roles/${job.id}/`);
      await webExpect(
        page.getByText("Posting was not found at the employer").first(),
      ).toBeVisible();
      await webExpect(page.locator(`a[href="${sourceUrl}"]`).first()).toBeVisible();
      await page.goto(`${stack.origin}/compare/?jobs=${job.id},${otherJob.id}`);
      const comparedRole = page.locator(".role-comparison article").filter({
        has: page.getByRole("link", { name: title, exact: true }),
      });
      const employerCheck = comparedRole.getByRole("region", { name: "Employer posting checks" });
      await webExpect(
        employerCheck.getByText("Posting was not found at the employer"),
      ).toBeVisible();
      await webExpect(employerCheck.locator("time")).toHaveAttribute(
        "datetime",
        updated.sources[0].employerCheck!.checkedAt!,
      );
      await webExpect(page.getByRole("region", { name: "Employer posting checks" })).toHaveCount(1);
      await webExpect(comparedRole.locator(`a[href="${sourceUrl}"]`)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await stack.sql.query(
        "update public.job_employer_checks set next_check_at=now() where source_link_id=$1",
        [sourceLink],
      );
      const recheck = await stack.privileged.rpc("catalog_employer_claim");
      expect(recheck.error).toBeNull();
      expect((await settle(recheck.data, "listed")).data).toBe(true);
      expect(await recent()).toContain(job.id);
      expect(await recent("employer-confirmed")).toContain(job.id);
      const listed = ((await (await find(job.id)).json()).data as PublishedJob).sources[0]
        .employerCheck!;
      const filters = new URLSearchParams({ q: `${prefix} ${title}` });
      await page.goto(`${stack.origin}/jobs/?${filters}`);
      const card = page.locator(".catalog-job-card").filter({
        has: page.locator(`a[href="/roles/${job.id}/"]`),
      });
      const cardCheck = card.getByText("Posting found at the employer", { exact: false });
      await webExpect(cardCheck).toBeVisible();
      await webExpect(cardCheck.locator("time")).toHaveAttribute("datetime", listed.checkedAt!);
      await page.locator(".catalog-extra > summary").click();
      const confirmedOnly = page.getByRole("checkbox", {
        name: "Employer posting found in the past 7 days",
      });
      await page.getByRole("checkbox", { name: "Source verified in the past 7 days" }).check();
      await confirmedOnly.check();
      await webExpect(
        page.getByRole("checkbox", { name: "Source verified in the past 7 days" }),
      ).not.toBeChecked();
      await page.getByRole("button", { name: "Search published roles" }).click();
      await webExpect(page).toHaveURL(/freshness=employer-confirmed/);
      await webExpect(cardCheck).toBeVisible();
      await page.reload();
      await webExpect(confirmedOnly).toBeChecked();
      await card.locator(`a[href="/roles/${job.id}/"]`).click();
      const headline = page
        .locator(".public-role > p")
        .filter({ hasText: "Posting found at the employer" });
      await webExpect(headline.locator("time")).toHaveAttribute("datetime", listed.checkedAt!);
      await webExpect(page.getByRole("link", { name: "View original opening" })).toHaveAttribute(
        "href",
        sourceUrl,
      );
      await webExpect(page.locator('a[href*="greenhouse.io/example/jobs/1235"]')).toHaveCount(0);
      await stack.sql.query(
        "update public.job_employer_checks set checked_at=now()-interval '169 hours' where source_link_id=$1",
        [sourceLink],
      );
      expect(await recent("employer-confirmed")).not.toContain(job.id);
      expect((await configure(null)).status).toBe(200);
      const strictFilters = new URLSearchParams({
        q: `${prefix} ${title}`,
        location: "Taipei",
        level: "Mid",
        requiredSkill: "python",
        sort: "newest",
        freshness: "employer-confirmed",
      });
      await page.goto(`${stack.origin}/jobs/?${strictFilters}`);
      await webExpect(
        page.getByRole("heading", { name: "No published roles match these filters" }),
      ).toBeVisible();
      const recovery = page.getByRole("region", { name: "Other published roles" });
      await webExpect(
        recovery.getByRole("heading", { name: "Matches with recent source verification" }),
      ).toBeVisible();
      await webExpect(confirmedOnly).toBeChecked();
      await webExpect(card).toHaveCount(0);
      await recovery.getByRole("link", { name: "Use source verification only" }).click();
      await webExpect(page).toHaveURL(/freshness=recent-validation/);
      await webExpect(card).toBeVisible();
      const after = new URL(page.url()).searchParams;
      for (const [key, value] of strictFilters) {
        if (key !== "freshness") expect(after.get(key)?.toLowerCase()).toBe(value.toLowerCase());
      }
      await page.goBack();
      await webExpect(confirmedOnly).toBeChecked();
      await webExpect(card).toHaveCount(0);
    } finally {
      await browser.close();
    }
    expect(await recent()).toContain(job.id);
    expect(await recent("employer-confirmed")).not.toContain(job.id);
    expect(
      ((await (await find(job.id)).json()).data as PublishedJob).sources[0].employerCheck,
    ).toBeUndefined();
  });

  it("previews older matches without silently clearing the verification filter", async () => {
    const location = "City" + crypto.randomUUID().replaceAll("-", "");
    const company = "Company" + crypto.randomUUID().replaceAll("-", "");
    const job = await published({ location, company }, await source(publicationFields, false));
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const params = new URLSearchParams({
        q: company,
        location,
        freshness: "recent-validation",
        sort: "newest",
      });
      await page.goto(stack.origin + "/jobs/?" + params);
      const recovery = page.getByRole("region", { name: "Other published roles" });
      const strict = page.getByRole("checkbox", { name: "Source verified in the past 7 days" });
      const card = page
        .locator(".catalog-job-card")
        .filter({ has: page.locator(`a[href="/roles/${job.id}/"]`) });
      await webExpect(
        recovery.getByRole("heading", { name: "Matches without the verification filter" }),
      ).toBeVisible();
      await webExpect(recovery.locator(`a[href="/roles/${job.id}/"]`)).toBeVisible();
      await webExpect(strict).toBeChecked();
      await webExpect(card).toHaveCount(0);
      await recovery.getByRole("link", { name: "Remove only the verification filter" }).click();
      await webExpect(card).toBeVisible();
      await webExpect(strict).not.toBeChecked();
      const updated = new URL(page.url()).searchParams;
      expect(updated.has("freshness")).toBe(false);
      expect(updated.get("location")).toBe(location);
      expect(updated.get("q")).toBe(company.toLowerCase());
      expect(updated.get("sort")).toBe("newest");
      await page.goBack();
      await webExpect(strict).toBeChecked();
      await webExpect(recovery).toBeVisible();
    } finally {
      await browser.close();
    }
  });

  it("shows actual source validation dates in public cards while retaining failed-check warnings", async () => {
    // The shared suite prefix can span multiple pages with UUID tie-breakers.
    const company = prefix + "-validation-dates";
    const job = await published({ company }, await source(publicationFields, false));
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
        timezoneId: "Asia/Taipei",
      });
      const page = await context.newPage();
      const renderErrors: string[] = [];
      page.on("pageerror", (error) => renderErrors.push(error.message));
      page.on("console", (message) => {
        if (
          message.type() === "error" &&
          /hydrat|server rendered|didn't match/i.test(message.text())
        )
          renderErrors.push(message.text());
      });
      // Search the unique fixture company; canonical keys are intentionally not public search text.
      await page.goto(stack.origin + "/jobs/?q=" + encodeURIComponent(company));
      const card = page.locator(".catalog-job-card").filter({
        has: page.locator(`a[href="/roles/${job.id}/"]`),
      });
      await webExpect(card.locator(".catalog-source-check")).toHaveText(
        "Last successful validation: Not yet independently validated.",
      );
      await webExpect(card.locator(".catalog-source-check time")).toHaveCount(0);
      const first = (await (await find(job.id)).json()).data;
      expect(
        (
          await stack.request(
            `admin/catalog/observations/${first.sources[0].id}/record`,
            admin,
            "POST",
            { event: "confirmed_active" },
          )
        ).status,
      ).toBe(200);
      // Local-only fixture: cross midnight between UTC and the browser's time zone.
      await stack.sql.query("update public.job_sources set last_validated_at=$1 where id=$2", [
        "2026-12-04T23:30:00Z",
        first.sources[0].id,
      ]);
      const checked = (await (await find(job.id)).json()).data.sources[0].lastValidatedAt;
      expect(checked).not.toBeNull();
      await page.reload();
      await webExpect(card.locator(".catalog-source-check time")).toHaveAttribute(
        "datetime",
        checked,
      );
      for (const [language, locale] of [
        ["EN English", "en"],
        ["中文 繁體中文", "zh-TW"],
        ["日本語 日本語", "ja"],
      ]) {
        await page.getByRole("button", { name: language, exact: true }).click();
        await webExpect(page.locator("html")).toHaveAttribute("lang", locale);
        await webExpect(card.locator(".catalog-source-check time")).toHaveAttribute(
          "datetime",
          checked,
        );
        await webExpect(card.locator(".catalog-source-check time")).toHaveText(/UTC/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      }
      expect(
        (
          await stack.request(
            `admin/catalog/observations/${first.sources[0].id}/record`,
            admin,
            "POST",
            { event: "network_failure" },
          )
        ).status,
      ).toBe(200);
      await page.reload();
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await webExpect(card.locator(".catalog-source-check time")).toHaveAttribute(
        "datetime",
        checked,
      );
      await webExpect(card.getByText("Freshness uncertain", { exact: true })).toBeVisible();
      expect(renderErrors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
  it("projects the same directory as public search with the original skill positions and source permissions", async () => {
    const { companySnapshotSchema } = await import("../../src/modules/jobs/company-snapshot");
    const { loadCompanyDirectory, summarizeOpening } =
      await import("../../src/modules/jobs/company-directory");
    const real = await source(publicationFields, false);
    const job = await published(
      {
        requirements: [
          baseJob.requirements[1],
          baseJob.requirements[0],
          { text: "More Python", priority: "mandatory", skills: ["python", "sql"] },
        ],
        salary: { min: 70000, max: null, currency: "USD", interval: "year" },
      },
      real,
    );
    const missing = await published({}, real);
    const expired = await published({}, real);
    const revokedSource = await source(publicationFields, false);
    const revoked = await published({}, revokedSource);
    const restricted = await source(["title"], false);
    await stack.sql.query(
      "insert into public.job_sources(job_id,source_id,external_id,original_url) values($1,$2,$3,'https://jobs.test.invalid/hidden')",
      [job.id, restricted, prefix + "-hidden"],
    );
    await stack.sql.query("update public.jobs set expires_at=now()-interval '1 day' where id=$1", [
      expired.id,
    ]);
    await stack.sql.query("update public.sources set status='revoked' where id=$1", [
      revokedSource,
    ]);
    await stack.sql.query(
      "insert into public.job_employer_checks(source_link_id,source_url,provider,board,posting_id,status,checked_at) select id,original_url,'greenhouse','test','132','not-listed',now() from public.job_sources where job_id=$1",
      [missing.id],
    );
    await stack.sql.query(
      "insert into public.job_version_translations(job_version_id,locale,title,summary,responsibilities,review_note) select id,'zh-TW','已審核的職稱','測試內容',array['測試職責'],'Private fixture' from public.job_versions where job_id=$1",
      [job.id],
    );
    const anon = createClient(stack.env.API_URL, stack.env.ANON_KEY, {
      auth: { persistSession: false },
    });
    const response = await find(job.id);
    const full = (await response.json()).data;
    const now = Date.now();
    const expected = summarizeOpening(full, now);
    expect(expected?.translatedTitle).toBe("已審核的職稱");
    expect(expected?.required.map(({ skill, index }) => [skill, index])).toEqual([
      ["python", 1],
      ["sql", 2],
    ]);
    for (const skill of [null, "python", "rag"]) {
      const response = await anon.rpc("catalog_company_directory", { p_required_skill: skill });
      expect(response.error).toBeNull();
      const snapshot = companySnapshotSchema.parse(response.data);
      const raw = snapshot.data.find((row) => row.id === job.id);
      expect(snapshot.data.some((row) => [expired.id, revoked.id].includes(row.id))).toBe(false);
      if (skill === "rag") {
        expect(raw).toBeUndefined();
        continue;
      }
      expect(raw?.sources).toHaveLength(1);
      expect(JSON.stringify(raw)).not.toMatch(
        /hidden|Private fixture|70000|reliable retrieval workflows/,
      );
      expect(
        snapshot.data.find((row) => row.id === missing.id)?.sources[0].employerCheck?.status,
      ).toBe("not-listed");
      const directory = await loadCompanyDirectory(
        {
          directory: async () => snapshot,
          list: async () => {
            throw Error("unexpected full catalog search");
          },
        },
        { q: "", limit: 20, requiredSkill: skill ?? undefined },
        () => now,
      );
      expect(directory.openings.find((row) => row.id === job.id)).toEqual(expected);
      expect(directory.openings.some((row) => row.id === missing.id)).toBe(false);
    }
    const invalid = await anon.rpc("catalog_company_directory", {
      p_required_skill: "not a skill",
    });
    expect(invalid.error?.message).toContain("RF_INVALID_INPUT");
  });
  it("returns recent real openings in publication order with deterministic ties and safe source eligibility", async () => {
    const real = await source(publicationFields, false);
    const openings = await Promise.all([
      published({}, real),
      published({}, real),
      published({}, real),
    ]);
    const sorted = openings.map((j) => j.id).sort();
    // Newest UUID sorts last, so an ID-based implementation cannot pass.
    for (const [index, id] of sorted.entries())
      await stack.sql.query("update public.jobs set published_at=$2::timestamptz where id=$1", [
        id,
        index === 0 ? "2090-01-01T00:00:00Z" : "2091-01-01T00:00:00Z",
      ]);
    const demo = await published();
    const expired = await published({}, real);
    const revokedSource = await source(publicationFields, false);
    const revoked = await published({}, revokedSource);
    const closed = await published({}, real);
    const mixed = await published();
    const restricted = await source(["title"], false);
    await stack.sql.query(
      "update public.jobs set published_at='2099-01-01' where id=any($1::uuid[])",
      [[demo.id, expired.id, revoked.id, closed.id, mixed.id]],
    );
    await stack.sql.query("update public.jobs set expires_at=now()-interval '1 day' where id=$1", [
      expired.id,
    ]);
    await stack.sql.query("update public.sources set status='revoked' where id=$1", [
      revokedSource,
    ]);
    await stack.sql.query("update public.job_sources set freshness='closed' where job_id=$1", [
      closed.id,
    ]);
    await stack.sql.query(
      "insert into public.job_sources(job_id,source_id,external_id,original_url) values($1,$2,$3,'https://jobs.test.invalid/restricted')",
      [mixed.id, restricted, `${prefix}-restricted`],
    );
    const anon = createClient(stack.env.API_URL, stack.env.ANON_KEY, {
      auth: { persistSession: false },
    });
    const latest = await anon.rpc("catalog_recent_jobs", { p_limit: 3 });
    expect(latest.error).toBeNull();
    expect((latest.data as PublishedJob[]).map((j) => j.id)).toEqual([
      sorted[1],
      sorted[2],
      sorted[0],
    ]);
    const single = await anon.rpc("catalog_recent_jobs", { p_limit: 1 });
    expect(single.error).toBeNull();
    expect((single.data as PublishedJob[]).map((j) => j.id)).toEqual([sorted[1]]);
    for (const p_limit of [0, 13, null]) {
      const invalid = await anon.rpc("catalog_recent_jobs", { p_limit });
      expect(invalid.error?.message).toContain("RF_INVALID_INPUT");
    }
  });
  it("renders filtered search links before JavaScript and supports native GET search", async () => {
    const taipei = await published({
      title: `${prefix} link-native Taipei`,
      location: "Taipei",
      workplace: "Hybrid",
    });
    const singapore = await published({
      title: `${prefix} link-native Singapore`,
      location: "Singapore",
      workplace: "Hybrid",
    });
    const browser = await chromium.launch(),
      context = await browser.newContext({
        javaScriptEnabled: false,
        viewport: { width: 390, height: 844 },
      }),
      page = await context.newPage();
    try {
      const params = new URLSearchParams({
        q: prefix + " link-native",
        location: "台北",
        workplace: "Hybrid",
        specialization: "ai-llm-applications",
      });
      expect((await page.goto(stack.origin + "/jobs/?" + params))?.status()).toBe(200);
      await webExpect(
        page.getByRole("button", { name: taipei.job.title, exact: true }),
      ).toBeVisible();
      await webExpect(
        page.getByRole("button", { name: singapore.job.title, exact: true }),
      ).toHaveCount(0);
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("台北");
      await webExpect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        "https://rolefoundry.vercel.app/jobs/",
      );
      expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain(
        "noindex",
      );
      await page.getByLabel("Location", { exact: true }).fill("シンガポール", { timeout: 5000 });
      await page
        .getByRole("button", { name: "Search published roles", exact: true })
        .click({ timeout: 5000 });
      await webExpect(
        page.getByRole("button", { name: singapore.job.title, exact: true }),
      ).toBeVisible();
      expect(new URL(page.url()).searchParams.get("location")).toBe("シンガポール");
      expect(new URL(page.url()).searchParams.get("specialization")).toBe("ai-llm-applications");
      await page.goto(stack.origin + "/jobs/?location=Taipei&location=Singapore");
      await webExpect(
        page.getByRole("status").filter({ hasText: "This search link is invalid." }),
      ).toBeVisible();
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("");
      await page.goto(stack.origin + "/prepare/");
      await webExpect(page.getByLabel("Job description", { exact: true })).toBeDisabled();
    } finally {
      await context.close();
      await browser.close();
    }
  });
  it("keeps public search URLs, browser history and comparison selections consistent", async () => {
    const publicSource = await source(publicationFields, false);
    const taipei = await published(
      {
        title: `${prefix} link-history Taipei`,
        location: "Taipei",
        workplace: "Hybrid",
      },
      publicSource,
    );
    const singapore = await published(
      {
        title: `${prefix} link-history Singapore`,
        location: "Singapore",
        workplace: "Hybrid",
      },
      publicSource,
    );
    const browser = await chromium.launch(),
      context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      }),
      page = await context.newPage(),
      writes: string[] = [];
    try {
      page.on("request", (r) => {
        if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
          writes.push(new URL(r.url()).pathname);
      });
      const entry = await context.newPage();
      entry.on("request", (r) => {
        if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
          writes.push(new URL(r.url()).pathname);
      });
      await entry.goto(`${stack.origin}/roles/${taipei.id}/`);
      const entryOption = entry.getByRole("checkbox", {
        name: `Compare ${taipei.job.title}`,
        exact: true,
      });
      await entryOption.check();
      await webExpect(
        entry.getByRole("region", { name: "Role comparison selection" }).getByRole("status"),
      ).toHaveText("1 of 3 roles selected");
      await page.goto(
        stack.origin +
          "/jobs/?" +
          new URLSearchParams({ q: prefix + " link-history", location: "台北" }),
      );
      await webExpect(
        page.getByRole("checkbox", { name: `Compare ${taipei.job.title}`, exact: true }),
      ).toBeChecked();
      await page.getByLabel("Location", { exact: true }).fill("Singapore");
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await webExpect(
        page.getByRole("button", { name: singapore.job.title, exact: true }),
      ).toBeVisible();
      expect(new URL(page.url()).searchParams.get("location")).toBe("Singapore");
      await page
        .getByRole("checkbox", { name: `Compare ${singapore.job.title}`, exact: true })
        .check();
      await webExpect(
        page.getByRole("link", { name: "Compare selected roles", exact: true }),
      ).toHaveAttribute("href", `/compare/?jobs=${taipei.id},${singapore.id}`);
      await page.goBack();
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("台北");
      await webExpect(
        page.getByRole("checkbox", { name: `Compare ${taipei.job.title}`, exact: true }),
      ).toBeChecked();
      await page.goForward();
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("Singapore");
      await page.reload();
      await webExpect(
        page.getByRole("button", { name: singapore.job.title, exact: true }),
      ).toBeVisible();
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("Singapore");
      const comparison = page.getByRole("region", { name: "Role comparison selection" });
      const comparisonPath = `/compare/?jobs=${taipei.id},${singapore.id}`;
      await webExpect(
        comparison.getByRole("link", { name: "Compare selected roles", exact: true }),
      ).toHaveAttribute("href", comparisonPath);
      await webExpect(
        entry.getByRole("link", { name: "Compare selected roles", exact: true }),
      ).toHaveAttribute("href", comparisonPath);
      await entryOption.uncheck();
      await webExpect(comparison.getByRole("status")).toHaveText("1 of 3 roles selected");
      await webExpect(
        entry.getByRole("link", { name: "Compare selected roles", exact: true }),
      ).toHaveCount(0);
      await entryOption.check();
      const comparisonFromEntry = `/compare/?jobs=${singapore.id},${taipei.id}`;
      await webExpect(
        comparison.getByRole("link", { name: "Compare selected roles", exact: true }),
      ).toHaveAttribute("href", comparisonFromEntry);
      await entry.close();
      const peer = await context.newPage();
      await peer.goto(stack.origin + "/jobs/");
      const peerSelection = peer.getByRole("region", { name: "Role comparison selection" });
      await webExpect(
        peerSelection.getByRole("link", { name: "Compare selected roles", exact: true }),
      ).toHaveAttribute("href", comparisonFromEntry);
      await peerSelection.getByRole("button", { name: "Clear comparison", exact: true }).click();
      await webExpect(comparison).toHaveCount(0);
      await peer.reload();
      await webExpect(peerSelection).toHaveCount(0);
      await peer.close();
      await page.getByRole("button", { name: "Open navigation", exact: true }).click();
      await page.getByRole("link", { name: "Discover roles", exact: true }).click();
      await webExpect(page).toHaveURL(stack.origin + "/jobs/");
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("");
      await page.getByLabel("Search jobs", { exact: true }).fill(prefix + " link-history");
      await page.getByLabel("Location", { exact: true }).fill("Singapore");
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await webExpect(
        page.getByRole("button", { name: singapore.job.title, exact: true }),
      ).toBeVisible();
      const path = page.url();
      for (const language of ["中文 繁體中文", "日本語 日本語"]) {
        await page.getByRole("button", { name: language, exact: true }).click();
        await webExpect(page.locator('input[name="location"]')).toHaveValue("Singapore");
        expect(page.url()).toBe(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
      }
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await page.getByRole("button", { name: "Reset filters", exact: true }).click();
      expect(new URL(page.url()).search).toBe("");
      await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("");
      expect(writes).toEqual([]);
    } finally {
      await context.close();
      await browser.close();
    }
  });
  it("compares selected public roles without rankings, private reads or inferred salary facts", async () => {
    const checkedSource = await source(publicationFields, false);
    const uncheckedSource = await source(publicationFields, false);
    const one = await published(
      {
        title: `${prefix} comparison-one`,
        location: "Singapore",
        salary: { min: 80000, max: 120000, currency: "USD", interval: "year" },
        conditions: { workAuthorization: null, education: null, experienceYears: 2 },
      },
      checkedSource,
    );
    const two = await published(
      {
        title: `${prefix} comparison-two`,
        location: "Tokyo",
        salary: { min: 500000, max: null, currency: "JPY", interval: "month" },
      },
      uncheckedSource,
    );
    const three = await published({
      title: `${prefix} comparison-three`,
      location: null,
      salary: null,
    });
    await stack.sql.query("update public.job_sources set last_validated_at=$1 where job_id=$2", [
      "2026-11-30T23:30:00Z",
      one.id,
    ]);
    const four = await published({ title: `${prefix} comparison-four` });
    const browser = await chromium.launch(),
      context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      }),
      page = await context.newPage();
    page.setDefaultTimeout(7000);
    try {
      await page.goto(stack.origin + "/jobs/");
      await page.getByLabel("Search jobs", { exact: true }).fill(`${prefix} comparison`);
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      for (const job of [one, two, three])
        await page.getByRole("checkbox", { name: `Compare ${job.job.title}`, exact: true }).check();
      await webExpect(
        page.getByRole("checkbox", { name: `Compare ${four.job.title}`, exact: true }),
      ).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const privateReads: string[] = [],
        writes: string[] = [];
      page.on("request", (r) => {
        const path = new URL(r.url()).pathname;
        if (path.startsWith("/api/v1/")) privateReads.push(path);
        if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method())) writes.push(path);
      });
      await page.getByRole("link", { name: "Compare selected roles", exact: true }).click();
      await webExpect(page).toHaveURL(/\/compare\/\?jobs=/);
      expect(new URL(page.url()).searchParams.get("jobs")).toBe(
        [one.id, two.id, three.id].join(","),
      );
      await webExpect(
        page.getByRole("heading", { name: "Compare before you apply.", exact: true }),
      ).toBeVisible();
      for (const job of [one, two, three])
        await webExpect(
          page.getByRole("heading", { name: job.job.title, exact: true }),
        ).toBeVisible();
      await webExpect(page.getByText("USD 80,000 – 120,000 / year", { exact: true })).toBeVisible();
      await webExpect(
        page.getByText("JPY 500,000 – Unknown upper bound / month", { exact: true }),
      ).toBeVisible();
      await webExpect(page.getByText("Salary undisclosed", { exact: true })).toBeVisible();
      const firstCard = page.locator(".role-comparison-grid > article").nth(0);
      const secondCard = page.locator(".role-comparison-grid > article").nth(1);
      const demoCard = page.locator(".role-comparison-grid > article").nth(2);
      await webExpect(firstCard.locator(".comparison-source-check time")).toHaveAttribute(
        "datetime",
        /2026-11-30T23:30:00/,
      );
      await webExpect(firstCard.locator(".comparison-source-check")).toHaveText(
        "Last successful validation: Nov 30, 2026 UTC.",
      );
      await webExpect(secondCard.locator(".comparison-source-check")).toHaveText(
        "Last successful validation: Not yet independently validated.",
      );
      await webExpect(demoCard.locator(".comparison-source-check")).toHaveCount(0);
      const condition = page.locator(".comparison-condition");
      const before = page.url();
      await condition.locator("summary").click();
      const field = condition.getByLabel("Condition to compare");
      const values = condition.locator("dd");
      await webExpect(values).toHaveText([
        "Singapore",
        "Tokyo",
        /Location not specified.*Demonstration listing/,
      ]);
      await field.selectOption({ label: "Salary" });
      await webExpect(values).toHaveText([
        "USD 80,000 – 120,000 / year",
        "JPY 500,000 – Unknown upper bound / month",
        /Salary undisclosed.*Demonstration listing/,
      ]);
      expect((await new AxeBuilder({ page }).include(".comparison-condition").analyze()).violations).toEqual([]);
      await field.selectOption({ label: "Work authorization" });
      await webExpect(values.first()).toHaveText("Not stated by the source");
      await condition.getByRole("button").nth(1).click();
      await webExpect(secondCard).toBeFocused();
      await webExpect(secondCard).toBeInViewport();
      await webExpect.poll(() => secondCard.evaluate((card) => card.getBoundingClientRect().left))
        .toBeGreaterThanOrEqual(0);
      expect(page.url()).toBe(before);
      await condition.locator("summary").click();
      await webExpect(values).toHaveCount(0);
      await webExpect(page).toHaveTitle(/Compare published roles/);
      await page.evaluate(() => {
        const url = new URL(location.href);
        url.searchParams.set("private", "unrelated-context");
        history.replaceState(null, "", url);
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async (text: string) => document.body.setAttribute("data-copied", text),
          },
        });
      });
      const shortlist = `${stack.origin}/compare/?jobs=${[one.id, two.id].join(",")}`;
      const copy = page.getByRole("button", { name: "Copy shortlist link", exact: true });
      await copy.click();
      await webExpect(page.getByText("Shortlist link copied.", { exact: true })).toBeVisible();
      await webExpect(page.locator("body")).toHaveAttribute("data-copied", shortlist);
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async () => {
              throw Error("Clipboard denied in fixture");
            },
          },
        });
      });
      await copy.click();
      await webExpect(page.getByLabel("Shortlist link", { exact: true })).toHaveValue(shortlist);
      const awaitingNotes = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download comparison notes", exact: true }).click();
      const file = await awaitingNotes;
      expect(file.suggestedFilename()).toBe("role-comparison.txt");
      const notes = await readFile(await file.path(), "utf8");
      expect(notes).toContain(shortlist);
      expect(notes).toContain("USD 80,000 – 120,000 / year");
      expect(notes).toContain("JPY 500,000 – Unknown upper bound / month");
      expect(notes).toContain("Work authorization · Not stated by the source");
      expect(notes).toContain("Last successful validation: Nov 30, 2026 UTC.");
      expect(notes).toContain("https://jobs.test.invalid/");
      expect(notes).not.toContain("unrelated-context");
      expect(notes).not.toContain(three.job.title);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      for (const [language, themes] of [
        ["EN English", ["Light theme", "Dark theme"]],
        ["中文 繁體中文", ["淺色主題", "深色主題"]],
        ["日本語 日本語", ["ライトテーマ", "ダークテーマ"]],
      ] as const) {
        await page.getByRole("button", { name: language, exact: true }).click();
        await webExpect(firstCard.locator(".comparison-source-check")).toContainText("UTC");
        for (const theme of themes) {
          await page.getByRole("button", { name: theme, exact: true }).click();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        }
      }
      await page.screenshot({ path: ".local/role-comparison-mobile.png", fullPage: true });
      expect(privateReads).toEqual([]);
      expect(writes).toEqual([]);
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await transition(three, "expired");
      await page.reload();
      await webExpect(
        page.getByText("This role is no longer publicly available.", { exact: true }),
      ).toBeVisible();
      await webExpect(
        page.getByRole("heading", { name: three.job.title, exact: true }),
      ).toHaveCount(0);
      await webExpect(
        page.getByRole("heading", { name: one.job.title, exact: true }),
      ).toBeVisible();
      const draftOnly = await draft({ title: `${prefix} private-draft-comparison` });
      await page.goto(stack.origin + "/compare/?jobs=" + [one.id, draftOnly.id].join(","));
      await webExpect(
        page.getByRole("heading", { name: one.job.title, exact: true }),
      ).toBeVisible();
      await webExpect(
        page.getByRole("heading", { name: draftOnly.job.title, exact: true }),
      ).toHaveCount(0);
      await webExpect(
        page.getByRole("button", { name: "Copy shortlist link", exact: true }),
      ).toHaveCount(0);
      await page.goto(stack.origin + "/compare/?jobs=bad,ids");
      await webExpect(
        page.getByRole("heading", { name: "Choose two or three published roles", exact: true }),
      ).toBeVisible();
      expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain(
        "noindex",
      );
      const native = await browser.newContext({ javaScriptEnabled: false }),
        nativePage = await native.newPage();
      try {
        await nativePage.goto(stack.origin + "/compare/?jobs=" + [one.id, two.id].join(","));
        await webExpect(
          nativePage.getByRole("heading", { name: one.job.title, exact: true }),
        ).toBeVisible();
      } finally {
        await native.close();
      }
    } finally {
      await context.close();
      await browser.close();
    }
  });
  it("publishes reviewed jobs for anonymous readers and hides drafts, permissions and unknown IDs", async () => {
    const company = prefix + "-publication";
    const job = await draft({ company });
    expect((await find(job.id)).status).toBe(404);
    await transition(job, "review");
    expect((await find(job.id)).status).toBe(404);
    await transition(job, "published");
    const response = await find(job.id);
    expect(response.status).toBe(200);
    const json = (await response.json()).data as PublishedJob;
    expect(json.salary).toBeNull();
    expect(json.conditions.workAuthorization).toBeNull();
    expect(json.requirements.map((r) => r.priority)).toEqual(["mandatory", "preferred"]);
    expect(json.sources[0]).toMatchObject({ isDemo: true, freshness: "current" });
    expect(JSON.stringify(json)).not.toContain("authorizationBasis");
    expect(JSON.stringify(json)).not.toContain("canonicalKey");
    expect((await find(crypto.randomUUID())).status).toBe(404);
    // The default page follows catalog order and may be full of earlier fixtures.
    const first = (await (await stack.request("jobs")).json()).data[0] as PublishedJob;
    const unfiltered = await fetch(`${stack.origin}/jobs/`);
    expect(unfiltered.status).toBe(200);
    expect(await unfiltered.text()).toContain(first.id);
    const filtered = await fetch(`${stack.origin}/jobs/?${new URLSearchParams({ q: company })}`);
    expect(filtered.status).toBe(200);
    const rendered = await filtered.text();
    expect(rendered).toContain(job.id);
    expect(rendered).toContain(job.job.title);
    expect(rendered).toContain(company);
    const raw = await owner.client.from("jobs").select("*");
    expect(raw.error !== null).toBe(true);
  });
  it("matches multilingual location names through the anonymous catalog and the database helper", async () => {
    const singapore = await published({ location: "Sydney; Singapore (Hybrid)" });
    for (const location of ["Sydney", "新加坡", "シンガポール", "Ｓｉｎｇａｐｏｒｅ"]) {
      const response = await search({ location });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data.map((j: PublishedJob) => j.id)).toContain(singapore.id);
      expect(body.data.find((j: PublishedJob) => j.id === singapore.id).location).toBe(
        "Sydney; Singapore (Hybrid)",
      );
      expect(body.appliedFilters.location).toBe(location);
    }
    const usa = await published({ location: "United States" });
    const australia = await published({ location: "Australia" });
    const us = await (await search({ location: "US" })).json();
    expect(us.data.map((j: PublishedJob) => j.id)).toContain(usa.id);
    expect(us.data.map((j: PublishedJob) => j.id)).not.toContain(australia.id);
    // Exercise PostgreSQL's Unicode character classes, not just duplicated JSON definitions.
    for (const group of locationAliases)
      for (const alias of group) {
        const location = `Hybrid · ${group[0]}`;
        const { rows } = await stack.sql.query(
          "select public.catalog_location_matches($1,$2) as matches",
          [location, alias],
        );
        expect(rows[0].matches, `${location} / ${alias}`).toBe(locationMatches(location, alias));
      }
    for (const [location, query] of [
      ["Australia", "US"],
      ["Russia", "US"],
      ["Remote", "新加坡"],
      ["Singaporean", "新加坡"],
      ["Seoul", "韓国"],
      ["North Korea", "韓国"],
    ]) {
      const { rows } = await stack.sql.query(
        "select public.catalog_location_matches($1,$2) as matches",
        [location, query],
      );
      expect(rows[0].matches).toBe(false);
    }
    // The helper is an implementation detail; anonymous access stays through bounded catalog RPC.
    const rpc = await owner.client.rpc("catalog_location_matches", {
      p_location: "Singapore",
      p_preference: "新加坡",
    });
    expect(rpc.error).not.toBeNull();
  });
  it("retains all ten original specialization seeds and supports bilingual AND queries with combined filters", async () => {
    const seeded = await stack.sql.query(
      "select id,title,aliases from public.job_specializations order by id",
    );
    expect(seeded.rows).toEqual(
      careerPaths
        .map(({ id, title, aliases }) => ({ id, title, aliases }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    );
    const job = await published({
      title: "Data insight engineer",
      specialization: "data-analytics-science",
      workplace: "Hybrid",
      level: "Senior",
      location: "Taipei",
    });
    const response = await search({
      q: `${prefix} 資料科學家`,
      workplace: "Hybrid",
      level: "Senior",
      location: "tai",
      track: "Engineering & data",
    });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.data.map((item: PublishedJob) => item.id)).toContain(job.id);
    expect(result.recipe).toBe("lexical-v1");
    expect(result.appliedFilters.q).toBe(`${prefix} 資料科學家`);
    expect(Object.keys(result.counts)).toHaveLength(10);
    expect(
      (await (await search({ q: `${prefix} 資料科學家`, workplace: "On-site" })).json()).data,
    ).toHaveLength(0);
    expect((await (await search({ q: `${prefix} % OR 1=1` })).json()).data).toHaveLength(0);
    expect((await stack.request("jobs?workplace=Anywhere")).status).toBe(400);
    expect((await stack.request("jobs?limit=2&limit=3")).status).toBe(400);
  });
  it("finds all ten career categories with Japanese queries while retaining source facts and AND filters", async () => {
    const cases = [
      ["ai-llm-applications", "ＡＩエンジニア"],
      ["machine-learning", "機械学習"],
      ["data-analytics-science", "データ分析"],
      ["data-engineering", "データエンジニア"],
      ["mlops-platform", "モデル運用"],
      ["computer-vision-edge", "画像認識"],
      ["ai-product-consulting", "AI導入コンサルタント"],
      ["ai-automation-operations", "業務自動化"],
      ["ai-research", "AI研究者"],
      ["ai-design-content", "生成AIコンテンツ"],
    ] as const;
    const sourceId = await source();
    for (const [specialization, term] of cases) {
      const job = await published(
        {
          title: `${prefix} independent original title`,
          specialization,
          location: "Taipei",
          workplace: "Hybrid",
        },
        sourceId,
      );
      const response = await search({
        q: `${prefix} ${term}`,
        location: "タイペイ",
        workplace: "Hybrid",
        specialization,
      });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data.map((j: PublishedJob) => j.id)).toContain(job.id);
      const found = body.data.find((j: PublishedJob) => j.id === job.id);
      expect(found.title).toBe(job.job.title);
      expect(
        found.requirements.map((r: PublishedJob["requirements"][number]) => ({
          text: r.text,
          priority: r.priority,
          skills: [...r.skills].sort(),
        })),
      ).toEqual(job.job.requirements.map((r) => ({ ...r, skills: [...r.skills].sort() })));
      expect(found.conditions).toEqual(job.job.conditions);
      expect(found.translations).toEqual({});
      expect(body.recipe).toBe("lexical-v1");
      expect(body.counts[specialization]).toBeGreaterThan(0);
      expect(
        (
          await (
            await search({
              q: `${prefix} ${term} impossible-japanese-search-token`,
              specialization,
            })
          ).json()
        ).data,
      ).toEqual([]);
      expect(
        (
          await (
            await search({ q: `${prefix} ${term}`, specialization, workplace: "On-site" })
          ).json()
        ).data,
      ).toEqual([]);
    }
  });
  it("searches explicit public conditions without treating unknown or negated conditions as eligibility", async () => {
    const conditions = {
      workAuthorization: "Employer states Japan visa sponsorship for international candidates.",
      education: "Relevant technical postgraduate degree",
      experienceYears: null,
    };
    const yes = await published({
      title: "Explicit public conditions",
      location: "Tokyo",
      conditions,
    });
    const no = await published({
      title: "Explicit negative conditions",
      location: "Tokyo",
      conditions: {
        ...conditions,
        workAuthorization: "Employer says no visa sponsorship is available.",
        education: null,
      },
    });
    const unknown = await published({ title: "Unknown public conditions", location: "Tokyo" });
    await draft({ location: "Tokyo", conditions });
    const expired = await published({ location: "Tokyo", conditions });
    await transition(expired, "expired");
    const restrictedSource = await source();
    const restricted = await published({ location: "Tokyo", conditions }, restrictedSource);
    await stack.sql.query(
      "update public.sources set permitted_fields=array_remove(permitted_fields,'conditions') where id=$1",
      [restrictedSource],
    );
    const result = await search({ q: `${prefix} visa sponsorship`, location: "東京" });
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body.data.map((j: PublishedJob) => j.id).sort()).toEqual([yes.id, no.id].sort());
    expect(body.data.find((j: PublishedJob) => j.id === no.id).conditions.workAuthorization).toBe(
      "Employer says no visa sponsorship is available.",
    );
    expect(
      (await (await search({ q: `${prefix} postgraduate`, location: "東京" })).json()).data.map(
        (j: PublishedJob) => j.id,
      ),
    ).toEqual([yes.id]);
    expect(
      (
        await (
          await search({
            q: `${prefix} visa sponsorship unrelated-condition-token`,
            location: "東京",
          })
        ).json()
      ).data,
    ).toEqual([]);
    expect((await find(restricted.id)).status).toBe(404);
    expect((await find(unknown.id)).status).toBe(200);
    expect(body.recipe).toBe("lexical-v1");
  });
  it("requires real admin authorization, review transitions and complete publication rights", async () => {
    expect((await stack.request("admin/catalog/jobs", owner, "POST", {})).status).toBe(403);
    expect((await stack.request("admin/catalog/jobs", undefined, "POST", {})).status).toBe(401);
    const restricted = await source(["title"]);
    const job = await draft({}, restricted);
    expect(
      (
        await stack.request(`admin/catalog/jobs/${job.id}/status`, admin, "POST", {
          expectedRevision: 1,
          status: "published",
        })
      ).status,
    ).toBe(409);
    await transition(job, "review");
    expect(
      (
        await stack.request(`admin/catalog/jobs/${job.id}/status`, admin, "POST", {
          expectedRevision: job.revision,
          status: "published",
        })
      ).status,
    ).toBe(403);
    expect((await find(job.id)).status).toBe(404);
    const invalid = await stack.request("admin/catalog/jobs", admin, "POST", {
      job: { ...baseJob, canonicalKey: `${prefix}-${++sequence}` },
      source: { sourceId: restricted, externalId: "bad-url", url: "https://other.invalid/" },
    });
    expect(invalid.status).toBe(400);
    const writes = await owner.client
      .from("jobs")
      .insert({ canonical_key: "forged", company_id: crypto.randomUUID(), status: "published" });
    expect(writes.error !== null).toBe(true);
  });
  it("deduplicates canonical openings and external source IDs without losing multiple sources", async () => {
    const job = await published({ title: `Deduplicated public opening ${crypto.randomUUID()}` });
    const secondSource = await source();
    const link = {
      sourceId: secondSource,
      externalId: `external-${++sequence}`,
      url: "https://jobs.test.invalid/second",
    };
    expect(
      (await stack.request(`admin/catalog/jobs/${job.id}/sources`, admin, "POST", link)).status,
    ).toBe(200);
    expect(
      (await stack.request(`admin/catalog/jobs/${job.id}/sources`, admin, "POST", link)).status,
    ).toBe(200);
    const detail = (await (await find(job.id)).json()).data;
    expect(detail.sources).toHaveLength(2);
    const results = (await (await search({ q: `${prefix} ${job.job.title}` })).json()).data;
    expect(results.filter((item: PublishedJob) => item.id === job.id)).toHaveLength(1);
    const duplicate = await stack.request("admin/catalog/jobs", admin, "POST", {
      job: job.job,
      source: {
        sourceId: secondSource,
        externalId: `external-${++sequence}`,
        url: "https://jobs.test.invalid/duplicate",
      },
    });
    expect(duplicate.status).toBe(409);
    const externalDuplicate = await stack.request("admin/catalog/jobs", admin, "POST", {
      job: { ...job.job, canonicalKey: `${prefix}-${++sequence}` },
      source: link,
    });
    expect(externalDuplicate.status).toBe(409);
  });
  it("treats network failures as uncertain and closes only after the remaining source closes", async () => {
    const job = await published();
    const secondSource = await source();
    expect(
      (
        await stack.request(`admin/catalog/jobs/${job.id}/sources`, admin, "POST", {
          sourceId: secondSource,
          externalId: `external-${++sequence}`,
          url: "https://jobs.test.invalid/alternate",
        })
      ).status,
    ).toBe(200);
    const sources = (await (await find(job.id)).json()).data.sources as {
      id: string;
      lastValidatedAt: string | null;
    }[];
    const observe = (id: string, event: string) =>
      stack.request(`admin/catalog/observations/${id}/record`, admin, "POST", { event });
    expect((await observe(sources[0].id, "confirmed_active")).status).toBe(200);
    const lastValidated = (await (await find(job.id)).json()).data.sources.find(
      (source: { id: string }) => source.id === sources[0].id,
    ).lastValidatedAt;
    expect((await observe(sources[0].id, "network_failure")).status).toBe(200);
    const uncertain = (await (await find(job.id)).json()).data.sources.find(
      (source: { id: string }) => source.id === sources[0].id,
    );
    expect(uncertain.freshness).toBe("uncertain");
    expect(uncertain.lastValidatedAt).toBe(lastValidated);
    expect((await observe(sources[0].id, "confirmed_closed")).status).toBe(200);
    expect((await find(job.id)).status).toBe(200);
    expect((await observe(sources[0].id, "network_failure")).status).toBe(200);
    expect(
      (await (await find(job.id)).json()).data.sources.some(
        (source: { id: string }) => source.id === sources[0].id,
      ),
    ).toBe(false);
    expect((await observe(sources[1].id, "confirmed_closed")).status).toBe(200);
    expect((await find(job.id)).status).toBe(404);
    expect(
      (await stack.sql.query("select status from public.jobs where id=$1", [job.id])).rows[0]
        .status,
    ).toBe("expired");
  });
  it("revokes source rights immediately and requires a new review before republishing", async () => {
    const job = await published();
    expect(
      (
        await stack.request(`admin/catalog/sources/${job.sourceId}/status`, admin, "POST", {
          status: "revoked",
        })
      ).status,
    ).toBe(200);
    expect((await find(job.id)).status).toBe(404);
    expect(
      (
        await stack.request(`admin/catalog/sources/${job.sourceId}/status`, admin, "POST", {
          status: "active",
        })
      ).status,
    ).toBe(200);
    expect((await find(job.id)).status).toBe(404);
    job.revision = Number(
      (await stack.sql.query("select revision from public.jobs where id=$1", [job.id])).rows[0]
        .revision,
    );
    await transition(job, "published");
    expect((await find(job.id)).status).toBe(200);
  });
  it("keeps prior job versions immutable and rejects conflicting concurrent edits", async () => {
    const job = await published();
    const first = (await (await find(job.id)).json()).data;
    const results = await Promise.all(
      ["First edit", "Second edit"].map((title) =>
        stack.request(`admin/catalog/jobs/${job.id}`, admin, "PATCH", {
          expectedRevision: job.revision,
          job: { ...job.job, title },
        }),
      ),
    );
    expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await find(job.id)).status).toBe(404);
    const old = await stack.sql.query("select title from public.job_versions where id=$1", [
      first.versionId,
    ]);
    expect(old.rows[0].title).toBe(first.title);
    const versions = await stack.sql.query(
      "select count(*)::int count from public.job_versions where job_id=$1",
      [job.id],
    );
    expect(versions.rows[0].count).toBe(2);
  });
  it("uses stable keyset pages and rejects a cursor after catalog changes or filter tampering", async () => {
    const tag = `${prefix} PageGroup`;
    for (let i = 0; i < 3; i++) await published({ title: `${tag} ${i}` });
    const first = await (await search({ q: tag, limit: 2 })).json();
    expect(first.data).toHaveLength(2);
    expect(first.nextCursor).toBeTypeOf("string");
    const next = await (await search({ q: tag, limit: 2, cursor: first.nextCursor })).json();
    expect(next.data).toHaveLength(1);
    expect(new Set([...first.data, ...next.data].map((item) => item.id)).size).toBe(3);
    expect((await search({ q: `${tag} changed`, cursor: first.nextCursor })).status).toBe(400);
    await published({ title: `${tag} new` });
    expect((await search({ q: tag, cursor: first.nextCursor })).status).toBe(409);
    expect((await search({ cursor: "malformed" })).status).toBe(400);
  });
  it("orders filtered jobs by addition date, then UUID, across shareable sorted pages", async () => {
    const tag = `${prefix} NewestOrder`;
    const jobs = await Promise.all(
      ["Older", "Tie A", "Tie B", "Newest", "Expired"].map((label) =>
        published({ title: `${tag} ${label}` }),
      ),
    );
    const [older, tieA, tieB, newest, expired] = jobs;
    const expected = [newest.id, ...[tieA.id, tieB.id].sort(), older.id];
    const newestAt = "2026-12-04T23:30:00Z";
    await stack.sql.query(
      `update public.jobs
       set published_at = case
         when id = $1 then '2026-10-02'::timestamptz
         when id = $2 or id = $3 then '2026-11-18'::timestamptz
         else $6::timestamptz
       end,
       expires_at = case when id = $5 then now() - interval '1 day' else expires_at end
       where id in ($1, $2, $3, $4, $5)`,
      [...jobs.map((job) => job.id), newestAt],
    );
    const params = { q: tag, sort: "newest", limit: 2 };
    const first = await (await search(params)).json();
    const next = await (await search({ ...params, cursor: first.nextCursor })).json();
    expect([...first.data, ...next.data].map((item) => item.id)).toEqual(expected);
    expect(next.nextCursor).toBeNull();
    expect(first.appliedFilters.sort).toBe("newest");
    expect((await search({ q: tag, cursor: first.nextCursor })).status).toBe(400);
    expect((await search({ q: tag, sort: "arbitrary" })).status).toBe(400);

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const query = new URLSearchParams({ q: tag });
      await page.goto(`${stack.origin}/jobs/?${query}`);
      await page.locator(".catalog-extra > summary").click();
      const selector = page.getByLabel("Sort results", { exact: true });
      await selector.selectOption("newest");
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await webExpect(page).toHaveURL(/[?&]sort=newest/);
      const cards = page.locator(".catalog-job-card");
      await webExpect(cards).toHaveCount(4);
      await webExpect(cards.first()).toContainText(`${tag} Newest`);
      await webExpect(cards.first().locator("time").first()).toContainText("Added to RoleFoundry");
      await page.reload();
      await webExpect(selector).toHaveValue("newest");
      await webExpect(cards.first()).toContainText(`${tag} Newest`);
      await page.getByRole("button", { name: "Reset filters", exact: true }).click();
      await webExpect(selector).toHaveValue("");
      await webExpect(page).toHaveURL(`${stack.origin}/jobs/`);
      await page.goBack();
      await webExpect(selector).toHaveValue("newest");
      await webExpect(cards.first()).toContainText(`${tag} Newest`);
    } finally {
      await browser.close();
    }
    await stack.sql.query("update public.jobs set expires_at=now()-interval '1 day' where id=$1", [
      first.data.at(-1).id,
    ]);
    expect((await search({ ...params, cursor: first.nextCursor })).status).toBe(409);
  });
  it("requires a current and permitted real source checked within the past seven days", async () => {
    const tag = `${prefix} SourceWindow`;
    const real = await source(publicationFields, false);
    const demoSource = await source();
    const withdrawn = await source(publicationFields, false);
    const recent = await published({ title: `${tag} Recent` }, real);
    const nearCutoff = await published({ title: `${tag} Near cutoff` }, real);
    const older = await published({ title: `${tag} Older check` }, real);
    const uncertain = await published({ title: `${tag} Uncertain real source` }, real);
    const noCheck = await published({ title: `${tag} No check` }, real);
    const testOnly = await published({ title: `${tag} Demo source` }, demoSource);
    const future = await published({ title: `${tag} Future timestamp` }, real);
    const revoked = await published({ title: `${tag} Revoked real source` }, withdrawn);
    for (const [job, sourceId] of [
      [uncertain, demoSource],
      [revoked, real],
    ] as const) {
      const response = await stack.request(`admin/catalog/jobs/${job.id}/sources`, admin, "POST", {
        sourceId,
        externalId: `external-${++sequence}`,
        url: `https://jobs.test.invalid/${sequence}`,
      });
      expect(response.status).toBe(200);
    }
    await stack.sql.query(
      `update public.job_sources
          set last_validated_at = case when job_id=$1 then now()-interval '167 hours'
                                       when job_id=$2 then now()-interval '169 hours'
                                       when job_id=$3 then now()+interval '1 hour'
                                       else now()-interval '1 day' end,
              freshness = case when job_id=$4 and source_id=$5 then 'uncertain' else 'current' end
        where job_id=any($6::uuid[]) and not (job_id=$7 and source_id=$5)`,
      [
        nearCutoff.id,
        older.id,
        future.id,
        uncertain.id,
        real,
        [recent.id, nearCutoff.id, older.id, uncertain.id, testOnly.id, future.id, revoked.id],
        revoked.id,
      ],
    );
    await stack.sql.query("update public.sources set status='revoked' where id=$1", [withdrawn]);
    const order = { q: tag, sort: "newest", freshness: "recent-validation", limit: 1 };
    const first = await (await search(order)).json();
    expect(first.data).toHaveLength(1);
    expect(first.nextCursor).toBeTypeOf("string");
    const next = await (await search({ ...order, cursor: first.nextCursor })).json();
    expect(next.data).toHaveLength(1);
    expect(next.nextCursor).toBeNull();
    expect([...first.data, ...next.data].map((job: PublishedJob) => job.id).sort()).toEqual(
      [recent.id, nearCutoff.id].sort(),
    );
    expect(first.appliedFilters.freshness).toBe("recent-validation");
    expect(Object.values(first.counts).reduce((sum: number, value) => sum + Number(value), 0)).toBe(
      2,
    );
    expect((await search({ q: tag, sort: "newest", cursor: first.nextCursor })).status).toBe(400);
    expect((await search({ q: tag, freshness: "arbitrary" })).status).toBe(400);
    const unfiltered = await (await search({ q: tag })).json();
    expect(unfiltered.data.map((job: PublishedJob) => job.id)).toContain(noCheck.id);
    expect(unfiltered.data.map((job: PublishedJob) => job.id)).toContain(revoked.id);

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const oldPage = Promise.withResolvers<void>();
      const releaseOldPage = Promise.withResolvers<void>();
      const oldPageFinished = Promise.withResolvers<void>();
      await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
        const url = new URL(route.request().url());
        if (url.searchParams.has("cursor") && !url.searchParams.has("freshness")) {
          try {
            const response = await route.fetch();
            oldPage.resolve();
            await releaseOldPage.promise;
            await route.fulfill({ response });
          } catch (error) {
            // Chromium may abort the unfiltered request when the filter changes.
            if (!route.request().failure()) oldPage.reject(error);
          } finally {
            oldPageFinished.resolve();
          }
          return;
        }
        url.searchParams.set("limit", "2");
        await route.continue({ url: url.href });
      });
      await page.goto(`${stack.origin}/jobs/?${new URLSearchParams({ q: tag })}`);
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await page.getByRole("button", { name: "Load more roles" }).click();
      await oldPage.promise;
      await page.locator(".catalog-extra > summary").click();
      const toggle = page.getByRole("checkbox", { name: "Source verified in the past 7 days" });
      await toggle.check();
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await webExpect(page).toHaveURL(/[?&]freshness=recent-validation/);
      const cards = page.locator(".catalog-job-card");
      await webExpect(cards).toHaveCount(2);
      releaseOldPage.resolve();
      await oldPageFinished.promise;
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await webExpect(cards).toHaveCount(2);
      await webExpect(cards.getByText(/Older check|Uncertain real source|Demo source/)).toHaveCount(
        0,
      );
      await page.reload();
      await webExpect(toggle).toBeChecked();
      await webExpect(cards).toHaveCount(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    } finally {
      await browser.close();
    }
  });
  it("shows saved radar search counts for completed scans and clears them after a failed refresh", async () => {
    const member = await stack.member();
    const real = await source(publicationFields, false);
    const tag = `${prefix}-radar-count`;
    const first = await published(
      { title: `${tag} First remote opening`, workplace: "Remote" },
      real,
    );
    await stack.sql.query("update public.job_sources set last_validated_at=now() where job_id=$1", [
      first.id,
    ]);
    await published({ title: `${tag} Unchecked remote opening`, workplace: "Remote" }, real);
    await published({ title: `${tag} Hybrid opening`, workplace: "Hybrid" }, real);
    await published({ title: `${tag} Demo opening`, workplace: "Remote" });
    const expired = await published({ title: `${tag} Expired opening`, workplace: "Remote" }, real);
    await stack.sql.query("update public.jobs set expires_at=now()-interval '1 day' where id=$1", [
      expired.id,
    ]);
    const preferences = {
      ...emptyRadarPreferences,
      query: tag,
      workplaces: ["Remote"],
      recentValidation: true,
    };
    for (const [revision, name, query] of [
      [0, "Remote research", tag],
      [1, "No matches", `${tag} impossible`],
    ] as const) {
      const response = await stack.request("outcomes/radar", member, "PATCH", {
        operation: "save-search",
        expectedRevision: revision,
        name,
        searchId: null,
        preferences: { ...preferences, query },
      });
      expect(response.status).toBe(200);
    }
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
      await scopeRadarFixtures(page, tag);
      await page.goto(`${stack.origin}/radar/#saved-radar-searches`);
      const options = page.getByLabel("Choose a radar search", { exact: true });
      await webExpect(
        options.getByRole("option", { name: "Remote research · 1 in this scan", exact: true }),
      ).toHaveCount(1);
      await webExpect(
        options.getByRole("option", { name: "No matches · 0 in this scan", exact: true }),
      ).toHaveCount(1);
      await options.selectOption({ label: "Remote research · 1 in this scan" });
      await page.getByRole("button", { name: "Open saved search", exact: true }).click();
      await webExpect(
        page
          .getByRole("region", { name: "Radar shortlist" })
          .getByText("1 roles match the current filters", { exact: true }),
      ).toBeVisible();

      const catalog = /\/api\/v1\/jobs\/?\?/;
      await page.route(catalog, (route) =>
        route.fulfill({
          status: 503,
          json: { error: { code: "RF_UNAVAILABLE", message: "Fixture scan failed" } },
        }),
      );
      const refresh = page.getByRole("button", { name: "Refresh radar", exact: true });
      await refresh.click();
      await webExpect(page.getByText("Fixture scan failed", { exact: true })).toBeVisible();
      await webExpect(
        options.getByRole("option", { name: "Remote research", exact: true }),
      ).toHaveCount(1);
      await webExpect(options.getByRole("option", { name: /in this scan/ })).toHaveCount(0);

      await page.unroute(catalog);
      const another = await published(
        { title: `${tag} Another remote opening`, workplace: "Remote" },
        real,
      );
      await stack.sql.query(
        "update public.job_sources set last_validated_at=now() where job_id=$1",
        [another.id],
      );
      await refresh.click();
      await webExpect(
        options.getByRole("option", { name: "Remote research · 2 in this scan", exact: true }),
      ).toHaveCount(1);
      await webExpect(
        page
          .getByRole("region", { name: "Radar shortlist" })
          .getByText("2 roles match the current filters", { exact: true }),
      ).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    } finally {
      await context.close();
      await browser.close();
    }
  });

  it("isolates private idempotent bookmarks and preserves saved snapshots after retirement", async () => {
    const job = await published();
    expect((await stack.request(`bookmarks/${job.id}`, undefined, "PUT", {})).status).toBe(401);
    const results = await Promise.all(
      Array.from({ length: 8 }, () => stack.request(`bookmarks/${job.id}`, owner, "PUT", {})),
    );
    expect(results.every((response) => response.status === 200)).toBe(true);
    const list = await (await stack.request("bookmarks", owner)).json();
    expect(list.data).toHaveLength(1);
    expect(list.revision).toBe(1);
    expect(list.data[0].jobId).toBe(job.id);
    const others = await other.client.from("bookmarks").select("*");
    expect(others.error).toBeNull();
    expect(others.data).toEqual([]);
    expect((await (await stack.request("bookmarks", other)).json()).data).toEqual([]);
    const forged = await other.client
      .from("bookmarks")
      .insert({ user_id: owner.id, job_id: job.id });
    expect(forged.error !== null).toBe(true);
    await transition(job, "expired");
    expect((await find(job.id)).status).toBe(404);
    const retired = (await (await stack.request("bookmarks", owner)).json()).data[0];
    expect(retired).toMatchObject({ title: job.job.title, company: prefix, available: false });
    expect((await stack.request(`bookmarks/${job.id}`, owner, "PUT", {})).status).toBe(200);
    expect((await stack.request(`bookmarks/${job.id}`, other, "PUT", {})).status).toBe(404);
    expect((await stack.request(`bookmarks/${job.id}`, owner, "DELETE", {})).status).toBe(200);
    expect((await stack.request(`bookmarks/${job.id}`, owner, "DELETE", {})).status).toBe(200);
    expect((await (await stack.request("bookmarks", owner)).json()).revision).toBe(2);
  });
  it("excludes automatically expired and rejected jobs and does not expose private helper RPCs", async () => {
    const rejected = await draft();
    await transition(rejected, "review");
    await transition(rejected, "rejected");
    expect((await find(rejected.id)).status).toBe(404);
    const company = prefix + "-auto-expiry";
    const job = await published({ company });
    const results = async () => (await (await search({ q: company })).json()).data as PublishedJob[];
    expect((await results()).map((row) => row.id)).toEqual([job.id]);
    await stack.sql.query(
      "update public.jobs set expires_at=now()-interval '1 second' where id=$1",
      [job.id],
    );
    expect((await find(job.id)).status).toBe(404);
    expect(await results()).toEqual([]);
    const helper = await owner.client.rpc("catalog_job_json", { p_job: job.id });
    expect(helper.error !== null).toBe(true);
    const wrongOrigin = await stack.request(
      `bookmarks/${job.id}`,
      owner,
      "DELETE",
      {},
      { Origin: "https://other.invalid" },
    );
    expect(wrongOrigin.status).toBe(403);
  });
  it("browses guides anonymously and saves a published role from a real mobile browser", async () => {
    const job = await published({ title: `${prefix} BrowserRole` });
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${stack.origin}/jobs/`);
      const paths = page.locator(".catalog-paths > summary");
      await webExpect(page.locator(".catalog-extra")).not.toHaveAttribute("open");
      await webExpect(page.locator(".catalog-paths")).not.toHaveAttribute("open");
      await webExpect(page.locator(".catalog-job-card").first()).toBeInViewport();
      await paths.click();
      await webExpect(
        page.getByRole("group", { name: "AI career specializations" }).getByRole("button"),
      ).toHaveCount(10);
      await paths.click();
      await page.getByLabel("Search jobs", { exact: true }).fill(`${prefix} BrowserRole`);
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await webExpect(page.getByRole("button", { name: job.job.title, exact: true })).toBeVisible();
      await page.getByRole("button", { name: job.job.title, exact: true }).click();
      await webExpect(page.getByRole("dialog")).toContainText("Unknown / not supplied");
      await webExpect(page.getByRole("dialog")).toContainText(
        "Demonstration listing; fictional data",
      );
      await page.getByRole("button", { name: "Close job details", exact: true }).click();
      await page.getByRole("button", { name: `Save ${job.job.title}`, exact: true }).click();
      await webExpect(
        page.getByRole("link", { name: "Sign in to save roles", exact: true }),
      ).toBeVisible();
      await context.addCookies(
        owner.cookie.split("; ").map((entry) => {
          const index = entry.indexOf("=");
          return {
            name: entry.slice(0, index),
            value: entry.slice(index + 1),
            url: stack.origin,
            httpOnly: true,
            sameSite: "Lax" as const,
          };
        }),
      );
      await page.reload();
      await page.getByLabel("Search jobs", { exact: true }).fill(`${prefix} BrowserRole`);
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await page.getByRole("button", { name: `Save ${job.job.title}`, exact: true }).click();
      await webExpect(page.getByRole("status")).toContainText("Role saved privately");
      await page.getByRole("button", { name: "My saved roles", exact: true }).click();
      await webExpect(
        page.getByRole("heading", { name: job.job.title, exact: true }),
      ).toBeVisible();
      await page.reload();
      await page.getByRole("button", { name: "My saved roles", exact: true }).click();
      await webExpect(
        page.getByRole("heading", { name: job.job.title, exact: true }),
      ).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect(errors).toEqual([]);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: ".local/catalog-mobile.png",
        fullPage: true,
        animations: "disabled",
      });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.getByRole("button", { name: "Browse roles", exact: true }).click();
      await page.getByLabel("Search jobs", { exact: true }).fill(`${prefix} BrowserRole`);
      await page.getByRole("button", { name: "Search published roles", exact: true }).click();
      await webExpect(page.getByRole("button", { name: job.job.title, exact: true })).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: ".local/catalog-desktop.png",
        fullPage: true,
        animations: "disabled",
      });
    } finally {
      await browser.close();
    }
  });
  it("serves public catalog API and rendered jobs with no service key or identity backend", async () => {
    const port = 3310;
    await new Promise<void>((resolve, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve()));
    });
    const server = spawn(process.execPath, [".next/standalone/server.js"], {
      stdio: "ignore",
      env: {
        ...process.env,
        HOSTNAME: "127.0.0.1",
        PORT: String(port),
        ROLEFOUNDRY_CATALOG_ENABLED: "true",
        ROLEFOUNDRY_IDENTITY_ENABLED: "false",
        SUPABASE_URL: stack.env.API_URL,
        SUPABASE_ANON_KEY: stack.env.ANON_KEY,
        SUPABASE_SERVICE_ROLE_KEY: "",
      },
    });
    try {
      let ready = false;
      for (let attempt = 0; attempt < 60; attempt++) {
        if (server.exitCode !== null) throw Error("Owned public-only server exited.");
        try {
          const response = await fetch(`http://127.0.0.1:${port}/api/v1/jobs/`);
          if (response.ok) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      expect(ready).toBe(true);
      expect((await fetch(`http://127.0.0.1:${port}/api/v1/courses/`)).status).toBe(200);
      expect((await fetch(`http://127.0.0.1:${port}/api/v1/identity/session/`)).status).toBe(503);
      const rendered = await (await fetch(`http://127.0.0.1:${port}/jobs/`)).text();
      expect(rendered).toContain(prefix);
    } finally {
      server.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        if (server.exitCode !== null) resolve();
        else server.once("close", () => resolve());
      });
    }
  });
});

it("filters explicit disclosures and carries them into private Radar and named searches", async () => {
  const policy = "Applicants must already have authorization to work in Taiwan.";
  const salary = { min: null, max: 120000, currency: "USD", interval: "year" } as const;
  const real = await source(publicationFields, false);
  const both = await published(
    {
      title: "DisclosureFixture Both",
      salary,
      conditions: { ...baseJob.conditions, workAuthorization: policy },
    },
    real,
  );
  const onlySalary = await published({ title: "DisclosureFixture Salary Only", salary }, real);
  const onlyAuthorization = await published(
    {
      title: "DisclosureFixture Authorization Only",
      conditions: { ...baseJob.conditions, workAuthorization: policy },
    },
    real,
  );
  await published(
    {
      title: "DisclosureFixture Blank",
      conditions: { ...baseJob.conditions, workAuthorization: "　  " },
    },
    real,
  );
  const q = `${prefix} DisclosureFixture`;
  const result = async (filters: Record<string, string>) => {
    const response = await search({ q, ...filters });
    expect(response.status).toBe(200);
    return (await response.json()).data.map((job: PublishedJob) => job.id).sort();
  };
  expect(await result({ salaryDisclosure: "stated" })).toEqual([both.id, onlySalary.id].sort());
  expect(await result({ workAuthorizationDisclosure: "stated" })).toEqual(
    [both.id, onlyAuthorization.id].sort(),
  );
  expect(
    await result({ salaryDisclosure: "stated", workAuthorizationDisclosure: "stated" }),
  ).toEqual([both.id]);
  expect((await search({ salaryDisclosure: "unknown" })).status).toBe(400);
  expect((await search({ workAuthorizationDisclosure: "sponsorship" })).status).toBe(400);

  const browser = await chromium.launch();
  try {
    const member = await stack.member();
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies(
      member.cookie.split("; ").map((entry) => {
        const separator = entry.indexOf("=");
        return {
          name: entry.slice(0, separator),
          value: entry.slice(separator + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    await page.goto(
      `${stack.origin}/jobs/?${new URLSearchParams({ q, salaryDisclosure: "stated", workAuthorizationDisclosure: "stated" })}`,
    );
    await webExpect(
      page.getByRole("checkbox", { name: "Salary disclosed", exact: true }),
    ).toBeChecked();
    await webExpect(
      page.getByRole("checkbox", { name: "Work authorization details stated", exact: true }),
    ).toBeChecked();
    await webExpect(page.locator(".catalog-job-card")).toHaveCount(1);
    await webExpect(page.locator(".catalog-job-card")).toContainText(policy);
    const compact = page.getByRole("button", { name: "Compact list" });
    await webExpect(compact).toHaveAttribute("aria-pressed", "false");
    await compact.click();
    await page.reload();
    await webExpect(compact).toHaveAttribute("aria-pressed", "true");
    const card = page.locator(".catalog-job-card[data-compact]");
    await webExpect(card).toContainText(policy);
    await webExpect(card).toContainText("120,000");
    await webExpect(card.getByRole("checkbox", { name: /^Compare/ })).toBeVisible();
    await compact.click();
    await webExpect(card).toHaveCount(0);
    const radarLink = page.getByRole("link", { name: "Preview in job radar", exact: true });
    await webExpect(radarLink).toHaveAttribute(
      "href",
      /salaryDisclosure=stated.*workAuthorizationDisclosure=stated/,
    );
    await scopeRadarFixtures(page, q);
    // Retain only public catalog status and page metadata in failure diagnostics.
    const scans: string[] = [];
    page.on("response", async (response) => {
      if (!/^\/api\/v1\/jobs\/?$/.test(new URL(response.url()).pathname)) return;
      const data = await response.json().catch(() => null);
      scans.push(
        [response.status(), data?.revision, data?.data?.length, Boolean(data?.nextCursor)].join("/"),
      );
    });
    await radarLink.click();
    await page.getByRole("button", { name: "Use these filters", exact: true }).click();
    await webExpect(
      page.getByRole("checkbox", { name: "Salary disclosed", exact: true }),
    ).toBeChecked();
    await webExpect(
      page.getByRole("checkbox", { name: "Work authorization details stated", exact: true }),
    ).toBeChecked();
    const shortlist = page.getByRole("region", { name: "Radar shortlist" });
    await webExpect
      .poll(async () => {
        const count = await shortlist.locator(".catalog-job-card").count();
        if (count === 1) return "matched";
        const loading = await shortlist.getByText("Checking published roles…", { exact: true }).isVisible();
        const empty = await shortlist.getByRole("heading", { name: "No shortlist yet" }).isVisible();
        const errors = await page.getByRole("alert").count();
        return JSON.stringify({ count, loading, empty, errors, scans });
      }, { timeout: 15_000 })
      .toBe("matched");
    await webExpect(page.locator(".catalog-job-card")).toContainText(policy);

    const preferences = {
      ...emptyRadarPreferences,
      query: `${q} applicants must already`,
      salaryDisclosed: true,
      workAuthorizationStated: true,
    };
    const state = (await (await stack.request("outcomes/radar", member)).json()).data;
    const saved = await stack.request("outcomes/radar", member, "PATCH", {
      operation: "save-search",
      expectedRevision: state.revision,
      searchId: null,
      name: "Disclosures",
      preferences,
    });
    expect(saved.status).toBe(200);
    expect((await saved.json()).data.savedSearches[0].preferences).toEqual(preferences);
    const rejected = await member.client.rpc("job_radar_change", {
      p_data: {
        operation: "save",
        expectedRevision: state.revision + 1,
        preferences: { ...preferences, salaryDisclosed: false },
      },
    });
    expect(rejected.error?.message).toContain("RF_INVALID_INPUT");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});

it("summarizes only loaded public skills and opens a focused joint study plan", async () => {
  const group = "Breakdown-" + crypto.randomUUID();
  const first = await published(
    {
      title: group + " A",
      requirements: [
        { text: "Python fundamentals", priority: "mandatory", skills: ["python"] },
        { text: "Python processes", priority: "mandatory", skills: ["python"] },
        { text: "SQL analysis", priority: "mandatory", skills: ["sql"] },
        { text: "Meet in Taipei twice per week.", priority: "mandatory", skills: [] },
        { text: "An optional detail.", priority: "preferred", skills: [] },
        { text: "Fluent English and Mandarin.", priority: "mandatory", skills: [] },
      ],
    },
    await source(publicationFields, false),
  );
  const second = await published({ title: group + " B" }, await source(publicationFields, false));
  await published({ title: group + " Sample" });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(
      stack.origin + "/jobs/?" + new URLSearchParams({ q: group, location: "Taipei" }),
    );
    const panel = page.locator("details.catalog-skills");
    const card = page.locator(".catalog-job-card").first();
    await webExpect(card).toBeInViewport();
    await panel.locator("summary").click();
    await webExpect(panel).toContainText("Based on 2 loaded public roles");
    const rows = panel.getByRole("listitem");
    await webExpect(rows).toHaveCount(2);
    await webExpect(rows.first()).toContainText("Python");
    await webExpect(rows.first()).toContainText("2 / 2");
    await webExpect(rows.last()).toContainText("1 / 2");
    await webExpect(rows.last().getByRole("link", { name: "Explore SQL courses" })).toHaveAttribute(
      "href",
      "/courses/?skill=sql&jobLocation=Taipei",
    );
    const job = (await (await find(first.id)).json()).data;
    await webExpect(
      rows.last().getByRole("link", { name: "Practice this requirement" }),
    ).toHaveAttribute("href", `/warmup/?job=${first.id}&version=${job.versionId}&requirement=2`);
    for (const lang of ["中文 繁體中文", "日本語 日本語", "EN English"]) {
      await page.getByRole("button", { name: lang, exact: true }).click();
      await webExpect(page.locator("html")).toHaveAttribute(
        "lang",
        lang.startsWith("中") ? "zh-TW" : lang.startsWith("日") ? "ja" : "en",
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
    }
    const originalUrl = page.url();
    const storageSnapshot = () => page.evaluate(() =>
      JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort()]));
    const beforeSelection = await storageSnapshot();
    const start = panel.getByRole("button", { name: "Find roles I can discuss" });
    await start.click();
    const choices = panel.getByRole("group", { name: "Which skills can you illustrate with an example?" });
    const python = choices.getByRole("checkbox", { name: "Python" });
    await python.check();
    const shortlist = panel.getByRole("article");
    await webExpect(shortlist).toHaveCount(2);
    const mixed = shortlist.filter({ hasText: group + " A" });
    await webExpect(mixed).toContainText("Other required tags · SQL");
    const review = mixed.getByRole("button", { name: "Mandatory requirements without tags · 2" });
    await webExpect(review).toHaveAttribute("aria-expanded", "false");
    await review.click();
    await webExpect(mixed.getByRole("listitem")).toHaveCount(2);
    await webExpect(mixed).toContainText("Meet in Taipei twice per week.");
    await webExpect(mixed).not.toContainText("An optional detail.");
    await webExpect(mixed.getByRole("listitem").last().getByRole("link"))
      .toHaveAttribute("href", `/roles/${first.id}/#requirement-${job.versionId}-5`);
    await webExpect(mixed.getByRole("listitem").last().getByRole("link"))
      .toHaveAttribute("rel", "noopener noreferrer");
    await review.click();
    await webExpect(mixed.getByRole("listitem")).toHaveCount(0);
    await webExpect(mixed.getByRole("link", { name: /Check another requirement/ }))
      .toHaveAttribute("href", `/roles/${first.id}/#requirement-${job.versionId}-2`);
    await choices.getByRole("checkbox", { name: "SQL" }).check();
    await webExpect(shortlist.first()).toContainText(group + " A");
    await webExpect(shortlist.first()).not.toContainText("Other required tags");
    const compare = panel.getByRole("link", { name: /Compare these roles/ });
    await webExpect(compare).toHaveAttribute("href", `/compare/?jobs=${first.id},${second.id}`);
    await webExpect(compare).toHaveAttribute("rel", "noopener noreferrer");
    await mixed.getByRole("button", { name: /Skip this suggestion/ }).click();
    await webExpect(shortlist).toHaveCount(1);
    await webExpect(shortlist.locator("h4 a")).toBeFocused();
    await webExpect(compare).toHaveCount(0);
    await shortlist.getByRole("button", { name: /Skip this suggestion/ }).click();
    await webExpect(shortlist).toHaveCount(0);
    const restore = panel.getByRole("button", { name: "Restore skipped suggestions · 2" });
    await webExpect(restore).toBeFocused();
    await restore.click();
    await webExpect(shortlist).toHaveCount(2);
    await webExpect(shortlist.first().locator("h4 a")).toBeFocused();
    await webExpect(compare).toHaveAttribute("href", `/compare/?jobs=${first.id},${second.id}`);
    expect(page.url()).toBe(originalUrl);
    expect(await storageSnapshot()).toBe(beforeSelection);
    await panel.getByRole("button", { name: "Close and clear my selections" }).click();
    await start.click();
    await webExpect(python).not.toBeChecked();
    await webExpect(shortlist).toHaveCount(0);
    await python.check();
    await panel.locator("summary").click();
    await webExpect(choices).toHaveCount(0);
    await panel.locator("summary").click();
    await webExpect(start).toHaveAttribute("aria-expanded", "false");
    const study = rows.first().getByRole("link", { name: "Study across 2 roles" });
    const link = new URL((await study.getAttribute("href"))!, stack.origin);
    expect(link.searchParams.get("jobs")?.split(",").sort()).toEqual([first.id, second.id].sort());
    expect(link.searchParams.get("skill")).toBe("python");
    await study.click();
    await webExpect(page.locator("#shared-role-study")).toHaveAttribute("open", "");
    await webExpect(page.getByLabel("Role for Python practice")).toBeVisible();
  } finally {
    await browser.close();
  }
});

it("matches projects to untagged mandatory text and carries the chosen role and requirement", async () => {
  const group = "Project-" + crypto.randomUUID();
  const mandatory = (text: string) => ({ text, priority: "mandatory" as const, skills: [] });
  const first = await published({
    title: group + " First",
    requirements: [
      { text: "SQL joins", priority: "preferred", skills: [] },
      mandatory("Build models with PyTorch."),
      mandatory("Train more PyTorch models."),
    ],
  }, await source(publicationFields, false));
  const second = await published({
    title: group + " Second",
    requirements: [mandatory("Use PyTorch for classification."), mandatory("Validate CSV files in Python.")],
  }, await source(publicationFields, false));
  await published({ title: group + " Demo", requirements: [mandatory("SQL joins")] });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(stack.origin + "/jobs/?" + new URLSearchParams({ q: group }));
    const panel = page.locator("details.catalog-skills");
    await panel.locator("summary").click();
    await webExpect(panel).toContainText("No required skill tags");
    const projects = panel.getByLabel("Practice project and matching roles");
    const roles = panel.getByLabel("Choose a matching role");
    await webExpect(projects.locator("option")).toHaveCount(2);
    await webExpect(projects).toHaveValue("pytorch-classifier");
    await webExpect(roles.locator("option")).toHaveCount(2);
    await roles.selectOption(first.id);
    const original = (await (await find(first.id)).json()).data;
    const project = panel.locator(".catalog-projects a").first();
    await webExpect(panel.locator("blockquote")).toHaveText("Build models with PyTorch.");
    await webExpect(project).toHaveAttribute("href", `/courses/practice/pytorch-classifier/?job=${first.id}&version=${original.versionId}&requirement=1`);
    await projects.selectOption("python-csv");
    await webExpect(roles).toHaveValue(second.id);
    const chosen = (await (await find(second.id)).json()).data;
    await webExpect(project).toHaveAttribute("href", `/courses/practice/python-csv/?job=${second.id}&version=${chosen.versionId}&requirement=1`);
    await webExpect(project).toHaveAttribute("rel", "noopener noreferrer");
    await webExpect(panel.locator(".catalog-projects a").last()).toContainText(group + " Second");
    await webExpect(panel.locator(".catalog-projects a").last()).toHaveAttribute("href", `/roles/${second.id}/#requirement-${chosen.versionId}-1`);
    for (const [name, lang] of [["中文 繁體中文", "zh-TW"], ["日本語 日本語", "ja"]]) {
      await page.getByRole("button", {name,exact:true}).click();
      await webExpect(page.locator("html")).toHaveAttribute("lang",lang);
      await webExpect(panel.locator("blockquote")).toHaveText("Validate CSV files in Python.");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally { await browser.close(); }
});

it("opens a blank skill shortlist from all public home pages and keeps ordinary searches compact", async () => {
  await published({ title: prefix + " Example here" }, await source(publicationFields, false));
  await published({ title: prefix + " Example there" }, await source(publicationFields, false));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const panel = page.locator("details.catalog-skills");
    for (const path of ["/", "/zh-tw/", "/ja/"]) {
      await page.goto(stack.origin + path);
      const start = page.locator('.landing-flow a[href="/jobs/#my-examples"]');
      await webExpect(start).toBeVisible();
      await start.click();
      await webExpect(page).toHaveURL(stack.origin + "/jobs/#my-examples");
      await webExpect(panel).toHaveAttribute("open", "");
      const field = panel.locator("fieldset");
      await webExpect(field).toBeInViewport();
      await webExpect(field.locator("input:checked")).toHaveCount(0);
      await field.getByRole("checkbox").first().check();
      await webExpect(panel.getByRole("article").first()).toBeVisible();
      await webExpect(page).toHaveURL(stack.origin + "/jobs/#my-examples");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.goto(stack.origin + "/jobs/");
    await webExpect(panel.locator("summary")).toBeVisible();
    await webExpect(panel).not.toHaveAttribute("open", "");
    await webExpect(panel.locator("fieldset")).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("keeps late requirements and exports only selected original indexes in a separate private review file", async () => {
  const text = "Confirm the application deadline for the August intake.";
  const first = await published(
    {
      title: prefix + " First reviewed role",
      requirements: [
        { text: "Preferred extra", priority: "preferred", skills: [] },
        ...Array.from({ length: 5 }, (_, i) => ({
          text: "Task " + i,
          priority: "mandatory" as const,
          skills: [],
        })),
        { text, priority: "mandatory", skills: [] },
      ],
    },
    await source(publicationFields, false),
  );
  const otherRole = await published(
    { title: prefix + " Second reviewed role" },
    await source(publicationFields, false),
  );
  const demo = await published({ title: prefix + " Practice fixture" });
  const role = (await (await find(first.id)).json()).data;
  const href = "/roles/" + first.id + "/#requirement-" + role.versionId + "-6";
  const url = stack.origin + "/compare/?jobs=" + [first.id, otherRole.id, demo.id].join(",");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(url);
    const card = page.locator(".role-comparison-grid > article").first();
    const exportNotes = async (name: string) => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name, exact: true }).click(),
      ]);
      return readFile(await file.path(), "utf8");
    };
    await webExpect(card.getByText(text, { exact: true })).toBeHidden();
    const standard = await exportNotes("Download comparison notes");
    expect(standard).toContain(text);
    expect(standard).toContain(stack.origin + href);
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || new URL(r.url()).pathname.startsWith("/api/v1/"))
        sent.push(r.url());
    });
    const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    const before = await storage();
    const start = page.getByRole("button", { name: "Mark requirements to revisit" });
    await start.click();
    const download = page.getByRole("button", { name: "Download marked requirements" });
    await webExpect(download).toBeDisabled();
    await webExpect(
      page.locator(".role-comparison-grid > article").last().getByRole("checkbox"),
    ).toHaveCount(0);
    await card.getByText("More requirements · 1").click();
    const late = card.getByRole("checkbox", { name: text, exact: true });
    await late.check();
    await webExpect(
      card.getByRole("link", { name: /View this requirement in the posting/ }),
    ).toHaveAttribute("href", href);
    const marked = await exportNotes("Download marked requirements");
    expect(marked).toContain(text);
    expect(marked).toContain(stack.origin + href);
    expect(marked).toContain(
      stack.origin + "/warmup/?job=" + first.id + "&version=" + role.versionId + "&requirement=6",
    );
    for (const excluded of ["Task 0", "Preferred extra", otherRole.id, demo.id])
      expect(marked).not.toContain(excluded);
    expect(await exportNotes("Download comparison notes")).toEqual(standard);
    await page.getByText("Practice a marked requirement", { exact: true }).click();
    const review = page.locator(".comparison-review");
    await webExpect(review.locator("blockquote")).toHaveText(text);
    const practice = review.getByRole("link", { name: /Practice this requirement/ });
    await webExpect(practice).toHaveAttribute("target", "_blank");
    await webExpect(practice).toHaveAttribute(
      "href",
      "/warmup/?job=" + first.id + "&version=" + role.versionId + "&requirement=6",
    );
    const extra = card.getByRole("checkbox", { name: "Preferred extra", exact: true });
    await extra.check();
    await review.getByLabel("Choose a marked requirement").selectOption({ index: 1 });
    await webExpect(review.locator("blockquote")).toHaveText("Preferred extra");
    await webExpect(review.getByText("Preferred", { exact: true })).toBeVisible();
    await webExpect(practice).toHaveAttribute("href", /requirement=0$/);
    await extra.uncheck();
    await webExpect(review.locator("blockquote")).toHaveText(text);
    expect(await exportNotes("Download comparison notes")).toEqual(standard);
    expect(page.url()).toBe(url);
    expect(await storage()).toEqual(before);
    expect(sent).toEqual([]);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Close and clear my selections" }).click();
    await start.click();
    await webExpect(late).not.toBeChecked();
    await webExpect(download).toBeDisabled();
  } finally {
    await browser.close();
  }
});

it("keeps guest browser roles separate from private bookmarks across tabs and sign-in", async () => {
  const policy = await source(publicationFields, false);
  const first = await published({ title: prefix + " BrowserA" }, policy);
  const second = await published({ title: prefix + " BrowserB" }, policy);
  const member = await stack.member();
  const browser = await chromium.launch();
  const key = "rolefoundry:browser-roles:v1";
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    const url = stack.origin + "/jobs/?" + new URLSearchParams({ q: prefix + " BrowserA" });
    const calls: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET") calls.push(r.method());
    });
    let release!: () => void;
    const pending = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/v1/bookmarks/?*", async (route) => {
      await pending;
      await route.continue();
    });
    const save = page.getByRole("button", { name: "Save " + first.job.title, exact: true });
    try {
      await page.goto(url);
      await webExpect(save).toBeDisabled();
      await webExpect(page.getByRole("button", { name: first.job.title, exact: true })).toBeEnabled();
    } finally {
      release();
    }
    await webExpect(save).toHaveAttribute("aria-expanded", "false");
    await save.click();
    await webExpect(page.getByText(/Anyone using this browser/)).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
    await page.getByRole("button", { name: "Save in this browser", exact: true }).click();
    await webExpect(page.getByText("Saved in this browser.", { exact: true })).toBeVisible();
    const stored = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key))!);
    expect(stored).toHaveLength(1);
    expect(Object.keys(stored[0]).sort()).toEqual(["company", "id", "title", "versionId"]);
    await page.getByRole("button", { name: "View browser list" }).click();
    const list = page.locator("#browser-roles");
    await webExpect(list).toBeFocused();
    await webExpect(list.getByRole("link", { name: first.job.title })).toBeVisible();
    const other = await context.newPage();
    await other.goto(stack.origin + "/roles/" + second.id + "/");
    await other.getByRole("button", { name: "Save role", exact: true }).click();
    await other.getByRole("button", { name: "Save in this browser", exact: true }).click();
    await webExpect(list.getByRole("link", { name: second.job.title })).toBeVisible();
    await other.getByRole("link", { name: "View browser list" }).click();
    await webExpect(other.locator("#browser-roles")).toBeVisible();
    await other.reload();
    await webExpect(other.locator("#browser-roles li")).toHaveCount(2);
    const progress = list.locator("#progress-" + first.id);
    await progress.locator("summary").click();
    await progress.getByLabel("Application stage").selectOption("Interview");
    await progress.getByLabel("Date applied").fill("2025-03-10");
    await progress.getByLabel("Next follow-up date").fill("2025-03-09");
    await webExpect(progress.getByRole("button", { name: "Save progress" })).toBeDisabled();
    await progress.getByLabel("Next follow-up date").fill("2025-03-17");
    await progress.getByRole("button", { name: "Save progress" }).click();
    await webExpect(other.locator("#progress-" + first.id)).toContainText("Interview");
    await list.getByRole("button", { name: /Review oldest/ }).click();
    await webExpect(progress.getByLabel("Next follow-up date")).toHaveValue("2025-03-17");
    await progress.locator("summary").click();
    await list.getByText("Track these applications in a spreadsheet", { exact: true }).click();
    const tracker = page.waitForEvent("download");
    await list.getByRole("button", { name: "Download job tracker (CSV)" }).click();
    const file = await tracker;
    expect(file.suggestedFilename()).toBe("rolefoundry-job-tracker.csv");
    const csv = await readFile(await file.path(), "utf8");
    expect(csv).toContain('"Interview","2025-03-10","","","2025-03-17"');
    for (const item of [first, second]) {
      expect(csv).toContain(item.job.title);
      expect(csv).toContain(stack.origin + "/roles/" + item.id + "/");
      expect(csv).toContain(stack.origin + "/prepare/?job=" + item.id);
    }
    expect(csv).not.toContain("?q=");
    expect(csv).not.toContain(stored[0].versionId);
    expect(csv).not.toContain(member.id);
    await list.getByRole("button", { name: "Check for roles to compare" }).click();
    await webExpect(list.getByRole("status")).toContainText("2 of 2");
    for (const box of await list.getByRole("checkbox").all()) await box.check();
    await webExpect(
      page.getByRole("link", { name: "Find courses for selected roles" }),
    ).toBeVisible();
    await webExpect(page.getByRole("link", { name: "Compare selected roles" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(calls).toEqual([]);
    await context.addCookies(
      member.cookie.split("; ").map((entry) => {
        const i = entry.indexOf("=");
        return {
          name: entry.slice(0, i),
          value: entry.slice(i + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    await page.goto(stack.origin + "/jobs/#browser-roles");
    await webExpect(page.getByText("No saved roles yet", { exact: true })).toBeVisible();
    expect((await (await stack.request("bookmarks", member)).json()).data).toEqual([]);
    expect((await stack.request("bookmarks/" + first.id, member, "PUT", {})).status).toBe(200);
    await page.reload();
    await webExpect(list.locator("li")).toHaveCount(2);
    await list
      .getByRole("button", { name: "Remove from this browser · " + second.job.title })
      .click();
    await webExpect(other.locator("#browser-roles li")).toHaveCount(1);
    page.once("dialog", (d) => d.dismiss());
    await list.getByRole("button", { name: "Clear browser list" }).click();
    await webExpect(list.locator("li")).toHaveCount(1);
    page.once("dialog", (d) => d.accept());
    await list.getByRole("button", { name: "Clear browser list" }).click();
    await webExpect(list).toHaveCount(0);
    await webExpect(other.locator("#browser-roles")).toHaveCount(0);
    expect(
      (await (await stack.request("bookmarks", member)).json()).data.map(
        (r: { jobId: string }) => r.jobId,
      ),
    ).toEqual([first.id]);
    expect(calls).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("reports blocked browser storage without claiming a role was saved", async () => {
  const item = await published(
    { title: prefix + " NoStorage" },
    await source(publicationFields, false),
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "rolefoundry:browser-roles:v1")
          throw new DOMException("Unavailable", "QuotaExceededError");
        return set.call(this, key, value);
      };
    });
    await page.goto(stack.origin + "/roles/" + item.id + "/");
    await page.getByRole("button", { name: "Save role", exact: true }).click();
    await page.getByRole("button", { name: "Save in this browser", exact: true }).click();
    await webExpect(page.getByText(/Could not update this browser/)).toBeVisible();
    await webExpect(page.getByText("Saved in this browser.", { exact: true })).toHaveCount(0);
    await webExpect(page.getByRole("link", { name: "Sign in to save roles" })).toBeVisible();
  } finally {
    await browser.close();
  }
});

it("reviews exact published versions privately across tabs and restores hidden cards", async () => {
  const real = await source(publicationFields, false);
  const q = prefix + " ReviewQueue";
  await published({ title: q + " First" }, real);
  await published({ title: q + " Second" }, real);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    const url = stack.origin + "/jobs/?" + new URLSearchParams({ q });
    await page.goto(url);
    const cards = page.locator(".catalog-job-card");
    await webExpect(cards).toHaveCount(2);
    const open = page.getByRole("button", { name: /^Review mode/ });
    const hide = page.getByRole("checkbox", { name: "Hide reviewed roles" });
    const marks = cards.getByRole("button", { name: /^Reviewed/ });
    await webExpect(marks).toHaveCount(0);
    await open.click();
    await webExpect(marks).toHaveCount(2);
    const attempted: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET") attempted.push(r.method());
    });
    await cards
      .first()
      .getByRole("checkbox", { name: /^Compare/ })
      .check();
    await hide.check();
    await marks.first().focus();
    await marks.first().press("Space");
    await webExpect(cards).toHaveCount(1);
    await webExpect(marks.first()).toBeFocused();
    const key = "rolefoundry:reviewed-versions:v1";
    const ids = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
    expect(ids).toEqual([expect.stringMatching(/^[a-f0-9-]{36}$/)]);
    expect(page.url()).not.toContain(ids[0]);
    const other = await context.newPage();
    await other.goto(url);
    await other.getByRole("button", { name: /^Review mode/ }).click();
    const count = other.locator(".catalog-review strong");
    await webExpect(count).toContainText("1 of 2");
    await marks.first().click();
    await webExpect(cards).toHaveCount(0);
    await webExpect(hide).toBeFocused();
    await webExpect(page.getByText(/All loaded roles are reviewed/)).toBeVisible();
    await webExpect(page.getByText(/No published roles match/)).toHaveCount(0);
    await webExpect(count).toContainText("2 of 2");
    await open.click();
    await webExpect(cards).toHaveCount(2);
    await webExpect(cards.first().getByRole("checkbox", { name: /^Compare/ })).toBeChecked();
    await open.click();
    await hide.uncheck();
    await webExpect(marks.first()).toHaveAttribute("aria-pressed", "true");
    await marks.first().click();
    await webExpect(count).toContainText("1 of 2");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include(".catalog-review").include(".catalog-mark").analyze())
        .violations,
    ).toEqual([]);
    const clear = page.getByRole("button", { name: "Clear all marks" });
    page.once("dialog", (d) => d.dismiss());
    await clear.click();
    await webExpect(clear).toBeEnabled();
    page.once("dialog", (d) => d.accept());
    await clear.click();
    await webExpect(count).toContainText("0 of 2");
    expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error("Blocked for test");
      };
    });
    await marks.first().click();
    await webExpect(
      page.getByText("This browser could not update your review marks."),
    ).toBeVisible();
    await webExpect(marks.first()).toHaveAttribute("aria-pressed", "false");
    expect(attempted).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("reviews mandatory application mentions without losing the published row or changing search URLs", async () => {
  const policy = await source(publicationFields, false);
  // Search matches terms across company and title. Other fixtures share the company prefix.
  const q = `reviewmentions-${crypto.randomUUID()}`;
  const text = "Fluent English for technical communication.";
  const matched = await published(
    {
      title: q + " Required",
      requirements: [
        baseJob.requirements[0],
        { text, priority: "mandatory", skills: [] },
        { text: "Business-level Japanese is required.", priority: "mandatory", skills: [] },
        { text: "Apply by the closing date.", priority: "mandatory", skills: [] },
      ],
    },
    policy,
  );
  const preferred = await published(
    {
      title: q + " Preferred",
      requirements: [baseJob.requirements[0], { text, priority: "preferred", skills: [] }],
    },
    policy,
  );
  const item = (await (await find(matched.id)).json()).data;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    await page.goto(stack.origin + "/jobs/?" + new URLSearchParams({ q }));
    const url = page.url();
    const cards = page.locator(".catalog-job-card");
    await webExpect(cards).toHaveCount(2);
    await webExpect(cards.locator(".application-mentions")).toHaveCount(0);
    await page.getByRole("button", { name: /^Review mode/ }).click();
    const control = page.getByRole("combobox", {
      name: "Filter by mentions in required qualifications",
      exact: true,
    });
    await webExpect(control.locator('option[value="languages"]')).toContainText(
      "Language skills · 1",
    );
    await webExpect(control.locator('option[value="deadlines"]')).toContainText(
      "Application deadlines · 1",
    );
    await control.selectOption("languages");
    await webExpect(cards).toHaveCount(1);
    const panel = cards.locator(".application-mentions");
    await webExpect(panel).toHaveAttribute("open", "");
    await webExpect(panel.getByRole("listitem")).toHaveCount(2);
    await webExpect(panel).toContainText(text);
    await webExpect(panel).not.toContainText("closing date");
    const link = panel.getByRole("link", { name: /View this requirement/ }).first();
    await webExpect(link).toHaveAttribute(
      "href",
      `/roles/${matched.id}/#requirement-${item.versionId}-1`,
    );
    await webExpect(link).toHaveAttribute("target", "_blank");
    await control.selectOption("deadlines");
    await webExpect(panel).toHaveAttribute("open", "");
    await webExpect(
      panel.getByRole("button", { name: "Add a deadline to my calendar" }),
    ).toBeVisible();
    await webExpect(panel.getByRole("listitem")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole("checkbox", { name: "Hide reviewed roles" }).check();
    await cards.getByRole("button", { name: /^Reviewed/ }).click();
    await webExpect(cards).toHaveCount(0);
    await webExpect(page.getByText(/^No visible roles mention this topic/)).toBeVisible();
    await control.selectOption("");
    await webExpect(cards).toHaveCount(1);
    await webExpect(cards.locator(".application-mentions")).toHaveCount(0);
    await page.getByRole("button", { name: /^Review mode/ }).click();
    await webExpect(cards).toHaveCount(2);
    expect(page.url()).toBe(url);

    const other = (await (await find(preferred.id)).json()).data;
    const comparison = stack.origin + "/compare/?jobs=" + matched.id + "," + preferred.id;
    await page.goto(comparison);
    const condition = page.locator(".comparison-condition");
    await condition.locator("summary").click();
    const field = condition.getByLabel("Condition to compare");
    await field.selectOption("languages");
    const columns = condition.locator("dd");
    await webExpect(columns.first().getByRole("listitem")).toHaveCount(2);
    await webExpect(columns.first()).toContainText("Mandatory requirements");
    await webExpect(columns.last()).toContainText("Preferred requirements");
    await webExpect(columns.last()).toContainText(text);
    await webExpect(columns.last().getByRole("link")).toHaveAttribute(
      "href",
      `/roles/${preferred.id}/#requirement-${other.versionId}-1`,
    );
    await webExpect(columns.first().getByRole("link").last()).toHaveAttribute(
      "href",
      `/roles/${matched.id}/#requirement-${item.versionId}-2`,
    );
    await webExpect(columns.first().getByRole("link").first()).toHaveAttribute("target", "_blank");
    expect(
      (await new AxeBuilder({ page }).include(".comparison-condition").analyze()).violations,
    ).toEqual([]);
    await field.selectOption("deadlines");
    await webExpect(columns.first()).toContainText("Apply by the closing date.");
    await webExpect(columns.last()).toHaveText("No keyword match. Check the original posting.");
    await webExpect(condition).not.toContainText(text);
    await field.selectOption("languages");
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(columns.last()).toContainText("歓迎条件");
    await webExpect(condition.locator("option:checked")).toHaveText("語学力");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(page.url()).toBe(comparison);
  } finally {
    await browser.close();
  }
});

it("builds a shared practice plan only for current saved versions including explicit lookups", async () => {
  const policy = await source(publicationFields, false);
  const group = "SavedPractice-" + crypto.randomUUID();
  const jobs: PublishedJob[] = [];
  for (const label of ["First", "Second", "Third", "Fourth", "Changed"]) {
    const item = await published(
      {
        title: group + " " + label,
        requirements: [
          baseJob.requirements[1],
          baseJob.requirements[0],
          { text: "Python unit tests", priority: "mandatory", skills: ["python"] },
        ],
      },
      policy,
    );
    jobs.push((await (await find(item.id)).json()).data);
  }
  const last = jobs[3];
  const rows = jobs.map(({ id, versionId, company, title }, i) => ({
    id,
    company,
    title,
    versionId: i === 4 ? crypto.randomUUID() : versionId,
  }));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    await page.addInitScript(
      (items) => localStorage.setItem("rolefoundry:browser-roles:v1", JSON.stringify(items)),
      rows,
    );
    const calls: string[] = [];
    const courses: string[] = [];
    await page.route("**/api/v1/jobs/**", async (route) => {
      const url = new URL(route.request().url());
      if (
        url.pathname.replace(/\/$/, "") === "/api/v1/jobs" &&
        url.searchParams.get("limit") === "50"
      ) {
        const response = await route.fetch();
        const result = await response.json();
        await route.fulfill({
          response,
          json: { ...result, data: result.data.filter((j: PublishedJob) => j.id !== last.id) },
        });
      } else await route.continue();
    });
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.pathname.startsWith("/api/v1/courses")) courses.push(url.search);
      if (r.method() !== "GET" || url.pathname.includes(last.id))
        calls.push(r.method() + " " + url.pathname);
    });
    await page.goto(stack.origin + "/jobs/#browser-roles");
    const list = page.locator("#browser-roles");
    await list.getByRole("button", { name: "Check for roles to compare" }).click();
    const panel = list.locator(".comparison-learning");
    const summary = panel.locator(":scope > summary");
    await webExpect(summary).toContainText("3 of 5 included");
    expect(courses).toEqual([]);
    expect(calls).toEqual([]);
    await list.getByRole("button", { name: /Look up this role/ }).click();
    await webExpect(summary).toContainText("4 of 5 included");
    await summary.click();
    const select = panel.getByLabel("Role for Python practice");
    await webExpect(select.locator("option")).toHaveCount(4);
    await webExpect(panel.locator(".comparison-learning-topic")).toHaveCount(1);
    await select.selectOption(last.id);
    const link = panel
      .locator(".comparison-learning-topic")
      .getByRole("link", { name: "Practice this requirement", exact: true });
    await webExpect(link).toHaveAttribute(
      "href",
      `/warmup/?job=${last.id}&version=${last.versionId}&requirement=1`,
    );
    await panel.getByText("This week’s study plan", { exact: true }).click();
    const pending = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download this week’s plan" }).click();
    const result = await readFile((await (await pending).path())!, "utf8");
    expect(result).toContain(last.title);
    expect(result).not.toContain(jobs[4].title);
    expect(courses.length).toBeGreaterThan(0);
    expect(
      courses.every((query) => !query.includes(group) && !jobs.some((j) => query.includes(j.id))),
    ).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("GET /api/v1/jobs/" + last.id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await list.getByRole("button", { name: "Remove from this browser · " + last.title }).click();
    await webExpect(select.locator("option")).toHaveCount(3);
    await webExpect(select).toHaveValue(jobs[0].id);
    await webExpect(panel.locator(`a[href*="${last.id}"]`)).toHaveCount(0);
    await webExpect(link).toHaveAttribute(
      "href",
      `/warmup/?job=${jobs[0].id}&version=${jobs[0].versionId}&requirement=1`,
    );
    expect(calls).toHaveLength(1);
  } finally {
    await browser.close();
  }
});

it("jumps from deep mobile results to filters and search without sending pending input", async () => {
  const group = "CatalogJump-" + crypto.randomUUID();
  const policy = await source(publicationFields, false);
  for (const title of ["First", "Second", "Third", "Fourth"]) {
    await published({ title: group + " " + title }, policy);
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 620 },
      reducedMotion: "reduce",
    });
    await page.goto(stack.origin + "/jobs/?" + new URLSearchParams({ q: group }));
    const original = page.url();
    await webExpect(page.locator(".catalog-job-card")).toHaveCount(4);
    const input = page.getByRole("textbox", { name: "Search jobs", exact: true });
    const jump = page.getByRole("button", { name: "Job search shortcuts" });
    const choices = page.locator("#catalog-mobile-tools");
    const reads: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("pending-input") || request.url().includes("/api/v1/jobs/"))
        reads.push(request.url());
    });
    await webExpect(jump).toHaveCount(0);
    await input.fill("pending-input");
    await webExpect(input).toBeInViewport();
    const end = () =>
      page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await end();
    await jump.click();
    await page.keyboard.press("Tab");
    await webExpect(choices.getByRole("button", { name: "Search jobs" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await webExpect(choices.getByRole("button", { name: "Back to job results" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await webExpect(choices.getByRole("button", { name: "Search jobs" })).toBeFocused();
    await page.keyboard.press("Escape");
    await webExpect(jump).toBeFocused();
    await webExpect(jump).toHaveAttribute("aria-expanded", "false");
    await jump.click();
    await choices.getByRole("button", { name: "Filters and sorting" }).click();
    await webExpect(page.locator(".catalog-extra")).toHaveAttribute("open", "");
    await webExpect(page.locator(".catalog-extra summary")).toBeFocused();
    await webExpect(jump).toHaveCount(0);
    await end();
    await jump.click();
    await choices.getByRole("button", { name: "Back to job results" }).click();
    await webExpect(page.getByRole("heading", { name: "Roles shown · 4" })).toBeFocused();
    await webExpect(jump).toHaveCount(0);
    const card = page.locator(".catalog-job-card").nth(2);
    await card.evaluate((element) => element.scrollIntoView({ block: "start" }));
    const title = card.locator(".catalog-title");
    await jump.click();
    await choices.getByRole("button", { name: "Search jobs" }).click();
    await webExpect(input).toBeFocused();
    await webExpect(input).toHaveValue("pending-input");
    await webExpect(jump).toHaveCount(0);
    await input.fill("pending-input-edited");
    await webExpect(input).toBeInViewport();
    const resume = choices.getByRole("button", { name: /^Return to / });
    await webExpect(resume).toHaveAccessibleName(new RegExp((await title.innerText()).trim()));
    await resume.focus();
    await page.keyboard.press("Enter");
    await webExpect(title).toBeFocused();
    await webExpect(title).toBeInViewport();
    await webExpect(resume).toHaveCount(0);
    await webExpect(input).toHaveValue("pending-input-edited");
    expect(page.url()).toBe(original);
    expect(reads).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("returns to an opening within the submitted search without disclosing filters in the role link", async () => {
  const policy = await source(publicationFields, false);
  const group = "ReturnMarker-" + crypto.randomUUID();
  const jobs = [];
  for (const suffix of ["A", "B", "C", "D"]) {
    jobs.push(await published({ title: group + " " + suffix }, policy));
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 740 },
      reducedMotion: "reduce",
    });
    const query = new URLSearchParams({ q: group, workplace: "Remote", location: "Taipei" });
    await page.goto(stack.origin + "/jobs/?" + query);
    const cards = page.locator(".catalog-job-card");
    await webExpect(cards).toHaveCount(4);
    const card = cards.last();
    const link = card.getByRole("link", { name: "Full role details and sources" });
    const href = await link.getAttribute("href");
    const job = jobs.find((j) => "/roles/" + j.id + "/" === href)!;
    expect(job).toBeDefined();
    await page.getByRole("textbox", { name: "Search jobs", exact: true }).fill("draft-marker");
    const requests: string[] = [];
    page.on("request", (r) => {
      if (
        r.url().includes("draft-marker") ||
        (r.url().includes("/roles/") && r.url().includes("ReturnMarker"))
      )
        requests.push(r.url());
    });
    await link.click();
    await webExpect(page).toHaveURL(stack.origin + href);
    const back = page.getByRole("link", { name: "Back to my search" });
    await webExpect(back).toBeVisible();
    const returnUrl = new URL((await back.getAttribute("href"))!, stack.origin);
    expect(returnUrl.pathname).toBe("/jobs/");
    expect(returnUrl.searchParams.get("q")?.toLowerCase()).toBe(group.toLowerCase());
    expect(returnUrl.searchParams.get("workplace")).toBe("Remote");
    expect(returnUrl.searchParams.get("location")?.toLowerCase()).toBe("taipei");
    expect(returnUrl.hash).toBe("#opening-" + job.id);
    await back.click();
    await webExpect(page).toHaveURL(returnUrl.href);
    const restored = page.locator(".catalog-title").filter({ hasText: job.job.title });
    await webExpect(restored).toBeInViewport();
    await webExpect(restored).toBeFocused();
    expect(
      await restored.evaluate(
        (el) =>
          el.getBoundingClientRect().top >=
          document.querySelector(".topbar")!.getBoundingClientRect().bottom,
      ),
    ).toBe(true);
    await webExpect(cards).toHaveCount(4);
    expect(requests).toEqual([]);
    await page.goto(stack.origin + href);
    await webExpect(back).toHaveCount(0);
    await webExpect(page.getByRole("link", { name: "Browse roles", exact: true })).toHaveAttribute(
      "href",
      "/jobs/",
    );
  } finally {
    await browser.close();
  }
});

it("offers another result page before concluding a return link is absent", async () => {
  const policy = await source(publicationFields, false);
  const group = "OlderOpening-" + crypto.randomUUID();
  for (let i = 0; i < 21; i++) await published({ title: group + " Vacancy" + i + "Code" }, policy);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const url = stack.origin + "/jobs/?" + new URLSearchParams({ q: group });
    await page.goto(url);
    const cards = page.locator(".catalog-job-card");
    await webExpect(cards).toHaveCount(20);
    await page.getByRole("button", { name: "Load more roles", exact: true }).click();
    await webExpect(cards).toHaveCount(21);
    const last = cards.last();
    const title = await last.locator(".catalog-title").innerText();
    await last.getByRole("link", { name: "Full role details and sources" }).click();
    await page.getByRole("link", { name: "Back to my search" }).click();
    const next = page.getByRole("button", { name: "Check the next page", exact: true });
    await webExpect(next).toBeVisible();
    await webExpect(cards).toHaveCount(20);
    await next.click();
    await webExpect(cards).toHaveCount(21);
    await webExpect(page.getByRole("button", { name: title, exact: true })).toBeFocused();
    await webExpect(next).toHaveCount(0);
    await page.goto(
      stack.origin + "/jobs/?q=" + encodeURIComponent(title) + "#opening-" + crypto.randomUUID(),
    );
    await webExpect(cards).toHaveCount(1);
    await webExpect(page.getByText(/This opening is no longer in these results/)).toBeVisible();
    await webExpect(next).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("hydrates catalog fields and an early saved tab visit without dropping visitor actions", async () => {
  const browser = await chromium.launch();
  try {
    for (const action of ["search", "saved"]) {
      const page = await browser.newPage();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
        await gate;
        await route.continue();
      });
      const ready = page.waitForRequest((r) => r.url().includes("/api/v1/bookmarks/"));
      await page.goto(stack.origin + "/jobs/", { waitUntil: "commit" });
      const saved = page.getByRole("button", { name: "My saved roles", exact: true });
      const keyword = page.locator("#catalog-keyword");
      const location = page.locator('input[name="location"]');
      await webExpect(saved).toBeVisible();
      if (action === "saved") await saved.click();
      else {
        await keyword.fill("Sample Role");
        await location.fill("Tokyo");
        await page.locator("#catalog-filters").click();
        await page.locator('select[name="workplace"]').selectOption("Remote");
        await page.locator('input[name="salaryDisclosure"]').check();
      }
      release();
      await ready;
      await page.waitForLoadState("load");
      if (action === "saved") {
        await webExpect(saved).toHaveAttribute("aria-pressed", "true");
        await page.getByRole("button", { name: "Browse roles", exact: true }).click();
        await webExpect(keyword).toBeVisible();
        await saved.press("Space");
        await webExpect(saved).toHaveAttribute("aria-pressed", "true");
      } else {
        await webExpect(keyword).toHaveValue("Sample Role");
        await webExpect(location).toHaveValue("Tokyo");
        await webExpect(page.locator('select[name="workplace"]')).toHaveValue("Remote");
        await webExpect(page.locator('input[name="salaryDisclosure"]')).toBeChecked();
        await page.getByRole("button", { name: "Search published roles", exact: true }).click();
        const query = Object.fromEntries(new URL(page.url()).searchParams);
        expect(query).toEqual({
          q: "sample role",
          location: "Tokyo",
          workplace: "Remote",
          salaryDisclosure: "stated",
        });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

it("finishes an early course search jump when ready and respects later focus", async () => {
  const browser = await chromium.launch();
  try {
    for (const moveOn of [false, true]) {
      const page = await browser.newPage({
        viewport: { width: 320, height: 800 },
        reducedMotion: "reduce",
      });
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
        await gate;
        await route.continue();
      });
      const link = page.getByRole("link", { name: "Course search", exact: true });
      const input = page.locator("#course-search");
      const projects = page.getByRole("link", { name: "Interview projects", exact: true });
      try {
        await page.goto(stack.origin + "/courses/?q=sql", { waitUntil: "commit" });
        await webExpect(link).toBeVisible();
        await webExpect(input).toBeDisabled();
        await link.click();
        await webExpect(page).toHaveURL(/#course-search$/);
        if (moveOn) await projects.focus();
      } finally {
        release();
      }
      await webExpect(input).toBeEnabled();
      await webExpect(input).toHaveValue("sql");
      await webExpect(moveOn ? projects : input).toBeFocused();
      if (!moveOn) await webExpect(input).toBeInViewport();
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

it("offers multilingual job titles after an empty search without sharing private filters", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 800 },
      reducedMotion: "reduce",
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw Error("blocked");
          },
        },
      });
    });
    const url = stack.origin + "/jobs/?q=PrivateFilter559&specialization=data-engineering";
    await page.goto(url);
    const summary = page.getByText("Job titles to try in three languages", { exact: true });
    await summary.click();
    const group = page.locator("details").filter({ has: summary });
    const path = group.locator("select");
    await webExpect(path).toHaveValue("data-engineering");
    const fallback = group.getByLabel("Job title search text");
    await group.getByRole("button", { name: /資料工程師/ }).click();
    await webExpect(fallback).toHaveValue("資料工程師");
    for (const item of careerPaths) {
      await path.selectOption(item.id);
      await webExpect(group.getByRole("button", { name: /^Copy title/ })).toHaveCount(6);
      await group.getByRole("button", { name: "Copy all six with OR" }).click();
      await webExpect(fallback).toHaveValue(/^"[^"]+"( OR "[^"]+"){5}$/);
      expect(await fallback.inputValue()).not.toContain("PrivateFilter559");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await path.selectOption("data-engineering");
    await webExpect(fallback).toHaveCount(0);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            Reflect.set(window, "lastTitle", text);
          },
        },
      });
    });
    await group.getByRole("button", { name: /Analytics Engineer/ }).click();
    await webExpect(group.getByRole("status")).toContainText("Copied search text");
    expect(await page.evaluate(() => Reflect.get(window, "lastTitle"))).toBe("Analytics Engineer");
    expect(new URL(page.url()).searchParams.get("specialization")).toBe("data-engineering");
    await webExpect(page.locator("#catalog-keyword")).toHaveValue(/privatefilter559/i);
  } finally {
    await browser.close();
  }
});

it("subscribes to the applied public job filters without a session", async () => {
  const feedKey = prefix + "-rss";
  const policy = await source(publicationFields, false);
  const first = await published({ title: feedKey + " R&D" }, policy);
  const demo = await published({ title: feedKey + " Demo" });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 844 } });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: (text: string) => (document.body.dataset.copied = text) },
      });
    });
    await page.goto(stack.origin + "/jobs/?q=" + feedKey);
    await page.getByText("Follow new jobs via RSS", { exact: true }).click();
    const url = stack.origin + "/jobs/feed.xml?q=" + feedKey + "&sort=newest";
    await webExpect(page.getByLabel("RSS subscription link")).toHaveValue(url);
    await page.getByRole("button", { name: "Copy RSS link" }).click();
    await webExpect(page.locator("body")).toHaveAttribute("data-copied", url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/rss+xml");
    const body = await response.text();
    expect(body).toContain(first.id);
    expect(body).not.toContain(demo.id);
    expect(body).not.toContain("jobs.test.invalid");
    const titles = await page.evaluate((xml) => {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      return Array.from(doc.querySelectorAll("item > title"), (item) => item.textContent);
    }, body);
    expect(titles).toHaveLength(1);
    expect(titles[0]).toContain(first.job.title);
    const tag = response.headers.get("etag")!;
    const conditional = await fetch(url, { headers: { "If-None-Match": tag } });
    expect(conditional.status).toBe(304);
    expect((await fetch(url + "&q=other")).status).toBe(400);
    expect((await fetch(url + "&owner=private")).status).toBe(400);
  } finally {
    await browser.close();
  }
});

it("opens the company directory with applied filters and groups active public roles", async () => {
  const directoryKey = prefix + "-directory";
  const policy = await source(publicationFields, false);
  const older = await published({ title: directoryKey + " Older", workplace: "Remote" }, policy);
  const latest = await published(
    { title: directoryKey + " Latest", workplace: "Hybrid" },
    policy,
  );
  const demo = await published({ title: directoryKey + " Excluded" });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await page.goto(stack.origin + "/jobs/?q=" + directoryKey);
    const link = page.getByRole("link", { name: "Browse by company" });
    await webExpect(link).toHaveAttribute("href", "/jobs/companies/?q=" + directoryKey);
    await link.click();
    const main = page.locator("main");
    await webExpect(main.getByRole("article")).toHaveCount(1);
    await webExpect(main.getByRole("article").getByRole("heading")).toHaveText(prefix);
    await webExpect(main.getByRole("link", { name: latest.job.title })).toHaveAttribute(
      "href",
      "/roles/" + latest.id + "/",
    );
    await webExpect(main.getByText(demo.job.title, { exact: true })).toHaveCount(0);
    await main.locator("article summary").click();
    await webExpect(main.getByRole("link", { name: older.job.title })).toBeVisible();
    await main.getByRole("button", { name: "Remote only" }).click();
    await webExpect(main.getByRole("link", { name: latest.job.title })).toHaveCount(0);
    await webExpect(main.getByRole("link", { name: older.job.title })).toHaveAttribute(
      "href",
      "/roles/" + older.id + "/",
    );
    await main.getByRole("searchbox").fill("no such employer");
    await webExpect(main.getByText("No active companies match these filters.")).toBeVisible();
    await main.getByRole("button", { name: "Clear local filters" }).click();
    await webExpect(main.getByRole("link", { name: latest.job.title })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await webExpect(main.getByRole("link", { name: "Browse roles" })).toHaveAttribute(
      "href",
      "/jobs/?q=" + directoryKey,
    );
  } finally {
    await browser.close();
  }
});

it("tracks new openings on this device and reviews a company only in an unfiltered directory", async () => {
  const company = prefix + "-follow";
  const policy = await source(publicationFields, false);
  await published({ company, title: company + " First" }, policy);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 812 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const url = stack.origin + "/jobs/companies/";
    await page.goto(url + "?q=" + company);
    const main = page.locator("main");
    const follow = main.getByRole("article").getByRole("button", { name: /on this device/ });
    await webExpect(follow).toHaveAccessibleName("Follow on this device · " + company);
    await follow.click();
    await webExpect(follow).toHaveAttribute("aria-pressed", "true");
    const storageKey = "rolefoundry:followed-companies:v1";
    const raw = await page.evaluate((key) => localStorage.getItem(key), storageKey);
    expect(JSON.parse(raw!)).toEqual([{ company, through: expect.any(Number) }]);
    await published({ company, title: company + " Second" }, policy);
    await page.reload();
    await webExpect(main.getByText("New since your last review")).toBeVisible();
    await webExpect(main.getByRole("button", { name: /Mark all .* roles reviewed/ })).toHaveCount(
      0,
    );
    await main.getByRole("link", { name: "Review in full directory" }).click();
    await webExpect(page).toHaveURL(url);
    await main.getByRole("button", { name: "Followed companies only" }).click();
    await webExpect(main.getByRole("article")).toHaveCount(1);
    await webExpect(main.getByText("New in these results · 1")).toBeVisible();
    await main.getByRole("button", { name: "Mark all 2 roles reviewed" }).click();
    await webExpect(main.getByText("New in these results · 0")).toBeVisible();
    await page.reload();
    await webExpect(main.getByText("New in these results · 0")).toBeVisible();
    await main.getByRole("searchbox").fill("no such employer");
    await main.getByText("Manage followed companies · 1").click();
    await main.getByRole("button", { name: "Unfollow " + company }).click();
    await webExpect(main.getByText("Manage followed companies · 1")).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBeNull();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});

it("connects an employer skill to a reviewed course and a versioned interview exercise", async () => {
  const term = prefix + "-study";
  const policy = await source(publicationFields, false);
  const first = await published(
    {
      title: term + " First",
      company: term + " One",
      requirements: [
        ...baseJob.requirements,
        { text: "Write SQL queries", priority: "mandatory", skills: ["sql"] },
      ],
    },
    policy,
  );
  const second = await published({ title: term + " Second", company: term + " Two" }, policy);
  const course = {
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    version: 1,
    revision: 1,
    title: "AI Python for Beginners",
    providerId: "deeplearning-ai",
    providerName: "DeepLearning.AI",
    url: "https://www.deeplearning.ai/courses/ai-python-for-beginners/",
    summary: "Fixture",
    skills: ["python"],
    prerequisiteSkills: [],
    prerequisiteCourseIds: [],
    language: "English",
    difficulty: "Beginner",
    format: "Course",
    officialMinutes: null,
    editorialMinutes: null,
    durationNote: "Fixture",
    practice: { prompt: "Read a CSV file", completionCriteria: "Count rows", minutes: 10 },
    availability: "available",
    lastReviewedAt: null,
    dictionaryVersion: 1,
    source: {
      id: crypto.randomUUID(),
      name: "Fixture",
      publisher: "Fixture",
      rightsSummary: "Fixture",
      isDemo: false,
    },
  };
  const joint = {
    ...course,
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    title: "Data Analytics",
    url: "https://www.deeplearning.ai/specializations/data-analytics",
    skills: ["python", "sql"],
    practice: { prompt: "Compare daily aggregates", completionCriteria: "Match both totals", minutes: 20 },
  };
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 812 },
      reducedMotion: "reduce",
    });
    const requests: string[] = [];
    await page.route("**/api/v1/courses/**", (route) => {
      requests.push(new URL(route.request().url()).search);
      if (requests.length === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({
        json: { data: [course, joint], nextCursor: null, revision: 1, dictionaryVersion: 1 },
      });
    });
    // A native summary is already operable while the JS bundle is still downloading.
    let release!: () => void;
    const scripts = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await scripts;
      await route.continue();
    });
    const main = page.locator("main");
    try {
      await page.goto(stack.origin + "/jobs/companies/?q=" + term, { waitUntil: "commit" });
      await main.getByText("Which skills do these companies require?").click();
      await webExpect(main.getByRole("button", { name: /Python.*2.*2/ })).toBeDisabled();
    } finally {
      release();
    }
    await webExpect(main.getByRole("button", { name: /RAG/ })).toHaveCount(0);
    expect(requests).toEqual([]);
    await main.getByRole("button", { name: /Python.*2.*2/ }).click();
    await main.getByRole("button", { name: "Retry course lookup" }).click();
    const link = main.getByRole("link", { name: /AI Python for Beginners/ });
    await webExpect(link).toHaveAttribute(
      "href",
      course.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=company_skills",
    );
    expect(requests).toEqual(["?skill=python", "?skill=python"]);
    const exercise = main.getByRole("link", { name: "Practice this requirement" });
    await webExpect(exercise).toHaveAttribute("href", new RegExp("job=" + second.id));
    await main
      .getByLabel("Choose a company for practice")
      .selectOption({ label: first.job.company });
    await webExpect(exercise).toHaveAttribute("href", new RegExp("job=" + first.id));
    const selectCourse = main.getByLabel("Choose a course · 2");
    await webExpect(selectCourse).toHaveValue(joint.id);
    await webExpect(main.getByRole("link", { name: /Data Analytics/ })).toHaveAttribute(
      "href",
      joint.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=company_skills",
    );
    await webExpect(main.locator("#company-skills li")).toHaveText(["Python", "SQL"]);
    const jointParams = new URL((await exercise.getAttribute("href"))!, stack.origin).searchParams;
    expect(jointParams.get("courseVersion")).toBe(joint.versionId);
    expect(jointParams.has("lesson")).toBe(false);
    await main.getByText("What to build after studying").click();
    await webExpect(main.getByText(joint.practice.completionCriteria)).toBeVisible();
    await selectCourse.selectOption(course.id);
    await webExpect(link).toBeVisible();
    await webExpect(main.getByText(joint.practice.completionCriteria)).toHaveCount(0);
    await webExpect(main.locator("#company-skills li")).toHaveText(["Python"]);
    expect(requests).toEqual(["?skill=python", "?skill=python"]);
    const params = new URL((await exercise.getAttribute("href"))!, stack.origin).searchParams;
    expect(params.get("courseVersion")).toBe(course.versionId);
    expect(params.get("lesson")).toBe("python-file-handling");
    expect(params.get("requirement")).toBe("0");
    await main.getByText("What to build after studying").click();
    await webExpect(main.getByText(course.practice.prompt)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await main.getByRole("searchbox").fill("no such employer");
    await webExpect(link).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("shares just the selected skill, restores practice and serves a fixed social card", async () => {
  const term = prefix + "-guide";
  const policy = await source(publicationFields, false);
  await published({ title: term + " First", company: term + " One" }, policy);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 812 },
      reducedMotion: "reduce",
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw Error("blocked");
          },
        },
      });
    });
    await page.route("**/api/v1/courses/**", (route) =>
      route.fulfill({ json: { data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 } }),
    );
    const base = "/jobs/companies/";
    await page.goto(stack.origin + base + "?q=" + term);
    const main = page.locator("main");
    await main.getByText("Which skills do these companies require?").click();
    await main.getByRole("button", { name: /Python.*1.*1/ }).click();
    const copy = main.getByRole("button", { name: "Copy skill guide link" });
    await copy.click();
    const field = main.getByLabel("Public skill guide link");
    const expected =
      "https://rolefoundry.vercel.app/jobs/companies/?requiredSkill=python&utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=company_skills#company-skills";
    await webExpect(field).toHaveValue(expected);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (v: string) => {
            document.body.dataset.copied = v;
          },
        },
      });
    });
    await copy.click();
    await webExpect(page.locator("body")).toHaveAttribute("data-copied", expected);
    const shared = new URL(expected);
    await page.goto(stack.origin + shared.pathname + shared.search + shared.hash);
    await webExpect(main.getByRole("button", { name: /Python/, pressed: true })).toBeVisible({
      timeout: 12000,
    });
    await webExpect(main.getByRole("link", { name: "Practice this requirement" })).toBeVisible();
    await webExpect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      "https://rolefoundry.vercel.app/jobs/companies/share-card/?skill=python",
    );
    const url = stack.origin + base + "share-card/";
    const response = await fetch(url + "?skill=python");
    expect(response.headers.get("content-type")).toContain("image/png");
    const png = Buffer.from(await response.arrayBuffer());
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    for (const invalid of ["?skill=private", "?skill=python&skill=sql", "?q=private"])
      expect((await fetch(url + invalid)).status).toBe(404);
  } finally {
    await browser.close();
  }
});

it("exports guest follow-up dates without leaking company names or application stages", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 810 },
      timezoneId: "Asia/Taipei",
      reducedMotion: "reduce",
    });
    const jobs = ["2092-02-28", "2092-02-28", "2092-02-29", "2020-01-01"].map((day) => ({
      id: crypto.randomUUID(),
      versionId: crypto.randomUUID(),
      company: "Private employer",
      title: "Private job",
      progress: { stage: "Interview", followUp: day },
    }));
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET") writes.push(r.method());
    });
    await page.addInitScript(
      (rows) => localStorage.setItem("rolefoundry:browser-roles:v1", JSON.stringify(rows)),
      jobs,
    );
    await page.goto(stack.origin + "/jobs/#browser-roles");
    const list = page.locator("#browser-roles");
    await list.getByText("Add follow-ups to my calendar", { exact: true }).click();
    const days = list.getByRole("group", { name: "Follow-up dates" }).getByRole("checkbox");
    await webExpect(days).toHaveCount(2);
    const download = list.getByRole("button", { name: "Download follow-ups (.ics)" });
    await webExpect(download).toBeDisabled();
    await list.getByLabel("Reminder time · Asia/Taipei").fill("10:00");
    await days.nth(1).uncheck();
    await days.first().uncheck();
    await webExpect(download).toBeDisabled();
    await days.nth(1).check();
    const pending = page.waitForEvent("download");
    await download.click();
    const file = await pending;
    expect(file.suggestedFilename()).toBe("rolefoundry-follow-ups.ics");
    const text = (await readFile(await file.path(), "utf8")).replaceAll("\r\n ", "");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(text).toContain("DTSTART:20920229T020000Z");
    expect(text).toContain("TRIGGER:-PT15M");
    expect(text).toContain(stack.origin + "/jobs/#browser-roles");
    expect(text).not.toMatch(/Private employer|Private job|Interview|20920228/);
    for (const job of jobs) expect(text).not.toContain(job.id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("publishes skill guides and matches both required skills on the same opening", async () => {
  const policy = await source(publicationFields, false);
  const term = prefix + "-co-skill";
  const python = baseJob.requirements[0];
  const sql = { text: "Write SQL queries", priority: "mandatory" as const, skills: ["sql"] };
  const a = await published(
    {
      title: term + " CSV",
      company: term + " A",
      requirements: [python, { ...sql, priority: "preferred" }],
    },
    policy,
  );
  await published({ title: term + " Database", company: term + " A", requirements: [sql] }, policy);
  const b = await published(
    { title: term + " Combined", company: term + " B", requirements: [python, sql] },
    policy,
  );
  const path = "/jobs/companies/?requiredSkill=python";
  const sitemap = await (await fetch(stack.origin + "/sitemap.xml")).text();
  expect(sitemap).toContain("https://rolefoundry.vercel.app" + path + "</loc>");
  const readHtml = async (suffix: string) =>
    (await fetch(stack.origin + path + suffix, { headers: { "user-agent": "Googlebot" } })).text();
  const html = await readHtml("");
  expect(html).toContain('rel="canonical" href="https://rolefoundry.vercel.app' + path + '"');
  expect(html).toContain('name="robots" content="index, follow"');
  expect(html).toContain("Your Python import has to restart");
  const filtered = await readHtml("&q=" + term);
  expect(filtered).toContain('name="robots" content="noindex, follow"');
  expect(filtered).not.toContain(
    'rel="canonical" href="https://rolefoundry.vercel.app' + path + "&",
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 820 },
      reducedMotion: "reduce",
    });
    await page.goto(stack.origin + "/jobs/companies/");
    const nav = page.getByRole("navigation", { name: "Compare companies by required skill" });
    await webExpect(nav.getByRole("link", { name: "Python" })).toHaveAttribute("href", path);
    await nav.getByRole("link", { name: "Python" }).click();
    const main = page.locator("main");
    await webExpect(
      main.getByRole("heading", { name: "Companies hiring for Python" }),
    ).toBeVisible();
    const input = main.getByRole("searchbox", { name: "Search by company, job title or location" });
    await input.fill(term);
    const pair = main.getByRole("button", { name: "SQL · 1 job", exact: true });
    const first = main.locator('a[href="/roles/' + a.id + '/"]');
    await webExpect(first).toBeVisible();
    await pair.click();
    await webExpect(first).toHaveCount(0);
    await webExpect(main.locator('a[href="/roles/' + b.id + '/"]')).toBeVisible();
    await input.fill(term + " CSV");
    await webExpect(
      main.getByRole("button", { name: "SQL · 0 jobs", pressed: true }),
    ).toBeVisible();
    await main.getByRole("button", { name: "Clear local filters" }).click();
    await webExpect(first).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});

it("connects a localized city guide to confirmed roles, requirement practice and subscriptions", async () => {
  const sourceId = await source(publicationFields, false);
  const first = await published(
    { title: "City python example", location: "Taipei, Taiwan or Tokyo, Japan" },
    sourceId,
  );
  const second = await published(
    {
      company: prefix + " Second",
      title: "City SQL example",
      requirements: [
        { text: "Test Python", priority: "preferred", skills: ["python"] },
        { text: "Report in SQL", priority: "mandatory", skills: ["sql"] },
      ],
    },
    sourceId,
  );
  const missing = await published({ title: "Unavailable city example" }, sourceId);
  const unchecked = await published({ title: "Unconfirmed city example" }, sourceId);
  const ids = [first.id, second.id, missing.id];
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now() where job_id=any($1::uuid[])",
    [ids],
  );
  await stack.sql.query(
    `insert into public.job_employer_checks(source_link_id,source_url,provider,board,posting_id,status,checked_at,next_check_at)
     select id,original_url,'ashby','fixture',gen_random_uuid()::text,
       case when job_id=$2 then 'not-listed' else 'listed' end,now(),now()+interval '1 day'
     from public.job_sources where job_id=any($1::uuid[])`,
    [ids, missing.id],
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 810 } });
    page.setDefaultTimeout(8000);
    const path = "/jobs/cities/taipei/";
    const response = await page.goto(stack.origin + path + "zh-tw/");
    expect(response?.status()).toBe(200);
    await webExpect(page.getByRole("heading", { level: 1 })).toHaveText("臺北 AI 職缺");
    await webExpect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/jobs\/cities\/taipei\/zh-tw\/$/,
    );
    await webExpect(page.locator('link[hreflang="ja"]')).toHaveAttribute(
      "href",
      /\/jobs\/cities\/taipei\/ja\/$/,
    );
    const article = page.locator('article[lang="zh-TW"]');
    const card = (id: string) => article.locator(`a[href^="/roles/${id}/"]`);
    await webExpect(card(first.id)).toBeVisible();
    await webExpect(card(second.id)).toBeVisible();
    await webExpect(card(missing.id)).toHaveCount(0);
    await webExpect(card(unchecked.id)).toHaveCount(0);
    const sql = article
      .getByRole("group", { name: "依必備技能篩選" })
      .getByRole("button", { name: /SQL/ });
    await sql.click();
    await webExpect(sql).toHaveAttribute("aria-pressed", "true");
    await webExpect(card(first.id)).toHaveCount(0);
    await webExpect(card(second.id)).toHaveAttribute("href", /#requirement-.*-1$/);
    const practice = new URL(
      (await article.locator(`a[href^="/warmup/?job=${second.id}"]`).getAttribute("href"))!,
      stack.origin,
    );
    expect(practice.searchParams.get("requirement")).toBe("1");
    await webExpect(article.getByRole("link", { name: "查看所有臺北職缺" })).toHaveAttribute(
      "href",
      "/jobs/?location=Taipei&sort=newest",
    );
    const follow = article.locator("section").filter({ has: page.locator("details") });
    await follow.locator("summary").click();
    for (const route of ["/jobs/?", "/radar/?", "/jobs/feed.xml?"]) {
      const url = new URL(
        (await follow.locator(`a[href^="${route}"]`).getAttribute("href"))!,
        stack.origin,
      );
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        requiredSkill: "sql",
        location: "Taipei",
        freshness: "employer-confirmed",
      });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const share = await page.request.get(stack.origin + path + "share-card/");
    expect(share.status()).toBe(200);
    expect(share.headers()["content-type"]).toContain("image/png");
    expect((await page.request.get(stack.origin + path + "invalid/")).status()).toBe(404);
    expect((await page.request.get(stack.origin + "/jobs/cities/unknown/")).status()).toBe(404);
  } finally {
    await browser.close();
  }
});

it("refreshes only reviewed direct pages with a current lease and unchanged source", async () => {
  const { refreshDirectPages } = await import("../../src/modules/jobs/adapters/direct-page");
  const sourceId = await source(publicationFields, false);
  const job = await published({ title: "Direct validation fixture" }, sourceId);
  const read = async () => ((await (await find(job.id)).json()).data as PublishedJob).sources[0];
  const { id } = await read();
  const board = "fixture-" + crypto.randomUUID();
  const postingId = crypto.randomUUID();
  const url = `https://jobs.ashbyhq.com/${board}/${postingId}`;
  await stack.sql.query(
    "update public.sources set allowed_hosts=array['jobs.ashbyhq.com'] where id=$1",
    [sourceId],
  );
  await stack.sql.query(
    "update public.job_sources set original_url=$2,last_validated_at=now()-interval '9 days' where id=$1",
    [id, url],
  );
  await stack.sql.query(
    `insert into public.job_employer_checks(source_link_id,source_url,provider,board,posting_id,status,checked_at,next_check_at)
    values($1,$2,'ashby',$3,$4,'listed',now(),now()+interval '1 day')`,
    [id, url, board, postingId],
  );
  const claim = async () => {
    const result = await stack.privileged.rpc("catalog_direct_page_claim");
    expect(result.error).toBeNull();
    return result.data;
  };
  const settle = async (token: string) => {
    const result = await stack.privileged.rpc("catalog_direct_page_settle", {
      p_id: id,
      p_token: token,
      p_outcome: "confirmed",
    });
    expect(result.error).toBeNull();
    return result.data;
  };
  const due = () =>
    stack.sql.query(
      "update public.job_direct_page_checks set next_check_at=now() where source_link_id=$1",
      [id],
    );
  expect((await admin.client.rpc("catalog_direct_page_claim")).error?.code).toBe("42501");
  expect(
    (
      await owner.client.rpc("catalog_direct_page_settle", {
        p_id: id,
        p_token: crypto.randomUUID(),
        p_outcome: "confirmed",
      })
    ).error?.code,
  ).toBe("42501");
  expect(await claim()).toBeNull();
  await stack.sql.query(
    `insert into public.job_direct_page_checks(source_link_id,version_id,source_url)
     select source_link_id,version_id,source_url from public.catalog_direct_page_candidates where source_link_id=$1`,
    [id],
  );
  const first = await claim();
  expect(first).toMatchObject({ id, url, title: job.job.title, company: prefix });
  expect(await claim()).toBeNull();
  await stack.sql.query("update public.job_sources set last_attempt_at=now() where id=$1", [id]);
  expect(await settle(first.token)).toBe(false);
  await stack.sql.query(
    "update public.job_direct_page_checks set lease_until=now() where source_link_id=$1",
    [id],
  );
  const retry = await claim();
  expect(await settle(first.token)).toBe(false);
  await stack.sql.query(
    "update public.job_employer_checks set status='not-listed' where source_link_id=$1",
    [id],
  );
  expect(await settle(retry.token)).toBe(false);
  await stack.sql.query(
    "update public.job_direct_page_checks set lease_until=now() where source_link_id=$1",
    [id],
  );
  expect(await claim()).toBeNull();
  await stack.sql.query(
    "update public.job_employer_checks set status='listed' where source_link_id=$1",
    [id],
  );
  const original = await read();
  const page = (title: string) =>
    new Response(
      "<script>window.__appData = " +
        JSON.stringify({
          organization: { name: prefix },
          posting: {
            id: postingId,
            title,
            locationName: "Taipei",
            isListed: true,
            isConfidential: false,
          },
        }) +
        ";</script>",
      { headers: { "content-type": "text/html" } },
    );
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(page("Changed title"))
    .mockResolvedValueOnce(page(job.job.title));
  const refresh = () => refreshDirectPages(stack.privileged, new AbortController().signal, fetcher);
  for (const [outcome, hours] of [
    ["unavailable", 12],
    ["mismatch", 24],
    ["confirmed", 72],
  ] as const) {
    await due();
    expect(await refresh()).toBe(outcome === "confirmed" ? 1 : 0);
    const { rows } = await stack.sql.query(
      `select outcome,lease_token,extract(epoch from next_check_at-attempted_at)::int as seconds
      from public.job_direct_page_checks where source_link_id=$1`,
      [id],
    );
    expect(rows).toEqual([{ outcome, lease_token: null, seconds: hours * 3600 }]);
    if (outcome !== "confirmed") expect(await read()).toEqual(original);
  }
  const updated = await read();
  expect(Date.parse(updated.lastValidatedAt!)).toBeGreaterThan(
    Date.parse(original.lastValidatedAt!),
  );
  expect(updated.lastValidatedAt).toBe(updated.lastSeenAt);
  expect(updated.employerCheck).toEqual(original.employerCheck);
  expect(fetcher).toHaveBeenCalledTimes(3);
  await stack.sql.query("delete from public.job_employer_checks where source_link_id=$1", [id]);
  expect(
    (
      await stack.sql.query("select 1 from public.job_direct_page_checks where source_link_id=$1", [
        id,
      ])
    ).rowCount,
  ).toBe(0);
});

it("filters remote work locally with exact evidence, a separate worldwide group and a public feed", async () => {
  const sourceId = await source(publicationFields, false);
  const one = await published(
    {
      title: "Remote guide analyst",
      location: "Taipei, Taiwan",
      summary: "We build tools. You must live in Taiwan. Other public information.",
      salary: { min: null, max: 100000, currency: "USD", interval: "year" },
    },
    sourceId,
  );
  const two = await published(
    { company: prefix + " Wider", title: "Worldwide engineer", location: "Anywhere" },
    sourceId,
  );
  const three = await published(
    { title: "Regional role", location: "Anywhere in Canada" },
    sourceId,
  );
  const hybrid = await published({ title: "Office role", workplace: "Hybrid" }, sourceId);
  const ids = [one.id, two.id, three.id, hybrid.id];
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now()-interval '1 minute' where job_id=any($1::uuid[])",
    [ids],
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 810 } });
    const leaks: string[] = [];
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (
        u.pathname.startsWith("/api/v1/") ||
        u.href.includes("private-location") ||
        u.href.includes("123456.78")
      )
        leaks.push(u.pathname);
    });
    const res = await page.goto(stack.origin + "/jobs/remote/zh-tw/");
    expect(res?.status()).toBe(200);
    await webExpect(page.getByRole("heading", { level: 1 })).toHaveText("依工作地點找遠端 AI 職缺");
    await webExpect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/jobs\/remote\/zh-tw\/$/,
    );
    await webExpect(page.locator('link[hreflang="ja"]')).toHaveAttribute(
      "href",
      /\/jobs\/remote\/ja\/$/,
    );
    const guide = page.locator('article[lang="zh-TW"]');
    const card = (id: string) => guide.locator(`a[href="/roles/${id}/"]`);
    await webExpect(card(hybrid.id)).toHaveCount(0);
    await webExpect(card(three.id)).toBeVisible();
    await webExpect(guide.locator("q").filter({ hasText: "You must live in Taiwan." })).toHaveCount(
      1,
    );
    const place = guide.getByRole("searchbox");
    await place.fill("台灣");
    await webExpect(card(one.id)).toBeVisible();
    await webExpect(card(three.id)).toHaveCount(0);
    await webExpect(card(two.id)).toBeVisible();
    await guide.getByRole("checkbox", { name: "只看有標示薪資的職缺" }).check();
    await webExpect(card(two.id)).toHaveCount(0);
    await webExpect(card(one.id)).toBeVisible();
    const comparison = guide.locator("#remote-pay");
    await comparison.locator("summary").click();
    await comparison.locator("select").selectOption("USD-year");
    const amount = comparison.getByRole("textbox");
    await amount.fill("123456.78");
    const target = comparison.locator("li").filter({ hasText: "Remote guide analyst" });
    await webExpect(target).toContainText("薪資上限低於目標");
    await webExpect(target.getByRole("link")).toHaveAttribute("href", "#remote-" + one.id);
    await comparison.getByRole("checkbox").check();
    await webExpect(target).toHaveCount(0);
    await amount.fill("90000");
    await webExpect(target).toContainText("需確認薪資範圍");
    await amount.fill("123456.78");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      await page.evaluate(() =>
        JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]),
      ),
    ).not.toContain("123456.78");
    await comparison.locator("summary").click();
    await place.fill("private-location");
    await webExpect(card(one.id)).toHaveCount(0);
    await guide.locator("details summary").filter({ hasText: "RSS" }).click();
    const link = new URL(await guide.locator("input[readonly]").inputValue());
    expect(link.searchParams.get("workplace")).toBe("Remote");
    expect(link.searchParams.get("salaryDisclosure")).toBe("stated");
    expect(link.searchParams.has("location")).toBe(false);
    expect(link.href).not.toContain("123456.78");
    expect(leaks).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
    await stack.sql.query(
      "update public.jobs set expires_at=now()-interval '1 day' where id=any($1::uuid[])",
      [ids],
    );
  }
});

it("separates internships and explicitly junior jobs from low years, with local filters and public links", async () => {
  const sourceId = await source(publicationFields, false);
  const intern = await published(
    {
      title: "ML student placement",
      level: "Intern",
      location: "Taipei, Taiwan",
      company: "Coastal ML",
      conditions: { workAuthorization: null, education: null, experienceYears: null },
      requirements: [
        {
          text: "Must remain enrolled as a student until the end of the internship.",
          skills: [],
          priority: "mandatory",
        },
        { text: "Build an API in Python", skills: ["python"], priority: "mandatory" },
      ],
    },
    sourceId,
  );
  const entry = await published(
    { title: "Graduate engineer", level: "Entry", company: "Hill ML", location: "Tokyo" },
    sourceId,
  );
  const role = await published(
    {
      title: "AI engineer",
      level: null,
      conditions: { ...baseJob.conditions, experienceYears: 2 },
      requirements: [{ text: "2 years with Python.", skills: ["python"], priority: "mandatory" }],
    },
    sourceId,
  );
  const other = await published(
    {
      title: "Researcher",
      level: null,
      conditions: { ...baseJob.conditions, experienceYears: 2 },
      requirements: [
        {
          text: "7 years in AI, including 2 years leading a team.",
          skills: [],
          priority: "mandatory",
        },
      ],
    },
    sourceId,
  );
  const ids = [intern.id, entry.id, role.id, other.id];
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now()-interval '1 minute' where job_id=any($1::uuid[])",
    [ids],
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 820 } });
    const page = await context.newPage();
    const leaks: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (
        url.pathname.startsWith("/api/v1/") ||
        url.href.includes("private-city") ||
        req.method() !== "GET"
      )
        leaks.push(req.url());
    });
    const base = stack.origin + "/jobs/early-career/";
    const res = await page.goto(base + "zh-tw/");
    expect(res?.status()).toBe(200);
    await webExpect(page.getByRole("heading", { level: 1 })).toHaveText("AI 實習與初階職缺");
    await webExpect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/jobs\/early-career\/zh-tw\/$/,
    );
    await webExpect(page.locator('link[hreflang="ja"]')).toHaveAttribute(
      "href",
      /\/jobs\/early-career\/ja\/$/,
    );
    const guide = page.locator('article[lang="zh-TW"]');
    const internRow = guide.locator("#early-" + intern.id);
    const entryRow = guide.locator("#early-" + entry.id);
    const roleRow = guide.locator("#early-" + role.id);
    await webExpect(internRow).toContainText("Must remain enrolled");
    await webExpect(entryRow).toBeVisible();
    await webExpect(roleRow).toContainText("2 years with Python.");
    await webExpect(guide.locator("#early-" + other.id)).toHaveCount(0);
    await webExpect(internRow.locator('a[href*="preparation-checklist"]')).toHaveAttribute(
      "href",
      "/roles/" + intern.id + "/#preparation-checklist",
    );
    await webExpect(internRow.locator('a[href^="/warmup/"]')).toHaveAttribute(
      "href",
      /requirement=1$/,
    );
    await webExpect(internRow.locator('a[target="_blank"]')).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    const place = guide.getByRole("searchbox");
    await place.fill("台北");
    await webExpect(entryRow).toHaveCount(0);
    await webExpect(internRow).toBeVisible();
    await place.fill("private-city");
    await webExpect(internRow).toHaveCount(0);
    await guide.getByRole("button", { name: /清除/ }).click();
    await guide.getByRole("button", { name: /^年資門檻/ }).click();
    await webExpect(roleRow).toBeVisible();
    await webExpect(internRow).toHaveCount(0);
    await guide.getByRole("button", { name: /^實習 ·/ }).click();
    await webExpect(roleRow).toHaveCount(0);
    await webExpect(internRow).toBeVisible();
    await guide.getByRole("checkbox").check();
    await webExpect(internRow).toHaveCount(0);
    await guide.getByRole("checkbox").uncheck();
    await guide.locator("details summary").click();
    await webExpect(guide.locator('a[href*="/jobs/feed.xml"]')).toHaveAttribute(
      "href",
      "/jobs/feed.xml?level=Intern&sort=newest&freshness=recent-validation",
    );
    expect(page.url()).toBe(base + "zh-tw/");
    expect(leaks).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include('article[lang="zh-TW"]').analyze()).violations,
    ).toEqual([]);
    expect((await page.request.get(base + "fr/")).status()).toBe(404);
    const sitemap = await page.request.get(stack.origin + "/sitemap.xml");
    const xml = await sitemap.text();
    for (const lang of ["", "zh-tw/", "ja/"])
      expect(xml).toContain("/jobs/early-career/" + lang + "</loc>");
  } finally {
    await browser.close();
    await stack.sql.query(
      "update public.jobs set expires_at=now()-interval '1 day' where id=any($1::uuid[])",
      [ids],
    );
  }
}, 60000);

it("shares only guide picks across filters and opens the chosen comparison language without saving it", async () => {
  const sourceId = await source(publicationFields, false);
  const items = await Promise.all(
    ["Taipei", "Tokyo", "Singapore", "Paris"].map((location, i) =>
      published(
        { company: "Selected " + i, title: "Internship " + i, level: "Intern", location },
        sourceId,
      ),
    ),
  );
  const ids = items.map((row) => row.id);
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now()-interval '1 minute' where job_id=any($1::uuid[])",
    [ids],
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("rolefoundry.locale.v1", "ja");
      Object.defineProperty(navigator, "share", {
        value: async () => {
          throw new DOMException("Canceled", "AbortError");
        },
      });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            if (document.body.dataset.block) throw Error("denied");
            document.body.dataset.copied = text;
          },
        },
      });
    });
    const calls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/") || r.url().includes("/compare/") || r.method() !== "GET")
        calls.push(r.url());
    });
    await page.goto(stack.origin + "/jobs/early-career/zh-tw/?inbound=secret#private");
    const guide = page.locator('article[lang="zh-TW"]');
    const pick = (i: number) => guide.locator("#early-" + ids[i] + " button[aria-pressed]");
    const panel = guide.locator("#guide-comparison");
    const copy = panel.getByRole("button", { name: "複製比較連結" });
    const text = () => page.locator("body").getAttribute("data-copied");
    const place = guide.getByRole("searchbox");
    await pick(0).click();
    await webExpect(copy).toHaveCount(0);
    await place.fill("Tokyo");
    await webExpect(pick(0)).toHaveCount(0);
    await pick(1).click();
    await place.fill("private-filter");
    await webExpect(panel).toContainText("Selected 0");
    await webExpect(panel).toContainText("Selected 1");
    await panel.getByRole("button", { name: "分享", exact: true }).click();
    expect(await text()).toBeNull();
    await copy.click();
    const short = "/compare/?jobs=" + ids.slice(0, 2).join(",") + "&lang=zh-TW";
    const campaign =
      "&utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=guide_comparison";
    await webExpect(page.locator("body")).toHaveAttribute(
      "data-copied",
      stack.origin + short + campaign,
    );
    await webExpect(panel.getByRole("link")).toHaveAttribute("href", short);
    await webExpect(panel.getByRole("link")).toHaveAttribute("target", "_blank");
    await place.fill("");
    await pick(2).click();
    await webExpect(pick(3)).toBeDisabled();
    await webExpect(panel).not.toContainText("已複製連結");
    await page.evaluate(() => {
      document.body.dataset.block = "1";
    });
    await copy.click();
    await webExpect(panel.getByRole("textbox")).toHaveValue(
      stack.origin + "/compare/?jobs=" + ids.slice(0, 3).join(",") + "&lang=zh-TW" + campaign,
    );
    await pick(2).click();
    await webExpect(panel.getByRole("textbox")).toHaveCount(0);
    await webExpect(pick(3)).toBeEnabled();
    expect(
      await page.evaluate(() => localStorage.getItem("rolefoundry:job-comparison:v1")),
    ).toBeNull();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include("#guide-comparison").analyze()).violations,
    ).toEqual([]);
    expect(calls).toEqual([]);
    const viewer = await context.newPage();
    await viewer.goto((await text())!);
    await webExpect(viewer.getByRole("heading", { level: 1 })).toHaveText("比較之後，再決定投遞。");
    await webExpect(viewer.locator("#compared-" + ids[1])).toContainText("Selected 1");
    expect(await viewer.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("ja");
    await panel.getByRole("button", { name: "清除選取" }).click();
    await webExpect(panel).toHaveCount(0);
    await webExpect(pick(0)).toHaveAttribute("aria-pressed", "false");
  } finally {
    await browser.close();
    await stack.sql.query(
      "update public.jobs set expires_at=now()-interval '1 day' where id=any($1::uuid[])",
      [ids],
    );
  }
}, 60000);

it("drafts a comparison reply for one public requirement without sending or saving it", async () => {
  const policy = await source(publicationFields, false);
  const first = await published(
    {
      title: prefix + " Reply A",
      requirements: [
        { priority: "preferred", text: "Graph visualization", skills: [] },
        { priority: "mandatory", text: "Build scalable reports with SQL.", skills: ["sql"] },
      ],
    },
    policy,
  );
  const second = await published({ title: prefix + " Reply B" }, policy);
  const demo = await published({ title: prefix + " Reply demo" });
  const ids = [first.id, second.id, demo.id];
  const role = (await (await find(first.id)).json()).data;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 860 } });
    const page = await context.newPage();
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            if (document.body.dataset.deny) throw Error();
            document.body.dataset.copied = text;
          },
        },
      }),
    );
    const url = stack.origin + "/compare/?jobs=" + ids.join(",") + "&inbound=private";
    await page.goto(url);
    const toggle = page.getByText("Give feedback on one role", { exact: true });
    await toggle.click();
    const panel = page.locator("details").filter({ has: toggle });
    const sent: string[] = [];
    page.on("request", (r) => {
      if (
        r.method() !== "GET" ||
        new URL(r.url()).pathname.startsWith("/api/v1/") ||
        r.url().includes("SECRET")
      )
        sent.push(r.url());
    });
    const job = panel.getByRole("combobox", { name: "Role to review", exact: true });
    const req = panel.getByRole("combobox", { name: "Requirement for feedback", exact: true });
    await webExpect(job.locator("option")).toHaveCount(3);
    await job.selectOption(first.id);
    await req.selectOption({ index: 1 });
    await webExpect(req).toHaveValue("1");
    const note = page.locator("details[open] textarea:not([readonly])").first();
    const copy = panel.getByRole("button", { name: "Copy reply" });
    await note.fill("   ");
    await webExpect(copy).toBeDisabled();
    await panel.getByLabel("Type of suggestion").selectOption("practice");
    const input = "SECRET\nCompare a query plan before and after adding an index.";
    await note.fill(input);
    const preview = panel.getByLabel("Reply preview");
    const message = await preview.inputValue();
    expect(message).toContain(input);
    expect(message).toContain(role.title);
    expect(message).toContain("Build scalable reports with SQL.");
    expect(message).toContain(
      stack.origin + "/roles/" + first.id + "/#requirement-" + role.versionId + "-1",
    );
    expect(message).toContain(
      stack.origin + "/warmup/?job=" + first.id + "&version=" + role.versionId + "&requirement=1",
    );
    expect(message).not.toMatch(/private|Reply B|Reply demo|Graph visualization/);
    await req.selectOption("0");
    await webExpect(note).toHaveValue("");
    await note.fill("Different draft");
    expect(await preview.inputValue()).not.toMatch(/SECRET|warmup/);
    await job.selectOption(second.id);
    await req.selectOption({ index: 1 });
    await webExpect(note).toHaveValue("");
    await job.selectOption(first.id);
    await webExpect(note).toHaveValue("Different draft");
    await req.selectOption("1");
    await toggle.click();
    await toggle.click();
    await webExpect(preview).toHaveValue(message);
    await copy.click();
    await webExpect(page.locator("body")).toHaveAttribute("data-copied", message);
    await page.evaluate(() => {
      document.body.dataset.deny = "yes";
    });
    await copy.click();
    await webExpect(panel.getByRole("status")).toContainText("copy it manually");
    async function download(name: string) {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name, exact: true }).click(),
      ]);
      return readFile(await file.path(), "utf8");
    }
    expect(await download("Download reply (TXT)")).toBe(message);
    expect(await download("Download comparison notes")).not.toMatch(/SECRET|Different draft/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    expect(
      (await new AxeBuilder({ page }).include(".comparison-share").analyze()).violations,
    ).toEqual([]);
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(page.getByText("針對一份職缺給建議", { exact: true })).toBeVisible();
    await webExpect(note).toHaveValue("");
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await webExpect(preview).toHaveValue(message);
    expect(page.url()).toBe(url);
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(
      /SECRET|Different draft/,
    );
    expect(sent).toEqual([]);
    await page.reload();
    await toggle.click();
    await webExpect(job).toHaveValue("");
    await page.goto(stack.origin + "/compare/?jobs=" + [first.id, demo.id].join(","));
    await webExpect(toggle).toHaveCount(0);
  } finally {
    await browser.close();
    await stack.sql.query(
      "update public.jobs set expires_at=now()-interval '1 day' where id=any($1::uuid[])",
      [ids],
    );
  }
});
