import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect, type Browser } from "@playwright/test";
import { spawn } from "node:child_process";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { publicationFields } from "../../src/modules/jobs/model";
import { courseFields } from "../../src/modules/learning/model";
import { planImport } from "../../src/modules/ingestion/normalizer";
import { importReviewSchema, pendingOpeningsPage } from "../../src/modules/ingestion/model";
import { Sha256ImportKey } from "../../src/modules/ingestion/adapters/identity";
const id = () => crypto.randomUUID(),
  prefix = `rf-import-${id()}`;
let stack: LocalFixtures,
  admin: LocalMember,
  member: LocalMember,
  jobSource: string,
  courseSource: string;
const sources: string[] = [],
  batches: string[] = [],
  tasks: string[] = [];
function checked(error: { message: string } | null) {
  if (error) throw Error(error.message);
}
const fields = {
  company: prefix,
  title: "Authored AI engineer",
  track: "Engineering & data",
  specialization: "ai-llm-applications",
  summary: "Synthetic source text",
  requirements: [
    { text: "Explicit Python requirement", priority: "mandatory", skills: ["Python"] },
  ],
};
function data(externalId = "role-1", changes: Record<string, unknown> = {}) {
  return {
    externalId,
    url: `https://jobs.test.invalid/${prefix}/${externalId}`,
    state: "active",
    fields: { ...fields, ...changes },
  };
}
async function submit(rows: unknown[], source = jobSource, batchId = id(), key = id()) {
  const response = await stack.request(
    "admin/imports",
    admin,
    "POST",
    { sourceId: source, batchId, format: "json", content: JSON.stringify({ records: rows }) },
    { "Idempotency-Key": key },
  );
  expect(response.status).toBe(202);
  const result = (await response.json()).data;
  batches.push(result.id);
  tasks.push(result.taskId);
  return result as { id: string; taskId: string; status: string };
}
async function find(batchId: string) {
  const response = await stack.request(`admin/imports/${batchId}`, admin);
  expect(response.status).toBe(200);
  return (await response.json()).data;
}
async function worker(catalogOnly = false) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "apps/worker/src/main.ts",
        "--drain",
        ...(catalogOnly ? ["--catalog-only"] : []),
      ],
      {
        env: {
          ...process.env,
          SUPABASE_URL: stack.env.API_URL,
          SUPABASE_SERVICE_ROLE_KEY: stack.env.SERVICE_ROLE_KEY,
          ...(catalogOnly ? { ROLEFOUNDRY_AI_POLICY: "invalid-test-policy" } : {}),
        },
        stdio: "ignore",
      },
    );
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      reject(Error("Owned import fixture worker exceeded its deadline."));
    }, 25000);
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      code === 0 ? resolve() : reject(Error("Owned import worker failed."));
    });
  });
}
async function configure(sourceId: string, enabled = true, expectedRevision = 0) {
  const response = await stack.request(`admin/imports/sources/${sourceId}`, admin, "PATCH", {
    expectedRevision,
    uploadsEnabled: enabled,
    allowClosure: true,
  });
  expect(response.status).toBe(200);
  return (await response.json()).data;
}
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
  member = await stack.member();
  const source = await stack.request("admin/catalog/sources", admin, "POST", {
    name: prefix,
    publisher: "Authored fixture",
    authorizationBasis: "Synthetic test metadata",
    rightsSummary: "Not a real opening",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: true,
  });
  expect(source.status).toBe(201);
  jobSource = (await source.json()).data.id;
  sources.push(jobSource);
  const course = await stack.request("admin/courses/sources", admin, "POST", {
    providerId: "deeplearning-ai",
    name: `${prefix}-courses`,
    publisher: "Authored fixture",
    authorizationBasis: "Synthetic independent metadata",
    rightsSummary: "Not a verified provider offering",
    allowedHosts: ["www.deeplearning.ai"],
    permittedFields: courseFields,
    isDemo: true,
  });
  expect(course.status).toBe(201);
  courseSource = (await course.json()).data.id;
  sources.push(courseSource);
  await configure(jobSource);
  await configure(courseSource);
});
afterAll(async () => {
  if (!stack) return;
  await stack.sql.query(
    "select pgmq.archive('rolefoundry_tasks',queue_message_id) from public.tasks where user_id=$1 and kind='catalog.import' and queue_message_id is not null",
    [admin.id],
  );
  await stack.sql.query(
    "delete from public.ingestion_publications where batch_id in(select id from public.import_batches where source_id=any($1::uuid[]))",
    [sources],
  );
  await stack.sql.query(
    "delete from public.review_items where batch_id in(select id from public.import_batches where source_id=any($1::uuid[]))",
    [sources],
  );
  await stack.sql.query("delete from public.source_records where source_id=any($1::uuid[])", [
    sources,
  ]);
  await stack.sql.query(
    "delete from public.import_requests where batch_id in(select id from public.import_batches where source_id=any($1::uuid[]))",
    [sources],
  );
  await stack.sql.query("delete from public.import_batches where source_id=any($1::uuid[])", [
    sources,
  ]);
  const jobIds = (
    await stack.sql.query(
      "select distinct job_id from public.job_sources where source_id=any($1::uuid[])",
      [sources],
    )
  ).rows.map((row) => row.job_id);
  await stack.sql.query(
    "delete from public.job_skill_links where requirement_id in(select id from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[])))",
    [jobIds],
  );
  await stack.sql.query(
    "delete from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[]))",
    [jobIds],
  );
  await stack.sql.query("delete from public.job_sources where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.job_versions where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.jobs where id=any($1::uuid[])", [jobIds]);
  await stack.sql.query(
    "delete from public.companies where name=$1 and not exists(select 1 from public.jobs where company_id=companies.id)",
    [prefix],
  );
  const courseIds = (
    await stack.sql.query(
      "select distinct course_id from public.course_versions where source_id=any($1::uuid[])",
      [sources],
    )
  ).rows.map((row) => row.course_id);
  await stack.sql.query(
    "delete from public.course_skill_links where course_version_id in(select id from public.course_versions where course_id=any($1::uuid[]))",
    [courseIds],
  );
  await stack.sql.query(
    "delete from public.course_prerequisites where course_version_id in(select id from public.course_versions where course_id=any($1::uuid[]))",
    [courseIds],
  );
  await stack.sql.query("delete from public.course_url_registry where course_id=any($1::uuid[])", [
    courseIds,
  ]);
  await stack.sql.query("delete from public.course_versions where course_id=any($1::uuid[])", [
    courseIds,
  ]);
  await stack.sql.query("delete from public.courses where id=any($1::uuid[])", [courseIds]);
  await stack.sql.query("delete from public.ingestion_settings where source_id=any($1::uuid[])", [
    sources,
  ]);
  await stack.sql.query(
    "delete from public.course_source_providers where source_id=any($1::uuid[])",
    [sources],
  );
  await stack.sql.query("delete from public.sources where id=any($1::uuid[])", [sources]);
  await stack.sql.query("delete from public.ingestion_audit where actor_id=$1", [admin.id]);
  await stack.close();
});
it("queues one sanitized batch under concurrency and runs a real worker into pending review without publishing", async () => {
  const batchId = id(),
    key = id(),
    body = {
      sourceId: jobSource,
      batchId,
      format: "json",
      content: JSON.stringify({
        records: [data(), data("forbidden", { privateField: "Do not retain this payload" })],
      }),
    };
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      stack.request("admin/imports", admin, "POST", body, { "Idempotency-Key": key }),
    ),
  );
  expect(responses.every((response) => response.status === 202)).toBe(true);
  const values = await Promise.all(responses.map(async (response) => (await response.json()).data));
  expect(new Set(values.map((value) => value.id)).size).toBe(1);
  batches.push(values[0].id);
  tasks.push(values[0].taskId);
  const stored = (
    await stack.sql.query("select content from public.import_batches where id=$1", [values[0].id])
  ).rows[0].content;
  expect(JSON.stringify(stored)).not.toContain("Do not retain this payload");
  expect(JSON.stringify(stored)).not.toContain("privateField");
  expect(
    (
      await stack.sql.query(
        "select message from pgmq.q_rolefoundry_tasks where msg_id=(select queue_message_id from public.tasks where id=$1)",
        [values[0].taskId],
      )
    ).rows[0].message,
  ).toEqual({ taskId: values[0].taskId });
  const unrelated = await stack.privileged.rpc("task_enqueue", {
    p_user: admin.id,
    p_kind: "learning.plan",
    p_source: id(),
    p_version: "local-catalog-scope-test",
    p_key: id(),
    p_hash: "local-catalog-scope-test",
  });
  expect(unrelated.error).toBeNull();
  try {
    await worker(true);
    const pending = await stack.sql.query(
      "select status,attempt_count from public.tasks where id=$1",
      [unrelated.data],
    );
    expect(pending.rows).toEqual([{ status: "queued", attempt_count: 0 }]);
  } finally {
    await stack.sql.query(
      "select pgmq.archive('rolefoundry_tasks',queue_message_id) from public.tasks where id=$1",
      [unrelated.data],
    );
    await stack.sql.query("delete from public.tasks where id=$1", [unrelated.data]);
  }
  const batch = await find(values[0].id);
  expect(batch.status).toBe("succeeded");
  expect(batch.stage).toBe("review");
  expect(batch.items).toHaveLength(1);
  expect(batch.rejected).toHaveLength(1);
  expect(batch.items[0].normalized.candidate.salary).toBeNull();
  expect(batch.items[0].normalized.candidate.requirements[0].skills).toEqual(["python"]);
  expect(
    (
      await stack.sql.query("select count(*) from public.job_sources where source_id=$1", [
        jobSource,
      ])
    ).rows[0].count,
  ).toBe("0");
  const duplicate = await stack.request("admin/imports", admin, "POST", body, {
    "Idempotency-Key": id(),
  });
  expect(duplicate.status).toBe(202);
  expect((await duplicate.json()).data.id).toBe(batch.id);
  expect(
    (
      await stack.request(
        "admin/imports",
        admin,
        "POST",
        { ...body, content: JSON.stringify({ records: [data("changed")] }) },
        { "Idempotency-Key": key },
      )
    ).status,
  ).toBe(409);
  const rejectedChange = {
    ...body,
    content: JSON.stringify({
      records: [data(), data("forbidden", { privateField: "A different forbidden value" })],
    }),
  };
  expect(
    (
      await stack.request("admin/imports", admin, "POST", rejectedChange, {
        "Idempotency-Key": key,
      })
    ).status,
  ).toBe(409);
});
it("keeps reads, source configuration and worker functions inaccessible to members or raw tables", async () => {
  const batch = await submit([data("private")]);
  expect((await stack.request("admin/imports")).status).toBe(401);
  expect((await stack.request(`admin/imports/${batch.id}`, member)).status).toBe(403);
  expect((await stack.request("admin/imports/sources", member)).status).toBe(403);
  for (const table of [
    "ingestion_settings",
    "import_batches",
    "source_records",
    "review_items",
    "import_requests",
    "ingestion_audit",
  ])
    expect((await member.client.from(table).select("*")).error).not.toBeNull();
  expect(
    (await admin.client.rpc("ingestion_task_load", { p_task: batch.taskId, p_token: id() })).error,
  ).not.toBeNull();
  expect(
    (
      await stack.request(`admin/imports/sources/${jobSource}`, member, "PATCH", {
        expectedRevision: 1,
        uploadsEnabled: false,
        allowClosure: false,
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await stack.request(
        "admin/imports",
        admin,
        "POST",
        {
          sourceId: jobSource,
          batchId: id(),
          format: "json",
          content: JSON.stringify({ records: [data()] }),
        },
        { "Idempotency-Key": id(), Origin: "https://foreign.invalid" },
      )
    ).status,
  ).toBe(403);
  await worker();
});
it("processes actual course metadata and CSV partial rows using the same dictionary and provider rules", async () => {
  const course = await submit(
    [
      {
        externalId: "course-1",
        url: `https://www.deeplearning.ai/short-courses/${prefix}/`,
        state: "active",
        fields: {
          title: "Synthetic course",
          summary: "Independent fixture summary",
          skills: ["Python"],
          format: "Short course",
          officialMinutes: "2 hours",
          durationNote: "Authored duration",
          practice: {
            prompt: "Build a synthetic exercise",
            completionCriteria: "Explain its result",
            minutes: 30,
          },
        },
      },
    ],
    courseSource,
  );
  const csv = await stack.request(
    "admin/imports",
    admin,
    "POST",
    {
      sourceId: jobSource,
      batchId: id(),
      format: "csv",
      content: `externalId,url,title\nfirst,https://jobs.test.invalid/${prefix}/csv,"Quoted, title"\nsecond,https://jobs.test.invalid/${prefix}/bad,extra,column`,
    },
    { "Idempotency-Key": id() },
  );
  expect(csv.status).toBe(202);
  const csvBatch = (await csv.json()).data;
  await worker();
  const result = await find(course.id);
  expect(result.items[0].normalized.candidate.officialMinutes).toBe(120);
  expect(result.items[0].normalized.candidate.skills).toEqual(["python"]);
  expect(result.items[0].normalized.candidate.editorialMinutes).toBeNull();
  expect((await find(csvBatch.id)).rejected).toHaveLength(1);
});
it("invalidates queued authority after settings changes and a revoke/reactivate cycle", async () => {
  const queued = await submit([data("revoked")]);
  const original = (await find(queued.id)).sourceCurrent;
  expect(original).toBe(true);
  for (const status of ["revoked", "active"]) {
    const response = await stack.request(
      `admin/catalog/sources/${jobSource}/status`,
      admin,
      "POST",
      { status },
    );
    expect(response.status).toBe(200);
  }
  expect((await find(queued.id)).sourceCurrent).toBe(false);
  await worker();
  const result = await find(queued.id);
  expect(result.status).toBe("failed");
  expect(result.items).toHaveLength(0);
  const current = (await (await stack.request("admin/imports/sources", admin)).json()).data.find(
    (source: { id: string }) => source.id === jobSource,
  );
  await configure(jobSource, false, current.revision);
  expect(
    (
      await stack.request(
        "admin/imports",
        admin,
        "POST",
        {
          sourceId: jobSource,
          batchId: id(),
          format: "json",
          content: JSON.stringify({ records: [data()] }),
        },
        { "Idempotency-Key": id() },
      )
    ).status,
  ).toBe(403);
  await configure(jobSource, true, current.revision + 1);
});
it("rejects forged worker source references and rolls back review rows on a lease lost inside publication", async () => {
  const batch = await submit([data("lease-guard")]);
  const token = id();
  await stack.sql.query(
    "update public.tasks set status='running',attempt_count=1,worker_id=$2,lease_token=$3,lease_expires_at=clock_timestamp()+interval '30 seconds' where id=$1",
    [batch.taskId, id(), token],
  );
  const loaded = await stack.privileged.rpc("ingestion_task_load", {
    p_task: batch.taskId,
    p_token: token,
  });
  checked(loaded.error);
  const output = planImport(loaded.data.content, loaded.data.context, new Sha256ImportKey());
  const forged = structuredClone(output);
  forged.rows[0].externalId = "foreign-source-id";
  expect(
    (
      await stack.privileged.rpc("ingestion_task_publish", {
        p_task: batch.taskId,
        p_token: token,
        p_output: forged,
      })
    ).error?.message,
  ).toBe("RF_INVALID_INPUT");
  const functionName = `test_import_expiry_${id().replaceAll("-", "")}`;
  try {
    await stack.sql.query(
      `create function public.${functionName}() returns trigger language plpgsql as $$begin update public.tasks set lease_expires_at=clock_timestamp()-interval '1 second' where id='${batch.taskId}'::uuid;return new;end$$;create trigger ${functionName} before insert on public.review_items for each row when(new.batch_id='${batch.id}'::uuid) execute function public.${functionName}()`,
    );
    const result = await stack.privileged.rpc("ingestion_task_publish", {
      p_task: batch.taskId,
      p_token: token,
      p_output: output,
    });
    expect(result.error?.message).toBe("RF_CONFLICT");
    expect(
      (
        await stack.sql.query("select count(*) from public.review_items where batch_id=$1", [
          batch.id,
        ])
      ).rows[0].count,
    ).toBe("0");
  } finally {
    await stack.sql.query(
      `drop trigger if exists ${functionName} on public.review_items;drop function if exists public.${functionName}()`,
    );
  }
  checked(
    (
      await stack.privileged.rpc("ingestion_task_publish", {
        p_task: batch.taskId,
        p_token: token,
        p_output: output,
      })
    ).error,
  );
  expect((await find(batch.id)).items).toHaveLength(1);
});
it("returns bounded history summaries and preserves full review details behind an owner-verified administrator read", async () => {
  const response = await stack.request("admin/imports", admin);
  expect(response.status).toBe(200);
  const page = await response.json();
  expect(page.data.length).toBeGreaterThan(0);
  expect(
    page.data.every(
      (batch: Record<string, unknown>) =>
        !Object.hasOwn(batch, "items") && !Object.hasOwn(batch, "rejected"),
    ),
  ).toBe(true);
  expect(page.data[0].rejectedCount).toBeTypeOf("number");
  expect((await stack.request("admin/imports?cursor=invalid", admin)).status).toBe(400);
});

async function review(id: string) {
  const response = await stack.request(`admin/imports/reviews/${id}`, admin);
  expect(response.status).toBe(200);
  return (await response.json()).data;
}
async function decide(
  item: any,
  decision = "publish",
  key = id(),
  draft: Record<string, unknown> | null = item.normalized.candidate,
  allowNewDuplicate = false,
) {
  return stack.request(
    `admin/imports/reviews/${item.id}/decide`,
    admin,
    "POST",
    {
      expectedRevision: item.revision,
      decision,
      draft: decision === "publish" ? draft : null,
      reason: "Explicit synthetic fixture review",
      allowNewDuplicate,
    },
    { "Idempotency-Key": key },
  );
}
it("publishes a reviewed opening with exact origin/reviewer, and repeats the decision without creating another version", async () => {
  const batch = await submit([data("published")]);
  await worker();
  const item = await review((await find(batch.id)).items[0].id),
    key = id();
  const first = await decide(item, "publish", key);
  expect(first.status).toBe(200);
  const receipt = (await first.json()).data;
  const repeat = await decide(item, "publish", key);
  expect(repeat.status).toBe(200);
  expect((await repeat.json()).data).toEqual(receipt);
  const job = await stack.request(`jobs/${receipt.resourceId}`);
  expect(job.status).toBe(200);
  expect((await job.json()).data.title).toBe(fields.title);
  const origin = (
    await stack.sql.query(
      "select reviewer_id,batch_id,preview_id from public.ingestion_publications where review_id=$1",
      [item.id],
    )
  ).rows[0];
  expect(origin.reviewer_id).toBe(admin.id);
  expect(origin.batch_id).toBe(batch.id);
  expect(origin.preview_id).toBe(item.previewId);
  expect(
    (
      await stack.sql.query("select count(*) from public.job_versions where job_id=$1", [
        receipt.resourceId,
      ])
    ).rows[0].count,
  ).toBe("1");
});
it("rebases a stale partial update onto current curation and keeps both preview versions immutable", async () => {
  const job = (
    await stack.sql.query(
      "select job_id from public.job_sources where source_id=$1 and external_id='published'",
      [jobSource],
    )
  ).rows[0].job_id;
  const batch = await submit([
    { ...data("published"), fields: { summary: "New partial source summary" } },
  ]);
  await worker();
  let item = await review((await find(batch.id)).items[0].id);
  await stack.sql.query("update public.jobs set revision=revision+1 where id=$1", [job]);
  expect((await decide(item)).status).toBe(409);
  const rebased = await stack.request(`admin/imports/reviews/${item.id}/rebase`, admin, "POST", {
    expectedRevision: item.revision,
    targetId: job,
  });
  expect(rebased.status).toBe(200);
  const newer = (await rebased.json()).data;
  expect(newer.previewVersion).toBe(2);
  expect(newer.normalized.candidate.title).toBe(fields.title);
  expect(newer.normalized.candidate.summary).toBe("New partial source summary");
  await expect(
    stack.sql.query(
      "update public.ingestion_review_versions set normalized='{}' where review_id=$1",
      [item.id],
    ),
  ).rejects.toMatchObject({ message: "RF_IMMUTABLE" });
  expect((await decide(newer)).status).toBe(200);
  expect(
    (
      await stack.sql.query(
        "select count(*) from public.ingestion_review_versions where review_id=$1",
        [item.id],
      )
    ).rows[0].count,
  ).toBe("2");
});
it("requires an explicit cross-source choice and can link a suggested canonical opening without creating a duplicate", async () => {
  const added = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-second`,
    publisher: "Second authored publisher",
    authorizationBasis: "Synthetic duplicate metadata",
    rightsSummary: "Not a real opening",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: true,
  });
  expect(added.status).toBe(201);
  const secondSource = (await added.json()).data.id;
  sources.push(secondSource);
  await configure(secondSource);
  const batch = await submit([data("same-opening-other-id")], secondSource);
  await worker();
  let item = await review((await find(batch.id)).items[0].id);
  expect(item.normalized.candidateIds.length).toBeGreaterThan(0);
  expect((await decide(item)).status).toBe(409);
  const target = item.normalized.candidateIds[0],
    rebased = await stack.request(`admin/imports/reviews/${item.id}/rebase`, admin, "POST", {
      expectedRevision: item.revision,
      targetId: target,
    });
  expect(rebased.status).toBe(200);
  item = (await rebased.json()).data;
  const result = await decide(item);
  expect(result.status).toBe(200);
  expect((await result.json()).data.resourceId).toBe(target);
  expect(
    (
      await stack.sql.query(
        "select count(distinct job_id) from public.job_sources where source_id=any($1::uuid[]) and external_id in('published','same-opening-other-id')",
        [[jobSource, secondSource]],
      )
    ).rows[0].count,
  ).toBe("1");
});
it("publishes reviewed course metadata and can record a source closure without rewriting the prior version", async () => {
  const parent = (
    await stack.sql.query(
      "select id from public.import_batches where source_id=$1 order by sequence limit 1",
      [courseSource],
    )
  ).rows[0].id;
  let item = await review((await find(parent)).items[0].id);
  const published = await decide(item);
  expect(published.status).toBe(200);
  const receipt = (await published.json()).data;
  expect((await stack.request(`courses/${receipt.resourceId}`)).status).toBe(200);
  const batch = await submit(
    [
      {
        externalId: "course-1",
        url: `https://www.deeplearning.ai/short-courses/${prefix}/`,
        state: "closed",
        fields: {},
      },
    ],
    courseSource,
  );
  await worker();
  item = await review((await find(batch.id)).items[0].id);
  const closed = await decide(item, "close");
  expect(closed.status).toBe(200);
  expect((await stack.request(`courses/${receipt.resourceId}`)).status).toBe(404);
  expect(
    (
      await stack.sql.query("select count(*) from public.course_versions where course_id=$1", [
        receipt.resourceId,
      ])
    ).rows[0].count,
  ).toBe("1");
});
it("blocks an older observed source row once a newer batch has been prepared, while allowing an audited rejection", async () => {
  const old = await submit([data("superseded", { title: "Different observed title" })]);
  await worker();
  const newer = await submit([data("superseded", { title: "Newer observed title" })]);
  await worker();
  const item = await review((await find(old.id)).items[0].id);
  expect((await decide(item)).status).toBe(409);
  expect(
    (
      await stack.request(`admin/imports/reviews/${item.id}/rebase`, admin, "POST", {
        expectedRevision: item.revision,
        targetId: null,
      })
    ).status,
  ).toBe(409);
  expect((await decide(item, "reject")).status).toBe(200);
  expect((await find(newer.id)).items[0].state).toBe("pending");
});

it("requires new source authority after a completed preview and allows a deliberate current-policy rebase", async () => {
  const batch = await submit([data("authority-after-ready", { title: "Authority fixture" })]);
  await worker();
  let item = await review((await find(batch.id)).items[0].id);
  const setting = (await (await stack.request("admin/imports/sources", admin)).json()).data.find(
    (entry: { id: string }) => entry.id === jobSource,
  );
  await configure(jobSource, true, setting.revision);
  expect((await decide(item)).status).toBe(409);
  const response = await stack.request(`admin/imports/reviews/${item.id}/rebase`, admin, "POST", {
    expectedRevision: item.revision,
    targetId: null,
  });
  expect(response.status).toBe(200);
  item = (await response.json()).data;
  expect(item.sourceCurrent).toBe(true);
  expect((await decide(item)).status).toBe(200);
});
it("makes publication idempotent under concurrent decisions and keeps source input immutable", async () => {
  const batch = await submit([
    data("concurrent-publish", { title: "Concurrent publication fixture" }),
  ]);
  await worker();
  const item = await review((await find(batch.id)).items[0].id),
    key = id();
  await expect(
    stack.sql.query("update public.import_batches set content='{}' where id=$1", [batch.id]),
  ).rejects.toMatchObject({ message: "RF_IMMUTABLE" });
  const results = await Promise.all(Array.from({ length: 4 }, () => decide(item, "publish", key)));
  expect(results.map((result) => result.status)).toEqual([200, 200, 200, 200]);
  const receipts = await Promise.all(results.map(async (response) => (await response.json()).data));
  expect(new Set(receipts.map((receipt) => receipt.id)).size).toBe(1);
  expect(
    (
      await stack.sql.query(
        "select count(*) from public.ingestion_publications where review_id=$1",
        [item.id],
      )
    ).rows[0].count,
  ).toBe("1");
});
it("does not let an administrator request bypass reviewer authorization from a member session", async () => {
  const batch = await submit([data("review-private", { title: "Role-guard fixture" })]);
  await worker();
  const item = await review((await find(batch.id)).items[0].id);
  expect((await stack.request(`admin/imports/reviews/${item.id}`, member)).status).toBe(403);
  expect(
    (
      await stack.request(`admin/imports/reviews/${item.id}/rebase`, member, "POST", {
        expectedRevision: item.revision,
        targetId: null,
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await stack.request(
        `admin/imports/reviews/${item.id}/decide`,
        member,
        "POST",
        {
          expectedRevision: item.revision,
          decision: "reject",
          draft: null,
          reason: "Forged review",
          allowNewDuplicate: false,
        },
        { "Idempotency-Key": id() },
      )
    ).status,
  ).toBe(403);
  for (const table of [
    "ingestion_review_versions",
    "ingestion_publications",
    "ingestion_decisions",
  ])
    expect((await member.client.from(table).select("*")).error).not.toBeNull();
  expect((await decide(item, "reject")).status).toBe(200);
});

async function browserPage(browser: Browser, user?: LocalMember, mobile = true) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1100 },
  });
  if (user)
    await context.addCookies(
      user.cookie.split("; ").map((entry) => {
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
  return context.newPage();
}
it("links the public role when a separate publication follows a new-opening preview", async () => {
  const externalId = "published-after-preview";
  const title = `${prefix} role published after preview`;
  const incoming = data(externalId, { title });
  const batch = await submit([incoming]);
  await worker();
  const item = await review((await find(batch.id)).items[0].id);
  expect(item.normalized.targetId).toBeNull();
  expect(item.linkedPublishedJobId).toBeNull();

  const created = await stack.request("admin/catalog/jobs", admin, "POST", {
    job: {
      ...item.normalized.candidate,
      canonicalKey: `${prefix}-published-after-preview`,
    },
    source: { sourceId: jobSource, externalId, url: incoming.url },
  });
  expect(created.status).toBe(201);
  const record = (await created.json()).data;
  const current = await review(item.id);
  expect(current).toMatchObject({ linkedPublishedJobId: null, targetCurrent: false });

  let revision = record.revision;
  for (const status of ["review", "published"]) {
    const changed = await stack.request(`admin/catalog/jobs/${record.id}/status`, admin, "POST", {
      expectedRevision: revision,
      status,
    });
    expect(changed.status).toBe(200);
    revision = (await changed.json()).data.revision;
  }
  const live = await review(item.id);
  expect(live).toMatchObject({
    linkedPublishedJobId: record.id,
    targetCurrent: false,
    previewId: item.previewId,
    normalized: { targetId: null },
  });
  expect((await decide(live)).status).toBe(409);
  const browser = await chromium.launch();
  try {
    const page = await browserPage(browser, admin);
    await page.goto(`${stack.origin}/admin/?review=${item.id}#publication-review`);
    const panel = page.getByRole("region", { name: "Import record review" });
    await webExpect(panel).toContainText("This source record is linked to a published role.");
    await webExpect(
      panel.getByRole("link", { name: "View published role details" }),
    ).toHaveAttribute("href", `/roles/${record.id}/`);
  } finally {
    await browser.close();
  }
});

it("uploads, corrects, rebases and publishes a real job batch in the mobile administrator browser", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browserPage(browser, admin),
      batchKey = `${prefix}-browser-job`,
      title = `${prefix} browser role`,
      workspace = page.getByRole("region", { name: "Source import administration", exact: true });
    await page.goto(`${stack.origin}/admin/`);
    const sourceName = `${prefix}-browser-policy`;
    await page.getByText("Register a job metadata source", { exact: true }).click();
    await page.getByLabel("Job source name", { exact: true }).fill(sourceName);
    await page
      .getByLabel("Job source publisher", { exact: true })
      .fill("Authored fixture publisher");
    await page
      .getByLabel("Job source authorization basis (private)", { exact: true })
      .fill("Author-owned synthetic fixture metadata");
    await page
      .getByLabel("Job source public rights summary", { exact: true })
      .fill("Not a real opening");
    await page
      .getByLabel("Job source allowed hostnames", { exact: true })
      .fill("jobs.test.invalid");
    const permissions = page.getByRole("group", {
      name: "Permitted job metadata fields",
      exact: true,
    });
    for (const field of publicationFields)
      await permissions.getByLabel(field, { exact: true }).check();
    await page
      .getByLabel("This source contains fictional demonstration metadata", { exact: true })
      .check();
    const registration = page.waitForResponse(
      (response) =>
        /\/api\/v1\/admin\/catalog\/sources\/?$/.test(response.url()) && response.status() === 201,
    );
    await page
      .getByRole("button", { name: "Register job source with uploads disabled", exact: true })
      .click();
    const browserSource = (await (await registration).json()).data.id;
    sources.push(browserSource);
    await page.getByText(/^Authorized source settings/).click();
    await page.getByLabel(`Enable authorized uploads for ${sourceName}`, { exact: true }).check();
    await page
      .getByRole("button", { name: `Save settings for ${sourceName}`, exact: true })
      .click();
    await webExpect(
      page.getByLabel("Import source", { exact: true }).locator(`option[value="${browserSource}"]`),
    ).toHaveCount(1);
    await page.getByText(/^Authorized source settings/).click();
    await page.getByText("Register a job metadata source", { exact: true }).click();
    await page.getByLabel("Import source", { exact: true }).selectOption(browserSource);
    await page.getByLabel("Import batch identifier", { exact: true }).fill(batchKey);
    // Exercise the native file input and partial failures with real transport, not mocked routes.
    await page.getByLabel("Import file", { exact: true }).setInputFiles({
      name: "authored-jobs.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          records: [
            data("browser-job", { title }),
            { externalId: "bad-row", url: "http://private.invalid", fields: {} },
          ],
        }),
      ),
    });
    await webExpect(page.getByLabel("Import content", { exact: true })).toContainText(
      "browser-job",
    );
    const sent = page.waitForResponse(
      (response) =>
        /\/api\/v1\/admin\/imports\/?$/.test(response.url()) &&
        response.status() !== 308 &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Queue import for review", exact: true }).click();
    const response = await sent;
    expect(response.status()).toBe(202);
    const receipt = (await response.json()).data;
    batches.push(receipt.id);
    tasks.push(receipt.taskId);
    await worker();
    await webExpect(
      page.getByRole("heading", { name: "Rejected input rows", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Review row 1", exact: true }).click();
    const panel = page.getByRole("region", { name: "Import record review", exact: true });
    await webExpect(panel.getByLabel("Role title", { exact: true })).toHaveValue(title);
    await panel.getByLabel("Role title", { exact: true }).fill(`${title} editorial correction`);
    await panel
      .getByLabel("Import decision reason", { exact: true })
      .fill("Reviewed authored source and corrected title");
    // Concurrent settings change invalidates authority; conflict must retain editorial edits.
    const settings = (await (await stack.request("admin/imports/sources", admin)).json()).data.find(
      (source: { id: string }) => source.id === browserSource,
    );
    await configure(browserSource, true, settings.revision);
    await panel.getByRole("button", { name: "Publish reviewed metadata", exact: true }).click();
    await webExpect(panel.getByRole("alert")).toBeVisible();
    await webExpect(panel.getByLabel("Role title", { exact: true })).toHaveValue(
      `${title} editorial correction`,
    );
    await panel
      .getByRole("button", { name: "Reload review and discard unsaved edits", exact: true })
      .click();
    await webExpect(
      panel.getByRole("button", { name: "Publish reviewed metadata", exact: true }),
    ).toBeDisabled();
    await panel
      .getByRole("button", { name: "Rebuild preview and discard unsaved edits", exact: true })
      .click();
    await webExpect(
      panel.getByRole("button", { name: "Publish reviewed metadata", exact: true }),
    ).toBeEnabled();
    await panel.getByLabel("Role title", { exact: true }).fill(`${title} reviewed`);
    await panel.getByRole("button", { name: "Publish reviewed metadata", exact: true }).click();
    await webExpect(panel.getByText(/Recorded decision: publish/)).toBeVisible();
    const stored = await find(receipt.id),
      item = await review(stored.items[0].id);
    expect(item.publication.decision).toBe("publish");
    const published = (await (await stack.request(`jobs/${item.publication.resourceId}`)).json())
      .data;
    expect(published.title).toBe(`${title} reviewed`);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: "docs/assets/ingestion-mobile.png", fullPage: true });
    await page.reload();
    await workspace.getByRole("button", { name: `Open batch ${batchKey}`, exact: true }).click();
    await page.getByRole("button", { name: "Review row 1", exact: true }).click();
    await webExpect(page.getByText(/Recorded decision: publish/)).toBeVisible();
  } finally {
    await browser.close();
  }
});
it("edits and publishes a provider course through the desktop import review and saves source settings", async () => {
  const batch = await submit(
    [
      {
        externalId: "browser-course",
        url: `https://www.deeplearning.ai/short-courses/${prefix}-browser/`,
        state: "active",
        fields: {
          title: `${prefix} browser course`,
          summary: "Authored independent metadata",
          skills: ["Python"],
          format: "Short course",
          officialMinutes: 90,
          durationNote: "Authored fixture estimate",
          practice: {
            prompt: "Build an exercise",
            completionCriteria: "Explain the result",
            minutes: 30,
          },
        },
      },
    ],
    courseSource,
    `${prefix}-browser-course`,
  );
  await worker();
  const browser = await chromium.launch();
  try {
    const page = await browserPage(browser, admin, false);
    await page.goto(`${stack.origin}/admin/`);
    await page
      .getByRole("button", { name: `Open batch ${prefix}-browser-course`, exact: true })
      .click();
    await page.getByRole("button", { name: "Review row 1", exact: true }).click();
    const panel = page.getByRole("region", { name: "Import record review", exact: true });
    await panel
      .getByLabel("Course title", { exact: true })
      .fill(`${prefix} reviewed browser course`);
    await panel.getByLabel("Difficulty", { exact: true }).selectOption("Beginner");
    await panel
      .getByLabel("Import decision reason", { exact: true })
      .fill("Reviewed authored course metadata and difficulty");
    await panel.getByRole("button", { name: "Publish reviewed metadata", exact: true }).click();
    await webExpect(panel.getByText(/Recorded decision: publish/)).toBeVisible();
    const item = await review((await find(batch.id)).items[0].id);
    const published = (await (await stack.request(`courses/${item.publication.resourceId}`)).json())
      .data;
    expect(published.title).toBe(`${prefix} reviewed browser course`);
    expect(published.difficulty).toBe("Beginner");
    await page.getByText(/^Authorized source settings/).click();
    await page
      .getByLabel(`Enable authorized uploads for ${prefix}-courses`, { exact: true })
      .uncheck();
    await page
      .getByRole("button", { name: `Save settings for ${prefix}-courses`, exact: true })
      .click();
    await webExpect(
      page.getByLabel("Import source", { exact: true }).locator(`option[value="${courseSource}"]`),
    ).toHaveCount(0);
    await page
      .getByLabel(`Enable authorized uploads for ${prefix}-courses`, { exact: true })
      .check();
    await page
      .getByRole("button", { name: `Save settings for ${prefix}-courses`, exact: true })
      .click();
    await webExpect(
      page.getByLabel("Import source", { exact: true }).locator(`option[value="${courseSource}"]`),
    ).toHaveCount(1);
    await page.screenshot({ path: "docs/assets/ingestion-desktop.png", fullPage: true });
  } finally {
    await browser.close();
  }
});
it("keeps import controls and batch contents unavailable to anonymous and member browsers", async () => {
  const browser = await chromium.launch();
  try {
    for (const user of [undefined, member]) {
      const page = await browserPage(browser, user);
      const requests: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("/api/v1/admin/imports")) requests.push(request.url());
      });
      await page.goto(`${stack.origin}/admin/`);
      await webExpect(
        page.getByText("Administration requires a current administrator session.", {
          exact: false,
        }),
      ).toBeVisible();
      await webExpect(page.getByLabel("Import content", { exact: true })).toHaveCount(0);
      expect(requests).toEqual([]);
      await page.context().close();
    }
  } finally {
    await browser.close();
  }
});

it("finds the latest new openings across batches and publishes through the existing review screen", async () => {
  const response = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-editorial-queue`,
    publisher: "Authored fixture",
    authorizationBasis: "Synthetic metadata for isolated review",
    rightsSummary: "Local test records",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: false,
  });
  expect(response.status).toBe(201);
  const sourceId: string = (await response.json()).data.id;
  sources.push(sourceId);
  await configure(sourceId);
  const old = await submit(
    [
      data("queue-superseded", { title: "Old observation", location: "Tokyo" }),
      data("queue-older-pending", { title: "Older Bangkok opening", location: "Bangkok" }),
    ],
    sourceId,
  );
  await worker();
  const [oldReview, olderPending] = (await find(old.id)).items;
  const oldId = oldReview.id;
  const current = await submit(
    [
      data("queue-superseded", {
        title: "Current Tokyo observation",
        location: "Tokyo",
        requirements: [
          ...fields.requirements,
          { text: "Python debugging", priority: "mandatory", skills: ["Python"] },
          { text: "SQL is optional", priority: "preferred", skills: ["SQL"] },
        ],
      }),
      data("queue-needs-correction", {
        title: "Missing required metadata",
        location: "Tokyo",
        summary: null,
      }),
      ...Array.from({ length: 21 }, (_, index) =>
        data(`queue-taipei-${index}`, {
          title: `Authored Taipei role ${index}`,
          location: "Taipei",
        }),
      ),
      data("queue-next-tokyo", {
        title: "Second Tokyo observation",
        location: "Tokyo; Singapore；Singapore",
        requirements: [
          ...fields.requirements,
          { text: "SQL is required", priority: "mandatory", skills: ["SQL"] },
        ],
      }),
    ],
    sourceId,
  );
  await worker();
  const currentId = (await find(current.id)).items[0].id;
  const route = `admin/imports/pending-openings?source=${sourceId}`;
  expect((await stack.request(route, member)).status).toBe(403);
  expect((await stack.request(`${route}&cursor=malformed`, admin)).status).toBe(400);
  expect((await stack.request(`${route}&cursor=9999999999999999999:1`, admin)).status).toBe(400);
  expect((await stack.request(`${route}&location=Tokyo&location=Taipei`, admin)).status).toBe(400);
  const denied = await member.client.rpc("ingestion_pending_openings", {
    p_source: sourceId,
    p_location: "",
    p_clear_only: false,
    p_cursor: null,
  });
  expect(denied.error).not.toBeNull();
  const list = async (query = "") => {
    const result = await stack.request(route + query, admin);
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    return pendingOpeningsPage.parse(await result.json());
  };
  const first = await list();
  expect(first.data).toHaveLength(20);
  expect(first.nextCursor).toBeTruthy();
  expect(first.facets).toMatchObject({
    total: 25,
    clear: 24,
    sourceCounts: { complete: true, entries: [{ sourceId, total: 25, clear: 24 }] },
    locations: [
      { location: "Taipei", count: 21 },
      { location: "Tokyo", count: 3 },
      { location: "Bangkok", count: 1 },
      { location: "Singapore", count: 1 },
    ],
    skills: [
      { id: "python", count: 25 },
      { id: "sql", count: 1 },
    ],
  });
  const second = await list(`&cursor=${encodeURIComponent(first.nextCursor!)}`);
  expect(second.data).toHaveLength(5);
  expect(second.nextCursor).toBeNull();
  expect(second.facets).toBeNull();
  expect((await list("&skill=sql")).data).toMatchObject([{ title: "Second Tokyo observation" }]);
  const allIds = [...first.data, ...second.data].map((row) => row.id);
  expect(new Set(allIds).size).toBe(25);
  expect(allIds).toContain(currentId);
  expect(allIds).not.toContain(oldId);
  expect(allIds.at(-1)).toBe(olderPending.id);
  const oldest = await list("&order=oldest");
  expect(oldest.data[0].id).toBe(olderPending.id);
  expect(oldest.nextCursor).toMatch(/^oldest:/);
  expect(oldest.facets).toEqual(first.facets);
  const oldestLast = await list(`&order=oldest&cursor=${encodeURIComponent(oldest.nextCursor!)}`);
  expect(oldestLast.nextCursor).toBeNull();
  expect([...oldest.data, ...oldestLast.data].map((row) => row.id).sort()).toEqual(
    [...allIds].sort(),
  );
  const ready = await list("&order=ready");
  expect(ready.data.every((row) => !row.blocking && !row.duplicate)).toBe(true);
  expect(ready.nextCursor).toMatch(/^ready:1:/);
  const readyLast = await list(`&order=ready&cursor=${encodeURIComponent(ready.nextCursor!)}`);
  expect(readyLast.data.at(-1)).toMatchObject({
    title: "Missing required metadata",
    blocking: true,
  });
  expect([...ready.data, ...readyLast.data].map((row) => row.id).sort()).toEqual(
    [...allIds].sort(),
  );
  expect(
    (
      await stack.request(
        `${route}&order=oldest&cursor=${encodeURIComponent(ready.nextCursor!)}`,
        admin,
      )
    ).status,
  ).toBe(400);
  expect(
    (await stack.request(`${route}&cursor=${encodeURIComponent(oldest.nextCursor!)}`, admin))
      .status,
  ).toBe(400);
  const tokyo = await list("&location=tokyo");
  const originalPosting = data("queue-superseded").url;
  expect(tokyo.data).toMatchObject([
    { id: currentId, blocking: false, sourceUrl: originalPosting },
    { blocking: true },
    { title: "Second Tokyo observation", blocking: false },
  ]);
  expect((await list("&location=Tokyo&clearOnly=true")).data).toMatchObject([
    { id: currentId },
    { title: "Second Tokyo observation" },
  ]);
  for (const location of ["Singapore", "新加坡", "シンガポール", "Tokyo; Singapore；Singapore"]) {
    expect((await list(`&location=${encodeURIComponent(location)}`)).data).toMatchObject([
      { title: "Second Tokyo observation", location: "Tokyo; Singapore；Singapore" },
    ]);
  }

  const browser = await chromium.launch();
  const page = await browserPage(browser, admin);
  try {
    page.setDefaultTimeout(6000);
    await page.goto(`${stack.origin}/admin/`);
    const queue = page.getByRole("region", { name: "Pending new openings", exact: true });
    await queue.getByLabel("Authorized source", { exact: true }).selectOption(sourceId);
    await queue.getByLabel("Review order", { exact: true }).selectOption("oldest");
    await queue.getByRole("button", { name: "Find pending openings", exact: true }).click();
    await webExpect(queue.getByRole("listitem").first()).toContainText("Older Bangkok opening");
    const lastLoaded = queue.getByRole("listitem").last();
    await webExpect(lastLoaded).toContainText(oldest.data.at(-1)!.title!);
    await lastLoaded.getByRole("button", { name: "Review opening" }).click();
    const boundaryEditor = queue.getByRole("region", { name: "Import record review", exact: true });
    await webExpect(boundaryEditor.getByRole("heading")).toContainText(oldest.data.at(-1)!.externalId);
    const nextPage = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname.includes("/pending-openings") && url.searchParams.has("cursor");
    });
    await boundaryEditor.getByRole("button", { name: "Review this opening later", exact: true }).click();
    expect(new URL((await nextPage).url()).searchParams.get("cursor")).toBe(oldest.nextCursor);
    await webExpect(boundaryEditor.getByRole("heading")).toContainText(oldestLast.data[0].externalId);
    await page.reload();
    await queue.getByLabel("Authorized source", { exact: true }).selectOption(sourceId);
    await queue.getByLabel("Review order", { exact: true }).selectOption("ready");
    await queue
      .getByRole("checkbox", { name: "Exclude blocking issues and possible duplicates" })
      .check();
    const shortcuts = queue.getByRole("group", { name: "Quick location filters" });
    const singapore = shortcuts.getByRole("button", { name: "Singapore", exact: true });
    await singapore.click();
    await webExpect(singapore).toHaveAttribute("aria-pressed", "true");
    await webExpect(queue.getByLabel("Authorized source", { exact: true })).toHaveValue(sourceId);
    await webExpect(
      queue.getByRole("listitem").filter({ hasText: "Second Tokyo observation" }),
    ).toBeVisible();
    await webExpect(
      queue.getByRole("listitem").filter({ hasText: "Current Tokyo observation" }),
    ).toHaveCount(0);
    await queue.getByLabel("Posted location", { exact: true }).fill("");
    await queue.getByRole("button", { name: "Find pending openings", exact: true }).click();
    await queue.getByText("Narrow by posted location or required skill", { exact: true }).click();
    await queue.getByRole("button", { name: "Tokyo · 2", exact: true }).click();
    await queue.getByRole("button", { name: "Python · 2", exact: true }).click();
    await webExpect(
      queue.getByRole("button", { name: "Clear skill filter for Python" }),
    ).toBeVisible();
    const row = queue.getByRole("listitem").filter({ hasText: "Current Tokyo observation" });
    const sourceLink = row.getByRole("link", { name: /^Open original source/ });
    await webExpect(sourceLink).toHaveAttribute("href", originalPosting);
    await webExpect(sourceLink).toHaveAttribute("target", "_blank");
    await webExpect(sourceLink).toHaveAttribute("rel", "noopener noreferrer");
    const clearOnly = queue.getByRole("checkbox", {
      name: "Exclude blocking issues and possible duplicates",
    });
    const reviewOrder = queue.getByLabel("Review order", { exact: true });
    const locationInput = queue.getByLabel("Posted location", { exact: true });
    const filterLink = queue.getByRole("link", { name: /^Link to these pending openings/ });
    const expectedQueuePath =
      `/admin/?openingSource=${sourceId}&openingLocation=Tokyo&openingClear=true` +
      "&openingSkill=python&openingOrder=ready#pending-new-openings";
    await locationInput.fill("Bangkok");
    await webExpect(filterLink).toHaveAttribute("href", expectedQueuePath);
    const openedQueue = page.waitForEvent("popup");
    await filterLink.click();
    const queueTab = await openedQueue;
    try {
      await webExpect(queueTab).toHaveURL(stack.origin + expectedQueuePath);
      const linkedQueue = queueTab.getByRole("region", {
        name: "Pending new openings",
        exact: true,
      });
      await webExpect(linkedQueue).toBeFocused();
      await webExpect(linkedQueue.getByLabel("Authorized source", { exact: true })).toHaveValue(
        sourceId,
      );
      await webExpect(linkedQueue.getByLabel("Posted location", { exact: true })).toHaveValue(
        "Tokyo",
      );
      await webExpect(linkedQueue.getByLabel("Review order", { exact: true })).toHaveValue("ready");
      await webExpect(
        linkedQueue.getByRole("checkbox", {
          name: "Exclude blocking issues and possible duplicates",
        }),
      ).toBeChecked();
      await webExpect(
        linkedQueue.getByRole("button", { name: "Clear skill filter for Python" }),
      ).toBeVisible();
      await webExpect(linkedQueue.getByRole("listitem")).toHaveCount(2);
      await webExpect(linkedQueue.getByRole("region", { name: "Import record review" })).toHaveCount(
        0,
      );
      await queueTab.goto(
        `${stack.origin}/admin/?openingSource=${sourceId}&openingSkill=python&openingSkill=sql`,
      );
      await webExpect(linkedQueue.getByRole("alert")).toHaveText(
        "This pending openings link has invalid filters.",
      );
      await webExpect(linkedQueue.getByRole("listitem")).toHaveCount(0);
    } finally {
      await queueTab.close();
    }
    await webExpect(locationInput).toHaveValue("Bangkok");
    await locationInput.fill("Tokyo");
    await clearOnly.uncheck();
    await reviewOrder.selectOption("oldest");
    const queueWrites: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname.includes("/api/v1/"))
        queueWrites.push(request.url());
    });
    const quickQueue = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname.includes("/pending-openings") && url.searchParams.get("order") === "ready";
    });
    await queue.getByRole("button", { name: "Start reviewing unflagged openings" }).click();
    const quickParams = new URL((await quickQueue).url()).searchParams;
    expect(quickParams.get("source")).toBe(sourceId);
    expect(quickParams.get("location")).toBe("Tokyo");
    expect(quickParams.get("skill")).toBe("python");
    expect(quickParams.get("clearOnly")).toBe("true");
    await webExpect(clearOnly).toBeChecked();
    await webExpect(reviewOrder).toHaveValue("ready");
    expect(queueWrites).toEqual([]);
    const editor = queue.getByRole("region", { name: "Import record review", exact: true });
    await webExpect(editor).toBeVisible();
    await webExpect(editor.getByRole("link", { name: /^Open original source/ })).toHaveAttribute(
      "href",
      originalPosting,
    );
    await webExpect(
      editor.getByRole("heading", { name: "Review source record queue-superseded" }),
    ).toBeVisible();
    const defer = editor.getByRole("button", { name: "Review this opening later", exact: true });
    const decisionReason = editor.getByLabel("Import decision reason");
    await decisionReason.fill("Notes on this opening still need evidence.");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toMatch(/discard its unsaved edits/);
      await dialog.dismiss();
    });
    await defer.click();
    await webExpect(decisionReason).toHaveValue("Notes on this opening still need evidence.");
    page.once("dialog", (dialog) => void dialog.accept());
    await defer.click();
    await webExpect(
      editor.getByRole("heading", { name: "Review source record queue-next-tokyo" }),
    ).toBeVisible();
    await webExpect(queue.getByText("Opening left pending. You can return to it from the queue.")).toBeVisible();
    await webExpect(row).toBeVisible();
    expect((await (await stack.request(`admin/imports/reviews/${currentId}`, admin)).json()).data.state)
      .toBe("pending");
    expect(queueWrites).toEqual([]);
    await row.getByRole("button", { name: "Review opening" }).click();
    await webExpect(
      editor.getByRole("heading", { name: "Review source record queue-superseded" }),
    ).toBeVisible();
    await webExpect(decisionReason).toHaveValue("");
    const link = editor.getByRole("link", { name: "Open direct review link", exact: true });
    const expectedPath = `/admin/?review=${currentId}#publication-review`;
    await webExpect(link).toHaveAttribute("href", expectedPath);
    const popupPromise = page.waitForEvent("popup");
    await link.click();
    const linked = await popupPromise;
    await webExpect(linked).toHaveURL(stack.origin + expectedPath);
    const linkedEditor = linked.locator("#publication-review");
    await webExpect(linkedEditor).toBeFocused();
    await webExpect(linkedEditor.getByLabel("Role title", { exact: true })).toHaveValue(
      "Current Tokyo observation",
    );
    await webExpect(linkedEditor.getByLabel("Import decision reason")).toHaveValue("");
    const reviewRoute = `admin/imports/reviews/${currentId}`;
    const review = importReviewSchema.parse(
      (await (await stack.request(reviewRoute, admin)).json()).data,
    );
    const editorialSummary = "Verified editorial summary from the local draft packet.";
    const draft = { ...review.normalized.candidate, summary: editorialSummary };
    const editorWriteRequests: string[] = [];
    linked.on("request", (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname.includes("/api/v1/"))
        editorWriteRequests.push(request.url());
    });
    await linkedEditor.getByText("Load reviewed job metadata", { exact: true }).click();
    const packageInput = linkedEditor.getByLabel("Reviewed job draft package (JSON)");
    const selectDraft = (version: number) =>
      packageInput.setInputFiles({
        name: "verified-jobs.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            reviewedDrafts: [
              {
                reviewId: currentId,
                inspectedPreviewVersion: version,
                officialListing: originalPosting,
                draft,
              },
            ],
          }),
        ),
      });
    await selectDraft(review.previewVersion + 1);
    await webExpect(linkedEditor.getByRole("alert")).toContainText(
      "This file does not contain a valid draft for the current review and source.",
    );
    await selectDraft(review.previewVersion);
    const applyDraft = linkedEditor.getByRole("button", { name: "Use this job draft" });
    await webExpect(applyDraft).toBeVisible();
    const editableSummary = linkedEditor.getByLabel("Editorial summary", { exact: true });
    await webExpect(editableSummary).toHaveValue("Synthetic source text");
    const summaryToggle = linkedEditor
      .locator("summary")
      .filter({ hasText: /^Edits to the source proposal/ });
    const editSummary = summaryToggle.locator("..");
    await webExpect(summaryToggle).toHaveText("Edits to the source proposal (0)");
    await summaryToggle.click();
    await webExpect(
      editSummary.getByText("No editorial edits to this proposal yet."),
    ).toBeVisible();
    await applyDraft.click();
    await webExpect(editableSummary).toHaveValue(editorialSummary);
    await webExpect(summaryToggle).toHaveText("Edits to the source proposal (1)");
    const change = editSummary.getByRole("row").filter({ hasText: "Editorial summary" });
    await webExpect(change.getByRole("cell", { name: "Synthetic source text" })).toBeVisible();
    await webExpect(change.getByRole("cell", { name: editorialSummary })).toBeVisible();
    await editableSummary.fill("Synthetic source text");
    await webExpect(summaryToggle).toHaveText("Edits to the source proposal (0)");
    await webExpect(change).toHaveCount(0);
    await webExpect(linkedEditor.getByLabel("Import decision reason")).toHaveValue("");
    expect(editorWriteRequests).toEqual([]);
    expect((await (await stack.request(reviewRoute, admin)).json()).data.state).toBe("pending");
    await linked.reload();
    await webExpect(linkedEditor.getByLabel("Role title", { exact: true })).toHaveValue(
      "Current Tokyo observation",
    );
    await linked.goto(`${stack.origin}/admin/?review=${currentId}&review=${currentId}`);
    await webExpect(
      linked
        .getByRole("region", { name: "Source import administration", exact: true })
        .getByRole("alert"),
    ).toContainText("This publication review link is invalid.");
    await webExpect(linkedEditor).toHaveCount(0);
    await linked.close();
    const visitor = await browserPage(browser);
    const reviewRequests: string[] = [];
    visitor.on("request", (request) => {
      if (new URL(request.url()).pathname.includes("/admin/imports/reviews/"))
        reviewRequests.push(request.url());
    });
    await visitor.goto(stack.origin + expectedPath);
    await webExpect(
      visitor.getByText("Administration requires a current administrator session.", {
        exact: false,
      }),
    ).toBeVisible();
    await webExpect(visitor.locator("#publication-review")).toHaveCount(0);
    expect(reviewRequests).toEqual([]);
    await visitor.close();
    const locationField = editor.getByRole("textbox", { name: "Location", exact: true });
    const locationHint =
      "Check the posting for Japan and add each confirmed country beside its city so country searches can find the role.";
    await webExpect(locationField).toHaveValue("Tokyo");
    await webExpect(locationField).toHaveAccessibleDescription(locationHint);
    await locationField.fill("Tokyo, Japan");
    await webExpect(editor.getByText(locationHint, { exact: true })).toHaveCount(0);
    await editor
      .getByLabel("Import decision reason")
      .fill("Verified authored local source and confirmed the country");
    await page.route(new RegExp(`/api/v1/admin/imports/reviews/${currentId}/?$`), (request) =>
      request.fulfill({
        status: 503,
        json: { error: { code: "RF_UNAVAILABLE", message: "Fixture refresh was unavailable." } },
      }),
    );
    const publication = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        res.status() !== 308 &&
        new URL(res.url()).pathname.replace(/\/$/, "").endsWith(`/reviews/${currentId}/decide`),
    );
    await editor.getByRole("button", { name: "Publish reviewed metadata", exact: true }).click();
    const published = await publication;
    expect(published.status()).toBe(200);
    const receipt = (await published.json()).data;
    await webExpect(row).toHaveCount(0);
    await webExpect(
      queue.getByText("1 of 1 openings have no blocking issues or duplicate flags."),
    ).toBeVisible();
    expect((await stack.request(`jobs/${receipt.resourceId}`)).status).toBe(200);
    for (const country of ["Japan", "日本"]) {
      const countrySearch = await stack.request(
        `jobs?${new URLSearchParams({ q: "Current Tokyo observation", location: country })}`,
      );
      expect(countrySearch.status).toBe(200);
      expect((await countrySearch.json()).data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: receipt.resourceId, location: "Tokyo, Japan" }),
        ]),
      );
    }
    expect((await list("&location=Tokyo&clearOnly=true")).data).toMatchObject([
      { title: "Second Tokyo observation" },
    ]);
    await webExpect(editor.getByText(/Saved publish\. Publication reference:/)).toBeVisible();
    await webExpect(
      editor.getByText("Decision saved. The review could not be refreshed."),
    ).toBeVisible();
    await webExpect(editor.getByRole("button", { name: "Publish reviewed metadata" })).toHaveCount(
      0,
    );
    await editor.getByRole("button", { name: "Review next opening", exact: true }).click();
    await webExpect(
      editor.getByRole("heading", { name: "Review source record queue-next-tokyo" }),
    ).toBeVisible();
    await webExpect(editor.getByLabel("Import decision reason")).toHaveValue("");
    const nextId = tokyo.data.find((item) => item.title === "Second Tokyo observation")!.id;
    await stack.sql.query(
      "update public.sources set allowed_hosts = array['changed.test.invalid'] where id = $1",
      [sourceId],
    );
    expect((await list("&location=Tokyo&clearOnly=true")).data).toMatchObject([
      { id: nextId, sourceUrl: null },
    ]);
    await page.goto(`${stack.origin}/admin/?review=${nextId}#publication-review`);
    const changed = page.locator("#publication-review");
    await webExpect(changed).toContainText(
      "The original source link is unavailable under the current source settings.",
    );
    await webExpect(changed.getByRole("link", { name: /^Open original source/ })).toHaveCount(0);
  } finally {
    await page.context().close();
    await browser.close();
  }
});

it("refreshes the queue when another reviewer settles the next opening", async () => {
  const source = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-shared-editorial-queue`,
    publisher: "Authored fixture",
    authorizationBasis: "Synthetic metadata for isolated reviews",
    rightsSummary: "Local test records",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: false,
  });
  expect(source.status).toBe(201);
  const sourceId = (await source.json()).data.id as string;
  sources.push(sourceId);
  await configure(sourceId);
  await submit(
    ["first", "second", "third"].map((name) =>
      data(`concurrent-queue-${name}`, { title: `Shared queue ${name}` }),
    ),
    sourceId,
  );
  await worker();
  const response = await stack.request(
    `admin/imports/pending-openings?source=${sourceId}&order=ready&clearOnly=true`,
    admin,
  );
  expect(response.status).toBe(200);
  const { data: items } = pendingOpeningsPage.parse(await response.json());
  expect(items).toHaveLength(3);
  const [first, concurrent, remaining] = items;
  const otherReviewer = await stack.member(true);
  const browser = await chromium.launch();
  const page = await browserPage(browser, admin);
  try {
    await page.goto(`${stack.origin}/admin/`);
    const queue = page.getByRole("region", { name: "Pending new openings", exact: true });
    await queue.getByLabel("Authorized source").selectOption(sourceId);
    await queue.getByRole("button", { name: "Start reviewing unflagged openings" }).click();
    const editor = queue.getByRole("region", { name: "Import record review", exact: true });
    await webExpect(editor.getByRole("heading")).toContainText(first.externalId);
    await editor.getByLabel("Import decision reason").fill("Synthetic fixture rejection.");
    await editor.getByRole("button", { name: "Reject source proposal" }).click();
    await webExpect(editor.getByText(/Saved reject\. Publication reference:/)).toBeVisible();
    const next = editor.getByRole("button", { name: "Review next opening" });
    await webExpect(next).toBeEnabled();

    const concurrentPreview = await review(concurrent.id);
    const otherDecision = await stack.request(
      `admin/imports/reviews/${concurrent.id}/decide`,
      otherReviewer,
      "POST",
      {
        expectedRevision: concurrentPreview.revision,
        decision: "reject",
        draft: null,
        reason: "Settled from another authenticated reviewer session.",
        allowNewDuplicate: false,
      },
      { "Idempotency-Key": id() },
    );
    expect(otherDecision.status).toBe(200);
    await next.click();
    await webExpect(queue.getByText("The next opening changed. The queue was refreshed.")).toBeVisible();
    await webExpect(editor.getByRole("heading")).toContainText(remaining.externalId);
    await webExpect(editor.getByLabel("Import decision reason")).toHaveValue("");
    await webExpect(
      queue.getByRole("listitem").filter({ hasText: concurrent.title || concurrent.externalId }),
    ).toHaveCount(0);
    expect((await review(remaining.id)).state).toBe("pending");
  } finally {
    await page.context().close();
    await browser.close();
  }
});

it("flags an exact posting that another source publishes after the clear preview was sealed", async () => {
  const publicSource = async (suffix: string) => {
    const response = await stack.request("admin/catalog/sources", admin, "POST", {
      name: `${prefix}-${suffix}`,
      publisher: "Authored public fixture",
      authorizationBasis: "Synthetic metadata for isolated review",
      rightsSummary: "Local fixture records",
      allowedHosts: ["jobs.test.invalid"],
      permittedFields: publicationFields,
      isDemo: false,
    });
    expect(response.status).toBe(201);
    const source: string = (await response.json()).data.id;
    sources.push(source);
    await configure(source);
    return source;
  };
  const source = await publicSource("late-overlap"),
    publisher = await publicSource("other-opening-feed");

  const posting = data("queue-late-overlap", { title: "Queued opening", location: "Singapore" });
  const pending = await submit(
    [
      { ...posting, url: posting.url + "?ref=queued" },
      data("queue-remaining-clear", { title: "Unrelated opening", location: "Singapore" }),
    ],
    source,
  );
  await worker();
  const item = await review((await find(pending.id)).items[0].id);
  expect(item.normalized.candidateIds).toEqual([]);
  expect(item.normalized.issues.some((issue: { blocking: boolean }) => issue.blocking)).toBe(false);
  const list = async (query = "") => {
    const result = await stack.request(
      `admin/imports/pending-openings?source=${source}${query}`,
      admin,
    );
    expect(result.status).toBe(200);
    return pendingOpeningsPage.parse(await result.json());
  };
  expect((await list("&clearOnly=true")).data.map(({ id }) => id)).toContain(item.id);
  expect((await list()).facets?.clear).toBe(2);

  // The queue entry predates this publication; its sealed candidate list remains empty.
  const later = await submit(
    [
      {
        ...data("published-late-overlap", {
          title: "Published under a different name",
          location: "Singapore",
        }),
        url: posting.url + "?ref=official",
      },
    ],
    publisher,
  );
  await worker();
  const laterItem = await review((await find(later.id)).items[0].id);
  expect((await decide(laterItem)).status).toBe(200);
  expect((await review(item.id)).normalized.candidateIds).toEqual([]);

  const all = await list("&order=ready");
  expect(all.data).toMatchObject([
    { title: "Unrelated opening", duplicate: false },
    { id: item.id, duplicate: true, blocking: false },
  ]);
  expect(all.facets).toMatchObject({
    total: 2,
    clear: 1,
    sourceCounts: { complete: true, entries: [{ sourceId: source, total: 2, clear: 1 }] },
  });
  const unfiltered = pendingOpeningsPage.parse(
    await (await stack.request("admin/imports/pending-openings", admin)).json(),
  );
  const summary = unfiltered.facets?.sourceCounts;
  expect(summary?.entries.find(({ sourceId }) => sourceId === source)).toEqual({
    sourceId: source,
    total: 2,
    clear: 1,
  });
  expect(summary?.entries.some(({ sourceId }) => sourceId === publisher)).toBe(false);
  if (summary?.complete) {
    expect(summary.entries.reduce((total, entry) => total + entry.total, 0)).toBe(
      unfiltered.facets?.total,
    );
    expect(summary.entries.reduce((total, entry) => total + entry.clear, 0)).toBe(
      unfiltered.facets?.clear,
    );
  }
  expect((await list("&clearOnly=true")).data).toMatchObject([
    { title: "Unrelated opening", duplicate: false },
  ]);
  expect((await decide(item)).status).toBe(409);
});

it("reuses one editorial package across opening reviews without publishing or sharing it with another tab", async () => {
  const registration = await stack.request(
    "admin/catalog/sources",
    admin,
    "POST",
    {
      name: `${prefix}-draft-package-workspace`,
      publisher: "Authored fixture",
      authorizationBasis:
        "Own synthetic metadata for isolated editorial review",
      rightsSummary: "Local test records",
      allowedHosts: ["jobs.test.invalid"],
      permittedFields: publicationFields,
      isDemo: false,
    },
  );
  expect(registration.status).toBe(201);
  const sourceId = (await registration.json()).data.id as string;
  sources.push(sourceId);
  await configure(sourceId);
  await submit(
    ["first", "second", "stale"].map((slot) =>
      data(`workspace-draft-${slot}`, { title: `Draft workspace ${slot}` }),
    ),
    sourceId,
  );
  await worker();
  const response = await stack.request(
    `admin/imports/pending-openings?source=${sourceId}&order=ready`,
    admin,
  );
  expect(response.status).toBe(200);
  const { data: visible } = pendingOpeningsPage.parse(await response.json());
  const [first, second, stale] = visible;
  expect(visible).toHaveLength(3);
  const drafts = await Promise.all(
    visible.map(({ id: reviewId }) => review(reviewId)),
  );
  const localPackage = {
    reviewedDrafts: drafts.map((item, position) => ({
      reviewId: item.id,
      inspectedPreviewVersion: item.previewVersion + (position === 2 ? 1 : 0),
      officialListing: item.sourceUrl,
      draft: {
        ...item.normalized.candidate,
        summary: `Local editorial draft ${position + 1}`,
      },
    })),
  };

  const browser = await chromium.launch();
  try {
    const page = await browserPage(browser, admin);
    const context = page.context();
    const writes: string[] = [];
    context.on("request", (request) => {
      if (
        request.method() !== "GET" &&
        new URL(request.url()).pathname.includes("/api/v1/admin/imports")
      )
        writes.push(request.url());
    });
    const queueUrl = `${stack.origin}/admin/?openingSource=${sourceId}#pending-new-openings`;
    await page.goto(queueUrl);
    const queue = page.getByRole("region", {
      name: "Pending new openings",
      exact: true,
    });
    await queue
      .getByRole("listitem")
      .filter({ hasText: first.title! })
      .getByRole("button", { name: "Review opening" })
      .click();
    const editor = queue.getByRole("region", {
      name: "Import record review",
      exact: true,
    });
    await webExpect(editor.getByRole("heading")).toContainText(
      first.externalId,
    );
    await editor
      .getByText("Load reviewed job metadata", { exact: true })
      .click();
    await editor.getByLabel("Reviewed job draft package (JSON)").setInputFiles({
      name: "approved-drafts.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(localPackage)),
    });
    const apply = editor.getByRole("button", {
      name: "Use this job draft",
      exact: true,
    });
    await webExpect(apply).toBeVisible();
    await editor
      .getByRole("button", { name: "Review this opening later" })
      .click();
    await webExpect(editor.getByRole("heading")).toContainText(
      second.externalId,
    );
    await webExpect(apply).toBeVisible();
    const summary = editor.getByLabel("Editorial summary", { exact: true });
    await webExpect(summary).toHaveValue("Synthetic source text");

    const separate = await context.newPage();
    await separate.goto(
      `${stack.origin}/admin/?review=${second.id}#publication-review`,
    );
    const otherEditor = separate.getByRole("region", {
      name: "Import record review",
      exact: true,
    });
    await webExpect(otherEditor.getByRole("heading")).toContainText(
      second.externalId,
    );
    await webExpect(
      otherEditor.getByRole("button", { name: "Use this job draft" }),
    ).toHaveCount(0);
    await separate.close();

    await apply.click();
    await webExpect(summary).toHaveValue("Local editorial draft 2");
    page.once("dialog", (dialog) => void dialog.accept());
    await editor
      .getByRole("button", { name: "Review this opening later" })
      .click();
    await webExpect(editor.getByRole("heading")).toContainText(
      stale.externalId,
    );
    await webExpect(editor.getByRole("alert")).toContainText(
      "This file does not contain a valid draft for the current review and source.",
    );
    await webExpect(apply).toHaveCount(0);
    await editor
      .getByText("Load reviewed job metadata", { exact: true })
      .click();
    await editor
      .getByRole("button", { name: "Clear loaded draft package" })
      .click();
    await webExpect(editor.getByRole("alert")).toHaveCount(0);
    await queue
      .getByRole("listitem")
      .filter({ hasText: first.title! })
      .getByRole("button", { name: "Review opening" })
      .click();
    await webExpect(editor.getByRole("heading")).toContainText(
      first.externalId,
    );
    await webExpect(apply).toHaveCount(0);
    expect(writes).toEqual([]);
    for (const item of visible)
      expect((await review(item.id)).state).toBe("pending");
  } finally {
    await browser.close();
  }
});

it("suggests reviewed tags on demand and only edits the chosen draft requirement", async () => {
  const batch = await submit([
    data("tag-review", {
      requirements: [
        { text: "Explicit Python requirement", priority: "mandatory", skills: ["Python"] },
        { text: "A preferred report", priority: "preferred", skills: [] },
      ],
    }),
  ]);
  await worker();
  const item = await review((await find(batch.id)).items[0].id);
  const browser = await chromium.launch();
  try {
    const page = await browserPage(browser, admin);
    await page.goto(stack.origin + "/admin/?review=" + item.id + "#publication-review");
    const editor = page.getByRole("region", { name: "Import record review", exact: true });
    const first = editor.getByLabel("Requirements 1 / Requirement text", { exact: true });
    const second = editor.getByLabel("Requirements 2 / Requirement text", { exact: true });
    await webExpect(first).toHaveValue("Explicit Python requirement");
    const sent: string[] = [];
    page.on("request", (r) => {
      if (
        r.url().includes("draft-marker") ||
        (r.method() !== "GET" && r.url().includes("/api/v1/admin/"))
      )
        sent.push(r.url());
    });
    let reads = 0;
    await page.route(/\/api\/v1\/skills\/?$/, async (route) => {
      reads++;
      if (reads === 1)
        return route.fulfill({ status: 503, json: { error: { message: "unavailable" } } });
      await route.continue();
    });
    await first.fill("使用Python和SQL產生報表 draft-marker");
    await second.fill("SQLで集計");
    const toggle = editor.getByText("Review skill tags for job matching", { exact: true });
    await webExpect(toggle).toBeVisible();
    expect(reads).toBe(0);
    await toggle.click();
    await editor.getByRole("button", { name: /Skill dictionary unavailable/ }).click();
    const add = editor.getByRole("button", { name: "Add SQL to requirement 1", exact: true });
    await webExpect(add).toBeVisible();
    await webExpect(editor.getByRole("button", { name: "Add SQL to requirement 2" })).toBeVisible();
    await webExpect(editor.getByRole("button", { name: /Add Python/ })).toHaveCount(0);
    const original = editor.getByLabel("Requirements 1 / Canonical skill IDs 1", { exact: true });
    const added = editor.getByLabel("Requirements 1 / Canonical skill IDs 2", { exact: true });
    await webExpect(original).toHaveValue("python");
    await webExpect(added).toHaveCount(0);
    await add.click();
    await webExpect(added).toHaveValue("sql");
    await webExpect(
      editor.getByLabel("Requirements 2 / Canonical skill IDs 1", { exact: true }),
    ).toHaveCount(0);
    const undo = editor.getByRole("button", { name: "Undo adding SQL" });
    await webExpect(undo).toBeFocused();
    await editor.getByLabel("Role title", { exact: true }).fill("Keep this draft");
    await undo.click();
    await webExpect(added).toHaveCount(0);
    await webExpect(original).toHaveValue("python");
    await webExpect(editor.getByLabel("Role title", { exact: true })).toHaveValue(
      "Keep this draft",
    );
    await add.click();
    await second.fill("A preferred report");
    await webExpect(undo).toHaveCount(0);
    await webExpect(added).toHaveValue("sql");
    await webExpect(editor.getByRole("button", { name: /Add SQL/ })).toHaveCount(0);
    expect(sent).toEqual([]);
    expect(reads).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const stored = await review(item.id);
    expect(stored.revision).toBe(item.revision);
    expect(stored.normalized.candidate.requirements).toEqual(
      item.normalized.candidate.requirements,
    );
    expect(stored.state).toBe("pending");
  } finally {
    await browser.close();
  }
});
