import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { publicationFields } from "../../src/modules/jobs/model";
import { TaskWorker } from "../../src/modules/tasks/worker";
import { SupabaseTaskQueue } from "../../src/modules/tasks/adapters/supabase";
import { FeedImportHandler } from "../../src/modules/ingestion/feed-handler";
import { StaticFeedRegistry } from "../../src/modules/ingestion/adapters/safe-feed";
import { SupabaseFeedExecutionStore } from "../../src/modules/ingestion/adapters/feed-store";
import { Sha256ImportDigest } from "../../src/modules/ingestion/adapters/identity";
// Exercise server adapters against the local database in Vitest's Node runtime.
vi.mock("server-only", () => ({}));
const id = () => crypto.randomUUID(),
  prefix = `rf-crawl-${id()}`,
  feedId = "fixture-greenhouse-crawler",
  signal = () => new AbortController().signal;
let stack: LocalFixtures,
  admin: LocalMember,
  member: LocalMember,
  sourceId: string,
  registry: StaticFeedRegistry,
  store: SupabaseFeedExecutionStore;

const description = `<h3>About the role</h3><p>${prefix} builds retrieval assistants with cited answers.</p>
<h3>Responsibilities</h3><ul><li>Ship retrieval pipelines</li></ul>
<h3>Minimum qualifications</h3><ul><li>3+ years of Python experience</li></ul>`;
function posting(externalId: string, title: string, content = description) {
  return {
    id: Number(externalId),
    absolute_url: `https://job-boards.test.invalid/${prefix}/jobs/${externalId}`,
    title,
    company_name: prefix,
    location: { name: "Taipei" },
    metadata: [{ name: "Location Type", value: "Remote" }],
    content: content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
  };
}
const listing = (...jobs: ReturnType<typeof posting>[]) =>
  JSON.stringify({ jobs, meta: { total: jobs.length } });

async function feedSetting() {
  return (await (await stack.request("admin/imports/feeds", admin)).json()).data.settings.find(
    (entry: { sourceId: string }) => entry.sourceId === sourceId,
  );
}
async function automate(input: { autoPublish: boolean; closeMissing: boolean }, as = admin) {
  return stack.request(`admin/imports/feeds/${sourceId}/automation`, as, "PATCH", {
    expectedRevision: (await feedSetting()).revision,
    ...input,
  });
}
async function nodeWorker() {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "apps/worker/src/main.ts", "--drain"],
      {
        env: {
          ...process.env,
          SUPABASE_URL: stack.env.API_URL,
          SUPABASE_SERVICE_ROLE_KEY: stack.env.SERVICE_ROLE_KEY,
        },
        stdio: "ignore",
      },
    );
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(Error("Owned crawler worker exceeded its deadline."));
    }, 25000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(Error("Owned crawler worker failed."));
    });
  });
}
/** One scheduled-equivalent run: fetch the given listing, then normalize it in the real worker. */
async function crawlOnce(text: string) {
  const response = await stack.request(
    `admin/imports/feeds/${sourceId}/fetch`,
    admin,
    "POST",
    {},
    { "Idempotency-Key": id() },
  );
  expect(response.status).toBe(202);
  const run = (await response.json()).data;
  const worker = new TaskWorker(
    new SupabaseTaskQueue(stack.privileged),
    {
      "catalog.fetch": new FeedImportHandler(
        store,
        registry,
        { read: async () => text },
        new Sha256ImportDigest(),
      ),
    },
    { workerId: id(), leaseSeconds: 30, concurrency: 1 },
  );
  expect(await worker.tick(signal())).toBe(1);
  const fetched = (await (await stack.request(`admin/imports/feed-runs/${run.id}`, admin)).json())
    .data;
  expect(fetched.status).toBe("succeeded");
  await nodeWorker();
  return (await (await stack.request(`admin/imports/${fetched.batchId}`, admin)).json()).data as {
    items: {
      state: string;
      normalized: { externalId: string; disposition: string; targetId: string | null };
    }[];
  };
}
async function jobFor(externalId: string) {
  return (
    await stack.sql.query(
      "select j.id,j.status,s.freshness from public.job_sources s join public.jobs j on j.id=s.job_id where s.source_id=$1 and s.external_id=$2",
      [sourceId, externalId],
    )
  ).rows[0] as { id: string; status: string; freshness: string } | undefined;
}

beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
  member = await stack.member();
  registry = new StaticFeedRegistry(
    JSON.parse(await readFile("tests/support/approved-feeds.json", "utf8")),
  );
  store = new SupabaseFeedExecutionStore(stack.privileged);
  const response = await stack.request("admin/catalog/sources", admin, "POST", {
    name: prefix,
    publisher: "Authored crawler fixture",
    authorizationBasis: "Own synthetic ATS listing",
    rightsSummary: "Not a real opening",
    allowedHosts: ["job-boards.test.invalid"],
    permittedFields: publicationFields,
    isDemo: true,
  });
  expect(response.status).toBe(201);
  sourceId = (await response.json()).data.id;
  const configured = await stack.request(`admin/imports/feeds/${sourceId}`, admin, "PATCH", {
    expectedRevision: 0,
    feedId,
    enabled: true,
    intervalMinutes: 60,
    resume: false,
  });
  expect(configured.status).toBe(200);
});

afterAll(async () => {
  if (!stack) return;
  const sources = [sourceId];
  const jobs = (
    await stack.sql.query("select job_id from public.job_sources where source_id=any($1::uuid[])", [
      sources,
    ])
  ).rows.map((row) => row.job_id);
  for (const statement of [
    "delete from public.ingestion_decisions where receipt->>'reviewId' in(select r.id::text from public.review_items r join public.import_batches b on b.id=r.batch_id where b.source_id=any($1::uuid[]))",
    "delete from public.ingestion_publications where batch_id in(select id from public.import_batches where source_id=any($1::uuid[]))",
    "delete from public.ingestion_feed_runs where source_id=any($1::uuid[])",
    "delete from public.ingestion_feed_settings where source_id=any($1::uuid[])",
    "delete from public.review_items where batch_id in(select id from public.import_batches where source_id=any($1::uuid[]))",
    "delete from public.source_records where source_id=any($1::uuid[])",
    "delete from public.import_batches where source_id=any($1::uuid[])",
  ])
    await stack.sql.query(statement, [sources]);
  for (const statement of [
    "delete from public.job_skill_links where requirement_id in(select id from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[])))",
    "delete from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[]))",
    "delete from public.job_sources where job_id=any($1::uuid[])",
    "delete from public.job_versions where job_id=any($1::uuid[])",
    "delete from public.jobs where id=any($1::uuid[])",
  ])
    await stack.sql.query(statement, [jobs]);
  await stack.sql.query(
    "delete from public.companies where name=$1 and not exists(select 1 from public.jobs where company_id=companies.id)",
    [prefix],
  );
  await stack.close();
});

it("saves crawler automation only for administrators and only with explicit closure", async () => {
  expect((await feedSetting()).autoPublish).toBe(false);
  expect((await automate({ autoPublish: true, closeMissing: false }, member)).status).toBe(403);
  // Closing missing postings needs the source's explicit closure capability first.
  expect((await automate({ autoPublish: true, closeMissing: true })).status).toBe(409);
  const sources = (await (await stack.request("admin/imports/sources", admin)).json()).data;
  const current = sources.find((entry: { id: string }) => entry.id === sourceId);
  expect(
    (
      await stack.request(`admin/imports/sources/${sourceId}`, admin, "PATCH", {
        expectedRevision: current.revision,
        uploadsEnabled: false,
        allowClosure: true,
      })
    ).status,
  ).toBe(200);
  const saved = await automate({ autoPublish: true, closeMissing: true });
  expect(saved.status).toBe(200);
  expect((await saved.json()).data).toMatchObject({ autoPublish: true, closeMissing: true });
  const stale = await stack.request(`admin/imports/feeds/${sourceId}/automation`, admin, "PATCH", {
    expectedRevision: 1,
    autoPublish: false,
    closeMissing: false,
  });
  expect(stale.status).toBe(409);
});

it("publishes, revises and closes crawled AI postings automatically while keeping review for the rest", async () => {
  const complete = posting("101", "Senior Applied AI Engineer"),
    incomplete = posting("102", "Machine Learning Engineer", "<p>Short note only.</p>"),
    unrelated = posting("103", "Revenue Accounting Manager");
  // Run 1: the complete AI posting is published; the incomplete one waits for review.
  const first = await crawlOnce(listing(complete, incomplete, unrelated));
  expect(first.items.map((item) => item.normalized.externalId).sort()).toEqual(["101", "102"]);
  const states = Object.fromEntries(
    first.items.map((item) => [item.normalized.externalId, item.state]),
  );
  expect(states).toEqual({ "101": "published", "102": "pending" });
  const created = await jobFor("101");
  expect(created).toMatchObject({ status: "published", freshness: "current" });
  expect((await stack.request(`jobs/${created!.id}`)).status).toBe(200);
  const audit = (
    await stack.sql.query(
      "select p.reviewer_id,p.decision,p.reason from public.ingestion_publications p join public.import_batches b on b.id=p.batch_id where b.source_id=$1",
      [sourceId],
    )
  ).rows;
  expect(audit).toEqual([
    {
      reviewer_id: admin.id,
      decision: "publish",
      reason: "Automatic publish from an approved feed with automation enabled.",
    },
  ]);
  // Run 2: a changed title revises the same job rather than creating a new one.
  const revised = { ...complete, title: "Staff Applied AI Engineer" };
  const second = await crawlOnce(listing(revised, incomplete, unrelated));
  const again = second.items.find((item) => item.normalized.externalId === "101")!;
  expect(again).toMatchObject({ state: "published", normalized: { targetId: created!.id } });
  const title = (
    await stack.sql.query(
      "select v.title from public.jobs j join public.job_versions v on v.job_id=j.id and v.version=j.current_version where j.id=$1",
      [created!.id],
    )
  ).rows[0].title;
  expect(title).toBe("Staff Applied AI Engineer");
  // Run 3: the posting vanished from a complete listing, so the job is closed.
  const third = await crawlOnce(listing(incomplete, unrelated));
  const closed = third.items.find((item) => item.normalized.externalId === "101")!;
  expect(closed).toMatchObject({ state: "published", normalized: { disposition: "closure" } });
  expect(await jobFor("101")).toMatchObject({ status: "expired", freshness: "closed" });
  expect((await stack.request(`jobs/${created!.id}`)).status).toBe(404);
});

it("never closes anything from an empty listing", async () => {
  const batch = await crawlOnce(listing());
  expect(batch.items).toEqual([]);
  expect((await jobFor("102"))?.status).not.toBe("expired");
});

it("auto-publishes a full batch of same-title postings from one source as distinct jobs", async () => {
  // One role in many locations: same title and company, distinct provider IDs.
  const jobs = Array.from({ length: 100 }, (_, index) =>
    posting(String(2000 + index), "Applied AI Engineer"),
  );
  const started = Date.now();
  const batch = await crawlOnce(listing(...jobs));
  const elapsed = Date.now() - started;
  expect(batch.items).toHaveLength(100);
  expect(batch.items.filter((item) => item.state === "published")).toHaveLength(100);
  const linked = (
    await stack.sql.query(
      "select count(distinct job_id)::int as count from public.job_sources where source_id=$1 and external_id like '2___'",
      [sourceId],
    )
  ).rows[0].count;
  expect(linked).toBe(100);
  // Normalization plus 100 automatic decisions fit well inside the 10 s RPC deadline.
  expect(elapsed).toBeLessThan(20000);
  console.log(JSON.stringify({ event: "crawler.batch_timing", rows: 100, elapsedMs: elapsed }));
});

it("prunes superseded feed batches without touching jobs or the newest observations", async () => {
  const batches = async () =>
    (
      await stack.sql.query(
        "select id from public.import_batches where source_id=$1 order by sequence",
        [sourceId],
      )
    ).rows.map((row) => row.id as string);
  const before = await batches(),
    jobsBefore = (
      await stack.sql.query(
        "select count(*)::int as count from public.job_sources where source_id=$1",
        [sourceId],
      )
    ).rows[0].count;
  const latest = (
    await stack.sql.query(
      "select distinct latest_batch_id from public.source_records where source_id=$1",
      [sourceId],
    )
  ).rows.map((row) => row.latest_batch_id as string);
  const pruned = (
    await stack.sql.query("select public.ingestion_feed_retain($1,1) as count", [sourceId])
  ).rows[0].count;
  const after = await batches();
  // Every batch that is still some record's latest observation survives, plus the newest one.
  expect(pruned).toBe(before.length - after.length);
  expect(pruned).toBeGreaterThan(0);
  for (const kept of latest) expect(after).toContain(kept);
  expect(after).toContain(before.at(-1));
  const audit = (
    await stack.sql.query(
      "select count(*)::int as count from public.ingestion_audit where action='batch.pruned' and resource_id=any($1::uuid[])",
      [before.filter((batch) => !after.includes(batch))],
    )
  ).rows[0].count;
  expect(audit).toBe(pruned);
  expect(
    (
      await stack.sql.query(
        "select count(*)::int as count from public.job_sources where source_id=$1",
        [sourceId],
      )
    ).rows[0].count,
  ).toBe(jobsBefore);
  expect(
    (await stack.sql.query("select public.ingestion_feed_retain($1,1) as count", [sourceId]))
      .rows[0].count,
  ).toBe(0);
});

it("saves automation from the mobile administrator browser without horizontal overflow", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies(
      admin.cookie.split("; ").map((entry) => {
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
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(`${stack.origin}/admin/`);
    await page.getByText("Approved remote feeds and schedules", { exact: true }).click();
    const publish = page.getByLabel(`Publish valid rows from ${prefix} automatically`, {
        exact: true,
      }),
      close = page.getByLabel(`Close postings that disappear from a complete ${prefix} listing`, {
        exact: true,
      });
    await webExpect(publish).toBeChecked();
    await webExpect(close).toBeChecked();
    await close.uncheck();
    const saved = page.waitForResponse(
      (response) => /\/automation\/?$/.test(response.url()) && response.status() !== 308,
    );
    await page.getByRole("button", { name: `Save automation for ${prefix}`, exact: true }).click();
    expect((await saved).status()).toBe(200);
    await webExpect(close).not.toBeChecked();
    expect((await feedSetting()).closeMissing).toBe(false);
    // Saving remounts the form at its new revision; wait for the fresh heading.
    const heading = page.getByRole("heading", { name: `Automation for ${prefix}`, exact: true });
    await webExpect(heading).toBeVisible();
    await heading.scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: "test-results/crawler-automation-mobile.png" });
  } finally {
    await browser.close();
  }
});
