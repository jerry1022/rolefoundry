import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { offlineReportFixture } from "../support/offline-report";
import { publicationFields, type JobDraft } from "../../src/modules/jobs/model";
import { externalTrackerDraftHref } from "../../src/modules/applications/external-entry";
import { parseCsv } from "../../src/modules/ingestion/csv";
import { sessionSchema } from "../../src/modules/interview/model";
import { questions } from "../../src/modules/interview/questions";
import {
  applicationSchema,
  applicationPageSchema,
  eventPageSchema,
  trackedShortlistSchema,
  type Application,
} from "../../src/modules/applications/model";
const id = () => crypto.randomUUID(),
  prefix = `rf-tracker-${id()}`;
let stack: LocalFixtures,
  owner: LocalMember,
  other: LocalMember,
  admin: LocalMember,
  sourceId: string,
  jobId: string,
  alternateId: string;
const jobs: string[] = [];
const studySources: string[] = [];
function checked(error: { message: string } | null) {
  if (error) throw Error(error.message);
}
async function createJob(
  suffix: string,
  source = sourceId,
  requirements: JobDraft["requirements"] = [
    { text: "Authored Python requirement", priority: "mandatory", skills: ["python"] },
  ],
) {
  const response = await stack.request("admin/catalog/jobs", admin, "POST", {
    job: {
      canonicalKey: `${prefix}-${suffix}`,
      company: prefix,
      title: `Authored role ${suffix}`,
      track: "Engineering & data",
      specialization: "ai-llm-applications",
      location: null,
      workplace: null,
      level: null,
      salary: null,
      summary: "Synthetic opening for tracker tests",
      responsibilities: [],
      requirements,
      conditions: { workAuthorization: null, education: null, experienceYears: null },
      expiresAt: null,
    },
    source: {
      sourceId: source,
      externalId: suffix,
      url: `https://jobs.test.invalid/${prefix}/${suffix}`,
    },
  });
  expect(response.status).toBe(201);
  let job = (await response.json()).data;
  jobs.push(job.id);
  for (const status of ["review", "published"]) {
    const result = await stack.request(`admin/catalog/jobs/${job.id}/status`, admin, "POST", {
      expectedRevision: job.revision,
      status,
    });
    expect(result.status).toBe(200);
    job = (await result.json()).data;
  }
  return job.id as string;
}
async function find(applicationId: string, user = owner) {
  const result = await stack.request(`applications/${applicationId}`, user);
  expect(result.status).toBe(200);
  return applicationSchema.parse((await result.json()).data);
}
async function track(job = jobId, user = owner, key = id()) {
  const result = await stack.request(
    "applications",
    user,
    "POST",
    { jobId: job },
    { "Idempotency-Key": key },
  );
  expect(result.status).toBe(201);
  return applicationSchema.parse((await result.json()).data);
}
function fields(app: Application, changes: Record<string, unknown> = {}) {
  return {
    expectedRevision: app.revision,
    stage: app.stage,
    note: app.note,
    resumeVersionId: app.resume?.id ?? null,
    confirmationReference: app.confirmationReference,
    ...changes,
  };
}
async function edit(app: Application, changes: Record<string, unknown> = {}, user = owner) {
  const result = await stack.request(`applications/${app.id}`, user, "PATCH", fields(app, changes));
  expect(result.status).toBe(200);
  return applicationSchema.parse((await result.json()).data);
}
async function fresh(job = jobId, user = owner) {
  const old = await track(job, user);
  if (old.stage !== "Closed") await edit(old, { stage: "Closed" }, user);
  const closed = await find(old.id, user);
  const response = await stack.request(
    `applications/${closed.id}/new-cycle`,
    user,
    "POST",
    { expectedRevision: closed.revision },
    { "Idempotency-Key": id() },
  );
  expect(response.status).toBe(201);
  return applicationSchema.parse((await response.json()).data);
}
async function worker() {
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
      reject(Error("Owned tracker fixture worker exceeded deadline."));
    }, 25000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(Error("Owned tracker worker failed."));
    });
  });
}
async function resume(user = owner) {
  const response = await stack.request(
    "resumes/paste",
    user,
    "POST",
    { text: `${prefix}\nAuthored resume source` },
    { "Idempotency-Key": id() },
  );
  expect(response.status).toBe(202);
  const documentId = (await response.json()).data.documentId;
  await worker();
  const document = (await (await stack.request(`resumes/${documentId}`, user)).json()).data;
  const fact = id();
  const confirm = await stack.request(`resumes/${documentId}/confirm`, user, "POST", {
    expectedRevision: document.revision,
    content: {
      facts: [
        {
          id: fact,
          text: "Building an authored project.",
          kind: "project",
          state: "in-progress",
          skillIds: [],
          sourceBlockId: null,
        },
      ],
      sections: [{ id: id(), heading: "Projects", factIds: [fact] }],
    },
  });
  expect(confirm.status).toBe(200);
  return (await confirm.json()).data;
}
async function browserContext(browser: Browser, user?: LocalMember) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: "Asia/Taipei",
  });
  if (user)
    await context.addCookies(
      user.cookie.split("; ").map((cookie) => {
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
  return context;
}
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
  admin = await stack.member(true);
  const result = await stack.request("admin/catalog/sources", admin, "POST", {
    name: prefix,
    publisher: "Authored fixtures",
    authorizationBasis: "Synthetic test metadata",
    rightsSummary: "Fictional opening",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: true,
  });
  expect(result.status).toBe(201);
  sourceId = (await result.json()).data.id;
  jobId = await createJob("primary");
  alternateId = await createJob("alternate");
});
afterAll(async () => {
  if (!stack) return;
  const users = stack.users.map((user) => user.id);
  await stack.sql.query("delete from public.bookmarks where user_id=any($1::uuid[])", [users]);
  const objects = await stack.sql.query(
    "select object_key from public.resume_storage_objects where user_id=any($1::uuid[])",
    [users],
  );
  if (objects.rows.length)
    checked(
      (
        await stack.privileged.storage
          .from("rolefoundry-resumes")
          .remove(objects.rows.map((row) => row.object_key))
      ).error,
    );
  await stack.sql.query("delete from public.resume_storage_objects where user_id=any($1::uuid[])", [
    users,
  ]);
  await stack.sql.query("delete from public.applications where user_id=any($1::uuid[])", [users]);
  await stack.sql.query("delete from public.application_audit where actor_id=any($1::uuid[])", [
    users,
  ]);
  await stack.sql.query(
    "select pgmq.archive('rolefoundry_tasks',queue_message_id) from public.tasks where user_id=any($1::uuid[]) and queue_message_id is not null",
    [users],
  );
  await stack.sql.query("delete from public.resume_documents where user_id=any($1::uuid[])", [
    users,
  ]);
  await stack.sql.query(
    "delete from public.job_skill_links where requirement_id in(select id from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[])))",
    [jobs],
  );
  await stack.sql.query(
    "delete from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[]))",
    [jobs],
  );
  await stack.sql.query("delete from public.job_sources where job_id=any($1::uuid[])", [jobs]);
  await stack.sql.query("delete from public.job_versions where job_id=any($1::uuid[])", [jobs]);
  await stack.sql.query("delete from public.jobs where id=any($1::uuid[])", [jobs]);
  await stack.sql.query("delete from public.sources where id=any($1::uuid[])", [
    [sourceId, ...studySources],
  ]);
  await stack.sql.query("delete from public.companies where name=$1", [prefix]);
  await stack.close();
});
it("concurrently tracks once as Saved, with an immutable snapshot and no submission side effects", async () => {
  const key = id();
  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      stack.request("applications", owner, "POST", { jobId }, { "Idempotency-Key": key }),
    ),
  );
  expect(responses.map((response) => response.status)).toEqual(Array(8).fill(201));
  const records = await Promise.all(
    responses.map(async (response) => applicationSchema.parse((await response.json()).data)),
  );
  expect(new Set(records.map((record) => record.id)).size).toBe(1);
  expect(records[0].stage).toBe("Saved");
  expect(records[0].cycle).toBe(1);
  expect(records[0].sources[0].isDemo).toBe(true);
  expect((await track()).id).toBe(records[0].id);
  expect(
    (
      await stack.sql.query(
        "select count(*)::int n from public.application_events where application_id=$1",
        [records[0].id],
      )
    ).rows[0].n,
  ).toBe(1);
  expect(
    (
      await stack.request(
        "applications",
        owner,
        "POST",
        { jobId: alternateId },
        { "Idempotency-Key": key },
      )
    ).status,
  ).toBe(409);
});
it("rejects anonymous, cross-owner, raw-table and producer/helper bypasses", async () => {
  const app = await track();
  await expect(
    stack.sql.query(
      "update public.application_events set stage='Applied' where application_id=$1",
      [app.id],
    ),
  ).rejects.toMatchObject({ message: "RF_IMMUTABLE" });
  await expect(
    stack.sql.query("update public.applications set job_snapshot='{}'::jsonb where id=$1", [
      app.id,
    ]),
  ).rejects.toMatchObject({ message: "RF_IMMUTABLE" });
  expect((await stack.request("applications")).status).toBe(401);
  for (const suffix of ["", "/events"]) {
    expect((await stack.request(`applications/${app.id}${suffix}`, other)).status).toBe(404);
  }
  expect(
    (
      await stack.request(
        `applications/${app.id}`,
        other,
        "PATCH",
        fields(app, { note: "foreign" }),
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await stack.request(`applications/${app.id}`, other, "DELETE", {
        expectedRevision: app.revision,
      })
    ).status,
  ).toBe(404);
  for (const table of [
    "applications",
    "application_events",
    "follow_up_tasks",
    "application_requests",
    "application_audit",
  ]) {
    expect((await other.client.from(table).select("*")).error).not.toBeNull();
  }
  expect((await owner.client.rpc("application_json", { p_id: app.id })).error).not.toBeNull();
  expect(
    (await owner.client.rpc("application_create", { p_user: other.id, p_job: jobId })).error,
  ).not.toBeNull();
  expect(
    (await owner.client.rpc("resume_tracking_reference", { p_version: id(), p_owner: other.id }))
      .error,
  ).not.toBeNull();
});
it("records all five manual stages, references and private notes across reload without silently reopening Closed", async () => {
  let app = await track();
  for (const stage of ["Applied", "Interview", "Offer", "Closed"]) {
    app = await edit(app, {
      stage,
      note: `Authored note at ${stage}`,
      confirmationReference: `My ${stage} reference`,
    });
  }
  const reloaded = await find(app.id);
  expect(reloaded.note).toBe("Authored note at Closed");
  expect(reloaded.stage).toBe("Closed");
  const events = eventPageSchema.parse(
    await (await stack.request(`applications/${app.id}/events`, owner)).json(),
  );
  expect(events.data.filter((event) => event.kind === "stage").map((event) => event.stage)).toEqual(
    ["Closed", "Offer", "Interview", "Applied"],
  );
  expect(events.data.every((event) => event.actorId === owner.id)).toBe(true);
  expect(
    (await stack.request(`applications/${app.id}`, owner, "PATCH", fields(app, { stage: "Saved" })))
      .status,
  ).toBe(409);
  expect((await track()).id).toBe(app.id);
});
it("requires an explicit new cycle, rejects concurrent duplicates and reuses the same cycle request", async () => {
  const prior = await track(),
    key = id();
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      stack.request(
        `applications/${prior.id}/new-cycle`,
        owner,
        "POST",
        { expectedRevision: prior.revision },
        { "Idempotency-Key": key },
      ),
    ),
  );
  expect(responses.every((response) => response.status === 201)).toBe(true);
  const records = await Promise.all(
    responses.map(async (response) => (await response.json()).data),
  );
  expect(new Set(records.map((record) => record.id)).size).toBe(1);
  const next = applicationSchema.parse(records[0]);
  expect(next.cycle).toBe(prior.cycle + 1);
  expect(next.stage).toBe("Saved");
  expect(next.note).toBe("");
  expect(
    (
      await stack.request(
        `applications/${prior.id}/new-cycle`,
        owner,
        "POST",
        { expectedRevision: prior.revision },
        { "Idempotency-Key": id() },
      )
    ).status,
  ).toBe(409);
  expect(
    (
      await stack.request(
        `applications/${next.id}/new-cycle`,
        owner,
        "POST",
        { expectedRevision: next.revision },
        { "Idempotency-Key": id() },
      )
    ).status,
  ).toBe(409);
});
it("uses optimistic revisions for concurrent edits, rejects forged fields and preserves uncertain drafts", async () => {
  const app = await track();
  const responses = await Promise.all(
    ["First authored edit", "Second authored edit"].map((note) =>
      stack.request(`applications/${app.id}`, owner, "PATCH", fields(app, { note })),
    ),
  );
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  const saved = await find(app.id);
  expect(["First authored edit", "Second authored edit"]).toContain(saved.note);
  for (const changes of [
    { userId: other.id },
    { note: null },
    { stage: "Hired automatically" },
    { confirmationReference: 42 },
    { resumeVersionId: "not-a-uuid" },
  ]) {
    expect(
      (await stack.request(`applications/${app.id}`, owner, "PATCH", fields(saved, changes)))
        .status,
    ).toBe(400);
  }
  const bypass = await owner.client.rpc("application_edit", {
    p_id: app.id,
    p_data: fields(saved, { note: null }),
  });
  expect(bypass.error?.message).toBe("RF_INVALID_INPUT");
  expect(
    (
      await stack.request(`applications/${app.id}`, owner, "PATCH", fields(saved), {
        Origin: "https://foreign.invalid",
      })
    ).status,
  ).toBe(403);
});
it("stores follow-ups in UTC, retries once, edits/completes/removes without promoting application state", async () => {
  let app = await track(),
    key = id();
  const input = {
    expectedRevision: app.revision,
    title: "Prepare authored walkthrough",
    dueAt: "2026-12-01T09:30:00+08:00",
  };
  for (let index = 0; index < 2; index++) {
    const response = await stack.request(
      `applications/${app.id}/follow-ups`,
      owner,
      "POST",
      input,
      { "Idempotency-Key": key },
    );
    expect(response.status).toBe(201);
    app = applicationSchema.parse((await response.json()).data);
  }
  expect(app.followUps).toHaveLength(1);
  expect(new Date(app.followUps[0].dueAt).toISOString()).toBe("2026-12-01T01:30:00.000Z");
  expect(app.stage).toBe("Saved");
  const followUp = app.followUps[0];
  const editResponse = await stack.request(
    `applications/${app.id}/follow-ups/${followUp.id}`,
    owner,
    "PATCH",
    {
      expectedRevision: app.revision,
      title: "Reviewed next step",
      dueAt: followUp.dueAt,
      completed: true,
    },
  );
  expect(editResponse.status).toBe(200);
  app = applicationSchema.parse((await editResponse.json()).data);
  expect(app.followUps[0].completed).toBe(true);
  expect(
    (
      await stack.request(`applications/${app.id}/follow-ups/${followUp.id}`, other, "DELETE", {
        expectedRevision: app.revision,
      })
    ).status,
  ).toBe(404);
  const removed = await stack.request(
    `applications/${app.id}/follow-ups/${followUp.id}`,
    owner,
    "DELETE",
    { expectedRevision: app.revision },
  );
  expect(removed.status).toBe(200);
  app = applicationSchema.parse((await removed.json()).data);
  expect(app.followUps).toHaveLength(0);
  expect(
    (
      await stack.request(`applications/${app.id}/follow-ups`, owner, "POST", input, {
        "Idempotency-Key": key,
      })
    ).status,
  ).toBe(409);
  for (const dueAt of ["2026-12-01T09:30:00", "not-a-date", "2200-01-01T00:00:00Z"]) {
    expect(
      (
        await stack.request(
          `applications/${app.id}/follow-ups`,
          owner,
          "POST",
          { ...input, expectedRevision: app.revision, dueAt },
          { "Idempotency-Key": id() },
        )
      ).status,
    ).toBe(400);
  }
});
it("retains historical snapshots and notes after source closure and refuses a new cycle until availability returns", async () => {
  let app = await track(alternateId);
  app = await edit(app, { note: "Keep my historical note", stage: "Closed" });
  const link = (
    await stack.sql.query("select id from public.job_sources where job_id=$1", [alternateId])
  ).rows[0].id;
  expect(
    (
      await stack.request(`admin/catalog/observations/${link}/record`, admin, "POST", {
        event: "confirmed_closed",
      })
    ).status,
  ).toBe(200);
  const archived = await find(app.id);
  expect(archived.available).toBe(false);
  expect(archived.sources[0].available).toBe(false);
  expect(archived.note).toBe(app.note);
  expect(archived.title).toBe(app.title);
  expect(
    (
      await stack.request(
        `applications/${app.id}/new-cycle`,
        owner,
        "POST",
        { expectedRevision: app.revision },
        { "Idempotency-Key": id() },
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await stack.request(`admin/catalog/observations/${link}/record`, admin, "POST", {
        event: "confirmed_active",
      })
    ).status,
  ).toBe(200);
  for (const status of ["review", "published"]) {
    const revision = (
      await stack.sql.query("select revision from public.jobs where id=$1", [alternateId])
    ).rows[0].revision;
    expect(
      (
        await stack.request(`admin/catalog/jobs/${alternateId}/status`, admin, "POST", {
          expectedRevision: Number(revision),
          status,
        })
      ).status,
    ).toBe(200);
  }
  expect((await find(app.id)).available).toBe(true);
});
it("selects an exact owner resume version and atomically unlinks it on source deletion without copying statements", async () => {
  const document = await resume(),
    foreign = await resume(other);
  let app = await track();
  const originalVersion = document.currentVersion.id;
  app = await edit(app, { resumeVersionId: originalVersion });
  expect(app.resume?.id).toBe(originalVersion);
  expect(
    (
      await stack.request(
        `applications/${app.id}`,
        owner,
        "PATCH",
        fields(app, { resumeVersionId: foreign.currentVersion.id }),
      )
    ).status,
  ).toBe(404);
  const choices = await stack.request("applications/resume-choices", owner);
  expect(choices.status).toBe(200);
  const refs = (await choices.json()).data;
  expect(refs.some((item: { id: string }) => item.id === originalVersion)).toBe(true);
  expect(refs.some((item: { id: string }) => item.id === foreign.currentVersion.id)).toBe(false);
  expect(JSON.stringify(refs)).not.toContain("Building an authored project.");
  const deleted = await stack.request(`resumes/${document.id}`, owner, "DELETE", {
    expectedRevision: document.revision,
  });
  expect(deleted.status).toBe(200);
  const after = await find(app.id);
  expect(after.resume).toBeNull();
  expect(after.revision).toBe(app.revision + 1);
  expect(after.note).toBe(app.note);
  const events = eventPageSchema.parse(
    await (await stack.request(`applications/${app.id}/events`, owner)).json(),
  );
  expect(events.data[0].kind).toBe("resume-removed");
  expect(JSON.stringify(events)).not.toContain(originalVersion);
  expect(JSON.stringify(after)).not.toContain("Building an authored project.");
  expect(
    (
      await stack.request(
        `applications/${app.id}`,
        owner,
        "PATCH",
        fields(app, { note: "Stale after source removal" }),
      )
    ).status,
  ).toBe(409);
});
it("does not change stages or create tracking records when bookmarking or exporting a resume", async () => {
  const app = await track(),
    document = await resume();
  expect((await stack.request(`bookmarks/${jobId}`, owner, "PUT", {})).status).toBe(200);
  const exported = await stack.request(
    `resumes/${document.id}/exports`,
    owner,
    "POST",
    { versionId: document.currentVersion.id },
    { "Idempotency-Key": id() },
  );
  expect(exported.status).toBe(202);
  const task = (await exported.json()).data;
  await worker();
  expect((await (await stack.request(`tasks/${task.taskId}`, owner)).json()).data.status).toBe(
    "succeeded",
  );
  expect((await find(app.id)).stage).toBe("Saved");
  expect((await find(app.id)).revision).toBe(app.revision);
});
it("paginates event history and application cycles without leaking another owner's records", async () => {
  let app = await fresh(alternateId);
  for (let index = 0; index < 21; index++)
    app = await edit(app, { note: `Authored event ${index}` });
  const first = eventPageSchema.parse(
    await (await stack.request(`applications/${app.id}/events`, owner)).json(),
  );
  expect(first.data).toHaveLength(20);
  expect(first.nextCursor).not.toBeNull();
  const second = eventPageSchema.parse(
    await (
      await stack.request(
        `applications/${app.id}/events?cursor=${encodeURIComponent(first.nextCursor!)}`,
        owner,
      )
    ).json(),
  );
  expect(second.data).toHaveLength(2);
  expect(new Set([...first.data, ...second.data].map((item) => item.id)).size).toBe(22);
  for (let index = 0; index < 21; index++) app = await fresh(alternateId);
  const page = applicationPageSchema.parse(
    await (await stack.request("applications", owner)).json(),
  );
  expect(page.data).toHaveLength(20);
  expect(page.nextCursor).not.toBeNull();
  const later = applicationPageSchema.parse(
    await (await stack.request(`applications?cursor=${page.nextCursor}`, owner)).json(),
  );
  expect(later.data.length).toBeGreaterThan(0);
  expect(new Set([...page.data, ...later.data].map((item) => item.id)).size).toBe(
    page.data.length + later.data.length,
  );
  const foreign = applicationPageSchema.parse(
    await (await stack.request(`applications?cursor=${page.nextCursor}`, other)).json(),
  );
  expect(foreign.data).toHaveLength(0);
  expect((await stack.request("applications?cursor=malformed", owner)).status).toBe(400);

  const filters = new URLSearchParams({ q: `${prefix} ＡＬＴＥＲＮＡＴＥ`, stage: "Closed" });
  const filtered = applicationPageSchema.parse(
    await (await stack.request(`applications?${filters}`, owner)).json(),
  );
  expect(filtered.data).toHaveLength(20);
  expect(filtered.data.every((item) => item.jobId === alternateId && item.stage === "Closed")).toBe(
    true,
  );
  expect(filtered.nextCursor).not.toBeNull();
  const laterFilters = new URLSearchParams(filters);
  laterFilters.set("cursor", filtered.nextCursor!);
  const filteredLater = applicationPageSchema.parse(
    await (await stack.request(`applications?${laterFilters}`, owner)).json(),
  );
  expect(filteredLater.data.length).toBeGreaterThan(0);
  expect(
    filteredLater.data.every((item) => item.jobId === alternateId && item.stage === "Closed"),
  ).toBe(true);
  const filteredForeign = applicationPageSchema.parse(
    await (await stack.request(`applications?${laterFilters}`, other)).json(),
  );
  expect(filteredForeign.data).toHaveLength(0);
  laterFilters.set("stage", "Saved");
  expect((await stack.request(`applications?${laterFilters}`, owner)).status).toBe(400);
  expect((await stack.request("applications?q=one&q=two", owner)).status).toBe(400);
  expect((await stack.request("applications?stage=unknown", owner)).status).toBe(400);
  expect((await stack.request("applications?q=alternate")).status).toBe(401);

  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && request.url().includes("/api/v1/")) writes.push(request.url());
    });
    await page.goto(`${stack.origin}/applications/`);
    const region = page.getByRole("region", { name: "Tracked roles", exact: true });
    await region.getByLabel("Company or role").fill(`${prefix} ＡＬＴＥＲＮＡＴＥ`);
    await region.getByLabel("Tracked role stage").selectOption("Closed");
    await region.getByRole("button", { name: "Search tracked roles" }).click();
    await webExpect(region.getByText(/20 loaded records/)).toBeVisible();
    const pending = page.waitForEvent("download");
    await region.getByRole("button", { name: "Download tracked roles (CSV)" }).click();
    const file = await pending;
    expect(file.suggestedFilename()).toBe("rolefoundry-application-tracker.csv");
    const csv = await readFile((await file.path())!, "utf8");
    const [headings, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ""));
    expect(headings).toContain("Next follow-up time (UTC)");
    expect(rows.map(([role, , stage, cycle]) => ({ role, stage, cycle }))).toEqual(
      [...filtered.data, ...filteredLater.data].map((application) => ({
        role: application.title,
        stage: "Closed",
        cycle: String(application.cycle),
      })),
    );
    expect(csv).not.toContain("Authored event");
    expect(csv).not.toContain(owner.id);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("finds tracked roles by company, title and stage without replacing the active draft", async () => {
  const selected = await track(await createJob("search-active"));
  const match = await edit(await track(await createJob("search-match")), { stage: "Applied" });
  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const page = await context.newPage();
    await page.goto(`${stack.origin}/applications/?application=${selected.id}`);
    const notes = page.getByLabel("Application note", { exact: true });
    await notes.fill("Keep this private draft while searching");
    const region = page.getByRole("region", { name: "Tracked roles", exact: true });
    await region.getByLabel("Company or role").fill(`${prefix} SEARCH-MATCH`);
    await region.getByLabel("Tracked role stage").selectOption("Applied");
    await region.getByRole("button", { name: "Search tracked roles" }).click();
    await webExpect(region.getByRole("button", { name: new RegExp(match.title) })).toBeVisible();
    await webExpect(region.getByRole("button", { name: new RegExp(selected.title) })).toHaveCount(
      0,
    );
    await webExpect(notes).toHaveValue("Keep this private draft while searching");
    expect(new URL(page.url()).searchParams.get("q")).toBeNull();
    await region.getByLabel("Tracked role stage").selectOption("Offer");
    await region.getByRole("button", { name: "Search tracked roles" }).click();
    await webExpect(region.getByText("No tracked roles match these filters.")).toBeVisible();
    await region.getByRole("button", { name: "Clear tracked role filters" }).click();
    await webExpect(region.getByRole("button", { name: new RegExp(selected.title) })).toBeVisible();
    await webExpect(notes).toHaveValue("Keep this private draft while searching");
  } finally {
    await browser.close();
  }
});

it("tracks a shortlist idempotently and reports unavailable roles without losing successful records", async () => {
  const first = await createJob("shortlist-first");
  const second = await createJob("shortlist-second");
  const missing = id();
  const path = "applications/shortlist";
  const input = { jobIds: [first, missing, second] };
  const key = { "Idempotency-Key": id() };
  expect((await stack.request(path, undefined, "POST", input, key)).status).toBe(401);
  expect((await stack.request(path, owner, "POST", { jobIds: [first, first] }, key)).status).toBe(
    400,
  );
  const tracked = async (requestKey: Record<string, string>) => {
    const response = await stack.request(path, owner, "POST", input, requestKey);
    expect(response.status).toBe(200);
    return trackedShortlistSchema.parse((await response.json()).data);
  };
  const results = await tracked(key);
  expect(results.map(({ jobId, state }) => ({ jobId, state }))).toEqual([
    { jobId: first, state: "tracked" },
    { jobId: missing, state: "unavailable" },
    { jobId: second, state: "tracked" },
  ]);
  expect(await tracked(key)).toEqual(results);
  const firstResult = results[0];
  if (firstResult.state !== "tracked") throw Error("First fixture should be tracked.");
  const applicationId = firstResult.applicationId;
  await edit(await find(applicationId), { stage: "Closed" });
  const before = await tracked({ "Idempotency-Key": id() });
  expect(before[0]).toEqual({ ...firstResult, stage: "Closed" });
  expect((await stack.request(`applications/${firstResult.applicationId}`, other)).status).toBe(
    404,
  );
  await webCheckShortlist();

  async function webCheckShortlist() {
    const browser = await chromium.launch();
    try {
      const guest = await browserContext(browser);
      const page = await guest.newPage();
      // Compare only genuine listings, as in the normal public catalog.
      await stack.sql.query("update public.sources set is_demo=false where id=$1", [sourceId]);
      await page.goto(`${stack.origin}/compare/?jobs=${first},${second}`);
      await page.getByRole("button", { name: "Track shortlisted roles" }).click();
      const signIn = page.getByRole("link", { name: "Sign in to track the shortlist" });
      await webExpect(signIn).toHaveAttribute(
        "href",
        `/account/?returnComparison=${first},${second}`,
      );
      await signIn.click();
      await webExpect(
        page.getByText("Sign in to track the roles in your shortlist.", { exact: true }),
      ).toBeVisible();
      await guest.close();
      const signedIn = await browserContext(browser, owner);
      const tracker = await signedIn.newPage();
      await tracker.goto(`${stack.origin}/compare/?jobs=${first},${second}`);
      await tracker.getByRole("button", { name: "Track shortlisted roles" }).click();
      const outcome = tracker.getByRole("list", { name: "Shortlist tracking results" });
      const link = outcome.getByRole("link", { name: /shortlist-first/ });
      await webExpect(link).toHaveAttribute("href", `/applications/?application=${applicationId}`);
      await webExpect(
        outcome.getByRole("listitem").filter({ hasText: "shortlist-first" }),
      ).toContainText("· Closed");
      await link.click();
      await webExpect(tracker).toHaveURL(
        `${stack.origin}/applications/?application=${applicationId}`,
      );
    } finally {
      await stack.sql.query("update public.sources set is_demo=true where id=$1", [sourceId]);
      await browser.close();
    }
  }
});
it("deletes owned events and follow-ups, prevents request-key resurrection and rejects inactive sessions", async () => {
  const key = id();
  let app = await track(jobId, other, key);
  const response = await stack.request(
    `applications/${app.id}/follow-ups`,
    other,
    "POST",
    { expectedRevision: app.revision, title: "Private follow-up", dueAt: "2026-12-01T00:00:00Z" },
    { "Idempotency-Key": id() },
  );
  expect(response.status).toBe(201);
  app = applicationSchema.parse((await response.json()).data);
  expect(
    (
      await stack.request(`applications/${app.id}`, other, "DELETE", {
        expectedRevision: app.revision - 1,
      })
    ).status,
  ).toBe(409);
  expect(
    (
      await stack.request(`applications/${app.id}`, other, "DELETE", {
        expectedRevision: app.revision,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await stack.sql.query(
        "select (select count(*) from public.follow_up_tasks where application_id=$1)+(select count(*) from public.application_events where application_id=$1) n",
        [app.id],
      )
    ).rows[0].n,
  ).toBe("0");
  expect(
    (await stack.request("applications", other, "POST", { jobId }, { "Idempotency-Key": key }))
      .status,
  ).toBe(409);
  const inactive = await stack.member();
  await track(jobId, inactive);
  checked(
    (await stack.privileged.rpc("identity_deactivate_profile", { p_user: inactive.id })).error,
  );
  expect((await stack.request("applications", inactive)).status).toBe(403);
});
it("runs the actual mobile track, report, follow-up, resume selection, reload, conflict and deletion flow", async () => {
  const browser = await chromium.launch(),
    context = await browserContext(browser, owner),
    page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const writes: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname.startsWith("/api/v1/applications")
      )
        writes.push(request.url());
    });
    await page.goto(`${stack.origin}/applications/?job=${jobId}`);
    await webExpect(page.getByLabel("Role to track", { exact: true })).toHaveValue(jobId);
    await webExpect(
      page.getByRole("button", { name: "Track selected role", exact: true }),
    ).toBeEnabled();
    expect(writes).toEqual([]);
    await page.getByRole("button", { name: "Track selected role", exact: true }).click();
    await webExpect(page.getByLabel("Application note")).toBeVisible();
    const choices = (await (await stack.request("applications/resume-choices", owner)).json()).data;
    await page.getByLabel("Confirmed resume version", { exact: true }).selectOption(choices[0].id);
    await page.getByLabel("Application stage").selectOption("Applied");
    await page.getByLabel("Application note").fill("Mobile authored note");
    await page.getByRole("button", { name: "Save application record", exact: true }).click();
    await webExpect(page.getByLabel("Selected application record")).toContainText(
      "Applied (user-reported)",
    );
    const essentials = page.getByRole("region", { name: "Application essentials", exact: true });
    await webExpect(
      essentials.getByRole("link", { name: "Full role details and sources", exact: true }),
    ).toHaveAttribute("href", `/roles/${jobId}/`);
    await webExpect(
      essentials.getByRole("link", { name: "View selected fixed resume version ↗", exact: true }),
    ).toHaveAttribute("href", `/resume/?version=${choices[0].id}`);
    await essentials.getByRole("link", { name: "Add a next action", exact: true }).click();
    await webExpect(page.getByLabel("Next step", { exact: true })).toBeFocused();
    await page.getByLabel("Next step", { exact: true }).fill("Prepare mobile walkthrough");
    await page.getByLabel("Due date and time", { exact: true }).fill("2026-12-02T09:00");
    await page.getByRole("button", { name: "Add follow-up", exact: true }).click();
    await webExpect(page.getByLabel("Follow-up tasks")).toContainText("Prepare mobile walkthrough");
    await webExpect(essentials.locator("time")).toHaveAttribute("datetime", /T01:00:00/);
    const note = page.getByLabel("Application note", { exact: true });
    await note.fill("Keep this note while opening a follow-up");
    await essentials.getByRole("link", { name: "Prepare mobile walkthrough" }).click();
    await webExpect(
      page
        .getByLabel("Follow-up tasks")
        .getByRole("listitem")
        .filter({ hasText: "Prepare mobile walkthrough" }),
    ).toBeFocused();
    await webExpect(note).toHaveValue("Keep this note while opening a follow-up");
    await note.fill("Mobile authored note");
    const downloaded = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download calendar reminder", exact: true }).click();
    const file = await downloaded;
    expect(file.suggestedFilename()).toMatch(/^rolefoundry-reminder-[0-9a-f-]+\.ics$/);
    const calendar = (await readFile((await file.path())!, "utf8")).replace(/\r\n /g, "");
    expect(calendar).toContain("SUMMARY:Prepare mobile walkthrough\r\n");
    expect(calendar).toContain("DTSTART:20261202T010000Z\r\n");
    expect(calendar).not.toContain("Mobile authored note");
    expect(calendar).not.toContain("ATTENDEE");
    const linked = new URL(page.url());
    const task = file.suggestedFilename().match(/^rolefoundry-reminder-([0-9a-f-]+)\.ics$/)?.[1];
    expect(task).toBeTruthy();
    linked.searchParams.set("followup", task!);
    await page.goto(linked.href);
    const taskRow = page
      .getByRole("region", { name: "Follow-up tasks", exact: true })
      .getByRole("listitem")
      .filter({ hasText: "Prepare mobile walkthrough" });
    await webExpect(taskRow).toBeFocused();
    await webExpect(page.getByLabel("Application note")).toHaveValue("Mobile authored note");
    await page.reload();
    await page
      .getByRole("button", { name: /Authored role primary/ })
      .first()
      .click();
    await webExpect(page.getByLabel("Application note")).toHaveValue("Mobile authored note");
    await webExpect(page.getByLabel("Confirmed resume version", { exact: true })).toHaveValue(
      choices[0].id,
    );
    await page.getByLabel("Application note").fill("Keep this unsaved draft");
    const app = await track();
    await edit(app, { note: "Concurrent saved note" });
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(
      page.getByText("This record changed. Your unsaved draft is retained.", { exact: false }),
    ).toBeVisible();
    await webExpect(page.getByLabel("Application note")).toHaveValue("Keep this unsaved draft");
    await page.getByRole("button", { name: "Load latest saved fields", exact: true }).click();
    await webExpect(page.getByLabel("Application note")).toHaveValue("Concurrent saved note");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: ".local/tracking-private-mobile.png", fullPage: true });
    await page
      .getByLabel("Edit tracked role", { exact: true })
      .screenshot({ path: ".local/tracking-editor-mobile.png" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: ".local/tracking-private-desktop.png", fullPage: true });
    await page.getByRole("button", { name: "Delete this record", exact: true }).click();
    await page.getByRole("button", { name: "Confirm record deletion", exact: true }).click();
    await webExpect(page.getByLabel("Selected application record")).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("opens a saved role for tracking and safely recovers when one catalog request fails", async () => {
  expect((await stack.request(`bookmarks/${alternateId}`, owner, "PUT", {})).status).toBe(200);
  const browser = await chromium.launch();
  const context = await browserContext(browser, owner);
  try {
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() !== "GET" &&
        new URL(request.url()).pathname.startsWith("/api/v1/applications")
      )
        writes.push(request.url());
    });
    await page.goto(`${stack.origin}/jobs/`);
    await page.getByRole("button", { name: "My saved roles", exact: true }).click();
    const fromSaved = page
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "Authored role alternate", exact: true }) })
      .getByRole("link", { name: "Prepare a tracking record", exact: true });
    await webExpect(fromSaved).toHaveAttribute("href", `/applications/?job=${alternateId}`);
    await fromSaved.click();
    const roles = page.getByLabel("Role to track", { exact: true });
    const trackButton = page.getByRole("button", { name: "Track selected role", exact: true });
    await webExpect(roles).toHaveValue(alternateId);
    await webExpect(trackButton).toBeEnabled();

    const missing = id();
    await page.goto(`${stack.origin}/applications/?job=${missing}`);
    await webExpect(
      page.getByText(
        "This linked role is unavailable. Choose another role or add an external application.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(roles).toBeEnabled();
    await webExpect(roles).toHaveValue("");
    await webExpect(trackButton).toBeDisabled();
    await roles.selectOption({ index: 1 });
    await webExpect(trackButton).toBeEnabled();

    await page.route(
      (url) => url.pathname.replace(/\/$/, "") === "/api/v1/jobs",
      (route) =>
        route.fulfill({
          status: 503,
          json: { error: { code: "RF_UNAVAILABLE", message: "Authored outage" } },
        }),
    );
    await page.goto(`${stack.origin}/applications/?job=${alternateId}`);
    await webExpect(roles).toHaveValue(alternateId);
    await webExpect(trackButton).toBeEnabled();
    expect(writes).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("resumes tracking the same public role after sign-in without creating a record", async () => {
  const browser = await chromium.launch();
  const visitor = await browser.newContext(),
    signed = await browserContext(browser, owner);
  try {
    const page = await visitor.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && path.startsWith("/api/v1/applications")) writes.push(path);
    });
    await page.goto(`${stack.origin}/applications/?job=${jobId}`);
    const signIn = page.getByRole("link", { name: "Account and sign in", exact: true });
    await webExpect(signIn).toHaveAttribute("href", `/account/?returnTrackingRole=${jobId}`);
    await signIn.click();
    const resume = page.getByRole("link", { name: "Continue tracking this role", exact: true });
    await webExpect(
      page.getByText("After signing in, you can continue tracking the opening you selected.", {
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(resume).toHaveCount(0);
    await visitor.addCookies(await signed.cookies());
    await page.reload();
    await webExpect(resume).toHaveAttribute("href", `/applications/?job=${jobId}`);
    await resume.click();
    await webExpect(page.getByLabel("Role to track", { exact: true })).toHaveValue(jobId);
    await webExpect(
      page.getByRole("button", { name: "Track selected role", exact: true }),
    ).toBeEnabled();
    expect(writes).toEqual([]);
  } finally {
    await visitor.close();
    await signed.close();
    await browser.close();
  }
});
it("keeps edited recruiter messages local across refresh/language changes and clears them on record or owner changes", async () => {
  const firstJob = await createJob("message-first-" + id()),
    secondJob = await createJob("message-second-" + id());
  const app = await edit(await track(firstJob), {
      note: "PRIVATE NOTE EXCLUDED FROM MESSAGE",
      confirmationReference: "PRIVATE REFERENCE",
    }),
    otherApp = await track(secondJob);
  const browser = await chromium.launch(),
    context = await browserContext(browser, owner),
    page = await context.newPage(),
    writes: string[] = [];
  try {
    page.setDefaultTimeout(5000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw Error("Blocked fixture clipboard");
          },
        },
      }),
    );
    page.on("request", (r) => {
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(`${stack.origin}/applications/?application=${app.id}`);
    await page.locator(".application-message-draft > summary").click();
    await page.getByRole("button", { name: "Create message draft", exact: true }).click();
    const body = page.locator(".application-message-draft textarea");
    expect(await body.inputValue()).toContain("whether applications are still open");
    expect(await body.inputValue()).not.toContain("PRIVATE");
    await webExpect(
      page.getByText("Replace the name placeholder in the message before using it.", {
        exact: true,
      }),
    ).toBeVisible();
    const edited = "An owner-edited question.\nAmy";
    await body.fill(edited);
    await webExpect(
      page.getByText("Replace the name placeholder in the message before using it.", {
        exact: true,
      }),
    ).toHaveCount(0);
    for (const language of ["中文 繁體中文", "日本語 日本語"]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await webExpect(body).toHaveValue(edited);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.getByRole("button", { name: "Copy message", exact: true }).click();
    await webExpect(
      page.getByText("Could not copy. Select the message text and copy it manually.", {
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(body).toBeFocused();
    expect(
      await body.evaluate((node: HTMLTextAreaElement) => [node.selectionStart, node.selectionEnd]),
    ).toEqual([0, edited.length]);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download message draft", exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("recruiter-message.txt");
    const text = await readFile((await file.path())!, "utf8");
    expect(text).toContain(edited);
    expect(text).not.toContain("PRIVATE");
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(body).toHaveValue(edited);
    const selectOther = page.getByRole("button", { name: new RegExp(otherApp.title) });
    const keep = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([keep, selectOther.click()]);
    await webExpect(body).toHaveValue(edited);
    const discard = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([discard, selectOther.click()]);
    await webExpect(
      page
        .getByLabel("Selected application record")
        .getByRole("heading", { name: otherApp.title, exact: true }),
    ).toBeVisible();
    await page.locator(".application-message-draft > summary").click();
    await webExpect(page.locator(".application-message-draft textarea")).toHaveCount(0);
    await page.getByRole("button", { name: "Create message draft", exact: true }).click();
    await webExpect(page.locator(".application-message-draft textarea")).not.toHaveValue(edited);
    await context.clearCookies();
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(page.getByLabel("Selected application record")).toHaveCount(0);
    expect(writes).toEqual([]);
    const after = await find(app.id);
    expect(after.revision).toBe(app.revision);
    expect(after.note).toBe(app.note);
    expect(after.followUps).toEqual(app.followUps);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("retains message edits when a reported stage changes and replaces them only on explicit generation", async () => {
  const app = await track(await createJob("message-stage-" + id()));
  const browser = await chromium.launch(),
    context = await browserContext(browser, owner),
    page = await context.newPage(),
    writes: string[] = [];
  try {
    page.setDefaultTimeout(5000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    page.on("request", (r) => {
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(`${stack.origin}/applications/?application=${app.id}`);
    await page.locator(".application-message-draft > summary").click();
    await page.getByRole("button", { name: "Create message draft", exact: true }).click();
    await page.getByLabel("Recruiter message", { exact: true }).fill("Keep this edited inquiry");
    let updated = await edit(app, { stage: "Applied" });
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(
      page.getByText(
        "The reported application stage changed. Review this message before using it; your edits were retained.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(page.getByLabel("Recruiter message", { exact: true })).toHaveValue(
      "Keep this edited inquiry",
    );
    const leave = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toContain("Your application changes have not been saved");
      await dialog.dismiss();
    });
    await Promise.all([
      leave,
      page.getByRole("link", { name: "Prepare for this role", exact: true }).click(),
    ]);
    await webExpect(page.getByLabel("Recruiter message", { exact: true })).toHaveValue(
      "Keep this edited inquiry",
    );
    const replace = page.getByRole("button", { name: "Replace message draft", exact: true });
    const keep = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toContain("Discard your edits to this recruiter message?");
      await dialog.dismiss();
    });
    await Promise.all([keep, replace.click()]);
    await webExpect(page.getByLabel("Recruiter message", { exact: true })).toHaveValue(
      "Keep this edited inquiry",
    );
    const discard = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([discard, replace.click()]);
    expect(await page.getByLabel("Recruiter message", { exact: true }).inputValue()).toContain(
      "my application",
    );
    const previous = await page.getByLabel("Recruiter message", { exact: true }).inputValue();
    await page.getByLabel("Message language", { exact: true }).selectOption("ja");
    await webExpect(page.getByLabel("Recruiter message", { exact: true })).toHaveValue(previous);
    await page.getByRole("button", { name: "Replace message draft", exact: true }).click();
    expect(await page.getByLabel("Recruiter message", { exact: true }).inputValue()).toContain(
      "採用ご担当者様",
    );
    updated = await edit(updated, { stage: "Closed" });
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(
      page.getByRole("button", { name: "Replace message draft", exact: true }),
    ).toHaveCount(0);
    await webExpect(page.getByLabel("Recruiter message", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Clear message draft", exact: true }).click();
    await webExpect(page.getByLabel("Recruiter message", { exact: true })).toHaveCount(0);
    expect(writes).toEqual([]);
    expect((await find(app.id)).revision).toBe(updated.revision);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("lets the applicant thank an interviewer and opt in to the current work sample link", async () => {
  const initialUrl = "https://portfolio.example/validation";
  const nextUrl = "https://portfolio.example/updated-validation";
  const app = await edit(await track(await createJob("message-thanks-" + id())), {
    stage: "Interview",
    workSampleUrl: initialUrl,
    note: "Keep the preparation notes private",
  });
  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(path);
    });
    await page.goto(`${stack.origin}/applications/?application=${app.id}`);
    await page.locator(".application-message-draft > summary").click();
    const sample = page.getByRole("checkbox", { name: "Include the saved work sample link" });
    const purpose = page.getByLabel("Message purpose");
    const body = page.getByLabel("Recruiter message", { exact: true });
    const replace = page.getByRole("button", { name: "Replace message draft", exact: true });
    await webExpect(sample).not.toBeChecked();
    await page.getByRole("button", { name: "Create message draft", exact: true }).click();
    await webExpect(body).toHaveValue(/could you share the next steps/);
    await webExpect(body).not.toHaveValue(/portfolio\.example/);
    await purpose.selectOption({ label: "Thank them after the interview" });
    await sample.check();
    await replace.click();
    await webExpect(body).toHaveValue(/Thank you for speaking with me/);
    await webExpect(body).toHaveValue(/https:\/\/portfolio\.example\/validation/);
    await webExpect(body).not.toHaveValue(/Keep the preparation notes private/);

    await edit(app, { workSampleUrl: nextUrl });
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(sample).not.toBeChecked();
    await webExpect(
      page.getByText("The saved work sample link changed. Review the link in your draft before sending."),
    ).toBeVisible();
    await sample.check();
    await replace.click();
    await webExpect(body).toHaveValue(/https:\/\/portfolio\.example\/updated-validation/);
    await sample.uncheck();
    await purpose.selectOption({ label: "Confirm the interview time" });
    await webExpect(replace).toBeDisabled();
    await page.getByLabel("Interview time and time zone", { exact: true }).fill(
      "18 Dec 2026, 14:30 JST",
    );
    await replace.click();
    await webExpect(body).toHaveValue(/confirming that I can attend at 18 Dec 2026, 14:30 JST/);
    await webExpect(body).not.toHaveValue(/portfolio\.example|Keep the preparation notes private/);
    await purpose.selectOption({ label: "Ask to reschedule the interview" });
    await webExpect(replace).toBeDisabled();
    await page
      .getByLabel("Available times and time zone", { exact: true })
      .fill("21 Dec, 09:00 or 22 Dec, 11:00 GMT+8");
    await replace.click();
    await webExpect(body).toHaveValue(/21 Dec, 09:00 or 22 Dec, 11:00 GMT\+8/);
    await webExpect(body).not.toHaveValue(/14:30 JST/);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("drafts a private interview preparation reminder before saving an explicit follow-up", async () => {
  const app = await edit(await track(await createJob("interview-reminder-" + id())), {
    stage: "Interview",
    note: "Private notes stay inside the application",
  });
  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const page = await context.newPage();
    page.setDefaultTimeout(6_000);
    page.setDefaultNavigationTimeout(10_000);
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && path.startsWith("/api/v1/") && !request.redirectedFrom()) {
        writes.push(path.replace(/\/$/, ""));
      }
    });
    await page.goto(`${stack.origin}/applications/?application=${app.id}`);
    const section = page.getByRole("region", { name: "Follow-up tasks", exact: true });
    await section.getByText("Plan a reminder before an interview", { exact: true }).click();
    const start = section.getByLabel("Interview start in your device timezone", { exact: true });
    const lead = section.getByLabel("Time before the interview", { exact: true });
    const calculate = section.getByRole("button", { name: "Use this reminder time", exact: true });
    const due = section.getByLabel("Due date and time", { exact: true });
    const title = section.getByLabel("Next step", { exact: true });
    await start.fill("2001-04-02T15:30");
    await calculate.click();
    await webExpect(section.getByRole("alert")).toBeVisible();
    await webExpect(due).toHaveValue("");
    await start.fill("2099-04-02T15:30");
    await calculate.click();
    await webExpect(title).toHaveValue("Prepare for the interview");
    await webExpect(due).toHaveValue("2099-04-02T13:30");
    await webExpect(due).toBeFocused();
    await title.fill("Review deployment examples");
    await lead.selectOption("1440");
    await calculate.click();
    await webExpect(title).toHaveValue("Review deployment examples");
    await webExpect(due).toHaveValue("2099-04-01T15:30");
    expect(writes).toEqual([]);
    await section.getByRole("button", { name: "Add follow-up", exact: true }).click();
    const row = section.getByRole("listitem").filter({ hasText: "Review deployment examples" });
    await webExpect(row.locator("time")).toHaveAttribute("datetime", /2099-04-01T07:30:00/);
    expect(writes).toEqual([`/api/v1/applications/${app.id}/follow-ups`]);
    const download = page.waitForEvent("download");
    await row.getByRole("button", { name: "Download calendar reminder", exact: true }).click();
    const calendar = await readFile((await (await download).path())!, "utf8");
    expect(calendar).toContain("DTSTART:20990401T073000Z");
    expect(calendar).not.toContain("Private notes");
    expect((await find(app.id)).followUps).toHaveLength(1);
  } finally {
    await browser.close();
  }
});

it("preserves owned notes and snapshots after the catalog record is physically removed", async () => {
  const job = await createJob("removed-catalog");
  let app = await track(job);
  app = await edit(app, { note: "Keep this independent history" });
  await stack.sql.query(
    "delete from public.job_skill_links where requirement_id in(select id from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=$1))",
    [job],
  );
  await stack.sql.query(
    "delete from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=$1)",
    [job],
  );
  await stack.sql.query("delete from public.job_sources where job_id=$1", [job]);
  await stack.sql.query("delete from public.job_versions where job_id=$1", [job]);
  await stack.sql.query("delete from public.jobs where id=$1", [job]);
  const history = await find(app.id);
  expect(history.available).toBe(false);
  expect(history.title).toBe(app.title);
  expect(history.note).toBe(app.note);
  expect(history.sources[0].available).toBe(false);
  expect((await edit(history, { note: "Historical note remains editable" })).note).toBe(
    "Historical note remains editable",
  );
});
it("cascades tracking and follow-ups when an owner with a selected resume is deleted", async () => {
  const member = await stack.member(),
    document = await resume(member);
  let app = await track(jobId, member);
  app = await edit(app, { resumeVersionId: document.currentVersion.id }, member);
  const follow = await stack.request(
    `applications/${app.id}/follow-ups`,
    member,
    "POST",
    {
      expectedRevision: app.revision,
      title: "Authored deletion follow-up",
      dueAt: "2026-12-01T00:00:00Z",
    },
    { "Idempotency-Key": id() },
  );
  expect(follow.status).toBe(201);
  checked((await stack.privileged.auth.admin.deleteUser(member.id)).error);
  expect(
    (
      await stack.sql.query(
        "select (select count(*) from public.applications where user_id=$1)+(select count(*) from public.application_events where application_id=$2)+(select count(*) from public.follow_up_tasks where application_id=$2) n",
        [member.id, app.id],
      )
    ).rows[0].n,
  ).toBe("0");
  stack.users.splice(
    stack.users.findIndex((user) => user.id === member.id),
    1,
  );
  await stack.sql.query(
    "delete from public.invitations where email_hash=public.identity_email_hash($1)",
    [member.email],
  );
  await stack.sql.query(
    "delete from public.identity_otp_requests where email_hash=public.identity_email_hash($1)",
    [member.email],
  );
});
it("opens an actual source popup without changing Saved and hides private controls from anonymous visitors", async () => {
  const app = await fresh(),
    browser = await chromium.launch(),
    context = await browserContext(browser, owner),
    page = await context.newPage();
  try {
    await context.route("https://jobs.test.invalid/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<h1>Authored source fixture</h1>",
      }),
    );
    await page.goto(`${stack.origin}/applications/?application=${app.id}`);
    await webExpect(page.getByLabel("Application stage")).toHaveValue("Saved");
    const popup = page.waitForEvent("popup");
    await page.getByRole("link", { name: "Visit original source ↗", exact: true }).click();
    const original = await popup;
    await webExpect(original.locator("h1")).toHaveText("Authored source fixture");
    await original.close();
    expect((await find(app.id)).stage).toBe("Saved");
    expect((await find(app.id)).revision).toBe(app.revision);
    const another = await track(jobId, other);
    await edit(another, { note: "Different owner private note" }, other);
    await context.addCookies(
      other.cookie.split("; ").map((cookie) => {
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
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(page.getByLabel("Selected application record")).toHaveCount(0);
    await page
      .getByRole("button", { name: /Authored role primary/ })
      .first()
      .click();
    await webExpect(page.getByLabel("Application note")).toHaveValue(
      "Different owner private note",
    );
    const anonymous = await browserContext(browser);
    try {
      const visitor = await anonymous.newPage();
      await visitor.goto(`${stack.origin}/applications/`);
      await webExpect(
        visitor.getByRole("heading", { name: "Sign in for your private tracker" }),
      ).toBeVisible();
      await webExpect(
        visitor.getByRole("button", { name: "Track selected role", exact: true }),
      ).toHaveCount(0);
      await webExpect(visitor.getByLabel("Application note")).toHaveCount(0);
    } finally {
      await anonymous.close();
    }
  } finally {
    await context.close();
    await browser.close();
  }
});

it("protects an external role draft on navigation and retains it when changing the selected record", async () => {
  const first = await track(await createJob("external-draft-first"));
  const second = await track(await createJob("external-draft-second"));
  const browser = await chromium.launch(),
    context = await browserContext(browser, owner),
    page = await context.newPage();
  try {
    await page.goto(`${stack.origin}/applications/?application=${first.id}`);
    await page.getByText("Track a role from elsewhere", { exact: true }).click();
    const title = page.getByRole("textbox", { name: "External role title", exact: true });
    await title.fill("My private external role");
    const leave = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toContain("Your application changes have not been saved");
      await dialog.dismiss();
    });
    await Promise.all([
      leave,
      page.getByRole("link", { name: "Prepare for this role", exact: true }).click(),
    ]);
    await webExpect(title).toHaveValue("My private external role");
    await page.getByRole("button", { name: /Authored role external-draft-second/ }).click();
    await webExpect(page).toHaveURL(`${stack.origin}/applications/?application=${second.id}`);
    await webExpect(title).toHaveValue("My private external role");
    await page
      .getByRole("textbox", { name: "External company", exact: true })
      .fill("Local fixture");
    await page.getByRole("button", { name: "Save private external role", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "My private external role", exact: true }),
    ).toBeVisible();
    await webExpect(title).toHaveValue("");
    await page.getByRole("button", { name: /Authored role external-draft-first/ }).click();
    await webExpect(page).toHaveURL(`${stack.origin}/applications/?application=${first.id}`);
    await page.getByRole("link", { name: "Prepare for this role", exact: true }).click();
    await webExpect(page).toHaveURL(
      `${stack.origin}/prepare/?job=${first.jobId}&fromApplication=${first.id}`,
    );
  } finally {
    await context.close();
    await browser.close();
  }
});

it("offers private external-role details for explicit preparation only to the record owner", async () => {
  const response = await stack.request(
    "applications/external",
    owner,
    "POST",
    {
      title: "Private external preparation title",
      company: "Private external preparation company",
      externalUrl: "https://jobs.test.invalid/unshared",
    },
    { "Idempotency-Key": id() },
  );
  expect(response.status).toBe(201);
  const initial = applicationSchema.parse((await response.json()).data);
  const document = await resume();
  const versionId = document.currentVersion.id;
  const record = await edit(initial, {
    note: "Private tracker note excluded from preparation",
    resumeVersionId: versionId,
    workSampleUrl: "https://work.example.test/external-preparation",
  });
  const browser = await chromium.launch();
  const context = await browserContext(browser, owner);
  const stranger = await browserContext(browser, other);
  try {
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/v1/") && request.method() !== "GET")
        writes.push(url.pathname);
    });
    await page.goto(`${stack.origin}/applications/?application=${record.id}`);
    const prepare = page.getByRole("link", { name: "Prepare for this role", exact: true });
    await webExpect(prepare).toHaveAttribute("href", `/prepare/?application=${record.id}`);
    await prepare.click();
    const url = `${stack.origin}/prepare/?application=${record.id}`;
    await webExpect(page).toHaveURL(url);
    const useRole = page.getByRole("button", { name: "Use this role", exact: true });
    await webExpect(useRole).toBeVisible();
    const roleTitle = page.getByLabel("Role title", { exact: true });
    const company = page.getByLabel("Company", { exact: true });
    const description = page.getByLabel("Job description", { exact: true });
    await webExpect(roleTitle).toHaveValue("");
    await description.fill("A prior unsaved job description");
    await webExpect(description).toHaveValue("A prior unsaved job description");
    await useRole.click();
    await webExpect(roleTitle).toHaveValue(record.title);
    await webExpect(company).toHaveValue(record.company);
    await webExpect(description).toHaveValue("");
    const versions = page.getByLabel("Confirmed resume version", { exact: true });
    await webExpect(versions).toHaveValue("");
    await webExpect(
      versions.locator('optgroup[label="Resume selected in tracker"]').locator("option"),
    ).toHaveAttribute("value", versionId);
    await webExpect(versions.locator(`option[value="${versionId}"]`)).toHaveCount(1);
    const sample = page.getByRole("link", { name: /^Open saved work sample/ });
    await webExpect(sample).toHaveAttribute("href", record.workSampleUrl!);
    await webExpect(sample).toHaveAttribute("rel", "noopener noreferrer");
    const loadedVersion = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.replace(/\/$/, "") ===
          `/api/v1/resume-versions/${versionId}` && response.ok(),
    );
    await versions.selectOption(versionId);
    await loadedVersion;
    await webExpect(versions).toHaveValue(versionId);
    await webExpect(roleTitle).toHaveValue(record.title);
    const back = page.getByRole("link", { name: "Back to tracked application", exact: true });
    await webExpect(back).toHaveAttribute("href", `/applications/?application=${record.id}`);
    await webExpect(page.getByText(record.note, { exact: true })).toHaveCount(0);
    await webExpect(page.locator('a[href="https://jobs.test.invalid/unshared"]')).toHaveCount(0);
    expect(writes).toEqual([]);
    expect((await find(record.id)).revision).toBe(record.revision);

    const unauthorized = await stranger.newPage();
    await unauthorized.goto(url);
    await webExpect(
      unauthorized.getByText("This tracked role is unavailable. You can enter a role manually."),
    ).toBeVisible();
    await webExpect(unauthorized.getByText(record.title, { exact: true })).toHaveCount(0);
    await webExpect(
      unauthorized.getByRole("button", { name: "Use this role", exact: true }),
    ).toHaveCount(0);
    await webExpect(
      unauthorized.getByRole("link", { name: "Back to tracked application", exact: true }),
    ).toHaveCount(0);
    await webExpect(
      unauthorized.locator('optgroup[label="Resume selected in tracker"]'),
    ).toHaveCount(0);
    await webExpect(
      unauthorized.getByRole("link", { name: /^Open saved work sample/ }),
    ).toHaveCount(0);
    const mismatch = await context.newPage();
    const lookup = mismatch.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.replace(/\/$/, "") ===
          `/api/v1/applications/${record.id}` &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await mismatch.goto(`${stack.origin}/prepare/?job=${jobId}&fromApplication=${record.id}`);
    await lookup;
    await webExpect(
      mismatch.getByRole("button", { name: "Use this role", exact: true }),
    ).toBeVisible();
    await webExpect(
      mismatch.getByRole("main").getByRole("link", { name: "Applications", exact: true }),
    ).toBeVisible();
    await webExpect(
      mismatch.getByRole("link", { name: "Back to tracked application", exact: true }),
    ).toHaveCount(0);
    await webExpect(mismatch.getByRole("link", { name: /^Open saved work sample/ })).toHaveCount(0);
    await mismatch.close();
    const updated = await edit(record, { workSampleUrl: "https://work.example.test/updated" });
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await webExpect(sample).toHaveAttribute("href", updated.workSampleUrl!);
    await webExpect(useRole).toHaveCount(0);
    await webExpect(description).toHaveValue("");
    await description.fill("Prepare a technical demo and explain how you validated the result.");
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download preparation", exact: true }).click();
    const exported = await readFile(await (await downloading).path(), "utf8");
    expect(exported).not.toContain(updated.workSampleUrl);
    await context.clearCookies();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await webExpect(roleTitle).toHaveValue("");
    await webExpect(company).toHaveValue("");
    await webExpect(versions).toHaveValue("");
    await webExpect(versions.locator('optgroup[label="Resume selected in tracker"]')).toHaveCount(
      0,
    );
    await webExpect(sample).toHaveCount(0);
  } finally {
    await stranger.close();
    await context.close();
    await browser.close();
  }
});

it("opens a local warm-up for an external application without carrying its private notes", async () => {
  const created = await stack.request(
    "applications/external",
    owner,
    "POST",
    {
      title: "Authored external warm-up role",
      company: "Authored private employer",
      externalUrl: "https://jobs.test.invalid/unshared-warmup",
    },
    { "Idempotency-Key": id() },
  );
  expect(created.status).toBe(201);
  const record = await edit(applicationSchema.parse((await created.json()).data), {
    note: "Tracker note excluded from this warm-up.",
  });
  const browser = await chromium.launch();
  const context = await browserContext(browser, owner);
  const stranger = await browserContext(browser, other);
  const offerName = "Practice for a tracked role";
  const unavailable =
    "This tracked role is unavailable. You can still practice with the questions below.";
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7_000);
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && /\/api\/v1\/(applications|interviews)/.test(path))
        writes.push(path);
    });
    await page.goto(`${stack.origin}/applications/?application=${record.id}`);
    const practice = page.getByRole("link", { name: "Practice for this role", exact: true });
    await webExpect(practice).toHaveAttribute("href", `/warmup/?application=${record.id}`);
    await practice.click();
    const offer = page.getByRole("region", { name: offerName, exact: true });
    await webExpect(offer).toContainText(`${record.title} · ${record.company}`);
    await webExpect(page.getByText(record.note, { exact: true })).toHaveCount(0);
    await webExpect(
      page.locator('a[href="https://jobs.test.invalid/unshared-warmup"]'),
    ).toHaveCount(0);
    const answer = page.getByLabel("Outcome and supporting evidence", { exact: true });
    const requirementLabel = "Requirement to practice (optional)";
    const requirement = offer.getByLabel(requirementLabel, { exact: true });
    await webExpect(requirement).toHaveValue("");
    await answer.fill("My own browser-local worked example");
    const topic = "Explain how you validate a production rollout.";
    await requirement.fill(topic);
    await webExpect(page.getByRole("heading", { name: /^What have you done that demonstrates/ }))
      .toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const notes = await readFile((await (await download).path())!, "utf8");
    expect(notes).toContain(`Your practice requirement\n${topic}`);
    expect(notes).not.toContain(record.note);
    await requirement.fill("");
    await webExpect(answer).toHaveValue("My own browser-local worked example");
    await requirement.fill(topic);
    await webExpect(
      offer.getByRole("link", { name: /^Add a work sample to this application/ }),
    ).toHaveAttribute("href", `/applications/?application=${record.id}#application-work-sample`);
    const back = offer.getByRole("link", { name: "Back to tracked application", exact: true });
    await webExpect(back).toHaveAttribute("href", `/applications/?application=${record.id}`);
    const stay = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stay, back.click()]);
    await webExpect(answer).toHaveValue("My own browser-local worked example");
    expect(writes).toEqual([]);

    const foreign = await stranger.newPage();
    await foreign.goto(page.url());
    await webExpect(foreign.getByText(unavailable, { exact: true })).toBeVisible();
    await webExpect(foreign.getByText(record.title, { exact: false })).toHaveCount(0);
    await webExpect(foreign.getByLabel(requirementLabel, { exact: true })).toHaveCount(0);
    await webExpect(foreign.getByRole("link", { name: "Back to tracked application" })).toHaveCount(
      0,
    );
    await context.clearCookies();
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await webExpect(page.getByText(unavailable, { exact: true })).toBeVisible();
    await webExpect(offer).toHaveCount(0);
    await webExpect(answer).toHaveValue("My own browser-local worked example");
    const anonymousDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const anonymousNotes = await readFile((await (await anonymousDownload).path())!, "utf8");
    expect(anonymousNotes).not.toContain(topic);
  } finally {
    await stranger.close();
    await context.close();
    await browser.close();
  }
});

it("offers external interview context explicitly and only to the tracker owner", async () => {
  const response = await stack.request(
    "applications/external",
    owner,
    "POST",
    {
      title: "External Site Reliability Engineer",
      company: "Private Interview Fixture",
      externalUrl: "https://jobs.test.invalid/private-interview",
    },
    { "Idempotency-Key": id() },
  );
  expect(response.status).toBe(201);
  const initial = applicationSchema.parse((await response.json()).data);
  const record = await edit(initial, {
    note: "Tracker note stays in the tracker",
    workSampleUrl: "https://work.example.test/private-interview-sample",
  });
  const browser = await chromium.launch();
  const context = await browserContext(browser, owner);
  const stranger = await browserContext(browser, other);
  const url = `${stack.origin}/interviews/?application=${record.id}`;
  const manual = "This tracked role is unavailable. You can enter interview context yourself.";
  try {
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/v1/") && request.method() !== "GET") writes.push(path);
    });
    await page.goto(`${stack.origin}/applications/?application=${record.id}`);
    const mock = page.getByRole("link", { name: "Mock interview for this role", exact: true });
    await webExpect(mock).toHaveAttribute("href", `/interviews/?application=${record.id}`);
    await mock.click();
    await webExpect(page).toHaveURL(url);
    const choose = page.getByRole("button", { name: "Use tracked role in interview setup" });
    const field = page.getByRole("textbox", { name: "Target role or job description (optional)" });
    const role = `${record.title} · ${record.company}`;
    await webExpect(choose).toBeEnabled();
    const sample = page.getByRole("link", { name: /^Open saved work sample/ });
    await webExpect(sample).toHaveAttribute("href", record.workSampleUrl!);
    await webExpect(sample).toHaveAttribute("rel", "noopener noreferrer");
    await webExpect(field).toHaveValue("");
    await field.fill("Existing draft context");
    const keep = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([keep, choose.click()]);
    await webExpect(field).toHaveValue("Existing draft context");
    const replace = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([replace, choose.click()]);
    await webExpect(field).toHaveValue(role);
    await webExpect(page.getByText(record.note, { exact: true })).toHaveCount(0);
    const back = page.getByRole("link", { name: "Back to tracked application" });
    await webExpect(back).toHaveAttribute("href", `/applications/?application=${record.id}`);
    const stay = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stay, back.click()]);
    await webExpect(page).toHaveURL(url);
    expect(writes).toEqual([]);
    const started = page.waitForResponse(
      (item) =>
        new URL(item.url()).pathname.replace(/\/$/, "") === "/api/v1/interviews" &&
        item.request().method() === "POST" &&
        item.ok(),
    );
    await page.getByRole("button", { name: "Start practice", exact: true }).click();
    const created = await started;
    expect(created.request().postData()).not.toContain(record.workSampleUrl);
    const interview = sessionSchema.parse((await created.json()).data);
    expect(interview.role_context).toEqual(role);
    expect(interview.application_id).toBe(record.id);
    expect((await find(record.id)).revision).toBe(record.revision);

    const unauthorized = await stranger.newPage();
    await unauthorized.goto(url);
    await webExpect(unauthorized.getByText(manual, { exact: true })).toBeVisible();
    await webExpect(unauthorized.getByText(role, { exact: true })).toHaveCount(0);
    await webExpect(
      unauthorized.getByRole("link", { name: /^Open saved work sample/ }),
    ).toHaveCount(0);
    await webExpect(
      unauthorized.getByRole("link", { name: "Back to tracked application" }),
    ).toHaveCount(0);

    const ambiguous = await context.newPage();
    await ambiguous.goto(`${url}&job=${jobId}`);
    await webExpect(ambiguous.getByText(manual, { exact: true })).toBeVisible();
    await webExpect(ambiguous.getByText(role, { exact: true })).toHaveCount(0);

    await edit(record, { stage: "Closed" });
    await ambiguous.goto(url);
    await webExpect(ambiguous.getByText(manual, { exact: true })).toBeVisible();
    await webExpect(ambiguous.getByText(role, { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
    await stranger.close();
    await browser.close();
  }
});

it("opens the private external tracker from empty searches and preserves that destination across sign-in", async () => {
  const browser = await chromium.launch();
  const visitor = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const signed = await browserContext(browser, owner);
  try {
    const page = await visitor.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        request.method() !== "GET" &&
        !request.redirectedFrom() &&
        path.startsWith("/api/v1/applications")
      )
        writes.push(path);
    });
    const noMatch = `authored-no-matching-jobs-${id()}`;
    const searchUrl = `${stack.origin}/jobs/?${new URLSearchParams({ q: noMatch, location: "東京" })}`;
    await page.goto(searchUrl);
    await webExpect(
      page.getByRole("heading", { name: "No published roles match these filters" }),
    ).toBeVisible();
    const addExternal = page.getByRole("link", {
      name: "Track a role from elsewhere",
      exact: true,
    });
    const trackerHref = `/applications/?${new URLSearchParams({ add: "external", from: "job-search", q: noMatch, location: "東京" })}`;
    const signInHref = `/account/?${new URLSearchParams({ returnExternalRole: "1", from: "job-search", q: noMatch, location: "東京" })}`;
    await webExpect(addExternal).toHaveAttribute("href", trackerHref);
    await addExternal.click();
    const signIn = page.getByRole("link", { name: "Account and sign in", exact: true });
    await webExpect(signIn).toHaveAttribute("href", signInHref);
    await signIn.click();
    await webExpect(
      page.getByText("Sign in to continue adding an external role to your private tracker.", {
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(addExternal).toHaveCount(0);
    await visitor.addCookies(await signed.cookies());
    await page.reload();
    await addExternal.click();
    const title = page.getByRole("textbox", { name: "External role title", exact: true });
    await webExpect(title).toBeFocused();
    await webExpect(title).toHaveValue("");
    await webExpect(
      page.getByRole("textbox", { name: "External company", exact: true }),
    ).toHaveValue("");
    await webExpect(page).toHaveURL(stack.origin + trackerHref);
    expect(writes).toEqual([]);
    const back = page.getByRole("link", { name: "Back to this job search", exact: true });
    await webExpect(back).toHaveAttribute(
      "href",
      new URL(searchUrl).pathname + new URL(searchUrl).search,
    );
    await title.fill("Authored regional board role");
    await page
      .getByRole("textbox", { name: "External company", exact: true })
      .fill("Authored employer");
    const stayed = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stayed, back.click()]);
    await webExpect(title).toHaveValue("Authored regional board role");
    await page.getByRole("button", { name: "Save private external role", exact: true }).click();
    await webExpect(
      page.getByRole("article", { name: "Selected application record" }),
    ).toContainText("Authored regional board role");
    await webExpect(title).toHaveValue("");
    await page.reload();
    await webExpect(back).toBeVisible();
    await back.click();
    await webExpect(page).toHaveURL(searchUrl);
    await webExpect(page.getByLabel("Location", { exact: true })).toHaveValue("東京");

    await page.goto(`${stack.origin}/radar/`);
    await page.getByRole("textbox", { name: "Search jobs", exact: true }).fill(noMatch);
    await page.getByRole("button", { name: "Find my shortlist", exact: true }).click();
    await webExpect(page.getByRole("heading", { name: "No shortlist yet" })).toBeVisible();
    const leave = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([leave, addExternal.click()]);
    await webExpect(title).toBeFocused();
    expect(writes).toHaveLength(1);
  } finally {
    await visitor.close();
    await signed.close();
    await browser.close();
  }
});

it("takes a shared external role through sign-in and saves only the reviewed draft", async () => {
  const browser = await chromium.launch();
  const visitor = await browserContext(browser);
  const signed = await browserContext(browser, owner);
  try {
    const page = await visitor.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname.replace(/\/$/, "");
      if (
        request.method() === "POST" &&
        !request.redirectedFrom() &&
        path.startsWith("/api/v1/applications")
      )
        writes.push(path);
    });
    const draft = {
      title: "東京 ML Engineer",
      company: "Reviewed employer",
      externalUrl: `https://jobs.test.invalid/prefill/${id()}?team=ml&locale=ja`,
    };
    const tracker = new URL(externalTrackerDraftHref(draft), stack.origin);
    await page.goto(tracker.href);
    const signIn = page.getByRole("link", { name: "Account and sign in", exact: true });
    await webExpect(signIn).toHaveAttribute(
      "href",
      "/account/?returnExternalRole=1" + tracker.hash,
    );
    await signIn.click();
    await webExpect(page).toHaveURL(stack.origin + "/account/?returnExternalRole=1" + tracker.hash);
    await visitor.addCookies(await signed.cookies());
    await page.reload();
    const back = page.getByRole("link", { name: "Track a role from elsewhere", exact: true });
    await webExpect(back).toHaveAttribute("href", tracker.pathname + tracker.search + tracker.hash);
    await back.click();

    const title = page.getByRole("textbox", { name: "External role title", exact: true });
    await webExpect(title).toHaveValue(draft.title);
    await webExpect(
      page.getByRole("textbox", { name: "External company", exact: true }),
    ).toHaveValue(draft.company);
    await webExpect(
      page.getByRole("textbox", { name: "External role link (optional)", exact: true }),
    ).toHaveValue(draft.externalUrl);
    await webExpect(
      page.getByText("Review the role details from this link before saving."),
    ).toBeVisible();
    expect(writes).toEqual([]);

    const reviewedTitle = "Reviewed ML Engineer";
    await title.fill(reviewedTitle);
    await page.evaluate(
      (hash) => {
        location.hash = hash;
      },
      new URL(externalTrackerDraftHref({ ...draft, title: "Different role" }), stack.origin).hash,
    );
    await webExpect(title).toHaveValue(reviewedTitle);
    await page.getByRole("button", { name: "Save private external role", exact: true }).click();
    await webExpect(
      page.getByRole("article", { name: "Selected application record" }),
    ).toContainText(reviewedTitle);
    const savedUrl = new URL(page.url());
    expect(savedUrl.hash).toBe("");
    expect(savedUrl.searchParams.has("add")).toBe(false);
    expect(writes).toEqual(["/api/v1/applications/external"]);
    const path = `applications/${savedUrl.searchParams.get("application")}`;
    const response = await stack.request(path, owner);
    expect(response.status).toBe(200);
    const record = applicationSchema.parse((await response.json()).data);
    expect(record).toMatchObject({
      title: reviewedTitle,
      company: draft.company,
      externalUrl: draft.externalUrl,
    });
    expect((await stack.request(path, other)).status).toBe(404);
  } finally {
    await visitor.close();
    await signed.close();
    await browser.close();
  }
});

async function authoredStudySource() {
  const source = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-study-${id()}`,
    publisher: "Authored study fixture",
    authorizationBasis: "Synthetic test metadata",
    rightsSummary: "Fictional test source",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: false,
  });
  expect(source.status).toBe(201);
  const studySource = (await source.json()).data.id;
  studySources.push(studySource);
  return studySource as string;
}

it("preselects the exact owned deadline in the study plan from a workspace follow-up", async () => {
  const member = await stack.member();
  const role = await createJob("daily-study", await authoredStudySource(), [
    { text: "Authored Python requirement", priority: "mandatory", skills: ["python"] },
  ]);
  const title = "Review technical examples for tomorrow";
  let app = await track(role, member);
  for (const [taskTitle, hours] of [
    ["Prepare examples for next week", 120],
    [title, 1],
  ] as const) {
    const response = await stack.request(
      `applications/${app.id}/follow-ups`,
      member,
      "POST",
      {
        expectedRevision: app.revision,
        title: taskTitle,
        dueAt: new Date(Date.now() + hours * 3_600_000).toISOString(),
      },
      { "Idempotency-Key": id() },
    );
    expect(response.status).toBe(201);
    app = applicationSchema.parse((await response.json()).data);
  }
  const task = app.followUps.find((item) => item.title === title)!;
  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, member);
    const page = await context.newPage();
    const workspace = `${stack.origin}/workspace/`;
    await page.goto(workspace);
    const daily = page.locator("#daily-actions");
    const reminder = daily.getByRole("link", { name: title, exact: true });
    const reminderPath = `/applications/?application=${app.id}&followup=${task.id}`;
    await webExpect(reminder).toHaveAttribute("href", reminderPath);
    const study = daily.getByRole("link", { name: "DeepLearning.AI practice for this role" });
    const target = `${reminderPath}#application-study`;
    await webExpect(study).toHaveAttribute("href", target);
    await study.click();
    await webExpect(page).toHaveURL(`${stack.origin}${target}`);
    const section = page.locator("#application-study");
    await webExpect(section).toBeFocused();
    const deadline = section.getByLabel("Plan around a scheduled follow-up");
    const budget = section.getByLabel("Time you have this week");
    const suggested = section.getByRole("button", { name: "Use the suggested 30-minute plan" });
    await webExpect(deadline).toBeVisible();
    await webExpect(deadline).toHaveValue(task.id);
    await webExpect(budget).toHaveValue("60");
    await webExpect(suggested).toBeEnabled();
    expect((await find(app.id, member)).revision).toBe(app.revision);
    await suggested.click();
    await webExpect(suggested).toBeDisabled();
    await webExpect(budget).toHaveValue("30");

    const otherContext = await browserContext(browser, other);
    const otherPage = await otherContext.newPage();
    await otherPage.goto(workspace);
    const otherDaily = otherPage.locator("#daily-actions");
    await webExpect(otherPage.getByRole("button", { name: "Refresh activity" })).toBeEnabled();
    await webExpect(otherDaily.getByRole("link", { name: title, exact: true })).toHaveCount(0);
    await webExpect(otherDaily.locator(`a[href="${target}"]`)).toHaveCount(0);
    await otherContext.close();

    app = await find(app.id, member);
    expect(app.studyProgress?.budgetMinutes).toBe(30);
    const rescheduled = await stack.request(
      `applications/${app.id}/follow-ups/${task.id}`,
      member,
      "PATCH",
      {
        expectedRevision: app.revision,
        title,
        dueAt: new Date(Date.now() - 3_600_000).toISOString(),
        completed: false,
      },
    );
    expect(rescheduled.status).toBe(200);
    app = applicationSchema.parse((await rescheduled.json()).data);
    await page.reload();
    await webExpect(deadline).toHaveValue("");
    await webExpect(suggested).toHaveCount(0);
    await webExpect(budget).toHaveValue("30");

    await edit(app, { stage: "Closed" }, member);
    await page.goto(workspace);
    await webExpect(reminder).toBeVisible();
    await webExpect(study).toHaveCount(0);
    await context.close();
  } finally {
    await browser.close();
  }
});

it("opens and focuses a tracked role’s study plan without carrying private application data", async () => {
  const studySource = await authoredStudySource();
  const role = await createJob("study-plan", studySource, [
    { text: "Authored Python requirement", priority: "mandatory", skills: ["python"] },
    { text: "Authored SQL requirement", priority: "mandatory", skills: ["sql"] },
  ]);
  const fallbackRole = await createJob("study-fallback", studySource, [
    { text: "Explain how you communicate with teammates.", priority: "mandatory", skills: [] },
  ]);
  let app = await fresh(role);
  const lookup = `applications/by-role/${role}`;
  expect((await stack.request(lookup)).status).toBe(401);
  const otherLookup = await stack.request(lookup, other);
  expect(otherLookup.status).toBe(200);
  expect((await otherLookup.json()).data).toBeNull();
  expect((await (await stack.request(lookup, owner)).json()).data.id).toBe(app.id);
  const now = Date.now();
  const followUpIds: Record<string, string> = {};
  for (const [title, hours] of [
    ["Interview in twenty minutes", 1 / 3],
    ["Nearly due interview", 0.06],
    ["Tomorrow's technical interview", 12],
    ["Next week's panel interview", 120],
    ["Previous recruiter call", -12],
  ] as const) {
    const response = await stack.request(
      `applications/${app.id}/follow-ups`,
      owner,
      "POST",
      {
        expectedRevision: app.revision,
        title,
        dueAt: new Date(now + hours * 3_600_000).toISOString(),
      },
      { "Idempotency-Key": id() },
    );
    expect(response.status).toBe(201);
    app = applicationSchema.parse((await response.json()).data);
    followUpIds[title] = app.followUps.find((followUp) => followUp.title === title)!.id;
  }
  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const page = await context.newPage();
    const privatePage = `${stack.origin}/applications/?application=${app.id}`;
    let releaseCourses = () => {};
    const courseGate = new Promise<void>((resolve) => {
      releaseCourses = resolve;
    });
    const delayedCourses = /\/api\/v1\/courses\/?\?/;
    await page.route(delayedCourses, async (route) => {
      await courseGate;
      await route.continue();
    });
    await page.goto(privatePage);
    const trackedStudy = page.getByRole("region", {
      name: "DeepLearning.AI practice for this role",
    });
    const interviewerQuestions = trackedStudy.locator("details.interviewer-questions");
    await interviewerQuestions.locator("summary").click();
    const questionRequirement = interviewerQuestions.getByLabel("Requirement to discuss");
    await webExpect(questionRequirement).toHaveValue("0");
    await webExpect(questionRequirement.getByRole("option", { name: /Authored Python requirement/ })).toBeAttached();
    await questionRequirement.selectOption("1");
    await webExpect(questionRequirement.getByRole("option", { name: /Authored SQL requirement/ })).toBeAttached();
    const inlinePlan = trackedStudy.locator("details.comparison-week");
    await inlinePlan.locator("summary").click();
    const studyBudget = inlinePlan.getByLabel("Time you have this week");
    const completed = inlinePlan.getByRole("checkbox", { name: /^Exercise complete/ }).first();
    const nextExercise = inlinePlan.getByRole("link", { name: /^Open the next exercise/ });
    const deadline = inlinePlan.getByLabel("Plan around a scheduled follow-up");
    await webExpect(deadline.getByRole("option", { name: /^Previous recruiter call/ })).toHaveCount(
      0,
    );
    await deadline.selectOption(followUpIds["Interview in twenty minutes"]);
    const rehearsal = inlinePlan.getByRole("link", { name: /^Start a 10-minute rehearsal/ });
    await webExpect(rehearsal).toBeVisible();
    await webExpect(trackedStudy.getByText("Checking courses for this role…")).toBeVisible();
    releaseCourses();
    const href = await rehearsal.getAttribute("href");
    const warmupPath = new URL(href!, stack.origin);
    expect(warmupPath.pathname).toBe("/warmup/");
    expect(Object.fromEntries(warmupPath.searchParams)).toMatchObject({
      job: role,
      requirement: "0",
      fromApplication: app.id,
    });
    expect(warmupPath.searchParams.has("course")).toBe(false);
    expect(warmupPath.searchParams.has("studyExercise")).toBe(false);
    await webExpect(inlinePlan.getByRole("button", { name: /^Use the suggested/ })).toHaveCount(0);
    await webExpect(studyBudget).toHaveValue("60");
    const quickWarmup = await context.newPage();
    await quickWarmup.goto(warmupPath.toString());
    await webExpect(quickWarmup.locator(".warmup-role-offer")).toContainText(
      "Authored Python requirement",
    );
    await quickWarmup.close();
    await deadline.selectOption(followUpIds["Nearly due interview"]);
    await webExpect(
      inlinePlan.getByText("Your follow-up is less than five minutes away.", { exact: false }),
    ).toBeVisible();
    await webExpect(rehearsal).toHaveCount(0);
    await deadline.selectOption(followUpIds["Next week's panel interview"]);
    await webExpect(
      inlinePlan.getByRole("button", { name: "Use the suggested 90-minute plan" }),
    ).toBeEnabled();
    await webExpect(studyBudget).toHaveValue("60");
    expect((await find(app.id)).studyProgress).toEqual(app.studyProgress);
    await deadline.selectOption(followUpIds["Tomorrow's technical interview"]);
    await inlinePlan.getByRole("button", { name: "Use the suggested 30-minute plan" }).click();
    await webExpect(studyBudget).toHaveValue("30");
    await webExpect(nextExercise).toHaveAttribute("href", /requirement=0/);
    await completed.click();
    await webExpect(completed).toBeChecked();
    await webExpect(inlinePlan.getByRole("status")).toContainText("1 of 1 exercises complete");
    await webExpect(nextExercise).toHaveCount(0);
    const afterStudy = await find(app.id);
    const finishedInterview = offlineReportFixture();
    finishedInterview.application_id = app.id;
    finishedInterview.question_set = questions(finishedInterview.locale).map((question) =>
      question.id === "project" ? { ...question, skill: "sql" } : question,
    );
    await page.route("**/api/v1/interviews**", (route) => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({
        json: {
          data: path.includes(finishedInterview.id)
            ? finishedInterview
            : {
                ownerId: owner.id,
                sessions: [finishedInterview],
                reportEnabled: false,
                recipients: [],
              },
        },
      });
    });
    await page.goto(`${stack.origin}/interviews/?session=${finishedInterview.id}`);
    const fromReport = page
      .locator(".interview-plan")
      .getByRole("link", { name: "Open this role’s study plan" });
    await webExpect(fromReport).toHaveAttribute(
      "href",
      `/applications/?application=${app.id}&studySkill=sql#application-study`,
    );
    await fromReport.click();
    await webExpect(page).toHaveURL(`${privatePage}&studySkill=sql#application-study`);
    await webExpect(trackedStudy).toBeFocused();
    await webExpect(inlinePlan).toHaveAttribute("open", "");
    await webExpect(studyBudget).toHaveValue("30");
    await webExpect(nextExercise).toHaveAttribute("href", /requirement=1/);
    expect((await find(app.id)).studyProgress).toEqual(afterStudy.studyProgress);
    await page.goto(`${privatePage}&studySkill=kubernetes#application-study`);
    await webExpect(
      inlinePlan.getByRole("link", { name: "Practice this requirement" }),
    ).toHaveAttribute("href", /requirement=0/);
    expect(afterStudy.followUps).toEqual(app.followUps);
    const checkpoint = afterStudy.studyProgress!;
    expect(checkpoint.budgetMinutes).toBe(30);
    expect(checkpoint.completedExercises).toHaveLength(1);
    expect(
      (await stack.request(`applications/${app.id}/study`, other, "PATCH", { budgetMinutes: 90 }))
        .status,
    ).toBe(404);
    expect(
      (
        await stack.request(`applications/${app.id}/study`, owner, "PATCH", {
          exerciseKey: "invalid",
          completed: true,
        })
      ).status,
    ).toBe(400);
    const repeated = await stack.request(`applications/${app.id}/study`, owner, "PATCH", {
      exerciseKey: checkpoint.completedExercises[0],
      completed: true,
    });
    expect((await repeated.json()).data.studyProgress).toEqual(checkpoint);
    const exported = await stack.sql.query("select public.account_export_snapshot($1) as payload", [
      owner.id,
    ]);
    expect(exported.rows[0].payload.data.applicationStudyProgress).toContainEqual({
      applicationId: app.id,
      ...checkpoint,
    });
    await webExpect(
      inlinePlan.getByRole("link", { name: "Practice this requirement" }),
    ).toHaveAttribute("href", /requirement=0/);
    await trackedStudy.getByRole("link", { name: "Add a work sample link" }).click();
    await webExpect(
      page.getByLabel("Private work sample link (optional)", { exact: true }),
    ).toBeFocused();
    await page.goto(privatePage);
    const note = page.getByLabel("Application note", { exact: true });
    await note.fill("Private draft that stays in the tracker");
    await inlinePlan.locator("summary").click();
    await webExpect(studyBudget).toHaveValue("30");
    await webExpect(completed).toBeChecked();
    await studyBudget.selectOption("90");
    await webExpect(studyBudget).toHaveValue("90");
    await webExpect(inlinePlan.getByRole("status")).toContainText("1 of 2 exercises complete");
    const nextHref = await nextExercise.getAttribute("href");
    const nextParams = new URL(nextHref!, stack.origin).searchParams;
    expect(nextParams.get("requirement")).toBe("1");
    expect(nextParams.get("fromApplication")).toBe(app.id);
    await webExpect(note).toHaveValue("Private draft that stays in the tracker");
    const stayInline = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stayInline, nextExercise.click()]);
    await webExpect(page).toHaveURL(privatePage);
    await webExpect(note).toHaveValue("Private draft that stays in the tracker");
    const study = page.getByRole("link", { name: "Open this role’s study plan" });
    const stay = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stay, study.click()]);
    await webExpect(page).toHaveURL(privatePage);
    await webExpect(note).toHaveValue("Private draft that stays in the tracker");
    const leave = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([leave, study.click()]);
    await webExpect(page).toHaveURL(`${stack.origin}/roles/${role}/#role-weekly-study`);
    const plan = page.locator("#role-weekly-study");
    await webExpect(plan.locator("summary")).toBeFocused();
    await webExpect(plan.getByLabel("Time you have this week")).toHaveValue("60");
    await webExpect(plan.getByRole("checkbox", { name: /^Exercise complete/ })).toHaveCount(0);
    const publicPractice = plan.getByRole("link", { name: "Practice this requirement" }).first();
    await webExpect(publicPractice).toHaveAttribute("href", /requirement=0/);
    await webExpect(plan.getByRole("link", { name: /^Open the next exercise/ })).toHaveCount(0);
    expect((await find(app.id)).note).toBe("");
    await webExpect(
      plan.getByRole("link", { name: "Open in application tracker" }),
    ).toHaveAttribute("href", `/applications/?job=${role}`);
    await publicPractice.click();
    await page.getByRole("button", { name: "Use this role for practice" }).click();
    const returnToTracker = page.getByRole("link", { name: "Open in application tracker" });
    await webExpect(returnToTracker).toHaveAttribute("href", `/applications/?job=${role}`);
    await page.locator("#warmup-context").fill("Private exercise stays in this page");
    const stayInPractice = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stayInPractice, returnToTracker.click()]);
    await webExpect(page.locator("#warmup-context")).toHaveValue(
      "Private exercise stays in this page",
    );
    const leavePractice = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([leavePractice, returnToTracker.click()]);
    await webExpect(page).toHaveURL(new RegExp(`application=${app.id}`));
    await webExpect(
      page.getByRole("article", { name: "Selected application record" }),
    ).toBeVisible();
    expect((await find(app.id)).revision).toBe(app.revision);
    await inlinePlan.locator("summary").click();
    await webExpect(studyBudget).toHaveValue("90");
    await webExpect(completed).toBeChecked();
    await completed.click();
    await webExpect(completed).not.toBeChecked();
    await webExpect(inlinePlan.getByRole("status")).toContainText("0 of 2 exercises complete");
    await webExpect(nextExercise).toHaveAttribute("href", /requirement=0/);
    expect((await find(app.id)).studyProgress).toEqual({
      budgetMinutes: 90,
      completedExercises: [],
    });
    const sample = "https://work.example.test/python-file-handling";
    await page.getByLabel("Private work sample link (optional)", { exact: true }).fill(sample);
    await page.getByRole("button", { name: "Save application record", exact: true }).click();
    const savedSample = page.getByRole("link", { name: "Open saved work sample", exact: true });
    await webExpect(savedSample).toHaveAttribute("href", sample);
    await page.reload();
    await webExpect(savedSample).toHaveAttribute("href", sample);
    await webExpect(
      trackedStudy.getByRole("link", { name: /^Open practice work sample/ }),
    ).toHaveAttribute("href", sample);
    const saved = await find(app.id);
    expect(saved.workSampleUrl).toBe(sample);
    await inlinePlan.locator("summary").click();
    const downloaded = page.waitForEvent("download");
    await inlinePlan.getByRole("button", { name: "Download this week’s plan" }).click();
    const planText = await readFile(await (await downloaded).path(), "utf8");
    expect(planText).toContain("/warmup/?job=");
    expect(planText).not.toContain(app.id);
    expect(planText).not.toContain(sample);
    const mock = page.getByRole("link", { name: "Mock interview for this role", exact: true });
    await webExpect(mock).toHaveAttribute(
      "href",
      `/interviews/?job=${role}&fromApplication=${app.id}`,
    );
    await mock.click();
    await webExpect(page.getByText("Practice for a published role", { exact: true })).toBeVisible();
    await webExpect(page.getByRole("link", { name: /^Open saved work sample/ })).toHaveAttribute(
      "href",
      sample,
    );
    const mismatch = await context.newPage();
    await mismatch.goto(
      `${stack.origin}/interviews/?job=${fallbackRole}&fromApplication=${app.id}`,
    );
    await webExpect(
      mismatch.getByText(
        "This tracked role is unavailable. You can enter interview context yourself.",
      ),
    ).toBeVisible();
    await webExpect(mismatch.getByRole("link", { name: /^Open saved work sample/ })).toHaveCount(0);
    await mismatch.close();
    await page.getByRole("link", { name: "Back to tracked application", exact: true }).click();
    await page.getByRole("link", { name: "Prepare for this role", exact: true }).click();
    await webExpect(page.getByRole("link", { name: /^Open saved work sample/ })).toHaveAttribute(
      "href",
      sample,
    );
    const continueStudy = page.getByRole("link", { name: "Continue this role’s study plan" });
    await webExpect(continueStudy).toHaveAttribute(
      "href",
      `/applications/?application=${app.id}#application-study`,
    );
    await continueStudy.click();
    await webExpect(trackedStudy).toBeFocused();
    expect((await edit(saved, { note: "Legacy client edit" })).workSampleUrl).toBe(sample);
    const current = await find(app.id);
    expect(
      (
        await stack.request(
          `applications/${app.id}`,
          other,
          "PATCH",
          fields(current, { workSampleUrl: "https://work.example.test/foreign" }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await stack.request(
          `applications/${app.id}`,
          owner,
          "PATCH",
          fields(current, { workSampleUrl: "http://work.example.test/insecure" }),
        )
      ).status,
    ).toBe(400);
    expect((await find(app.id)).workSampleUrl).toBe(sample);
    expect((await edit(current, { workSampleUrl: null })).workSampleUrl).toBeNull();
    await page.goto(`${stack.origin}/roles/${fallbackRole}/#role-weekly-study`);
    const fallback = page.getByRole("region", { name: "This week’s study plan" });
    await webExpect(fallback).toBeFocused();
    await webExpect(fallback.getByRole("link", { name: "Practice for this role" })).toHaveAttribute(
      "href",
      `/warmup/?job=${fallbackRole}`,
    );
  } finally {
    await browser.close();
  }
});

it("returns from reopened interviews and retakes to the owner’s original tracked application", async () => {
  const role = await createJob("interview-report-return", await authoredStudySource());
  const app = await track(role);
  const setup = { locale: "en", level: "mid", weeklyHours: 3, roleContext: "" };
  const create = (user: LocalMember, payload: object, key = id()) =>
    stack.request("interviews", user, "POST", payload, { "Idempotency-Key": key });
  expect((await create(other, { ...setup, applicationId: app.id })).status).toBe(404);
  const key = id();
  const initial = await create(owner, { ...setup, applicationId: app.id }, key);
  expect(initial.status).toBe(201);
  const direct = sessionSchema.parse((await initial.json()).data);
  const replay = await create(owner, { ...setup, applicationId: app.id }, key);
  expect((await replay.json()).data.id).toBe(direct.id);
  expect((await create(owner, setup, key)).status).toBe(409);

  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const page = await context.newPage();
    const trackerUrl = `${stack.origin}/applications/?application=${app.id}`;
    const continueMock = page.getByRole("link", { name: "Continue mock interview", exact: true });
    const latestReport = page.getByRole("link", {
      name: "Open latest practice report",
      exact: true,
    });
    await page.goto(trackerUrl);
    await webExpect(continueMock).toHaveAttribute("href", `/interviews/?session=${direct.id}`);
    await webExpect(latestReport).toHaveCount(0);
    await continueMock.click();
    await webExpect(page.getByRole("heading", { name: "Your conversation" })).toBeVisible();
    await page.getByRole("link", { name: "Back to tracked application", exact: true }).click();
    await page.getByRole("link", { name: "Mock interview for this role", exact: true }).click();
    await webExpect(page.getByText("Practice for a tracked role", { exact: true })).toBeVisible();
    const complete = async (interviewId: string) => {
      const answer = "Compare a held-out baseline with the same test cases.";
      const report = {
        feedback: {
          reviews: [
            {
              answerRef: "evaluation",
              quote: answer,
              strength: null,
              improvement: "Describe the comparison criteria.",
              practice: null,
            },
          ],
        },
        provider: "authored-local-fixture",
        model: "no-external-call",
        generatedAt: new Date().toISOString(),
        templateVersion: "interview-report-v1",
        courses: [],
        plan: [],
      };
      await stack.sql.query(
        "update public.interview_sessions set state='completed',report=$2,answers=$3 where id=$1",
        [interviewId, report, { evaluation: answer }],
      );
    };
    const start = async (label: string) => {
      const response = page.waitForResponse(
        (item) =>
          new URL(item.url()).pathname.replace(/\/$/, "") === "/api/v1/interviews" &&
          item.request().method() === "POST" &&
          item.ok(),
      );
      await page.getByRole("button", { name: label, exact: true }).click();
      return sessionSchema.parse((await (await response).json()).data);
    };
    const linked = await start("Start practice");
    expect(linked.application_id).toBe(app.id);
    expect(
      (await create(owner, { ...setup, retakeOf: linked.id, applicationId: app.id })).status,
    ).toBe(400);
    await complete(linked.id);
    const reportUrl = (interviewId: string) => `${stack.origin}/interviews/?session=${interviewId}`;
    await page.goto(reportUrl(linked.id));
    const returnLink = page.getByRole("link", { name: "Back to tracked application", exact: true });
    const destination = `/applications/?application=${app.id}#application-study`;
    await webExpect(returnLink).toHaveAttribute("href", destination);
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download practice report (TXT)" }).click();
    expect(await readFile(await (await downloading).path(), "utf8")).not.toContain(app.id);

    const retake = await start("Repeat core questions");
    expect(retake.retake_of).toBe(linked.id);
    expect(retake.retake_mode).toBe("same");
    expect(retake.application_id).toBe(app.id);
    await webExpect(returnLink).toHaveAttribute("href", destination);
    await complete(retake.id);
    await page.goto(reportUrl(retake.id));
    await webExpect(returnLink).toHaveAttribute("href", destination);

    const stranger = await browserContext(browser, other);
    const foreignReport = await stranger.newPage();
    await foreignReport.goto(reportUrl(retake.id));
    await webExpect(foreignReport.getByRole("button", { name: "Start practice" })).toBeEnabled();
    await webExpect(
      foreignReport.getByRole("link", { name: "Back to tracked application" }),
    ).toHaveCount(0);

    await returnLink.click();
    await webExpect(page).toHaveURL(stack.origin + destination);
    await webExpect(
      page.getByRole("region", { name: "DeepLearning.AI practice for this role" }),
    ).toBeFocused();

    await webExpect(continueMock).toHaveAttribute("href", `/interviews/?session=${direct.id}`);
    await webExpect(latestReport).toHaveAttribute("href", `/interviews/?session=${retake.id}`);
    const recordResponse = await stack.request(`applications/${app.id}`, owner);
    const recordBody = (await recordResponse.json()).data;
    expect(recordBody.interviewLinks).toEqual({ inProgressId: direct.id, reportId: retake.id });
    expect(JSON.stringify(recordBody)).not.toContain("Compare a held-out baseline");
    expect((await stack.request(`applications/${app.id}`, other)).status).toBe(404);
    await latestReport.click();
    await webExpect(page).toHaveURL(reportUrl(retake.id));
    await webExpect(page.getByRole("heading", { name: "Your practice report" })).toBeVisible();

    const closed = await edit(app, { stage: "Closed" });
    expect((await create(owner, { ...setup, applicationId: closed.id })).status).toBe(404);
    const next = await stack.request(
      `applications/${closed.id}/new-cycle`,
      owner,
      "POST",
      { expectedRevision: closed.revision },
      { "Idempotency-Key": id() },
    );
    expect(next.status).toBe(201);
    const newCycle = (await next.json()).data;
    expect(newCycle.id).not.toBe(app.id);
    expect(newCycle.interviewLinks).toEqual({ inProgressId: null, reportId: null });
    await page.goto(trackerUrl);
    await webExpect(latestReport).toHaveAttribute("href", `/interviews/?session=${retake.id}`);
    expect((await stack.request(`interviews/${retake.id}`, owner, "DELETE", {})).status).toBe(200);
    await page.reload();
    await webExpect(latestReport).toHaveAttribute("href", `/interviews/?session=${linked.id}`);
    await latestReport.click();
    await webExpect(returnLink).toHaveAttribute("href", destination);
    const removed = await stack.request(`applications/${closed.id}`, owner, "DELETE", {
      expectedRevision: closed.revision,
    });
    expect(removed.ok).toBe(true);
    await page.reload();
    await webExpect(page.getByRole("heading", { name: "Your practice report" })).toBeVisible();
    await webExpect(returnLink).toHaveCount(0);
    const reloaded = await stack.request(`interviews/${linked.id}`, owner);
    expect(sessionSchema.parse((await reloaded.json()).data).application_id).toBeNull();
  } finally {
    await browser.close();
  }
});

it("brings warm-up work back to the original application with the private sample field focused", async () => {
  const role = await createJob("practice-sample-return", await authoredStudySource());
  const app = await track(role);
  const otherApp = await track(role, other);
  const browser = await chromium.launch();
  try {
    const context = await browserContext(browser, owner);
    const warmup = await context.newPage();
    await warmup.goto(`${stack.origin}/applications/?application=${app.id}`);
    const plan = warmup.locator("details.comparison-week");
    await plan.locator("summary").click();
    const exercise = plan.getByRole("link", { name: "Practice this requirement" });
    await webExpect(exercise).toHaveAttribute(
      "href",
      new RegExp(`fromApplication=${app.id}&studyExercise=`),
    );
    const downloadPlan = warmup.waitForEvent("download");
    await plan.getByRole("button", { name: "Download this week’s plan" }).click();
    const planFile = await readFile(await (await downloadPlan).path(), "utf8");
    expect(planFile).not.toContain("fromApplication");
    expect(planFile).not.toContain("studyExercise");
    expect(planFile).not.toContain(app.id);
    await exercise.click();
    await warmup.getByRole("button", { name: "Use this role for practice" }).click();
    const warmupUrl = warmup.url();
    const answer = warmup.locator("#warmup-context");
    await answer.fill("Synthetic exercise result stays in this tab.");
    const completion = warmup.getByRole("button", { name: "Mark exercise complete", exact: true });
    await completion.click();
    await webExpect(warmup.getByText("Exercise complete", { exact: true })).toBeVisible();
    const exactKey = new URL(warmupUrl).searchParams.get("studyExercise");
    expect((await find(app.id)).studyProgress?.completedExercises).toEqual([exactKey]);
    expect((await find(otherApp.id, other)).studyProgress?.completedExercises).toEqual([]);
    await webExpect(answer).toHaveValue("Synthetic exercise result stays in this tab.");

    const mockLink = warmup.getByRole("link", { name: "Mock interview for this requirement" });
    const focus = new URL(warmupUrl).searchParams;
    const interviewPath = `/interviews/?${new URLSearchParams({
      job: role,
      version: focus.get("version")!,
      requirement: focus.get("requirement")!,
      fromApplication: app.id,
    })}`;
    await webExpect(mockLink).toHaveAttribute("href", interviewPath);
    const stayInWarmup = warmup.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stayInWarmup, mockLink.click()]);
    await webExpect(warmup).toHaveURL(warmupUrl);
    await webExpect(answer).toHaveValue("Synthetic exercise result stays in this tab.");

    const mock = await context.newPage();
    const stale = new URL(interviewPath, stack.origin);
    stale.searchParams.set("version", id());
    const useFocus = mock.getByRole("button", { name: "Use selected requirements" });
    await mock.goto(stale.href);
    await webExpect(mock.getByText(/^This requirement link could not be matched/)).toBeVisible();
    await webExpect(useFocus).toBeDisabled();

    await mock.goto(`${stack.origin}${interviewPath}`);
    const selected = mock.getByRole("checkbox", { checked: true });
    await webExpect(selected).toHaveCount(1);
    const selectedLabel = await selected.locator("..").innerText();
    const interviewContext = mock.getByLabel("Target role or job description (optional)");
    await webExpect(interviewContext).toHaveValue("");
    await useFocus.click();
    expect(await interviewContext.inputValue()).toContain(selectedLabel.split(" · ").at(-1)!);
    const startResponse = mock.waitForResponse(
      (response) =>
        /\/api\/v1\/interviews\/?$/.test(response.url()) &&
        response.request().method() === "POST" &&
        response.status() === 201,
      { timeout: 8000 },
    );
    await mock.getByRole("button", { name: "Start practice", exact: true }).click();
    const created = await startResponse;
    const interview = sessionSchema.parse((await created.json()).data);
    expect(interview.application_id).toBe(app.id);
    expect(interview.role_context).not.toContain("Synthetic exercise result");
    await mock.close();

    const invalid = await context.newPage();
    const invalidUrl = new URL(warmupUrl);
    invalidUrl.searchParams.append("studyExercise", exactKey!);
    await invalid.goto(invalidUrl.href);
    await invalid.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(
      invalid.getByRole("link", { name: "Back to tracked application" }),
    ).toBeVisible();
    await webExpect(invalid.getByRole("button", { name: "Mark exercise complete" })).toHaveCount(0);
    await invalid.close();
    await warmup.bringToFront();
    const downloadPractice = warmup.waitForEvent("download");
    await warmup.getByRole("button", { name: "Download this practice", exact: true }).click();
    const practiceFile = await readFile(await (await downloadPractice).path(), "utf8");
    expect(practiceFile).toContain("Synthetic exercise result stays in this tab.");
    expect(practiceFile).not.toContain(app.id);

    const foreign = await browserContext(browser, other);
    const foreignWarmup = await foreign.newPage();
    await foreignWarmup.goto(warmupUrl);
    await foreignWarmup.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(
      foreignWarmup.getByText(
        "This tracked application is unavailable. You can keep practicing here.",
      ),
    ).toBeVisible();
    await webExpect(
      foreignWarmup.getByRole("link", { name: /^Add a work sample to this application/ }),
    ).toHaveCount(0);
    await webExpect(
      foreignWarmup.getByRole("button", { name: "Mark exercise complete" }),
    ).toHaveCount(0);
    await webExpect(
      foreignWarmup.getByRole("link", { name: "Mock interview for this requirement" }),
    ).toHaveCount(0);
    await foreign.close();

    const closed = await edit(app, { stage: "Closed" });
    const newCycle = await stack.request(
      `applications/${closed.id}/new-cycle`,
      owner,
      "POST",
      { expectedRevision: closed.revision },
      { "Idempotency-Key": id() },
    );
    expect(newCycle.status).toBe(201);
    const successor = applicationSchema.parse((await newCycle.json()).data);

    await warmup.bringToFront();
    const addSample = warmup.getByRole("link", { name: /^Add a work sample to this application/ });
    const popupReady = context.waitForEvent("page");
    await addSample.click();
    const popup = await popupReady;
    await webExpect(popup).toHaveURL(
      `${stack.origin}/applications/?application=${app.id}#application-work-sample`,
    );
    const field = popup.getByLabel("Private work sample link (optional)", { exact: true });
    await webExpect(field).toBeFocused();
    const url = "https://work.example.test/exercise-result";
    await field.fill(url);
    await popup.getByRole("button", { name: "Save application record", exact: true }).click();
    await webExpect(
      popup.getByRole("link", { name: "Open saved work sample", exact: true }),
    ).toHaveAttribute("href", url);
    expect((await find(app.id)).workSampleUrl).toBe(url);
    expect((await find(successor.id)).workSampleUrl).toBeNull();
    expect((await find(otherApp.id, other)).workSampleUrl).toBeNull();

    await warmup.bringToFront();
    await webExpect(answer).toHaveValue("Synthetic exercise result stays in this tab.");
    const back = warmup.getByRole("link", { name: "Back to tracked application", exact: true });
    const stay = warmup.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await Promise.all([stay, back.click()]);
    await webExpect(warmup).toHaveURL(warmupUrl);
  } finally {
    await browser.close();
  }
});

it("reuses a withdrawn listing's saved role for private rehearsal without changing application history", async () => {
  const job = await createJob("withdrawn-snapshot-practice", await authoredStudySource());
  const initial = await track(job);
  const record = await edit(initial, {
    stage: "Closed",
    note: "Keep my saved application notes out of practice.",
    workSampleUrl: "https://work.example.test/saved-role-sample",
  });
  await stack.sql.query(
    "update public.jobs set expires_at=now()-interval '1 day' where id=$1",
    [job],
  );
  const saved = await find(record.id);
  expect(saved.available).toBe(false);

  const browser = await chromium.launch();
  const context = await browserContext(browser, owner);
  const foreignContext = await browserContext(browser, other);
  try {
    const page = await context.newPage();
    const writes: string[] = [];
    context.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.includes("/api/v1/") && request.method() !== "GET") writes.push(path);
    });
    const tracker = `${stack.origin}/applications/?application=${saved.id}`;
    const warmup = `/warmup/?application=${saved.id}`;
    const mock = `/interviews/?application=${saved.id}`;
    const display = `${saved.title} · ${saved.company}`;
    await page.goto(tracker);
    const browse = page.getByRole("link", { name: "Browse verified roles", exact: true });
    await webExpect(browse).toHaveAttribute("href", /freshness=recent-validation/);
    const practice = page.getByRole("link", { name: "Rehearse from the saved role" });
    await webExpect(practice).toHaveAttribute("href", warmup);
    await practice.click();
    const offer = page.getByRole("region", { name: "Practice from a saved role" });
    await webExpect(offer).toContainText(display);
    await webExpect(offer.getByRole("link", { name: "Back to tracked application" })).toBeVisible();
    await webExpect(page.getByText(saved.note, { exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "Back to tracked application" }).click();
    const mockLink = page.getByRole("link", { name: "Mock interview from the saved role" });
    await webExpect(mockLink).toHaveAttribute("href", mock);
    await mockLink.click();

    const useContext = page.getByRole("button", { name: "Use tracked role in interview setup" });
    const field = page.getByLabel("Target role or job description (optional)");
    await webExpect(useContext).toBeEnabled();
    await webExpect(field).toHaveValue("");
    await useContext.click();
    await webExpect(field).toHaveValue(display);
    await webExpect(page.getByRole("link", { name: /Open saved work sample/ })).toHaveAttribute(
      "href", saved.workSampleUrl!,
    );
    expect(writes).toEqual([]);
    const started = page.waitForResponse((response) =>
      new URL(response.url()).pathname.replace(/\/$/, "") === "/api/v1/interviews"
      && response.request().method() === "POST" && response.status() === 201,
    );
    await page.getByRole("button", { name: "Start practice", exact: true }).click();
    const created = await started;
    const interview = sessionSchema.parse((await created.json()).data);
    expect(interview.application_id).toBeNull();
    expect(interview.role_context).toBe(display);
    const request = created.request().postData();
    expect(request).not.toContain(saved.id);
    expect(request).not.toContain(saved.note);
    expect(request).not.toContain(saved.workSampleUrl);
    expect(await find(saved.id)).toEqual(saved);
    expect((await stack.request(`interviews/${interview.id}`, owner, "DELETE", {})).status).toBe(200);

    const stranger = await foreignContext.newPage();
    await stranger.goto(stack.origin + warmup);
    await webExpect(stranger.getByText(/^This tracked role is unavailable/)).toBeVisible();
    await webExpect(stranger.getByText(display, { exact: true })).toHaveCount(0);
    await stranger.goto(stack.origin + mock);
    await webExpect(stranger.getByText(/^This tracked role is unavailable/)).toBeVisible();
    await webExpect(stranger.getByText(display, { exact: true })).toHaveCount(0);
    await webExpect(stranger.getByRole("link", { name: /Open saved work sample/ })).toHaveCount(0);
  } finally {
    await foreignContext.close();
    await context.close();
    await browser.close();
  }
});
