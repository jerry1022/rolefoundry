import { beforeAll, afterAll, afterEach, describe, it, expect, vi } from "vitest";
import AxeBuilder from "@axe-core/playwright";
import { spawn } from "node:child_process";
import { chromium, expect as webExpect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { publicationFields, publishedJobSchema, type JobDraft } from "../../src/modules/jobs/model";
import {
  courseFields,
  courseSchema,
  coursePageSchema,
  planSchema,
  learningSnapshotSchema,
  type CourseDraft,
  type LearningSnapshot,
} from "../../src/modules/learning/model";
import { planLearning } from "../../src/modules/learning/planner";
import { RuleLearningGapAnalyzer } from "../../src/modules/learning/adapters/matching";
import { PublishedInterviewCourses } from "../../src/modules/interview/adapters/supabase";
import { preparedJapaneseCourses } from "../../src/modules/learning/japanese-course-drafts";
import { pydanticWorkflowsCourse } from "../../src/modules/learning/course-lessons";
import { serializeWarmupDraft } from "../../src/modules/outcomes/portable-warmup";
vi.mock("server-only", () => ({}));
let stack: LocalFixtures, admin: LocalMember;
const prefix = `rf-learn-${crypto.randomUUID()}`;
let sequence = 0,
  sourceId: string,
  jobId: string;
const conceptIds: string[] = [],
  providerIds: string[] = [];
const courseIds: string[] = [],
  sourceIds: string[] = [],
  jobIds: string[] = [];
type CourseRecord = { id: string; revision: number; draft: CourseDraft };
let foundation: CourseRecord, target: CourseRecord;
let agentEvaluationCourse: CourseRecord | undefined,
  vllmCourse: CourseRecord | undefined,
  pydanticCourse: CourseRecord | undefined;
const vllmCoursePath = "/courses/fast-and-efficient-llm-inference-with-vllm";
function checked(error: { message: string } | null) {
  if (error) throw Error(error.message);
}
async function source(isDemo = true) {
  const response = await stack.request("admin/courses/sources", admin, "POST", {
    providerId: "deeplearning-ai",
    name: `${prefix}-${++sequence}`,
    publisher: "Local fixture publisher",
    authorizationBasis: `Private source policy ${prefix}`,
    rightsSummary: "Fictional metadata, not a real provider offering",
    allowedHosts: ["www.deeplearning.ai"],
    permittedFields: courseFields,
    isDemo,
  });
  expect(response.status).toBe(201);
  const id = (await response.json()).data.id;
  sourceIds.push(id);
  return id as string;
}
async function course(overrides: Partial<CourseDraft> = {}, publish = true) {
  const draft: CourseDraft = {
    key: `${prefix}-${++sequence}`,
    providerId: "deeplearning-ai",
    sourceId,
    title: `${prefix} learning ${sequence}`,
    url: `https://www.deeplearning.ai/courses/${prefix}-${sequence}/`,
    summary: "Authored fictional metadata for isolated tests",
    skills: ["content"],
    prerequisiteSkills: [],
    prerequisiteCourseIds: [],
    language: "en",
    difficulty: "Beginner",
    format: "Course",
    officialMinutes: 45,
    editorialMinutes: null,
    durationNote: "Fictional reviewed duration, not a real provider fact",
    practice: {
      prompt: "Build a small example and test it",
      completionCriteria: "Keep the example, constraints and test result",
      minutes: 15,
    },
    ...overrides,
  };
  const response = await stack.request("admin/courses", admin, "POST", draft);
  expect(response.status).toBe(201);
  const record = { ...(await response.json()).data, draft } as CourseRecord;
  courseIds.push(record.id);
  if (publish) {
    await transition(record, "review");
    await transition(record, "publish");
  }
  return record;
}
let analyticsCourse: CourseRecord | undefined;
async function publishedAnalyticsCourse() {
  return analyticsCourse ??= await course({
    sourceId: await source(false),
    title: "Data Analytics",
    url: "https://www.deeplearning.ai/specializations/data-analytics/",
    skills: ["sql", "python"],
  });
}

let pythonCourse: CourseRecord | undefined;
async function publishedPythonCourse() {
  return pythonCourse ??= await course({
    sourceId: await source(false),
    title: "AI Python for Beginners",
    url: "https://www.deeplearning.ai/courses/ai-python-for-beginners",
    skills: ["python"],
    officialMinutes: 690,
    practice: {
      prompt: "Build a broader Python automation project.",
      completionCriteria: "Document each part of the automation.",
      minutes: 90,
    },
  });
}

async function publishedAgentEvaluationCourse() {
  return (agentEvaluationCourse ??= await course({
    sourceId: await source(false),
    title: "Evaluating AI Agents",
    url: "https://www.deeplearning.ai/courses/evaluating-ai-agents",
    skills: ["evaluation"],
  }));
}

async function publishedPydanticCourse() {
  return (pydanticCourse ??= await course({
    sourceId: await source(false),
    title: pydanticWorkflowsCourse.title,
    url: `https://www.deeplearning.ai${pydanticWorkflowsCourse.path}`,
    skills: ["agents"],
  }));
}

let productionMLCourse: CourseRecord | undefined;
async function publishedProductionMLCourse() {
  return (productionMLCourse ??= await course({
    sourceId: await source(false),
    title: "Machine Learning in Production",
    url: "https://www.deeplearning.ai/courses/machine-learning-in-production",
    skills: ["evaluation", "automation"],
    practice: {
      prompt: "Prepare a rollback decision for a staged model rollout.",
      completionCriteria: "Name one rollback trigger and an observable signal.",
      minutes: 20,
    },
  }));
}

async function publishedVllmCourse() {
  return (vllmCourse ??= await course({
    sourceId: await source(false),
    title: "Fast & Efficient LLM Inference with vLLM",
    url: `https://www.deeplearning.ai${vllmCoursePath}`,
    skills: ["evaluation"],
    practice: {
      prompt: "Compare two serving configurations.",
      completionCriteria: "Record latency and throughput under the same load.",
      minutes: 15,
    },
  }));
}

async function transition(record: CourseRecord, action: string) {
  const response = await stack.request(`admin/courses/${record.id}/transition`, admin, "POST", {
    expectedRevision: record.revision,
    action,
    reason: "Isolated fixture source/content review",
  });
  expect(response.status).toBe(200);
  record.revision++;
}
async function job(
  skills = ["rag"],
  isDemo = true,
  requirement = "Demonstrate the listed skills",
  priority: "mandatory" | "preferred" = "mandatory",
  location: string | null = null,
  otherRequirements: JobDraft["requirements"] = [],
) {
  const policy = await stack.request("admin/catalog/sources", admin, "POST", {
    name: `${prefix}-jobs-${++sequence}`,
    publisher: "Local job fixture",
    authorizationBasis: "Authored fictional metadata",
    rightsSummary: "Not a real opening",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo,
  });
  expect(policy.status).toBe(201);
  const id = (await policy.json()).data.id;
  sourceIds.push(id);
  const created = await stack.request("admin/catalog/jobs", admin, "POST", {
    job: {
      canonicalKey: `${prefix}-job-${sequence}`,
      company: prefix,
      title: `${prefix} target role`,
      track: "Engineering & data",
      specialization: "ai-llm-applications",
      location,
      workplace: null,
      level: null,
      salary: null,
      summary: "Fictional target for learning",
      responsibilities: [],
      requirements: [{ text: requirement, priority, skills }, ...otherRequirements],
      conditions: { workAuthorization: null, education: null, experienceYears: null },
      expiresAt: null,
    },
    source: {
      sourceId: id,
      externalId: `${prefix}-${sequence}`,
      url: `https://jobs.test.invalid/${sequence}`,
    },
  });
  expect(created.status).toBe(201);
  const record = (await created.json()).data;
  jobIds.push(record.id);
  for (const status of ["review", "published"]) {
    const response = await stack.request(`admin/catalog/jobs/${record.id}/status`, admin, "POST", {
      expectedRevision: record.revision,
      status,
    });
    expect(response.status).toBe(200);
    record.revision = (await response.json()).data.revision;
  }
  return record.id as string;
}
async function start(
  owner: LocalMember,
  hours = 1,
  id = jobId,
  key = crypto.randomUUID(),
  overrides: { courseId: string; minutes: number }[] = [],
) {
  const response = await stack.request(
    "learning-plans",
    owner,
    "POST",
    { jobId: id, weeklyHours: hours, durationOverrides: overrides },
    { "Idempotency-Key": key },
  );
  expect(response.status).toBe(202);
  return (await response.json()).data as { planId: string; taskId: string };
}
async function find(owner: LocalMember, id: string) {
  const response = await stack.request(`learning-plans/${id}`, owner);
  expect(response.status).toBe(200);
  return planSchema.parse((await response.json()).data);
}
async function lease(taskId: string) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await stack.privileged.rpc("task_read", {
      p_worker: crypto.randomUUID(),
      p_kinds: ["learning.plan"],
      p_seconds: 5,
      p_quantity: 8,
    });
    checked(response.error);
    const leases = response.data as { taskId: string; token: string; messageId: string }[];
    for (const other of leases.filter((item) => item.taskId !== taskId))
      checked(
        (await stack.privileged.rpc("task_release", { p_task: other.taskId, p_token: other.token }))
          .error,
      );
    const selected = leases.find((item) => item.taskId === taskId);
    if (selected) return selected;
  }
  throw Error("Owned learning task not visible");
}
async function load(task: { taskId: string; token: string }): Promise<LearningSnapshot> {
  const result = await stack.privileged.rpc("learning_load_task", {
    p_task: task.taskId,
    p_token: task.token,
  });
  checked(result.error);
  return learningSnapshotSchema.parse(result.data);
}
function compute(input: LearningSnapshot) {
  return planLearning(input, new RuleLearningGapAnalyzer().analyze(input.matching));
}
async function publish(task: { taskId: string; token: string }, output: unknown) {
  return stack.privileged.rpc("learning_publish_task", {
    p_task: task.taskId,
    p_token: task.token,
    p_output: output,
  });
}
async function worker() {
  const chunks: string[] = [];
  const code = await new Promise<number | null>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "apps/worker/src/main.ts", "--drain"],
      {
        env: {
          ...process.env,
          SUPABASE_URL: stack.env.API_URL,
          SUPABASE_SERVICE_ROLE_KEY: stack.env.SERVICE_ROLE_KEY,
          WORKER_LEASE_SECONDS: "5",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stdout.on("data", (data) => chunks.push(data.toString()));
    child.stderr.on("data", (data) => chunks.push(data.toString()));
    child.on("close", resolve);
    child.on("error", reject);
  });
  expect(code).toBe(0);
  const log = chunks.join("");
  expect(log).not.toContain(stack.env.SERVICE_ROLE_KEY);
  return log;
}
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
  sourceId = await source();
  foundation = await course({ skills: ["python"], sourceId: await source(false) });
  target = await course({
    skills: ["rag"],
    prerequisiteSkills: ["python"],
    prerequisiteCourseIds: [foundation.id],
  });
  jobId = await job();
});
afterEach(async () => {
  if (!stack) return;
  const ids = stack.users.map((user) => user.id);
  await stack.sql.query(
    "update public.tasks set status='failed',safe_error='RF_CANCELED',lease_token=null,lease_expires_at=null where user_id=any($1::uuid[]) and status in ('queued','running')",
    [ids],
  );
  const rows = await stack.sql.query(
    "select queue_message_id from public.tasks where user_id=any($1::uuid[]) and queue_message_id is not null",
    [ids],
  );
  for (const row of rows.rows)
    await stack.sql.query("select pgmq.archive('rolefoundry_tasks',$1::bigint)", [
      row.queue_message_id,
    ]);
});
afterAll(async () => {
  if (!stack) return;
  const ids = stack.users.map((user) => user.id);
  await stack.sql.query(
    "delete from pgmq.a_rolefoundry_tasks where message->>'taskId' in(select id::text from public.tasks where user_id=any($1::uuid[]))",
    [ids],
  );
  await stack.sql.query("delete from public.learning_plans where user_id=any($1::uuid[])", [ids]);
  await stack.sql.query("delete from public.learning_progress where user_id=any($1::uuid[])", [
    ids,
  ]);
  await stack.sql.query(
    "delete from public.course_prerequisites where course_version_id in(select id from public.course_versions where course_id=any($1::uuid[]))",
    [courseIds],
  );
  await stack.sql.query(
    "delete from public.course_skill_links where course_version_id in(select id from public.course_versions where course_id=any($1::uuid[]))",
    [courseIds],
  );
  await stack.sql.query("delete from public.course_url_registry where course_id=any($1::uuid[])", [
    courseIds,
  ]);
  await stack.sql.query("delete from public.course_versions where course_id=any($1::uuid[])", [
    courseIds,
  ]);
  await stack.sql.query("delete from public.courses where id=any($1::uuid[])", [courseIds]);
  await stack.sql.query(
    "delete from public.job_skill_links where requirement_id in(select r.id from public.job_requirements r join public.job_versions v on v.id=r.job_version_id where v.job_id=any($1::uuid[]))",
    [jobIds],
  );
  await stack.sql.query(
    "delete from public.job_requirements where job_version_id in(select id from public.job_versions where job_id=any($1::uuid[]))",
    [jobIds],
  );
  await stack.sql.query("delete from public.bookmarks where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.job_versions where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.job_sources where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.jobs where id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.sources where id=any($1::uuid[])", [sourceIds]);
  await stack.sql.query("delete from public.course_audit where actor_id=any($1::uuid[])", [ids]);
  await stack.sql.query("delete from public.catalog_audit where actor_id=any($1::uuid[])", [ids]);
  await stack.sql.query(
    "delete from public.companies where name=$1 and not exists(select 1 from public.jobs where company_id=public.companies.id)",
    [prefix],
  );
  if (conceptIds.length) {
    const connection = await stack.sql.connect();
    try {
      await connection.query("begin");
      await connection.query(
        "select pg_advisory_xact_lock(hashtextextended('catalog:write',0)),pg_advisory_xact_lock(hashtextextended('dictionary:write',0))",
      );
      await connection.query("delete from public.skill_aliases where skill_id=any($1::text[])", [
        conceptIds,
      ]);
      await connection.query(
        "delete from public.skill_relations where parent_id=any($1::text[]) or child_id=any($1::text[])",
        [conceptIds],
      );
      await connection.query("delete from public.track_skills where skill_id=any($1::text[])", [
        conceptIds,
      ]);
      await connection.query("delete from public.skills where id=any($1::text[])", [conceptIds]);
      await connection.query(
        "with bumped as(update public.dictionary_state set version=version+1 returning version) insert into public.dictionary_versions(version,snapshot) select version,public.dictionary_snapshot() from bumped",
      );
      await connection.query("update public.catalog_state set revision=revision+1");
      await connection.query("commit");
    } catch (error) {
      await connection.query("rollback");
      throw error;
    } finally {
      connection.release();
    }
  }
  await stack.sql.query(
    "delete from public.dictionary_change_outbox where version in(select version from public.dictionary_audit where actor_id=any($1::uuid[]))",
    [ids],
  );
  await stack.sql.query("delete from public.dictionary_audit where actor_id=any($1::uuid[])", [
    ids,
  ]);
  await stack.sql.query("delete from public.course_providers where id=any($1::text[])", [
    providerIds,
  ]);
  await stack.close();
});
describe("module 07 reviewed courses and private learning plans", () => {
  it("loads only the requested interview competency from the real course catalog", async () => {
    const related = await course({ skills: ["evaluation"] });
    const unrelated = await course({ skills: ["content"] });
    const member = await stack.member();
    const result = await new PublishedInterviewCourses(member.client).list(
      ["evaluation"],
      new AbortController().signal,
    );
    expect(result.coverage).toBe("complete");
    expect(result.courses.map(({ id }) => id)).toContain(related.id);
    expect(result.courses.map(({ id }) => id)).not.toContain(unrelated.id);
    expect(result.courses.every((course) => course.skills.includes("evaluation"))).toBe(true);
  });

  it("lets anonymous visitors follow a skill link to public resources without private reads or writes", async () => {
    const browser = await chromium.launch(),
      context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      }),
      page = await context.newPage();
    const privateCalls: string[] = [],
      writes: string[] = [];
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith("/api/v1/") && !/^\/api\/v1\/(courses|skills)(\/|$)/.test(path))
        privateCalls.push(path);
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method())) writes.push(path);
    });
    try {
      expect((await page.goto(stack.origin + "/courses/?skill=rag"))?.status()).toBe(200);
      await webExpect(page.getByLabel("Course skill filter", { exact: true })).toHaveValue("rag");
      await webExpect(
        page.getByRole("heading", { name: target.draft.title, exact: true }),
      ).toBeVisible();
      await webExpect(
        page.getByRole("heading", { name: foundation.draft.title, exact: true }),
      ).toHaveCount(0);
      await page.getByLabel("Course skill filter", { exact: true }).selectOption("python");
      expect(new URL(page.url()).searchParams.get("skill")).toBe("python");
      await page.reload();
      await webExpect(
        page.getByRole("heading", { name: foundation.draft.title, exact: true }),
      ).toBeVisible();
      await page.getByLabel("Course skill filter", { exact: true }).selectOption("rag");
      await webExpect(
        page.getByRole("heading", { name: target.draft.title, exact: true }),
      ).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.getByRole("button", { name: /繁體中文/ }).click();
      await webExpect(
        page.getByRole("heading", { name: "為下一份工作探索學習資源。", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: /日本語 日本語/ }).click();
      await webExpect(
        page.getByRole("heading", {
          name: "次の仕事に向けて学習リソースを探しましょう。",
          exact: true,
        }),
      ).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: ".local/public-courses-mobile.png", fullPage: true });
      expect(privateCalls).toEqual([]);
      expect(writes).toEqual([]);
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await page.goto(stack.origin + "/courses/?skill=rag&skill=python");
      await webExpect(
        page.getByRole("status").filter({ hasText: "This course filter is invalid." }),
      ).toBeVisible();
      await webExpect(page.getByLabel("Course skill filter", { exact: true })).toHaveValue("");
    } finally {
      await context.close();
      await browser.close();
    }
  });

  it("serves reviewed metadata anonymously without private source policies and hides drafts", async () => {
    const hidden = await course({}, false);
    expect((await stack.request(`courses/${hidden.id}`)).status).toBe(404);
    const response = await stack.request(`courses/${target.id}`);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(courseSchema.parse(json.data).source.isDemo).toBe(true);
    expect(JSON.stringify(json)).not.toContain("Private source policy");
    const member = await stack.member();
    expect((await stack.request("admin/courses", member)).status).toBe(403);
    expect((await member.client.from("course_versions").select("*")).data || []).toEqual([]);
  });
  it("retains the approved version while revising and rejects duplicate URLs or unsupported hosts", async () => {
    const record = await course();
    const original = (await (await stack.request(`courses/${record.id}`)).json()).data;
    const changed = { ...record.draft, title: `${prefix} newer draft` };
    const revise = await stack.request(`admin/courses/${record.id}`, admin, "PATCH", {
      expectedRevision: record.revision,
      course: changed,
    });
    expect(revise.status).toBe(200);
    record.revision++;
    expect((await (await stack.request(`courses/${record.id}`)).json()).data.versionId).toBe(
      original.versionId,
    );
    await transition(record, "review");
    await transition(record, "publish");
    expect((await (await stack.request(`courses/${record.id}`)).json()).data.title).toBe(
      changed.title,
    );
    expect(
      (
        await stack.request("admin/courses", admin, "POST", {
          ...record.draft,
          key: `${prefix}-duplicate`,
          url: record.draft.url + "?tracking=1",
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await stack.request("admin/courses", admin, "POST", {
          ...record.draft,
          key: `${prefix}-evil`,
          url: "https://evil.test.invalid/courses/unsafe/",
        })
      ).status,
    ).toBe(400);
  });
  it("publishes reviewed editorial translations for the published version only", async () => {
    const record = await course();
    const read = async () =>
      courseSchema.parse((await (await stack.request(`courses/${record.id}`)).json()).data);
    const first = await read();
    expect(first.translations).toEqual({});
    const body = (versionId: string) => ({
      versionId,
      locale: "zh-TW",
      summary: "為隔離測試撰寫的虛構課程資訊",
      practicePrompt: "做一個小範例並測試",
      completionCriteria: "保留範例、限制與測試結果",
      reviewNote: "Synthetic fixture reviewed against the editorial source",
    });
    const put = (input: unknown, user = admin) =>
      stack.request(`admin/courses/${record.id}/translations`, user, "POST", input);
    expect((await put(body(first.versionId), await stack.member())).status).toBe(403);
    expect((await put({ ...body(first.versionId), title: "翻譯標題" })).status).toBe(400);
    expect((await put(body(crypto.randomUUID()))).status).toBe(409);
    const courseRevision = async () =>
      (await stack.sql.query("select revision from public.course_catalog_state")).rows[0].revision;
    const before = await courseRevision();
    expect((await put(body(first.versionId))).status).toBe(200);
    // Display text must not bump the revision that marks learning plans stale.
    expect(await courseRevision()).toBe(before);
    const translated = await read();
    expect(translated.title).toBe(first.title);
    expect(translated.translations?.["zh-TW"]).toMatchObject({
      summary: "為隔離測試撰寫的虛構課程資訊",
      practicePrompt: "做一個小範例並測試",
    });
    const audit = await stack.sql.query(
      "select reason from public.course_audit where resource_id=$1 and action='course.translated'",
      [record.id],
    );
    expect(audit.rows).toEqual([
      { reason: "Synthetic fixture reviewed against the editorial source" },
    ]);
    // A newly published version hides the earlier review until it is translated again.
    const revise = await stack.request(`admin/courses/${record.id}`, admin, "PATCH", {
      expectedRevision: record.revision,
      course: { ...record.draft, summary: "Revised fictional metadata" },
    });
    expect(revise.status).toBe(200);
    record.revision++;
    expect((await read()).translations?.["zh-TW"]).toBeDefined();
    await transition(record, "review");
    await transition(record, "publish");
    const second = await read();
    expect(second.versionId).not.toBe(first.versionId);
    expect(second.translations).toEqual({});
    expect((await put(body(second.versionId))).status).toBe(200);
    const remove = (reason: string) =>
      stack.request(`admin/courses/${record.id}/translations/remove`, admin, "POST", {
        versionId: second.versionId,
        locale: "zh-TW",
        reason,
      });
    expect((await remove(" ")).status).toBe(400);
    expect((await remove("Reviewer withdrew the translation")).status).toBe(200);
    expect((await read()).translations).toEqual({});
  });
  it("rejects cycles in the proposed published prerequisite graph", async () => {
    const a = await course(),
      b = await course({ prerequisiteCourseIds: [a.id] });
    const changed = { ...a.draft, prerequisiteCourseIds: [b.id] };
    expect(
      (
        await stack.request(`admin/courses/${a.id}`, admin, "PATCH", {
          expectedRevision: a.revision,
          course: changed,
        })
      ).status,
    ).toBe(200);
    a.revision++;
    await transition(a, "review");
    expect(
      (
        await stack.request(`admin/courses/${a.id}/transition`, admin, "POST", {
          expectedRevision: a.revision,
          action: "publish",
          reason: "Cycle rejection fixture",
        })
      ).status,
    ).toBe(409);
  });
  it("creates one plan/task and an ID-only message under concurrent idempotent requests", async () => {
    const owner = await stack.member(),
      key = crypto.randomUUID();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => start(owner, 1, jobId, key)),
    );
    expect(new Set(results.map((item) => item.planId)).size).toBe(1);
    const message = await stack.sql.query(
      "select message from pgmq.q_rolefoundry_tasks where msg_id=(select queue_message_id from public.tasks where id=$1)",
      [results[0].taskId],
    );
    expect(message.rows[0].message).toEqual({ taskId: results[0].taskId });
    expect(
      (
        await stack.request(
          "learning-plans",
          owner,
          "POST",
          { jobId, weeklyHours: 2, durationOverrides: [] },
          { "Idempotency-Key": key },
        )
      ).status,
    ).toBe(409);
  });
  it("executes the actual worker with prerequisites, budgets and explicit original practice", async () => {
    const owner = await stack.member(),
      task = await start(owner);
    expect(await worker()).toContain("task.completed");
    const plan = await find(owner, task.planId);
    const selected = (
      await stack.sql.query(
        "select input_snapshot->'courses' courses from public.learning_plans where id=$1",
        [task.planId],
      )
    ).rows[0].courses;
    expect(new Set(selected.map((course: { id: string }) => course.id))).toEqual(
      new Set([foundation.id, target.id]),
    );
    expect(plan.status).toBe("succeeded");
    expect(plan.stale).toBe(false);
    expect(plan.output?.scheduledMinutes).toBeLessThanOrEqual(120);
    expect(plan.steps.map((step) => step.courseId)).toEqual([foundation.id, target.id]);
    expect(plan.output?.limitations.join(" ")).toContain("never changes capability evidence");
    // Steps show the reviewed translation of the exact course version they were planned from.
    const step = plan.steps[0];
    const translate = await stack.request(
      `admin/courses/${foundation.id}/translations`,
      admin,
      "POST",
      {
        versionId: step.courseVersionId,
        locale: "zh-TW",
        summary: "虛構的基礎課程",
        practicePrompt: "做一個小範例並測試",
        completionCriteria: "保留範例與測試結果",
        reviewNote: "Synthetic fixture reviewed for plan display",
      },
    );
    expect(translate.status).toBe(200);
    try {
      const japanese = await stack.request(
        `admin/courses/${foundation.id}/translations`,
        admin,
        "POST",
        {
          versionId: step.courseVersionId,
          locale: "ja",
          summary: "基礎を説明するコースです。",
          practicePrompt: "小さな例を作って動作を確認する。",
          completionCriteria: "例とテスト結果を残す。",
          reviewNote: "Synthetic Japanese plan display fixture",
        },
      );
      expect(japanese.status).toBe(200);
      const translated = await find(owner, task.planId);
      expect(translated.stale).toBe(plan.stale);
      expect(translated.steps[0].translations?.["zh-TW"]?.practicePrompt).toBe(
        "做一個小範例並測試",
      );
      expect(translated.steps[0].translations?.ja?.practicePrompt).toBe(
        "小さな例を作って動作を確認する。",
      );
      expect(translated.steps[1].translations).toEqual({});
    } finally {
      for (const locale of ["zh-TW", "ja"])
        await stack.request(`admin/courses/${foundation.id}/translations/remove`, admin, "POST", {
          versionId: step.courseVersionId,
          locale,
          reason: "Fixture cleanup",
        });
    }
  });
  it("isolates owner plans/progress and denies privileged worker RPCs", async () => {
    const owner = await stack.member(),
      other = await stack.member(),
      task = await start(owner);
    expect((await stack.request(`learning-plans/${task.planId}`, other)).status).toBe(404);
    expect((await stack.request("learning-plans")).status).toBe(401);
    for (const table of [
      "learning_plans",
      "learning_steps",
      "learning_progress",
      "practice_submissions",
    ]) {
      expect((await owner.client.from(table).select("*")).data || []).toEqual([]);
    }
    expect(
      (
        await owner.client.rpc("learning_load_task", {
          p_task: task.taskId,
          p_token: crypto.randomUUID(),
        })
      ).error,
    ).not.toBeNull();
    expect(
      (
        await stack.request(
          "learning-plans",
          owner,
          "POST",
          { jobId, weeklyHours: 1, durationOverrides: [], userId: other.id },
          { "Idempotency-Key": crypto.randomUUID() },
        )
      ).status,
    ).toBe(400);
  });
  it("keeps course completion separate from skills and uses optimistic progress versions", async () => {
    const owner = await stack.member();
    const before = (await (await stack.request("profile", owner)).json()).data;
    const updates = await Promise.all(
      Array.from({ length: 2 }, () =>
        stack.request(`learning-progress/courses/${foundation.id}`, owner, "PATCH", {
          expectedRevision: 0,
          completed: true,
        }),
      ),
    );
    expect(updates.map((response) => response.status).sort()).toEqual([200, 409]);
    const progress = (await (await stack.request("learning-progress", owner)).json()).data;
    expect(progress.revision).toBe(1);
    expect(
      progress.data.find((item: { courseId: string }) => item.courseId === foundation.id).completed,
    ).toBe(true);
    expect((await (await stack.request("profile", owner)).json()).data).toEqual(before);
    expect((await (await stack.request("evidence", owner)).json()).data).toEqual([]);
    const task = await start(owner);
    await worker();
    expect(
      (await find(owner, task.planId)).steps.every((step) => step.courseId !== foundation.id),
    ).toBe(true);
  });
  it("withholds stale course/progress/profile snapshots and rejects fabricated course IDs", async () => {
    const owner = await stack.member(),
      first = await start(owner);
    const claimed = await lease(first.taskId),
      input = await load(claimed);
    const forged = compute(input);
    if (forged.steps[0].courseId) forged.steps[0].courseId = crypto.randomUUID();
    expect((await publish(claimed, forged)).error?.message).toBe("RF_INVALID_INPUT");
    expect(
      (
        await stack.request(`learning-progress/courses/${foundation.id}`, owner, "PATCH", {
          expectedRevision: 0,
          completed: true,
        })
      ).status,
    ).toBe(200);
    expect((await publish(claimed, compute(input))).error?.message).toBe("RF_STALE_INPUT");
    const second = await start(owner),
      lease2 = await lease(second.taskId),
      snapshot = await load(lease2);
    await transition(target, "network_failure");
    expect((await publish(lease2, compute(snapshot))).error?.message).toBe("RF_STALE_INPUT");
    await transition(target, "confirmed_active");
  });
  it("marks outdated resources uncertain without inventing closure and preserves historical plan versions", async () => {
    const owner = await stack.member(),
      task = await start(owner);
    await worker();
    const plan = await find(owner, task.planId);
    const version = plan.steps.find((step) => step.courseId === target.id)?.courseVersionId;
    await transition(target, "retire");
    expect((await stack.request(`courses/${target.id}`)).status).toBe(404);
    const old = await find(owner, task.planId);
    expect(old.stale).toBe(true);
    if (version)
      expect(old.steps.find((step) => step.courseId === target.id)?.courseVersionId).toBe(version);
    await transition(target, "review");
    await transition(target, "publish");
    const pending = await start(owner),
      claimed = await lease(pending.taskId),
      snapshot = await load(claimed);
    await stack.sql.query(
      "update public.courses set last_reviewed_at=clock_timestamp()-interval '91 days' where id=$1",
      [target.id],
    );
    expect((await (await stack.request(`courses/${target.id}`)).json()).data.availability).toBe(
      "uncertain",
    );
    expect((await publish(claimed, compute(snapshot))).error?.message).toBe("RF_STALE_INPUT");
    await transition(target, "confirmed_active");
  });
  it("supports zero/partial time and no-resource practice without fake course references", async () => {
    const owner = await stack.member();
    const zero = await start(owner, 0);
    await worker();
    expect((await find(owner, zero.planId)).steps).toEqual([]);
    const partial = await start(owner, 0.25);
    await worker();
    const plan = await find(owner, partial.planId);
    expect(plan.output?.scheduledMinutes).toBeLessThanOrEqual(30);
    expect(plan.steps.some((step) => step.scope === "partial-resource")).toBe(true);
    const unsupported = await job(["automation"]),
      practice = await start(owner, 1, unsupported);
    await worker();
    const other = await find(owner, practice.planId);
    expect(other.steps.every((step) => step.courseId === null)).toBe(true);
    expect(other.output?.issues.some((issue) => issue.kind === "no-resource")).toBe(true);
  });
  it("purges derived plan content on evidence deletion while retaining independently submitted practice", async () => {
    const owner = await stack.member();
    const claim = {
      source: "self-report",
      label: `${prefix} private claim`,
      context: `${prefix} copied private context`,
      observedAt: "2026-11-01T00:00:00Z",
      skills: ["python"],
      claimedLevel: 1,
    };
    const response = await stack.request("evidence", owner, "POST", {
      expectedRevision: 0,
      evidence: claim,
    });
    expect(response.status).toBe(201);
    const evidence = (await response.json()).data.evidence;
    const task = await start(owner);
    await worker();
    let plan = await find(owner, task.planId);
    const step = plan.steps[0];
    expect(step).toBeDefined();
    const submitted = await stack.request(
      `learning-plans/${plan.id}/steps/${step.id}/practice`,
      owner,
      "POST",
      {
        expectedRevision: 0,
        url: "https://example.org/my-independent-practice",
        summary: "My own independent practice reference",
      },
    );
    expect(submitted.status).toBe(201);
    plan = planSchema.parse((await submitted.json()).data);
    const queued = await start(owner),
      claimed = await lease(queued.taskId),
      input = await load(claimed);
    expect(
      (
        await stack.request(`evidence/${evidence.id}`, owner, "DELETE", {
          expectedRevision: 1,
          expectedVersion: 1,
        })
      ).status,
    ).toBe(200);
    const invalidated = await find(owner, plan.id);
    expect(invalidated.status).toBe("invalidated");
    expect(invalidated.output).toBeNull();
    expect(invalidated.steps).toEqual([]);
    expect(invalidated.practiceSubmissions).toHaveLength(1);
    const referenceId = invalidated.practiceSubmissions[0].id;
    const portfolio = `learning-plans/${plan.id}/practice/${referenceId}/portfolio`;
    const editable = await stack.request(portfolio, owner);
    expect(editable.status).toBe(200);
    expect((await editable.json()).data).toMatchObject({
      referenceId,
      summary: "My own independent practice reference",
      skills: [],
    });
    expect((await publish(claimed, compute(input))).error?.message).toBe("RF_STALE_INPUT");
    expect(
      (
        await stack.sql.query("select input_snapshot from public.learning_plans where id=$1", [
          plan.id,
        ])
      ).rows[0].input_snapshot,
    ).toBeNull();
    const removed = await stack.request(
      `learning-plans/${plan.id}/practice/${invalidated.practiceSubmissions[0].id}`,
      owner,
      "DELETE",
      { expectedRevision: invalidated.progressRevision },
    );
    expect(removed.status).toBe(200);
    expect((await removed.json()).data.practiceSubmissions).toEqual([]);
    expect((await stack.request(portfolio, owner)).status).toBe(404);
  });
  it("rejects a lease expiring during publication and recovers redelivery without duplicate steps", async () => {
    const owner = await stack.member(),
      task = await start(owner);
    const claimed = await lease(task.taskId),
      input = await load(claimed),
      output = compute(input),
      fn = `test_learning_delay_${crypto.randomUUID().replaceAll("-", "")}`;
    try {
      await stack.sql.query(
        `create function public.${fn}() returns trigger language plpgsql as $$begin if new.plan_id='${task.planId}'::uuid then perform pg_sleep(0.3);end if;return new;end $$`,
      );
      await stack.sql.query(
        `create trigger ${fn} before insert on public.learning_steps for each row execute function public.${fn}()`,
      );
      await stack.sql.query(
        "update public.tasks set lease_expires_at=clock_timestamp()+interval '0.2 seconds' where id=$1",
        [task.taskId],
      );
      expect((await publish(claimed, output)).error?.message).toBe("RF_CONFLICT");
      expect(
        (
          await stack.sql.query("select 1 from public.learning_steps where plan_id=$1", [
            task.planId,
          ])
        ).rowCount,
      ).toBe(0);
    } finally {
      await stack.sql.query(`drop trigger if exists ${fn} on public.learning_steps`);
      await stack.sql.query(`drop function if exists public.${fn}()`);
    }
    await stack.sql.query(
      "update public.tasks set lease_expires_at=clock_timestamp()-interval '1 second',next_run_at=now() where id=$1",
      [task.taskId],
    );
    await stack.sql.query(
      "select pgmq.set_vt('rolefoundry_tasks',queue_message_id,0) from public.tasks where id=$1",
      [task.taskId],
    );
    const fresh = await lease(task.taskId);
    expect((await publish(claimed, output)).error?.message).toBe("RF_CONFLICT");
    checked((await publish(fresh, output)).error);
    await stack.sql.query(
      "select pgmq.set_vt('rolefoundry_tasks',queue_message_id,0) from public.tasks where id=$1",
      [task.taskId],
    );
    await worker();
    expect((await find(owner, task.planId)).steps).toHaveLength(output.steps.length);
  });
  it("blocks profile changes and deactivated/deleted owners before publication", async () => {
    const owner = await stack.member(),
      task = await start(owner);
    const claimed = await lease(task.taskId),
      input = await load(claimed);
    expect(
      (
        await stack.request("profile", owner, "PATCH", {
          expectedRevision: 0,
          name: "Taylor",
          track: "Engineering & data",
          workplaces: [],
          weeklyHours: 1,
        })
      ).status,
    ).toBe(200);
    expect((await publish(claimed, compute(input))).error?.message).toBe("RF_STALE_INPUT");
    const second = await start(owner),
      active = await lease(second.taskId),
      snapshot = await load(active);
    checked(
      (await stack.privileged.rpc("identity_deactivate_profile", { p_user: owner.id })).error,
    );
    expect((await publish(active, compute(snapshot))).error?.message).toBe("RF_FORBIDDEN");
    const deleted = await stack.member(),
      third = await start(deleted),
      before = await lease(third.taskId),
      old = await load(before);
    checked((await stack.privileged.auth.admin.deleteUser(deleted.id)).error);
    expect((await publish(before, compute(old))).error?.message).toBe("RF_NOT_FOUND");
    await stack.sql.query("select pgmq.archive('rolefoundry_tasks',$1::bigint)", [
      before.messageId,
    ]);
    stack.users.splice(
      stack.users.findIndex((user) => user.id === deleted.id),
      1,
    );
    await stack.sql.query(
      "delete from public.invitations where email_hash=public.identity_email_hash($1)",
      [deleted.email],
    );
  });
  it("creates a real plan in the browser and persists separate step/course/practice progress", async () => {
    const owner = await stack.member(),
      browser = await chromium.launch();
    try {
      const anonymous = await browser.newContext();
      const publicPage = await anonymous.newPage();
      await publicPage.goto(`${stack.origin}/learning/`);
      await webExpect(
        publicPage.getByRole("heading", { name: target.draft.title, exact: true }),
      ).toBeVisible();
      await webExpect(
        publicPage.getByRole("button", { name: "Create a two-week learning plan", exact: true }),
      ).toHaveCount(0);
      await anonymous.close();
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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
      const page = await context.newPage(),
        errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${stack.origin}/learning/?job=${jobId}`);
      await webExpect(page.getByLabel("Learning target role")).toHaveValue(jobId);
      await page.getByLabel("Weekly learning hours").fill("1");
      await page
        .getByRole("button", { name: "Create a two-week learning plan", exact: true })
        .click();
      await webExpect(
        page.getByRole("heading", { name: "Learning plan is queued or running", exact: true }),
      ).toBeVisible();
      await worker();
      await webExpect(
        page.getByRole("heading", { name: "Your two-week learning plan", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Mark assigned step done", exact: true })
        .first()
        .click();
      await webExpect(
        page.getByRole("button", { name: "Assigned step done · undo", exact: true }),
      ).toHaveCount(1);
      expect((await (await stack.request("learning-progress", owner)).json()).data.data).toEqual(
        [],
      );
      await page
        .getByLabel("Learning practice URL", { exact: true })
        .fill("https://example.org/my-browser-learning-practice");
      const practiceSummary = page.getByLabel("Learning practice summary", { exact: true });
      await practiceSummary.fill("An independently authored practice note");
      const notes = "Measured four successful outputs and kept one reproducible failure.";
      const assignedCourse = page.locator(".learning-plan-steps article").filter({
        has: page.getByRole("heading", { name: foundation.draft.title, exact: true }),
      });
      const opening = page.waitForEvent("popup");
      await assignedCourse.getByRole("link", { name: /^Practice with this course/ }).click();
      const rehearsal = await opening;
      await webExpect(rehearsal).toHaveURL(/\/warmup\/\?course=.+&courseVersion=/);
      expect([...new URL(rehearsal.url()).searchParams.keys()]).toEqual([
        "course",
        "courseVersion",
      ]);
      await webExpect(
        rehearsal.getByRole("heading", { name: "Reviewed course exercise" }),
      ).toBeVisible();
      await webExpect(rehearsal.locator(".warmup-course-exercise")).toContainText(
        foundation.draft.practice.prompt,
      );
      await rehearsal.getByLabel("Outcome and supporting evidence", { exact: true }).fill(notes);
      const downloading = rehearsal.waitForEvent("download");
      await rehearsal.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
      const exported = await readFile(await (await downloading).path());
      await rehearsal.close();
      await page.getByText("Import written notes from warm-up", { exact: true }).click();
      const file = page.getByLabel("Warm-up draft file", { exact: true });
      const save = page.getByRole("button", {
        name: "Save private practice reference",
        exact: true,
      });
      const large = JSON.parse(exported.toString("utf8"));
      large.fields.action = "complete detail ".repeat(85).trim();
      await file.setInputFiles({
        name: "long-warmup.json",
        mimeType: "application/json",
        buffer: Buffer.from(serializeWarmupDraft(large)),
      });
      await webExpect(practiceSummary).toHaveValue(/complete detail.*Measured four/s);
      await webExpect(save).toBeDisabled();
      await webExpect(
        page.getByRole("alert").filter({ hasText: "Shorten the practice summary" }),
      ).toBeVisible();
      await practiceSummary.fill("An independently authored practice note");
      await file.setInputFiles({
        name: "warmup.json",
        mimeType: "application/json",
        buffer: exported,
      });
      await webExpect(practiceSummary).toHaveValue(
        `An independently authored practice note\n\nOutcome and supporting evidence\n${notes}`,
      );
      const pendingPlanId = new URL(page.url()).searchParams.get("plan")!;
      expect((await find(owner, pendingPlanId)).practiceSubmissions).toEqual([]);
      await save.click();
      await webExpect(
        page.getByRole("heading", { name: "Your independent practice references", exact: true }),
      ).toBeVisible();
      const resource = page
        .locator(".learning-course-grid")
        .first()
        .getByRole("article")
        .filter({ has: page.getByRole("heading", { name: foundation.draft.title, exact: true }) });
      await resource
        .getByRole("button", { name: "Report entire course complete", exact: true })
        .click();
      await webExpect(
        resource.getByRole("button", { name: "Reported complete · undo", exact: true }),
      ).toBeVisible();
      await page.reload();
      await webExpect(
        page.getByRole("button", { name: "Assigned step done · undo", exact: true }),
      ).toHaveCount(1);
      await webExpect(page.locator(".learning-reference")).toContainText(notes);
      expect((await (await stack.request("profile", owner)).json()).data.revision).toBe(0);
      expect((await (await stack.request("evidence", owner)).json()).data).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect(errors).toEqual([]);
      await page
        .locator(".learning-course-grid")
        .first()
        .getByRole("article")
        .first()
        .screenshot({ path: ".local/learning-course-mobile.png", animations: "disabled" });
      await page
        .getByRole("heading", { name: "Your two-week learning plan", exact: true })
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: ".local/learning-plan-mobile.png", animations: "disabled" });
      await page.setViewportSize({ width: 1440, height: 1100 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: ".local/learning-desktop.png", animations: "disabled" });
      await page.setViewportSize({ width: 390, height: 844 });
      const current = await find(owner, new URL(page.url()).searchParams.get("plan")!);
      const [reference] = current.practiceSubmissions;
      const portfolio = `learning-plans/${current.id}/practice/${reference.id}/portfolio`;
      expect((await stack.request(portfolio)).status).toBe(401);
      expect((await stack.request(portfolio, admin)).status).toBe(404);
      const draftLink = page.getByRole("link", { name: "Prepare portfolio draft", exact: true });
      const draftPath = new URL((await draftLink.getAttribute("href"))!, stack.origin);
      expect([...draftPath.searchParams.keys()]).toEqual(["learningPlan", "learningReference"]);
      await draftLink.click();
      await webExpect(page.getByLabel("Portfolio URL", { exact: true })).toHaveValue(reference.url);
      await webExpect(page.getByLabel("Context", { exact: true })).toHaveValue(reference.summary);
      await webExpect(page.getByLabel("Evidence type", { exact: true })).toHaveValue(
        "portfolio-reference",
      );
      await webExpect(
        page.getByRole("group", { name: "Related skills" }).locator(":checked"),
      ).not.toHaveCount(0);
      expect((await (await stack.request("evidence", owner)).json()).data).toEqual([]);
      await page.getByLabel("Evidence label", { exact: true }).fill("My measured course project");
      await page.getByRole("button", { name: "Add evidence", exact: true }).click();
      await webExpect(
        page.getByRole("heading", { name: "My measured course project" }),
      ).toBeVisible();
      const evidence = (await (await stack.request("evidence", owner)).json()).data;
      expect(evidence).toHaveLength(1);
      expect(evidence[0]).toMatchObject({
        source: "portfolio-reference",
        url: reference.url,
        context: reference.summary,
        claimedLevel: null,
      });
      const portfolioCard = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "My measured course project", exact: true }),
      });
      await webExpect(
        portfolioCard.getByRole("link", { name: "Use in a resume draft" }),
      ).toHaveAttribute("href", `/resume/?portfolio=${evidence[0].id}`);
      expect((await find(owner, current.id)).practiceSubmissions[0].id).toBe(reference.id);
    } finally {
      await browser.close();
    }
  });
  it("authors, reviews, publishes and retires a course through the administrator browser", async () => {
    const browser = await chromium.launch(),
      name = `${prefix}-browser-source`,
      key = `${prefix}-browser-course`,
      title = `${prefix} browser-authored resource`;
    try {
      const context = await browser.newContext();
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
      await page.goto(`${stack.origin}/learning/`);
      await page.getByLabel("Source name", { exact: true }).fill(name);
      await page.getByLabel("Publisher", { exact: true }).fill("Browser fixture publisher");
      await page
        .getByLabel("Authorization basis (private)", { exact: true })
        .fill("Author-owned fictional metadata for browser checks");
      await page
        .getByLabel("Public rights summary", { exact: true })
        .fill("Not a real course offering");
      await page.getByRole("checkbox", { name: /I reviewed the stated permission/ }).check();
      await page.getByRole("button", { name: "Create course source policy", exact: true }).click();
      await webExpect(
        page
          .getByLabel("Draft course source", { exact: true })
          .getByRole("option", { name, exact: true }),
      ).toHaveCount(1);
      const policy = await stack.sql.query("select id from public.sources where name=$1", [name]);
      sourceIds.push(policy.rows[0].id);
      await page.getByLabel("Draft course source", { exact: true }).selectOption({ label: name });
      await page.getByLabel("Course catalog key", { exact: true }).fill(key);
      await page.getByLabel("Course title", { exact: true }).fill(title);
      await page
        .getByLabel("Official course URL", { exact: true })
        .fill(`https://www.deeplearning.ai/courses/${key}/`);
      await page
        .getByLabel("Independent course summary", { exact: true })
        .fill("Independent fictional resource metadata");
      await page.getByLabel("Course addressed skills", { exact: true }).selectOption("content");
      await page.getByLabel("Editorial course minutes", { exact: true }).fill("30");
      await page
        .getByLabel("Course practice prompt", { exact: true })
        .fill("Create a small example and record its limits");
      await page
        .getByLabel("Course practice completion criteria", { exact: true })
        .fill("Keep the example and a test result");
      await page.getByRole("button", { name: "Create course draft", exact: true }).click();
      const card = page
        .locator(".learning-reference")
        .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await webExpect(card).toHaveCount(1);
      const record = await stack.sql.query("select id from public.courses where canonical_key=$1", [
        key,
      ]);
      if (record.rows[0]) courseIds.push(record.rows[0].id);
      expect((await stack.request(`courses/${record.rows[0].id}`)).status).toBe(404);
      await page
        .getByLabel("Course review reason", { exact: true })
        .fill("Checked independent metadata, source scope and practice criteria");
      await card.getByRole("button", { name: "Review course draft", exact: true }).click();
      await card.getByRole("button", { name: "Publish reviewed course", exact: true }).click();
      await webExpect(
        page
          .locator(".learning-course-grid")
          .first()
          .getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      await card.getByRole("button", { name: "Retire course", exact: true }).click();
      await webExpect(card).toContainText("Retired");
      expect((await stack.request(`courses/${record.rows[0].id}`)).status).toBe(404);
    } finally {
      await browser.close();
      const ids = await stack.sql.query("select id from public.courses where canonical_key=$1", [
        key,
      ]);
      for (const row of ids.rows) if (!courseIds.includes(row.id)) courseIds.push(row.id);
      const policies = await stack.sql.query("select id from public.sources where name=$1", [name]);
      for (const row of policies.rows) if (!sourceIds.includes(row.id)) sourceIds.push(row.id);
    }
  });
  it("follows reviewed canonical skill merges without rewriting original course versions", async () => {
    let version = (await (await stack.request("skills")).json()).data.version;
    const from = `${prefix}-from`,
      to = `${prefix}-to`;
    for (const id of [from, to]) {
      const response = await stack.request("admin/skills", admin, "POST", {
        id,
        nameEn: `${id} English`,
        nameZhTw: `${id} local label`,
        description: "Isolated course-consumer concept",
        expectedVersion: version,
        reason: "Course dictionary integration fixture",
      });
      expect(response.status).toBe(201);
      conceptIds.push(id);
      version = (await response.json()).data.version;
    }
    const record = await course({ skills: [from] }),
      role = await job([from]);
    const before = (await (await stack.request(`courses/${record.id}`)).json()).data;
    const merged = await stack.request("admin/skills/merge", admin, "POST", {
      fromId: from,
      toId: to,
      expectedVersion: version,
      reason: "Test course canonical projection",
    });
    expect(merged.status).toBe(200);
    const after = (await (await stack.request(`courses/${record.id}`)).json()).data;
    expect(after.versionId).toBe(before.versionId);
    expect(after.skills).toEqual([to]);
    expect(
      (
        await stack.sql.query(
          "select metadata->'skills' skills from public.course_versions where id=$1",
          [before.versionId],
        )
      ).rows[0].skills,
    ).toEqual([from]);
    const owner = await stack.member(),
      task = await start(owner, 1, role);
    await worker();
    const plan = await find(owner, task.planId);
    expect(plan.steps[0].courseId).toBe(record.id);
    expect(plan.steps[0].skills).toEqual([to]);
  });
  it("paginates published courses and makes revoked-source plans historical", async () => {
    for (let index = 0; index < 21; index++) await course({ skills: ["content"] });
    const first = await stack.request("courses?skill=content");
    expect(first.status).toBe(200);
    const page = await first.json();
    expect(page.data).toHaveLength(20);
    expect(page.nextCursor).not.toBeNull();
    const next = await stack.request(
      `courses?skill=content&cursor=${encodeURIComponent(page.nextCursor)}`,
    );
    expect(next.status).toBe(200);
    const second = await next.json();
    expect(new Set([...page.data, ...second.data].map((item) => item.id)).size).toBe(
      page.data.length + second.data.length,
    );
    const policy = await source(),
      record = await course({ sourceId: policy, skills: ["automation"] }),
      role = await job(["automation"]),
      owner = await stack.member(),
      task = await start(owner, 1, role);
    await worker();
    expect((await find(owner, task.planId)).steps[0].courseId).toBe(record.id);
    expect(
      (
        await stack.request(`admin/courses/sources/${policy}/status`, admin, "POST", {
          status: "revoked",
          reason: "Isolated source withdrawal",
        })
      ).status,
    ).toBe(200);
    expect((await stack.request(`courses/${record.id}`)).status).toBe(404);
    const old = await find(owner, task.planId);
    expect(old.stale).toBe(true);
    expect(old.steps[0].available).toBe(false);
    expect(
      (await stack.request(`courses?skill=content&cursor=${encodeURIComponent(page.nextCursor)}`))
        .status,
    ).toBe(409);
  });
  it("adds an independently configured provider without replacing planning or catalog contracts", async () => {
    const provider = `${prefix}-provider`;
    providerIds.push(provider);
    await stack.sql.query(
      "insert into public.course_providers(id,name,allowed_hosts,path_prefixes,url_identity) values($1,'Fictional alternate provider',array['learn.test.invalid'],array['/training/'],'origin-path')",
      [provider],
    );
    const policy = await stack.request("admin/courses/sources", admin, "POST", {
      providerId: provider,
      name: `${prefix}-alternate`,
      publisher: "Authored fixture publisher",
      authorizationBasis: "Isolated fictional provider metadata",
      rightsSummary: "Not a real resource",
      allowedHosts: ["learn.test.invalid"],
      permittedFields: courseFields,
      isDemo: true,
    });
    expect(policy.status).toBe(201);
    const policyId = (await policy.json()).data.id;
    sourceIds.push(policyId);
    const record = await course({
      providerId: provider,
      sourceId: policyId,
      skills: ["sql"],
      url: `https://learn.test.invalid/training/${prefix}/`,
    });
    const resource = (await (await stack.request(`courses/${record.id}`)).json()).data;
    expect(resource.providerName).toBe("Fictional alternate provider");
    const owner = await stack.member(),
      role = await job(["sql"]),
      task = await start(owner, 1, role);
    await worker();
    expect((await find(owner, task.planId)).steps[0].courseId).toBe(record.id);
  });
});

describe("complete public course keyword search", () => {
  const tag = `kw-${crypto.randomUUID()}`;
  const records: CourseRecord[] = [];
  let policy: string;
  const search = async (q: string, extra: Record<string, string> = {}) => {
    const response = await stack.request(`courses?${new URLSearchParams({ q, ...extra })}`);
    expect(response.status).toBe(200);
    return coursePageSchema.parse(await response.json());
  };
  beforeAll(async () => {
    policy = await source();
    for (let i = 0; i < 21; i++)
      records.push(
        await course({
          sourceId: policy,
          title: `${tag} lesson ${i}`,
          skills: ["rag"],
          difficulty: i % 2 ? "Intermediate" : "Beginner",
        }),
      );
  });
  it("searches beyond the first page, combines filters, binds cursors and retains blank-query cursor compatibility", async () => {
    const first = await search(`  ${tag.toUpperCase()}　 `);
    if (!first.nextCursor) throw Error("Expected a second matching page");
    expect(first.data).toHaveLength(20);
    expect(first.nextCursor).not.toBeNull();
    const next = await search(tag, { cursor: first.nextCursor });
    expect(next.data).toHaveLength(1);
    expect(next.nextCursor).toBeNull();
    expect([...first.data, ...next.data].map((c) => c.id).sort()).toEqual(
      records.map((c) => c.id).sort(),
    );
    const beginner = await search(tag, { skill: "rag", difficulty: "Beginner" });
    expect(beginner.data).toHaveLength(11);
    expect(beginner.nextCursor).toBeNull();
    expect((await search(tag, { skill: "python" })).data).toEqual([]);
    for (const extra of [{ q: tag + "different" }, { q: tag, difficulty: "Beginner" }] as Record<
      string,
      string
    >[]) {
      expect(
        (
          await stack.request(
            `courses?${new URLSearchParams({ cursor: first.nextCursor, ...extra })}`,
          )
        ).status,
      ).toBe(400);
    }
    const forged = JSON.parse(Buffer.from(first.nextCursor, "base64url").toString("utf8"));
    forged.dictionary++;
    expect(
      (
        await stack.request(
          `courses?${new URLSearchParams({ q: tag, cursor: Buffer.from(JSON.stringify(forged)).toString("base64url") })}`,
        )
      ).status,
    ).toBe(409);
    const blank = await (await stack.request("courses")).json();
    expect(blank.nextCursor).not.toBeNull();
    expect(
      (await stack.request(`courses?${new URLSearchParams({ q: "", cursor: blank.nextCursor })}`))
        .status,
    ).toBe(200);
    await course({ sourceId: policy, title: "Unrelated catalog revision fixture" });
    expect(
      (await stack.request(`courses?${new URLSearchParams({ q: tag, cursor: first.nextCursor })}`))
        .status,
    ).toBe(409);
  });
  it("round-trips a maximum-length Chinese query in an encoded pagination cursor", async () => {
    const q = "課".repeat(200),
      own: string[] = [];
    for (let i = 0; i < 21; i++) own.push((await course({ sourceId: policy, title: q })).id);
    const first = await search(q);
    if (!first.nextCursor) throw Error("Expected a second matching page");
    expect(first.data).toHaveLength(20);
    expect(first.nextCursor.length).toBeGreaterThan(512);
    expect(first.nextCursor.length).toBeLessThanOrEqual(2048);
    const next = await search(q, { cursor: first.nextCursor });
    expect(next.nextCursor).toBeNull();
    expect([...first.data, ...next.data].map((c) => c.id).sort()).toEqual(own.sort());
    expect(
      (await stack.request(`courses?${new URLSearchParams({ q: "ﬃ".repeat(100) })}`)).status,
    ).toBe(400);
    const direct = await stack.privileged.rpc("learning_courses_search", { p_q: "x".repeat(201) });
    expect(direct.error?.message).toContain("RF_INVALID_INPUT");
  });
  it("filters course and practice time across all pages and preserves the legacy course search", async () => {
    const first = await search(tag, { time: "practice-30" });
    if (!first.nextCursor) throw Error("Expected a second time-filtered page");
    const second = await search(tag, { time: "practice-30", cursor: first.nextCursor });
    expect(first.data).toHaveLength(20);
    expect(second.data).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect([...first.data, ...second.data].map((entry) => entry.id).sort()).toEqual(
      records.map((entry) => entry.id).sort(),
    );
    for (const time of ["", "course-120", "bad", "course-120&time=practice-30"]) {
      expect(
        (
          await stack.request(
            `courses?q=${tag}&cursor=${encodeURIComponent(first.nextCursor)}${time ? `&time=${time}` : ""}`,
          )
        ).status,
      ).toBe(400);
    }
    const marker = `duration-boundary-${crypto.randomUUID()}`;
    const shortPractice = {
      prompt: "Create a test case",
      completionCriteria: "Save the result",
      minutes: 30,
    };
    const create = (
      name: string,
      officialMinutes: number | null,
      editorialMinutes: number | null,
      minutes: number,
    ) =>
      course({
        sourceId: policy,
        title: `${marker} ${name}`,
        officialMinutes,
        editorialMinutes,
        practice: { ...shortPractice, minutes },
      });
    const long = await create("official", 121, 100, 30);
    const estimated = await create("estimated", null, 120, 31);
    const unknown = await create("unknown", null, null, 15);
    const short = await create("short", 120, null, 35);
    expect(
      (await search(marker, { time: "practice-30" })).data.map((entry) => entry.id).sort(),
    ).toEqual([long.id, unknown.id].sort());
    expect(
      (await search(marker, { time: "course-120" })).data.map((entry) => entry.id).sort(),
    ).toEqual([estimated.id, short.id].sort());
    expect(
      (await search(marker, { time: "course-360" })).data.map((entry) => entry.id).sort(),
    ).toEqual([estimated.id, short.id, long.id].sort());
    expect((await search(marker)).data).toHaveLength(4);
    const invalid = await stack.privileged.rpc("learning_courses_search", { p_time: "arbitrary" });
    expect(invalid.error?.message).toContain("RF_INVALID_INPUT");
  });
  it("searches reviewed text and taught-skill aliases without draft, private review, retired or revoked leakage", async () => {
    const title = `review-${crypto.randomUUID()}`,
      record = await course({
        sourceId: policy,
        title,
        skills: ["rag"],
        prerequisiteSkills: ["sql"],
      });
    const value = (await (await stack.request(`courses/${record.id}`)).json()).data;
    const translationCursor = await search(tag);
    const planRevisionBefore = (
      await stack.sql.query("select revision from public.course_catalog_state")
    ).rows[0].revision;
    const note = `internal-${crypto.randomUUID()}`,
      translated = "對照驗證" + crypto.randomUUID();
    expect(
      (
        await stack.request(`admin/courses/${record.id}/translations`, admin, "POST", {
          versionId: value.versionId,
          locale: "zh-TW",
          summary: translated,
          practicePrompt: "建立並檢查一個原創範例",
          completionCriteria: "記錄結果與限制",
          reviewNote: note,
        })
      ).status,
    ).toBe(200);
    expect((await search(translated)).data.map((c) => c.id)).toEqual([record.id]);
    expect(
      (
        await stack.request(
          `courses?${new URLSearchParams({ q: tag, cursor: translationCursor.nextCursor! })}`,
        )
      ).status,
    ).toBe(409);
    expect(
      (await stack.sql.query("select revision from public.course_catalog_state")).rows[0].revision,
    ).toBe(planRevisionBefore);
    const deletionCursor = await search(tag);
    expect(
      (
        await stack.request(`admin/courses/${record.id}/translations/remove`, admin, "POST", {
          versionId: value.versionId,
          locale: "zh-TW",
          reason: "Fixture translation removal",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await stack.request(
          `courses?${new URLSearchParams({ q: tag, cursor: deletionCursor.nextCursor! })}`,
        )
      ).status,
    ).toBe(409);
    expect((await search(translated)).data).toEqual([]);
    expect(
      (
        await stack.request(`admin/courses/${record.id}/translations`, admin, "POST", {
          versionId: value.versionId,
          locale: "zh-TW",
          summary: translated,
          practicePrompt: "建立並檢查一個原創範例",
          completionCriteria: "記錄結果與限制",
          reviewNote: note,
        })
      ).status,
    ).toBe(200);

    expect((await search(note)).data).toEqual([]);
    expect((await search(title + " 檢索")).data.map((c) => c.id)).toEqual([record.id]);
    expect((await search(title + " sql")).data).toEqual([]); // Prerequisites are not taught-skill matches.
    const ja = await course({ sourceId: policy, title: "検索拡張 " + title });
    expect((await search(title + " 検索拡張")).data.map((c) => c.id)).toEqual([ja.id]);
    const unpublished = `draft-${crypto.randomUUID()}`;
    const update = await stack.request(`admin/courses/${record.id}`, admin, "PATCH", {
      expectedRevision: record.revision,
      course: { ...record.draft, summary: unpublished },
    });
    expect(update.status).toBe(200);
    record.revision = (await update.json()).data.revision;
    expect((await search(unpublished)).data).toEqual([]);
    expect((await search(translated)).data.map((c) => c.id)).toEqual([record.id]);
    await transition(record, "review");
    await transition(record, "publish");
    expect((await search(translated)).data).toEqual([]);
    expect((await search(unpublished)).data.map((c) => c.id)).toEqual([record.id]);
    await transition(record, "retire");
    expect((await search(unpublished)).data).toEqual([]);
    const otherPolicy = await source(),
      revoked = `revoked-${crypto.randomUUID()}`;
    await course({ sourceId: otherPolicy, title: revoked });
    expect(
      (
        await stack.request(`admin/courses/sources/${otherPolicy}/status`, admin, "POST", {
          status: "revoked",
          reason: "Isolated fixture revocation",
        })
      ).status,
    ).toBe(200);
    expect((await search(revoked)).data).toEqual([]);
  });
  it("supports anonymous mobile search, reload, combined filters and three translated interfaces without private calls", async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({
          viewport: { width: 390, height: 844 },
          reducedMotion: "reduce",
        }),
        page = await context.newPage(),
        calls: string[] = [],
        writes: string[] = [];
      page.setDefaultTimeout(6000);
      page.on("request", (r) => {
        const path = new URL(r.url()).pathname;
        if (path.startsWith("/api/v1/") && !/^\/api\/v1\/(courses|skills)(\/|$)/.test(path))
          calls.push(path);
        if (["POST", "PATCH", "PATCH", "DELETE"].includes(r.method())) writes.push(path);
      });
      await page.goto(stack.origin + "/courses/?q=" + tag + "&job=keep-context#resources");
      const input = page.getByRole("searchbox", {
        name: "Search course titles, topics and skills",
        exact: true,
      });
      await webExpect(input).toHaveValue(tag);
      await webExpect(page.locator(".learning-card")).toHaveCount(20);
      await page.getByRole("button", { name: "Load more course resources", exact: true }).click();
      await webExpect(page.locator(".learning-card")).toHaveCount(21);
      await input.fill("  " + tag.toUpperCase() + "　 ");
      await input.press("Enter");
      await webExpect(page.locator(".learning-card")).toHaveCount(20);
      expect(new URL(page.url()).searchParams.get("q")).toBe(tag);
      await page.getByLabel("Course difficulty filter", { exact: true }).selectOption("Beginner");
      await webExpect(page.locator(".learning-card")).toHaveCount(11);
      await page.getByLabel("Time available", { exact: true }).selectOption("practice-30");
      expect(new URL(page.url()).searchParams.get("time")).toBe("practice-30");
      await page.reload();
      await webExpect(page.locator(".learning-card")).toHaveCount(11);
      await webExpect(page.getByLabel("Time available", { exact: true })).toHaveValue(
        "practice-30",
      );
      for (const [language, locale, label, trackHeading, themes] of [
        [
          "EN English",
          "en",
          "Search course titles, topics and skills",
          "DeepLearning.AI career tracks",
          ["Light theme", "Dark theme"],
        ],
        [
          "中文 繁體中文",
          "zh-TW",
          "搜尋課程名稱、主題與技能",
          "DeepLearning.AI 求職學習路線",
          ["淺色主題", "深色主題"],
        ],
        [
          "日本語 日本語",
          "ja",
          "コース名、トピック、スキルを検索",
          "DeepLearning.AI キャリア別学習コース",
          ["ライトテーマ", "ダークテーマ"],
        ],
      ] as const) {
        await page.getByRole("button", { name: language, exact: true }).click();
        await webExpect(page.locator("html")).toHaveAttribute("lang", locale);
        await webExpect(page.getByRole("searchbox", { name: label, exact: true })).toHaveValue(tag);
        await webExpect(page.getByRole("heading", { name: trackHeading })).toBeVisible();
        for (const theme of themes) {
          await page.getByRole("button", { name: theme, exact: true }).click();
          await page.evaluate(async () => {
            await Promise.allSettled(
              document
                .getAnimations()
                .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
                .map((a) => a.finished),
            );
          });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        }
      }
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      const topic = page.getByRole("button", { name: "Retrieval and RAG", exact: true });
      const filterResponse = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          response.ok() &&
          /^\/api\/v1\/courses\/?$/.test(url.pathname) &&
          url.search === "?skill=rag"
        );
      });
      await topic.press("Enter");
      await filterResponse;
      await webExpect(
        page.getByRole("heading", { name: "Reviewed course resources" }),
      ).toBeFocused();
      await webExpect(page.getByLabel("Course skill filter", { exact: true })).toHaveValue("rag");
      await webExpect(input).toHaveValue("");
      expect(new URL(page.url()).searchParams.get("skill")).toBe("rag");
      expect(new URL(page.url()).searchParams.has("q")).toBe(false);
      expect(new URL(page.url()).searchParams.has("difficulty")).toBe(false);
      await page.reload();
      await webExpect(page.getByLabel("Course skill filter", { exact: true })).toHaveValue("rag");
      await page.getByRole("button", { name: "Reset course filters", exact: true }).click();
      expect(new URL(page.url()).searchParams.has("skill")).toBe(false);
      expect(new URL(page.url()).searchParams.has("q")).toBe(false);
      expect(new URL(page.url()).searchParams.has("difficulty")).toBe(false);
      expect(new URL(page.url()).searchParams.get("job")).toBe("keep-context");
      expect(new URL(page.url()).hash).toBe("#resources");
      expect(calls).toEqual([]);
      expect(writes).toEqual([]);
    } finally {
      await browser.close();
    }
  });
});

it("publishes Japanese editorial course text and retains independent language drafts", async () => {
  const fixture = await course({ title: `Japanese editorial ${crypto.randomUUID()}` });
  const details = (await (await stack.request(`courses/${fixture.id}`)).json()).data;
  const summary = "検索の結果を比較する実践講座です。";
  const prompt = "引用のある検索結果を説明する。";
  const criteria = "結果と一つの制約を記録する。";
  const payload = {
    versionId: details.versionId,
    locale: "ja",
    summary,
    practicePrompt: prompt,
    completionCriteria: criteria,
    reviewNote: "Synthetic private Japanese editorial review",
  };
  const endpoint = `admin/courses/${fixture.id}/translations`;
  const member = await stack.member();
  expect((await stack.request(endpoint, member, "POST", payload)).status).toBe(403);
  expect(
    (await stack.request(endpoint, admin, "POST", { ...payload, versionId: crypto.randomUUID() }))
      .status,
  ).toBe(409);
  const browser = await chromium.launch();
  try {
    const session = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await session.addCookies(
      admin.cookie.split("; ").map((cookie) => {
        const split = cookie.indexOf("=");
        return { name: cookie.slice(0, split), value: cookie.slice(split + 1), url: stack.origin };
      }),
    );
    const page = await session.newPage();
    page.setDefaultTimeout(7_000);
    const [prepared] = preparedJapaneseCourses;
    let simulatedVersion: string = crypto.randomUUID();
    await page.route(
      (url) => url.pathname.replace(/\/$/, "") === `/api/v1/courses/${prepared.courseId}`,
      (route) =>
        route.fulfill({
          json: {
            data: {
              ...details,
              id: prepared.courseId,
              versionId: simulatedVersion,
              title: prepared.title,
              url: prepared.url,
              source: { ...details.source, isDemo: false },
              translations: {},
            },
          },
        }),
    );
    // Select this fixture through the real catalog API while keeping the administrator list deterministic.
    await page.route(/\/api\/v1\/courses\/?$/, (route) =>
      route.continue({
        url: `${stack.origin}/api/v1/courses/?${new URLSearchParams({ q: fixture.draft.title })}`,
      }),
    );
    await page.goto(`${stack.origin}/admin/`);
    const panel = page.locator('details[aria-label="Course translations"]');
    await panel.locator("summary").click();
    await panel.getByRole("button", { name: new RegExp(fixture.draft.title) }).click();
    const locale = panel.getByLabel("Translation language", { exact: true });
    const traditional = panel.getByLabel("Summary (Traditional Chinese)", { exact: true });
    await traditional.fill("尚未儲存的繁體中文草稿");
    await locale.selectOption("ja");
    await panel.getByLabel("Summary (Japanese)", { exact: true }).fill(summary);
    await panel.getByLabel("Practice prompt (Japanese)", { exact: true }).fill(prompt);
    await panel.getByLabel("Completion criteria (Japanese)", { exact: true }).fill(criteria);
    await panel.getByLabel("Review note", { exact: true }).fill(payload.reviewNote);
    await panel.getByRole("button", { name: "Save reviewed translation", exact: true }).click();
    await webExpect(panel.getByText("Translation saved.", { exact: true })).toBeVisible();
    await webExpect(locale).toBeEnabled();
    await locale.selectOption("zh-TW");
    await webExpect(locale).toHaveValue("zh-TW");
    await webExpect(traditional).toHaveValue("尚未儲存的繁體中文草稿");
    const preparedList = panel
      .locator("details")
      .filter({ hasText: "Prepared Japanese course drafts" });
    await preparedList.locator("summary").click();
    const preparedButton = preparedList.getByRole("button", { name: prepared.title, exact: true });
    await preparedButton.click();
    await webExpect(
      panel.getByText("The prepared draft targets a different published course version.", {
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(panel.getByLabel("Summary (Japanese)", { exact: true })).toHaveValue("");
    simulatedVersion = prepared.versionId;
    await preparedButton.click();
    const japanese = panel.getByLabel("Summary (Japanese)", { exact: true });
    await webExpect(japanese).toHaveValue(prepared.summary);
    await webExpect(panel.getByLabel("Review note", { exact: true })).toHaveValue("");
    await webExpect(
      panel.getByRole("button", { name: "Save reviewed translation", exact: true }),
    ).toBeDisabled();
    await japanese.fill("校正中の日本語の草稿");
    await preparedButton.click();
    await webExpect(japanese).toHaveValue("校正中の日本語の草稿");
    const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await visitor.goto(`${stack.origin}/courses/?${new URLSearchParams({ q: summary })}`);
    await visitor.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(visitor.getByText(summary, { exact: true })).toHaveAttribute("lang", "ja");
    await webExpect(
      visitor.getByRole("heading", { name: fixture.draft.title, exact: true }),
    ).toBeVisible();
    await webExpect(visitor.getByText(payload.reviewNote, { exact: true })).toHaveCount(0);
    const json = (await (await stack.request(`courses/${fixture.id}`)).json()).data;
    expect(json.translations.ja).toMatchObject({
      summary,
      practicePrompt: prompt,
      completionCriteria: criteria,
    });
    expect(json.translations["zh-TW"]).toBeUndefined();
    expect(JSON.stringify(json)).not.toContain(payload.reviewNote);
  } finally {
    await browser.close();
  }
});

it("takes a signed-out learner from a course topic to roles requiring the skill in a chosen location", async () => {
  const skill = `${prefix}-course-topic`;
  const expectedVersion = (await (await stack.request("skills")).json()).data.version;
  const created = await stack.request("admin/skills", admin, "POST", {
    id: skill,
    nameEn: "Course discovery fixture skill",
    nameZhTw: "課程篩選測試技能",
    description: "Authored course-to-job fixture skill",
    expectedVersion,
    reason: "Isolate the course discovery fixture",
  });
  expect(created.status).toBe(201);
  conceptIds.push(skill);
  const relevant = await job([skill], false, undefined, undefined, "Tokyo");
  const elsewhere = await job([skill], false, undefined, undefined, "Singapore");
  const unrelated = await job(["python"], false, undefined, undefined, "Tokyo");
  const review = await course({
    sourceId: await source(false),
    title: `Reviewed retrieval practice ${crypto.randomUUID()}`,
    skills: [skill],
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const writes: string[] = [];
    const courseReads: string[] = [];
    page.on("request", (request) => {
      if (["POST", "PATCH", "DELETE", "PUT"].includes(request.method()))
        writes.push(new URL(request.url()).pathname);
      if (/\/api\/v1\/courses\/?$/.test(new URL(request.url()).pathname))
        courseReads.push(request.url());
    });
    await page.goto(
      `${stack.origin}/courses/?${new URLSearchParams({ q: review.draft.title, skill })}`,
    );
    const card = page.locator(".learning-card").filter({ hasText: review.draft.title });
    const link = card.getByRole("link", { name: /^Find roles requiring / });
    await webExpect(link).toHaveAttribute("href", `/jobs/?requiredSkill=${skill}`);
    const before = courseReads.length;
    await page.getByLabel("Location for job links", { exact: true }).fill("東京");
    const destination = `/jobs/?${new URLSearchParams({ requiredSkill: skill, location: "東京" })}`;
    await webExpect(link).toHaveAttribute("href", destination);
    await webExpect(
      page.locator(".learning-actions > a").filter({ hasText: "Find roles requiring" }),
    ).toHaveAttribute("href", destination);
    expect(courseReads).toHaveLength(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await link.click();
    await webExpect(page).toHaveURL(`${stack.origin}${destination}`);
    await webExpect(page.getByLabel("Required skill", { exact: true })).toHaveValue(skill);
    await page.getByLabel("Search jobs", { exact: true }).fill(prefix);
    await page.getByRole("button", { name: "Search published roles", exact: true }).click();
    await webExpect(page.locator(`.catalog-job-card a[href="/roles/${relevant}/"]`)).toBeVisible();
    await webExpect(page.locator(`.catalog-job-card a[href="/roles/${unrelated}/"]`)).toHaveCount(
      0,
    );
    await webExpect(page.locator(`.catalog-job-card a[href="/roles/${elsewhere}/"]`)).toHaveCount(
      0,
    );
    expect(new URL(page.url()).searchParams.get("requiredSkill")).toBe(skill);
    expect(new URL(page.url()).searchParams.get("location")).toBe("東京");
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("opens a reviewed course exercise directly from the public course catalog", async () => {
  const relevantRole = await job(["content"], false, undefined, "mandatory", "Tokyo");
  const reviewed = await course({
    sourceId: await source(false),
    title: `Public course exercise ${crypto.randomUUID()}`,
    practice: {
      prompt: "Compare retrieval results for two queries.",
      completionCriteria: "Record a relevant passage and one retrieval failure.",
      minutes: 20,
    },
  });
  const versionId = courseSchema.parse(
    (await (await stack.request(`courses/${reviewed.id}`)).json()).data,
  ).versionId;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const requests: { method: string; path: string }[] = [];
    page.on("request", (request) => {
      requests.push({ method: request.method(), path: new URL(request.url()).pathname });
    });
    await page.goto(`${stack.origin}/courses/?${new URLSearchParams({ q: reviewed.draft.title })}`);
    const card = page.locator(".learning-card").filter({ hasText: reviewed.draft.title });
    const link = card.getByRole("link", { name: /^Practice with this course/ });
    const path = `/warmup/?course=${reviewed.id}&courseVersion=${versionId}`;
    await webExpect(link).toHaveAttribute("href", path);
    await page.getByLabel("Location for job links", { exact: true }).fill("Tokyo");
    await webExpect(link).toHaveAttribute("href", `${path}&jobLocation=Tokyo`);
    await link.click();
    await webExpect(page).toHaveURL(`${stack.origin}${path}&jobLocation=Tokyo`);
    const exercise = page.locator(".warmup-course-exercise");
    await webExpect(exercise).toContainText("Compare retrieval results for two queries.");
    await webExpect(exercise).toContainText("Record a relevant passage and one retrieval failure.");
    await webExpect(
      exercise.getByRole("link", { name: new RegExp(reviewed.draft.title) }),
    ).toHaveAttribute(
      "href",
      reviewed.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_practice",
    );
    await webExpect(exercise).toContainText("Hands-on practice · 20 min");
    await webExpect(
      page.getByRole("heading", { name: "Record your course exercise" }),
    ).toBeVisible();
    await webExpect(page.getByLabel("Choose a practice question")).toHaveCount(0);

    const evidence = page.getByLabel("Outcome and supporting evidence", { exact: true });
    await evidence.fill("The query with the product name returned a relevant passage.");
    const roles = exercise.getByRole("link", { name: /^Find roles requiring Content design/ });
    await webExpect(roles).toHaveAttribute("href", "/jobs/?requiredSkill=content&location=Tokyo");
    await webExpect(roles).toHaveAttribute("rel", "noopener noreferrer");
    const openRoles = page.waitForEvent("popup");
    await roles.click();
    const jobSearch = await openRoles;
    await webExpect(
      jobSearch.locator(`.catalog-job-card a[href="/roles/${relevantRole}/"]`),
    ).toBeVisible();
    await webExpect(evidence).toHaveValue(
      "The query with the product name returned a relevant passage.",
    );
    await jobSearch.close();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const exported = await readFile(await (await download).path(), "utf8");
    expect(exported).toContain(reviewed.draft.title);
    expect(exported).toContain("Record a relevant passage and one retrieval failure.");
    expect(exported).toContain("The query with the product name returned a relevant passage.");
    const reusableDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
    const reusable = JSON.parse(await readFile(await (await reusableDownload).path(), "utf8"));
    expect(reusable.question).toBe("Compare retrieval results for two queries.");
    expect(reusable.role).toBeNull();

    page.on("dialog", (dialog) => void dialog.accept());
    for (const invalid of [
      `${path}&course=${reviewed.id}`,
      `${path}&jobLocation=Tokyo&jobLocation=Taipei`,
      `/warmup/?course=${reviewed.id}&courseVersion=${crypto.randomUUID()}`,
    ]) {
      await page.goto(stack.origin + invalid);
      await webExpect(
        page.getByText("This course exercise is unavailable.", { exact: false }),
      ).toBeVisible();
      await webExpect(exercise).toHaveCount(0);
      await webExpect(evidence).toBeEnabled();
      await webExpect(page.getByLabel("Choose a practice question")).toBeVisible();
    }
    expect(requests.every(({ method }) => method === "GET")).toBe(true);
    expect(
      requests.some(({ path }) =>
        /\/api\/v1\/(learning-progress|learning-plans|interviews)(\/|$)/.test(path),
      ),
    ).toBe(false);
  } finally {
    await browser.close();
  }
});

it("offers older practice requirements only by choice and keeps radar and warm-up targets intact", async () => {
  const reviewed = await publishedPydanticCourse();
  const text = "Validate structured LLM outputs with Pydantic.";
  const role = await job(["agents"], false, text, "mandatory", "Kyoto");
  const item = publishedJobSchema.parse((await (await stack.request(`jobs/${role}`)).json()).data);
  const pageData = await (await stack.request("jobs?requiredSkill=agents")).json();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const lookups: string[] = [];
    const posting = "https://job-boards.greenhouse.io/example/jobs/91012";
    const checks: URL[] = [];
    const supported = { ...item, sources: [{ ...item.sources[0], url: posting }] };
    await page.route(/\/api\/v1\/jobs\/[^/]+\/availability\//, async (route) => {
      const url = new URL(route.request().url());
      checks.push(url);
      const status = checks.length === 1 ? "not-listed" : "listed";
      await route.fulfill({
        json: {
          data: {
            status,
            checkedAt: new Date().toISOString(),
            url: checks.length === 2 ? posting + "0" : posting,
          },
        },
      });
    });
    await page.route(/\/api\/v1\/jobs\/?\?/, async (route) => {
      const params = new URL(route.request().url()).searchParams;
      const strict = params.has("freshness");
      lookups.push(strict ? "strict" : "all");
      const demo = {
        ...item,
        id: crypto.randomUUID(),
        sources: [{ ...item.sources[0], isDemo: true }],
      };
      const missing = {
        ...item,
        id: crypto.randomUUID(),
        sources: [
          {
            ...item.sources[0],
            employerCheck: { status: "not-listed", checkedAt: new Date().toISOString() },
          },
        ],
      };
      await route.fulfill({ json: { ...pageData, data: strict ? [] : [demo, missing, supported] } });
    });
    await page.goto(stack.origin + "/courses/practice/validate-llm-output/");
    const panel = page.locator("details.learning-role-matches");
    await panel.locator("summary").click();
    const expand = panel.getByRole("button", { name: "Include roles without recent verification" });
    await webExpect(expand).toBeVisible();
    expect(lookups).toEqual(["strict", "strict"]);
    const radar = panel.getByRole("link", { name: "Use this topic in job radar" });
    const href = await radar.getAttribute("href");
    await expand.click();
    await webExpect(panel.getByRole("listitem")).toHaveCount(1);
    await webExpect(panel.getByText(text, { exact: true })).toBeVisible();
    await webExpect(panel).toContainText("Check the original posting before applying.");
    await webExpect(
      panel.getByRole("link", { name: "See all recently validated matches" }),
    ).toHaveCount(0);
    await webExpect(radar).toHaveAttribute("href", href!);
    await webExpect(
      panel.getByRole("link", { name: "Browse all roles for this topic" }),
    ).toHaveAttribute("href", "/jobs/?q=structured+output&sort=newest");
    const check = panel.getByRole("button", { name: /^Check the employer/ });
    await webExpect(check).toBeVisible();
    expect(checks).toHaveLength(0);
    await check.click();
    await webExpect(panel).toContainText("Posting was not found at the employer");
    await webExpect(panel.getByRole("link", { name: /^Find similar roles/ })).toBeVisible();
    await webExpect(panel.getByRole("link", { name: /^View original opening/ })).toHaveAttribute(
      "href",
      posting,
    );
    await check.click();
    await webExpect(panel).toContainText("Employer posting could not be checked");
    await check.click();
    await webExpect(panel).toContainText("Posting found at the employer");
    expect(checks).toHaveLength(3);
    for (const url of checks) {
      expect(url.pathname).toBe(`/api/v1/jobs/${role}/availability/`);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        version: item.versionId,
        source: item.sources[0].id,
      });
    }
    const warmup = panel.getByRole("link", { name: /^Practice this requirement/ });
    const target = new URL((await warmup.getAttribute("href"))!, stack.origin);
    expect(Object.fromEntries(target.searchParams)).toMatchObject({
      job: role,
      version: item.versionId,
      requirement: "0",
      course: reviewed.id,
      topic: "structured-llm-outputs",
      workSample: "1",
    });
    await panel.getByRole("button", { name: "Return to recently verified roles" }).click();
    await webExpect(panel).toContainText("No recent related job results were found.");
    await webExpect(panel.getByRole("listitem")).toHaveCount(0);
    expect(lookups).toEqual(["strict", "strict", "all", "all", "strict", "strict"]);
    await expand.click();
    await webExpect(panel).toContainText("Posting found at the employer");
    expect(checks).toHaveLength(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});

it("serves a canonical project brief with a direct link to the reviewed course and matching roles", async () => {
  const reviewed = await publishedPydanticCourse();
  const courseVersion = courseSchema.parse(
    (await (await stack.request(`courses/${reviewed.id}`)).json()).data,
  ).versionId;
  const preciseRequirement = "Validate structured outputs from LLMs with Pydantic.";
  const role = await job([], false, preciseRequirement, "mandatory", "Osaka");
  const broadRole = await job(
    ["agents"],
    false,
    "Maintain production agent workflows.",
    "mandatory",
    "Sydney",
  );
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now(), freshness='current' where job_id=any($1::uuid[])",
    [[role, broadRole]],
  );
  const route = "/courses/practice/validate-llm-output/";
  const response = await fetch(stack.origin + route, {
    headers: { "user-agent": "Googlebot" },
  });
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain(`rel="canonical" href="https://rolefoundry.vercel.app${route}"`);
  expect(html).toContain("Build an LLM output validation work sample");
  expect(html).toContain("Interview rehearsal question");
  const sitemap = await fetch(stack.origin + "/sitemap.xml");
  expect(sitemap.status).toBe(200);
  expect(await sitemap.text()).toContain(`<loc>https://rolefoundry.vercel.app${route}</loc>`);
  expect((await fetch(stack.origin + "/courses/practice/unknown-sample/")).status).toBe(404);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(6000);
    const writes: string[] = [];
    const roleQueries: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.method() !== "GET" && url.pathname.startsWith("/api/v1/"))
        writes.push(url.pathname);
      if (!request.redirectedFrom() && url.pathname.replace(/\/$/, "") === "/api/v1/jobs") {
        roleQueries.push(url.searchParams.get("q") ?? url.searchParams.get("requiredSkill") ?? "");
      }
    });
    await page.goto(stack.origin + "/courses/?q=Pydantic");
    const card = page.locator("article.learning-card").filter({
      has: page.getByRole("heading", { name: pydanticWorkflowsCourse.title, exact: true }),
    });
    await card.getByText("Practice outcome", { exact: true }).click();
    await card.getByRole("link", { name: "Preview the interview project", exact: true }).click();
    await webExpect(page).toHaveURL(stack.origin + route);
    const action = page.getByRole("link", { name: "Start the interview project" });
    await webExpect(action).toHaveAttribute(
      "href",
      `/warmup/?course=${reviewed.id}&courseVersion=${courseVersion}&workSample=1`,
    );
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(page.getByRole("link", { name: "開始面試作品練習" })).toBeVisible();
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await webExpect(
      page.getByRole("link", { name: /^Open official course outline/ }),
    ).toHaveAttribute("href", `https://www.deeplearning.ai${pydanticWorkflowsCourse.path}`);
    expect(roleQueries).toEqual([]);
    const related = page.locator("details.learning-role-matches");
    await related.locator("summary").click();
    const exact = related.getByRole("listitem").first();
    await webExpect(exact.getByText(preciseRequirement, { exact: true })).toBeVisible();
    const apply = exact.getByRole("link", { name: /^Practice this requirement/ });
    const target = new URL((await apply.getAttribute("href"))!, stack.origin);
    expect(Object.fromEntries(target.searchParams)).toMatchObject({
      job: role,
      requirement: "0",
      course: reviewed.id,
      courseVersion,
      topic: "structured-llm-outputs",
      workSample: "1",
    });
    const popupRequest = page.waitForEvent("popup");
    await apply.click();
    const popup = await popupRequest;
    await popup.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(
      popup.getByRole("heading", { name: "Compare JSON parsing and strict validation" }),
    ).toBeVisible();
    await popup.close();
    const broad = related.getByRole("listitem").filter({
      has: page.locator(`a[href="/roles/${broadRole}/"]`),
    });
    const broadTarget = new URL(
      (await broad.getByRole("link", { name: /^Practice this requirement/ }).getAttribute("href"))!,
      stack.origin,
    );
    expect(Object.fromEntries(broadTarget.searchParams)).toMatchObject({
      job: broadRole,
      course: reviewed.id,
      courseVersion,
      skill: "agents",
      workSample: "1",
    });
    expect(roleQueries.sort()).toEqual(["agents", "structured output"]);
    await action.click();
    await webExpect(page.getByRole("region", { name: "Reviewed course exercise" })).toBeVisible();

    const published = publishedJobSchema.parse(
      (await (await stack.request(`jobs/${role}`)).json()).data,
    );
    const parameters = new URLSearchParams({
      job: role,
      version: published.versionId,
      requirement: "0",
    });
    await page.goto(`${stack.origin}/roles/${broadRole}/`);
    await webExpect(
      page.getByRole("link", { name: "Build a project for this requirement" }),
    ).toHaveCount(0);
    await page.goto(`${stack.origin}/roles/${role}/`);
    const namedRequirement = page.getByRole("group", { name: preciseRequirement, exact: true });
    const project = namedRequirement.getByRole("link", {
      name: "Build a project for this requirement",
    });
    await webExpect(project).toHaveAttribute("href", `${route}?${parameters}`);
    await project.click();
    const sourceRequirement = page.getByRole("region", {
      name: "Requirement from the job posting",
    });
    await webExpect(sourceRequirement.getByText(preciseRequirement, { exact: true })).toBeVisible();
    await webExpect(
      sourceRequirement.getByRole("link", { name: "View this requirement in the posting" }),
    ).toHaveAttribute("href", `/roles/${role}/#requirement-${published.versionId}-0`);
    await webExpect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, follow",
    );
    const practised = page.getByRole("link", { name: "Practise the selected requirement" });
    const exactHref = `/warmup/?${parameters}&course=${reviewed.id}&courseVersion=${courseVersion}&topic=structured-llm-outputs&workSample=1`;
    await webExpect(practised).toHaveAttribute("href", exactHref);
    await page.goto(`${stack.origin}${route}?${parameters}&utm_source=shared`);
    await webExpect(sourceRequirement).toBeVisible();
    await webExpect(practised).toHaveAttribute("href", exactHref);
    await practised.click();
    const generalMock = page.getByRole("link", { name: "AI mock interview · sign in required" });
    const targetedMock = page.getByRole("link", {
      name: "Mock interview for this requirement · Opens in a new tab",
      exact: true,
    });
    await webExpect(generalMock).toHaveAttribute("href", "/interviews/");
    await webExpect(targetedMock).toHaveCount(0);
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "Compare JSON parsing and strict validation" }),
    ).toBeVisible();

    const evidence = page.getByLabel("Outcome and supporting evidence", { exact: true });
    await evidence.fill("I tested one synthetic rejection and recorded the fallback.");
    await webExpect(targetedMock).toHaveAttribute("href", `/interviews/?${parameters}`);
    const [interview] = await Promise.all([page.waitForEvent("popup"), targetedMock.click()]);
    await webExpect(interview).toHaveURL(`${stack.origin}/interviews/?${parameters}`);
    await interview.getByRole("link", { name: "Sign in to practice this requirement" }).click();
    await webExpect(interview).toHaveURL(
      `${stack.origin}/account/?returnInterviewRequirement=1&${parameters}`,
    );
    await interview.close();
    await webExpect(evidence).toHaveValue(
      "I tested one synthetic rejection and recorded the fallback.",
    );
    await page.getByLabel("Focus on one published requirement", { exact: true }).selectOption("");
    await webExpect(generalMock).toHaveAttribute("href", "/interviews/");
    await webExpect(targetedMock).toHaveCount(0);
    page.once("dialog", (dialog) => dialog.accept());

    const stale = new URLSearchParams(parameters);
    stale.set("version", crypto.randomUUID());
    await page.goto(`${stack.origin}${route}?${stale}`);
    await webExpect(
      page.getByText(
        "The linked job requirement is unavailable. You can still use the project brief.",
      ),
    ).toBeVisible();
    await webExpect(sourceRequirement).toHaveCount(0);
    await webExpect(page.getByRole("link", { name: "Start the interview project" })).toBeVisible();
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("previews Pydantic simulation results after sign-in without saving or carrying private practice notes", async () => {
  await publishedPydanticCourse();
  const member = await stack.member();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(path);
    });
    await page.goto(`${stack.origin}/courses/?q=Pydantic`);
    await page
      .getByRole("link", { name: "Build an interview work sample · Pydantic for LLM Workflows" })
      .click();
    const lab = page.getByRole("region", { name: "Compare JSON parsing and strict validation" });
    await lab.getByLabel("Synthetic JSON payload").fill(
      '{"ticket_id":"T-129","queue":"technical","urgent":false,"private_note":"private input"}',
    );
    await lab.getByRole("button", { name: "Check this payload" }).click();
    await lab.getByRole("button", { name: "Compare all six examples" }).click();
    const notes = page.getByLabel("Outcome and supporting evidence", { exact: true });
    await notes.fill("Personal rehearsal notes");
    const preview = lab.getByRole("link", { name: "Preview results in your portfolio" });
    page.once("dialog", (dialog) => dialog.dismiss());
    await preview.click();
    await webExpect(notes).toHaveValue("Personal rehearsal notes");
    page.once("dialog", (dialog) => dialog.accept());
    await preview.click();
    const portfolioUrl = `${stack.origin}/skills/?draft=structured-output#capability-evidence`;
    await webExpect(page).toHaveURL(portfolioUrl);
    const signIn = page.getByRole("link", { name: "Sign in to your account" });
    await webExpect(signIn).toHaveAttribute("href", "/account/?returnWorkSample=structured-output");
    await signIn.click();
    await page.getByLabel("Email address").fill(member.email);
    await page.getByRole("button", { name: "Send sign-in code" }).click();
    await page.getByLabel("Sign-in code").fill(await stack.mailCode(member));
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    await webExpect(page).toHaveURL(portfolioUrl);
    await webExpect(page.getByLabel("Context", { exact: true })).toHaveValue("");
    const review = page.getByText("Review warm-up contents", { exact: true });
    await webExpect(review).toBeVisible();
    await webExpect(page.getByText(/5 of 6 parsed as JSON/)).toBeVisible();
    await webExpect(page.getByText("Browser simulation using fictional support tickets.")).toBeVisible();
    await webExpect(page.getByText(/private input|Personal rehearsal notes/)).toHaveCount(0);
    expect(writes.filter((path) => !path.startsWith("/api/v1/identity/"))).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("finds recently validated structured-output roles and opens the exact requirement in a new rehearsal", async () => {
  const exercise = await publishedPydanticCourse();
  const requirement = "Validate structured outputs from LLMs with Pydantic.";
  const generic = "Maintain production agent workflows.";
  const exactRole = await job([], false, requirement, "mandatory", "Toronto");
  const genericRole = await job(["agents"], false, generic, "mandatory", "Toronto");
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now(), freshness='current' where job_id=any($1::uuid[])",
    [[exactRole, genericRole]],
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const queries: URL[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (!request.redirectedFrom() && url.pathname.replace(/\/$/, "") === "/api/v1/jobs")
        queries.push(url);
    });
    await page.goto(`${stack.origin}/courses/?q=Pydantic&jobLocation=Toronto`);
    await page
      .getByRole("link", { name: "Build an interview work sample · Pydantic for LLM Workflows" })
      .click();
    const notes = page.getByLabel("Outcome and supporting evidence", { exact: true });
    const privateNote = "Keep this evidence in the original rehearsal.";
    await notes.fill(privateNote);
    expect(queries).toEqual([]);
    const panel = page.locator("details.learning-role-matches");
    await panel.getByText("Find roles using structured LLM outputs", { exact: true }).click();
    const matches = panel.getByRole("listitem");
    await webExpect(matches).toHaveCount(2);
    await webExpect(matches.first()).toContainText(requirement);
    await webExpect(matches.last()).toContainText(generic);
    expect(
      queries.map((url) => url.searchParams.get("requiredSkill") ?? url.searchParams.get("q")),
    ).toEqual(["agents", "structured output"]);
    expect(
      queries.every(
        (url) =>
          url.searchParams.get("location") === "Toronto" &&
          url.searchParams.get("freshness") === "recent-validation",
      ),
    ).toBe(true);
    const broadLink = matches.last().getByRole("link", { name: /^Practice this requirement/ });
    const broadTarget = new URL((await broadLink.getAttribute("href"))!, stack.origin);
    expect(broadTarget.searchParams.get("job")).toBe(genericRole);
    expect(broadTarget.searchParams.get("course")).toBeNull();
    const exactLink = matches.first().getByRole("link", { name: /^Practice this requirement/ });
    const exactTarget = new URL((await exactLink.getAttribute("href"))!, stack.origin);
    expect(exactTarget.searchParams.get("job")).toBe(exactRole);
    expect(exactTarget.searchParams.get("course")).toBe(exercise.id);
    expect(exactTarget.searchParams.get("topic")).toBe("structured-llm-outputs");
    expect(exactTarget.searchParams.get("workSample")).toBe("1");
    const opened = page.waitForEvent("popup");
    await exactLink.click();
    const warmup = await opened;
    await warmup.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(
      warmup.getByRole("heading", { name: "Compare JSON parsing and strict validation" }),
    ).toBeVisible();
    await webExpect(
      warmup.getByLabel("Outcome and supporting evidence", { exact: true }),
    ).toHaveValue("");
    await webExpect(notes).toHaveValue(privateNote);
  } finally {
    await browser.close();
  }
});

it("connects a published SQL analytics requirement to a dataset-backed work sample", async () => {
  const requirement = "Build weekly reporting with SQL joins and verify counts.";
  const role = await job([], false, requirement, "mandatory", "Tokyo");
  const matchingRequirement = "Write SQL joins and audit duplicate keys.";
  const matchingRole = await job(["sql"], false, matchingRequirement, "mandatory", "Toronto");
  await stack.sql.query(
    "update public.job_sources set last_validated_at=now(), freshness='current' where job_id=$1",
    [matchingRole],
  );
  const resource = await publishedAnalyticsCourse();
  const dataset = "https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page";
  const learner = await stack.member();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/courses/`);
    await page
      .getByRole("button", { name: "Find the supporting course for Build a Data Analyst SQL report" })
      .click();
    const catalogLink = page.locator(".learning-card").getByRole("link", {
      name: "Build an interview work sample · Data Analytics",
    });
    await webExpect(catalogLink).toHaveAttribute(
      "href",
      new RegExp(`course=${resource.id}&.*workSample=1$`),
    );
    await catalogLink.click();
    const guide = page.locator(".warmup-course-exercise");
    await webExpect(guide).toContainText("Course 4, Module 4");
    const portfolio = page.getByRole("link", { name: /^Prepare portfolio draft/ });
    await webExpect(portfolio).toHaveAttribute(
      "href",
      "/skills/?draft=work-sample#capability-evidence",
    );
    await webExpect(portfolio).toHaveAttribute("target", "_blank");
    const evidenceField = page.getByLabel("Outcome and supporting evidence");
    await evidenceField.fill("I kept this evidence in the original practice tab.");
    const opened = page.waitForEvent("popup");
    await portfolio.click();
    const profile = await opened;
    const signIn = profile.getByRole("link", { name: "Sign in to your account" });
    await webExpect(signIn).toHaveAttribute("href", "/account/?returnWorkSample=1");
    await signIn.click();
    await webExpect(profile).toHaveURL(`${stack.origin}/account/?returnWorkSample=1`);
    await webExpect(
      profile.getByText("After signing in, you can continue to your portfolio draft."),
    ).toBeVisible();
    await webExpect(
      profile.getByRole("link", { name: "Return to your portfolio draft" }),
    ).toHaveCount(0);
    await profile.getByLabel("Email address").fill(learner.email);
    await profile.getByRole("button", { name: "Send sign-in code" }).click();
    await profile.getByLabel("Sign-in code").fill(await stack.mailCode(learner));
    await profile.getByRole("button", { name: "Verify and sign in" }).click();
    await webExpect(profile).toHaveURL(
      `${stack.origin}/skills/?draft=work-sample#capability-evidence`,
    );
    await webExpect(profile.getByLabel("Evidence type")).toHaveValue("portfolio-reference");
    await webExpect(profile.getByLabel("Context", { exact: true })).toHaveValue("");
    await webExpect(profile.getByLabel("Portfolio URL")).toHaveValue("");
    await webExpect(evidenceField).toHaveValue(
      "I kept this evidence in the original practice tab.",
    );
    await profile.close();
    await evidenceField.fill("");
    const sourceLink = guide.getByRole("link", { name: /NYC Taxi and Limousine Commission/ });
    await webExpect(sourceLink).toHaveAttribute("href", dataset);
    await webExpect(sourceLink).toHaveAttribute("rel", "noopener noreferrer");
    const joinPractice = guide.getByRole("link", { name: /^Practice validating a SQL join/ });
    await webExpect(joinPractice).toHaveAttribute("href", "/courses/sql-join-check/");
    await webExpect(joinPractice).toHaveAttribute("rel", "noopener noreferrer");
    const openedJoin = page.waitForEvent("popup");
    await joinPractice.click();
    const join = await openedJoin;
    await webExpect(
      join.getByRole("heading", { name: "Practice validating a SQL join" }),
    ).toBeVisible();
    const matches = join.locator(".learning-role-matches");
    const lookup = join.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        url.pathname.replace(/\/$/, "") === "/api/v1/jobs" &&
        url.searchParams.get("requiredSkill") === "sql"
      );
    });
    await matches.locator(":scope > summary").click();
    const query = new URLSearchParams(new URL((await lookup).url()).search);
    expect(query.get("freshness")).toBe("recent-validation");
    expect(query.get("limit")).toBe("3");
    await webExpect(matches.locator(`a[href="/roles/${matchingRole}/"]`)).toBeVisible();
    await webExpect(matches.getByText(matchingRequirement, { exact: true })).toBeVisible();
    await webExpect(
      matches.getByRole("link", { name: "See all recently validated matches" }),
    ).toHaveAttribute("href", "/jobs/?requiredSkill=sql&sort=newest&freshness=recent-validation");
    const matchingItem = matches.getByRole("listitem").filter({
      has: join.locator(`a[href="/roles/${matchingRole}/"]`),
    });
    const relatedWarmup = matchingItem.getByRole("link", { name: /^Practice this requirement/ });
    await webExpect(relatedWarmup).toHaveAttribute(
      "href",
      new RegExp(`^/warmup/\\?job=${matchingRole}&version=[a-f0-9-]+&requirement=0$`),
    );
    await relatedWarmup.click();
    await webExpect(join.locator(".warmup-role-offer")).toContainText(matchingRequirement);
    await join.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(join.getByLabel("Focus on one published requirement")).toHaveValue("0");
    await join.close();
    const sqlDownload = page.waitForEvent("download");
    await guide.getByRole("link", { name: "Download SQL starter" }).click();
    const starter = await sqlDownload;
    expect(starter.suggestedFilename()).toBe("rolefoundry-taxi-starter.sql");
    const script = await readFile(await starter.path(), "utf8");
    expect(script).toContain("LEFT JOIN taxi_zones");
    expect(script).toContain("rolefoundry-pickups-by-borough-hour.csv");

    await page.goto(`${stack.origin}/roles/${role}/`);
    const preview = page.locator("details.public-role-learning");
    await preview.getByText("Courses for required skills", { exact: true }).click();
    const roleLink = preview.getByRole("link", { name: /^Build an interview work sample/ });
    await webExpect(roleLink).toHaveAttribute("href", /topic=sql-analytics&workSample=1$/);
    await roleLink.click();
    await webExpect(page).toHaveURL(/topic=sql-analytics&workSample=1$/);
    await page.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(page.getByRole("heading", { name: "Rehearse your work sample" })).toBeVisible();
    await webExpect(page.getByLabel("Choose a practice question")).toHaveCount(0);
    await webExpect(guide.getByRole("link", { name: /^Find roles requiring SQL/ })).toHaveAttribute(
      "href",
      "/jobs/?requiredSkill=sql&location=Tokyo",
    );
    await webExpect(guide).toContainText(
      "How did you check that the join did not inflate trip counts",
    );
    await page
      .getByLabel("Outcome and supporting evidence")
      .fill("I measured the unmatched pickup zones.");
    const downloaded = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const notes = await readFile(await (await downloaded).path(), "utf8");
    expect(notes).toContain(dataset);
    expect(notes).toContain(requirement);
    expect(notes).toContain("I measured the unmatched pickup zones.");
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(
      guide.getByRole("link", { name: "SQL テンプレートをダウンロード" }),
    ).toBeVisible();
    await webExpect(
      guide.getByRole("heading", { name: "データアナリスト向けの SQL レポートを作る" }),
    ).toBeVisible();
  } finally {
    await browser.close();
  }
});

it("opens a role's reviewed skill courses and original exercise as a signed-out visitor", async () => {
  const realSource = await source(false);
  const role = await job(["rag"], false, undefined, undefined, "Tokyo");
  const matching = await course({
    sourceId: realSource,
    title: "Authored matching RAG practice course",
    skills: ["rag"],
    practice: {
      prompt: "Evaluate three document-search results.",
      completionCriteria: "Record which passage supports each result.",
      minutes: 15,
    },
  });
  const courseVersion = (await (await stack.request(`courses/${matching.id}`)).json()).data
    .versionId;
  const japanesePrompt = "文書検索の結果を三つ評価する。";
  expect(
    (
      await stack.request(`admin/courses/${matching.id}/translations`, admin, "POST", {
        versionId: courseVersion,
        locale: "ja",
        summary: "文書検索を評価する実践講座です。",
        practicePrompt: japanesePrompt,
        completionCriteria: "各結果を裏付ける箇所を記録する。",
        reviewNote: "Synthetic Japanese warm-up fixture",
      })
    ).status,
  ).toBe(200);
  const unrelated = await course({
    sourceId: realSource,
    title: "Authored unrelated learning fixture",
    skills: ["content"],
  });
  const demo = await course({ title: "Authored demo RAG fixture", skills: ["rag"] });
  const draft = await course(
    {
      sourceId: realSource,
      title: "Authored unpublished RAG fixture",
      skills: ["rag"],
    },
    false,
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const requests: URL[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/v1/")) requests.push(url);
    });
    await page.goto(`${stack.origin}/roles/${role}/`);
    const section = page.locator("details.public-role-learning");
    await webExpect(
      section.getByText("Courses for required skills", { exact: true }),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
    await section.getByText("Courses for required skills", { exact: true }).click();
    const reviewed = section.getByRole("link", { name: /^Authored matching RAG practice course/ });
    await webExpect(reviewed).toHaveAttribute(
      "href",
      matching.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_learning",
    );
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await webExpect(
      section.getByText("Evaluate three document-search results.", { exact: true }),
    ).toBeVisible();
    for (const record of [unrelated, demo, draft])
      await webExpect(section.getByText(record.draft.title, { exact: false })).toHaveCount(0);
    const practice = section.getByRole("link", { name: "Practice this requirement", exact: true });
    await webExpect(practice).toHaveAttribute(
      "href",
      /\/warmup\/\?job=.*&version=.*&requirement=0$/,
    );
    expect(requests.length).toBeGreaterThan(0);
    expect(
      requests.every(
        (url) =>
          /^\/api\/v1\/courses\/?$/.test(url.pathname) && url.searchParams.get("skill") === "rag",
      ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const explore = section.getByRole("link", { name: /^Explore .* courses$/ });
    const coursePath = "/courses/?skill=rag&jobLocation=Tokyo";
    await webExpect(explore).toHaveAttribute("href", coursePath);
    const coursePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await coursePage.goto(new URL(coursePath, stack.origin).href);
    const chosenLocation = coursePage.getByLabel("Location for job links", { exact: true });
    await webExpect(chosenLocation).toHaveValue("Tokyo");
    const toJobs = coursePage
      .locator(".course-job-search")
      .getByRole("link", { name: /^Find roles requiring/ });
    await webExpect(toJobs).toHaveAttribute("href", "/jobs/?requiredSkill=rag&location=Tokyo");
    await chosenLocation.fill("Singapore");
    await webExpect(toJobs).toHaveAttribute("href", "/jobs/?requiredSkill=rag&location=Singapore");
    expect(new URL(coursePage.url()).searchParams.has("jobLocation")).toBe(false);
    await coursePage.close();
    const week = section.locator("details.comparison-week");
    await week.getByText("This week’s study plan", { exact: true }).click();
    await week.getByLabel("Time you have this week").selectOption("30");
    await webExpect(week.locator("li")).toHaveCount(1);
    const weeklyPractice = week.getByRole("link", { name: "Practice this requirement" });
    await webExpect(weeklyPractice).toHaveAttribute(
      "href",
      new RegExp(`requirement=0&course=${matching.id}&courseVersion=[a-f\\d-]+&skill=rag$`),
    );
    await webExpect(
      week.getByRole("link", { name: "Mock interview for this role" }),
    ).toHaveAttribute("href", `/interviews/?job=${role}`);
    const studyDownload = page.waitForEvent("download");
    await week.getByRole("button", { name: "Download this week’s plan" }).click();
    expect((await studyDownload).suggestedFilename()).toBe("rolefoundry-weekly-study.txt");
    await week.getByText("This week’s study plan", { exact: true }).click();
    const coursePractice = section.getByRole("link", {
      name: "Practice with this course · Authored matching RAG practice course",
      exact: true,
    });
    await coursePractice.click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    const exerciseUrl = new URL(page.url());
    expect(exerciseUrl.pathname).toBe("/warmup/");
    expect(exerciseUrl.searchParams.get("job")).toBe(role);
    expect(exerciseUrl.searchParams.get("requirement")).toBe("0");
    expect(exerciseUrl.searchParams.get("course")).toBe(matching.id);
    expect(exerciseUrl.searchParams.get("courseVersion")).toMatch(/^[a-f\d-]{36}$/);
    expect(exerciseUrl.searchParams.get("skill")).toBe("rag");
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    const exercise = page.locator(".warmup-course-exercise");
    await webExpect(exercise).toContainText("Evaluate three document-search results.");
    await webExpect(exercise).toContainText("Record which passage supports each result.");
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(exercise.getByText(japanesePrompt, { exact: true })).toHaveAttribute(
      "lang",
      "ja",
    );
  } finally {
    await browser.close();
  }
});

it("carries the scheduled lesson exercise from comparison to warm-up and rejects another lesson", async () => {
  const roles = [await job(["python"], false), await job(["python"], false)];
  const reviewedSource = await source(false);
  const shorterCourses = await Promise.all(
    [20, 40].map((officialMinutes) =>
      course({
        sourceId: reviewedSource,
        skills: ["python"],
        officialMinutes,
      }),
    ),
  );
  const reviewed = await publishedPythonCourse();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/compare/?jobs=${roles.join(",")}`);
    const comparison = page.locator("details.comparison-learning");
    await comparison.locator(":scope > summary").click();
    const week = comparison.locator("details.comparison-week");
    await week.locator(":scope > summary").click();
    await week.getByLabel("Time you have this week").selectOption("30");
    await webExpect(week).toContainText("Hands-on practice · 25 min");
    await webExpect(week.locator('a[href^="https://www.deeplearning.ai/"]')).toHaveAttribute(
      "href",
      reviewed.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=weekly_study",
    );
    await webExpect(week).toContainText("Using files in Python");
    const prompt = "Write a Python script that summarizes a text file.";
    await webExpect(week).toContainText(prompt);
    await webExpect(week).not.toContainText(reviewed.draft.practice.prompt);
    await week.getByRole("link", { name: "Practice this requirement" }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("course")).toBe(reviewed.id);
    expect(url.searchParams.get("lesson")).toBe("python-file-handling");
    await page.getByRole("button", { name: "Use this role for practice" }).click();
    const exercise = page.locator(".warmup-course-exercise");
    await webExpect(exercise).toContainText(prompt);
    await webExpect(exercise).toContainText("Using files in Python");
    await webExpect(
      exercise.getByRole("link", { name: /^DeepLearning.AI course Q&A/ }),
    ).toHaveAttribute(
      "href",
      "https://community.deeplearning.ai/c/short-course-q-a/ai-python-for-beginners-sc/533",
    );
    await webExpect(exercise).not.toContainText(reviewed.draft.practice.prompt);
    await page.locator("#warmup-context").fill("I tested a short UTF-8 text file.");
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const download = await downloading;
    const text = await readFile(await download.path(), "utf8");
    expect(text).toContain("Using files in Python");
    expect(text).toContain(prompt);
    expect(text).not.toContain(reviewed.draft.practice.prompt);
    url.searchParams.set("lesson", "sql-database-connection");
    const fallback = await browser.newPage();
    await fallback.goto(url.href);
    await fallback.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(fallback.locator(".warmup-course-exercise")).toContainText(
      reviewed.draft.practice.prompt,
    );
    await webExpect(fallback.locator(".warmup-course-exercise")).not.toContainText(
      "Connecting to a SQL Database",
    );
    const learner = await stack.member();
    const tracked = await stack.request(
      "applications",
      learner,
      "POST",
      { jobId: roles[0] },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(tracked.status).toBe(201);
    const applicationId = (await tracked.json()).data.id;
    const trackerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await trackerContext.addCookies(
      learner.cookie.split("; ").map((cookie) => {
        const split = cookie.indexOf("=");
        return { name: cookie.slice(0, split), value: cookie.slice(split + 1), url: stack.origin };
      }),
    );
    const trackedPlan = await trackerContext.newPage();
    const listing = /\/api\/v1\/courses\/?\?skill=python$/;
    await trackedPlan.route(listing, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const ordered = [...shorterCourses, reviewed].map(({ id }) =>
        body.data.find((entry: { id: string }) => entry.id === id),
      );
      expect(ordered.every(Boolean)).toBe(true);
      await route.fulfill({ response, json: { ...body, data: ordered, nextCursor: null } });
    });
    await trackedPlan.route(
      listing,
      (route) =>
        route.fulfill({
          status: 503,
          json: { error: { code: "RF_UNAVAILABLE", message: "Temporary local test failure" } },
        }),
      { times: 1 },
    );
    await trackedPlan.goto(
      `${stack.origin}/applications/?application=${applicationId}#application-study`,
    );
    const panel = trackedPlan.getByRole("region", {
      name: "DeepLearning.AI practice for this role",
    });
    await webExpect(panel).toBeFocused();
    const plan = panel.locator("details.comparison-week");
    await webExpect(plan).not.toHaveAttribute("open", "");
    await plan.locator("summary").click();
    await trackedPlan.getByRole("button", { name: "Retry course suggestions" }).click();
    await plan.getByLabel("Time you have this week").selectOption("30");
    await webExpect(plan).toContainText("Using files in Python");
    await webExpect(plan).toContainText("Hands-on practice · 25 min");
    await webExpect(plan.getByRole("link", { name: "Practice this requirement" })).toHaveAttribute(
      "href",
      new RegExp(
        `&lesson=python-file-handling&fromApplication=${applicationId}&studyExercise=.*python-file-handling$`,
      ),
    );
    await plan.getByRole("link", { name: "Practice this requirement" }).click();
    await trackedPlan.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(trackedPlan.locator(".warmup-course-exercise")).toContainText(prompt);
    const exerciseNotes = trackedPlan.getByLabel("Outcome and supporting evidence");
    await exerciseNotes.fill("The script handled empty and missing files separately.");
    const portfolioDownload = trackedPlan.waitForEvent("download");
    await trackedPlan.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
    const downloadedFile = await (await portfolioDownload).path();
    const exported = JSON.parse(await readFile(downloadedFile, "utf8"));
    expect(exported.course).toEqual({
      title: reviewed.draft.title,
      lesson: "Using files in Python",
    });
    expect(JSON.stringify(exported)).not.toContain(applicationId);
    const opened = trackedPlan.waitForEvent("popup");
    await trackedPlan.getByRole("link", { name: /^Prepare portfolio draft/ }).click();
    const portfolio = await opened;
    await portfolio.getByText("Review a saved warm-up draft", { exact: true }).click();
    await portfolio.getByLabel("Warm-up draft file").setInputFiles(downloadedFile);
    const reference = `Practice resource: ${reviewed.draft.title} · Using files in Python`;
    await webExpect(portfolio.getByText(reference, { exact: true })).toBeVisible();
    await portfolio.getByRole("button", { name: "Use this warm-up draft" }).click();
    await webExpect(portfolio.getByLabel("Context", { exact: true })).toHaveValue(
      `${reference}\n\nOutcome and supporting evidence\nThe script handled empty and missing files separately.`,
    );
    await webExpect(portfolio.getByLabel("Portfolio URL")).toHaveValue("");
    await webExpect(exerciseNotes).toHaveValue(
      "The script handled empty and missing files separately.",
    );
    await portfolio.close();
    await trackedPlan.getByRole("button", { name: "Mark exercise complete", exact: true }).click();
    await webExpect(trackedPlan.getByText("Exercise complete", { exact: true })).toBeVisible();
    trackedPlan.on("dialog", (dialog) => void dialog.accept());
    await trackedPlan
      .getByRole("link", { name: "Back to tracked application", exact: true })
      .click();
    await webExpect(trackedPlan).toHaveURL(
      `${stack.origin}/applications/?application=${applicationId}#application-study`,
    );
    await webExpect(panel).toBeVisible();
    await plan.locator("summary").click();
    await webExpect(plan.getByRole("checkbox", { name: /^Exercise complete/ })).toBeChecked();
  } finally {
    await browser.close();
  }
});

it("opens the reviewed course exercise for a named, untagged requirement", async () => {
  const requirement = "Benchmark serving performance with vLLM.";
  const role = await job([], false, requirement);
  const matching = await publishedVllmCourse();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/roles/${role}/`);
    const section = page.locator("details.public-role-learning");
    await section.getByText("Courses for required skills", { exact: true }).click();
    await webExpect(section.getByText(requirement, { exact: true })).toBeVisible();
    await webExpect(
      section.getByRole("link", { name: /^Fast & Efficient LLM Inference with vLLM/ }),
    ).toHaveAttribute(
      "href",
      matching.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_learning",
    );
    await section.getByRole("link", { name: /^Practice with this course/ }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("course")).toBe(matching.id);
    expect(url.searchParams.get("topic")).toBe("vllm");
    expect(url.searchParams.get("lesson")).toBe("inference-benchmark");
    expect(url.searchParams.has("skill")).toBe(false);
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(
      "Compare two serving configurations on the same requests.",
    );
    await webExpect(page.locator('.warmup-course-exercise a[href="/courses/vllm-benchmark/"]')).toBeVisible();
    // Older links without a lesson still use the reviewed course-level exercise.
    url.searchParams.delete("lesson");
    await page.goto(url.href);
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(
      "Compare two serving configurations.",
    );
    url.searchParams.set("topic", "pytorch");
    await page.goto(url.href);
    await webExpect(
      page.getByText("This course exercise is unavailable.", { exact: false }),
    ).toBeVisible();
  } finally {
    await browser.close();
  }
});

it.each([
  {
    requirement: "Build LLM regression tests for versioned prompts.",
    topic: "llm-regression-testing",
    title: "Automated Testing for LLMOps",
    path: "automated-testing-llmops",
    lesson: "model-graded-evals",
    lessonName: "Automating Model-Graded Evals",
    skill: "evaluation",
    prompt: "Grade five synthetic answers against a fixed rubric.",
    practiceMinutes: 23,
  },
  {
    requirement: "維護向量嵌入並檢查搜尋結果。",
    topic: "embedding-models",
    title: "Embedding Models: from Architecture to Implementation",
    path: "embedding-models-from-architecture-to-implementation",
    lesson: "rag-embeddings",
    lessonName: "Using embeddings in RAG",
    skill: "rag",
    prompt: "Run the same five search queries with keyword search and embedding search.",
    practiceMinutes: 25,
  },
  {
    requirement: "Use spec-driven development for customer tools.",
    topic: "feature-validation",
    title: "Spec-Driven Development with Coding Agents",
    path: "spec-driven-development-with-coding-agents",
    lesson: "feature-validation",
    lessonName: "Feature validation",
    skill: "product",
    prompt: "Turn a sample feature request into three acceptance criteria.",
    practiceMinutes: 26,
    sample: {
      title: "Test an AI feature against its specification",
      translatedTitle: "依規格驗收 AI 功能",
      criteria: "Add a new boundary test",
      question: "Which test exposed a requirement",
    },
  },
  {
    requirement: "Implement RAG query routing.",
    topic: "rag-query-routing",
    title: "Building Agentic RAG with LlamaIndex",
    path: "building-agentic-rag-with-llamaindex",
    lesson: "rag-query-routing",
    lessonName: "Router Query Engine",
    skill: "rag",
    prompt: "Label six questions for either document lookup or summarization.",
    practiceMinutes: 21,
  },
  {
    requirement: "Own RAG evaluation on a fixed benchmark.",
    topic: "rag-evaluation",
    title: "Building and Evaluating Advanced RAG",
    path: "building-evaluating-advanced-rag",
    lesson: "advanced-rag-pipeline",
    lessonName: "Advanced RAG Pipeline",
    skill: "rag",
    prompt: "Run six questions against two retrieval settings on the same toy document collection.",
    practiceMinutes: 15,
    sample: {
      title: "Build a RAG evaluation report",
      translatedTitle: "製作 RAG 評估報告",
      criteria: "supporting citations",
      question: "When did your retrieval change help or hurt",
    },
  },
  {
    requirement: "Develop LLM products with agent loops, and evals for service changes.",
    topic: "agent-evaluation",
    title: "Evaluating AI Agents",
    path: "evaluating-ai-agents",
    lesson: "agent-evaluation",
    lessonName: "Adding structure to your evaluations",
    skill: "evaluation",
    prompt: "Evaluate two versions of one agent step on five fixed cases.",
    practiceMinutes: 23,
    sample: {
      title: "Build an agent evaluation report",
      translatedTitle: "製作 AI Agent 評估報告",
      criteria: "one before-and-after trace",
      question: "Which failure did you fix first",
    },
  },
  {
    requirement: "Build with LLMs: prompts, structured outputs, tool calling, agent loops, and evals.",
    topic: "structured-llm-outputs",
    title: "Pydantic for LLM Workflows",
    path: "pydantic-for-llm-workflows",
    lesson: "validate-llm-output",
    lessonName: "Validating LLM responses",
    skill: "agents",
    prompt: "Compare a JSON parser with a strict schema on the same fictional support tickets.",
    practiceMinutes: 15,
    sample: {
      title: "Build an LLM output validation work sample",
      translatedTitle: "製作 LLM 輸出驗證作品",
      criteria: "the fallback",
      question: "Which response was valid JSON but unsafe to route",
    },
  },
])("hands off a reviewed lesson for $topic even without skill tags", async (entry) => {
  if (entry.topic === "structured-llm-outputs") await publishedAgentEvaluationCourse();
  const role = await job([], false, entry.requirement);
  const resource =
    entry.topic === "agent-evaluation"
      ? await publishedAgentEvaluationCourse()
      : entry.topic === "structured-llm-outputs"
        ? await publishedPydanticCourse()
        : await course({
            sourceId: await source(false),
            title: entry.title,
            url: `https://www.deeplearning.ai/courses/${entry.path}`,
            skills: [entry.skill],
          });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/roles/${role}/#role-weekly-study`);
    const plan = page.locator("#role-weekly-study");
    await plan.getByLabel("Time you have this week").selectOption("30");
    await webExpect(plan).toContainText(entry.lessonName);
    await webExpect(plan).toContainText(entry.prompt);
    await webExpect(plan).toContainText(`Hands-on practice · ${entry.practiceMinutes} min`);
    if (entry.topic === "structured-llm-outputs") {
      const allCourses = page.locator(".public-role-learning .role-learning-topic");
      await webExpect(allCourses.getByRole("link", { name: /^Evaluating AI Agents/ })).toBeVisible();
      await webExpect(
        allCourses.getByRole("link", { name: /^Pydantic for LLM Workflows/ }),
      ).toBeVisible();
    }
    if (entry.topic === "agent-evaluation" || entry.topic === "llm-regression-testing") {
      const expectedCase = entry.topic === "agent-evaluation" ? "support-agent" : "coding-agent";
      const otherCase = expectedCase === "support-agent" ? "coding-agent" : "support-agent";
      const link = page.getByRole("link", { name: "Rehearse this skill with an interview briefing" });
      await link.click();
      await webExpect(page).toHaveURL(/\/courses\/interview-briefing\/\?/);
      const briefing = new URL(page.url());
      expect(briefing.pathname).toBe("/courses/interview-briefing/");
      expect(briefing.searchParams.get("job")).toBe(role);
      expect(briefing.searchParams.get("case")).toBe(expectedCase);
      const selection = page.getByLabel("Choose an interview case");
      const requirement = page.getByRole("region", { name: "Prepare for this job requirement" });
      await webExpect(selection).toHaveValue(expectedCase);
      await webExpect(requirement).toContainText(entry.requirement);
      await webExpect(
        requirement.getByRole("link", { name: "Practice this requirement" }),
      ).toHaveCount(0);
      await selection.selectOption(otherCase);
      await webExpect(requirement).toHaveCount(0);
      await selection.selectOption(expectedCase);
      await webExpect(requirement).toContainText(entry.requirement);
      const stale = new URL(briefing);
      stale.searchParams.set("version", crypto.randomUUID());
      await page.goto(stale.href);
      await webExpect(page.getByText(/This job requirement is no longer available/)).toBeVisible();
      await webExpect(requirement).toHaveCount(0);
      await webExpect(selection).toHaveValue(expectedCase);
      await page.goto(briefing.href);
      await requirement.getByRole("link", { name: "Return to this role" }).click();
      await webExpect(page).toHaveURL(`${stack.origin}/roles/${role}/#role-weekly-study`);
      await webExpect(plan).toContainText(entry.lessonName);
    }
    if (entry.topic === "llm-regression-testing") {
      await page.getByRole("link", { name: "Practice LLM regression testing" }).click();
      const worksheet = page.getByRole("region", { name: "LLM regression worksheet" });
      await webExpect(worksheet).toContainText("Baseline: 2 of 4 pass. Candidate: 3 of 4 pass.");
      const context = page.getByRole("region", { name: "Prepare for this job requirement" });
      await webExpect(context).toContainText(entry.requirement);
      await worksheet.getByRole("radio", { name: "Hold the release" }).check();
      await worksheet.getByRole("button", { name: "Check release decision" }).click();
      await webExpect(context.getByRole("link", { name: "Practice this requirement" }))
        .toHaveAttribute("href", /&requirement=0&llmRegression=hold$/);
      await context.getByRole("link", { name: "Practice this requirement" }).click();
      await webExpect(page.locator(".warmup-role-offer")).toContainText(entry.requirement);
      await page.getByText("Preview simulated LLM regression results", { exact: true }).click();
      await webExpect(page.getByText(/Your decision: Hold the release/)).toBeVisible();
      await page.goto(`${stack.origin}/roles/${role}/#role-weekly-study`);
      await webExpect(plan).toContainText(entry.lessonName);
    }
    if (entry.topic === "rag-evaluation") {
      const path = plan.getByRole("link", { name: "Build a RAG portfolio project" });
      await webExpect(path).toHaveAttribute("href", /^\/courses\/rag-project\/\?job=/);
      await path.click();
      await webExpect(page.locator("#rag-portfolio-path")).toBeVisible();
      await webExpect(page.locator("#rag-portfolio-path")).toContainText(entry.lessonName);
      const project = new URL(page.url());
      expect(project.searchParams.get("job")).toBe(role);
      const roleContext = page.getByRole("region", { name: "Prepare for this job requirement" });
      await webExpect(roleContext).toContainText(entry.requirement);
      const practice = roleContext.getByRole("link", { name: "Practice this requirement" });
      await webExpect(practice).toHaveAttribute(
        "href",
        `/warmup/?job=${role}&version=${project.searchParams.get("version")}&requirement=0`,
      );
      await practice.click();
      await webExpect(page.locator(".warmup-role-offer")).toContainText(entry.requirement);
      await page.getByRole("button", { name: "Use this role for practice" }).click();
      await webExpect(page.getByLabel("Focus on one published requirement")).toHaveValue("0");
      await page.goto(project.href);
      await roleContext.getByRole("link", { name: "Return to this role" }).click();
      await webExpect(page).toHaveURL(`${stack.origin}/roles/${role}/#role-weekly-study`);
      await webExpect(plan).toHaveAttribute("open", "");

      const stale = new URL(project);
      stale.searchParams.set("version", crypto.randomUUID());
      await page.goto(stale.href);
      await webExpect(page.locator("#rag-portfolio-path")).toBeVisible();
      await webExpect(page.getByText(/This job requirement is no longer available/)).toBeVisible();
      await webExpect(roleContext).toHaveCount(0);
      await page.goto(`${stack.origin}/roles/${role}/#role-weekly-study`);
      await webExpect(plan).toContainText(entry.lessonName);
    }
    await plan.getByRole("link", { name: "Practice this requirement" }).click();
    await webExpect(page).toHaveURL(/\/warmup\//);
    const url = new URL(page.url());
    expect(url.searchParams.get("course")).toBe(resource.id);
    expect(url.searchParams.get("topic")).toBe(entry.topic);
    expect(url.searchParams.get("lesson")).toBe(entry.lesson);
    await page.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(entry.prompt);
    url.searchParams.set("lesson", "python-file-handling");
    await page.goto(url.href);
    await page.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(
      resource.draft.practice.prompt,
    );
    await webExpect(page.locator(".warmup-course-exercise")).not.toContainText(entry.prompt);
    if (entry.sample) {
      const { sample } = entry;
      await page.goto(`${stack.origin}/roles/${role}/#role-weekly-study`);
      const buildSample = plan.getByRole("link", { name: "Build an interview work sample" });
      await webExpect(buildSample).toHaveAttribute("href", /workSample=1/);
      await buildSample.click();
      await webExpect(page).toHaveURL(/\/warmup\//);
      expect(new URL(page.url()).searchParams.get("topic")).toBe(entry.topic);
      await page.getByRole("button", { name: "Use this role for practice" }).click();
      const exercise = page.locator(".warmup-course-exercise");
      await webExpect(exercise.getByRole("heading", { name: sample.title })).toBeVisible();
      await webExpect(exercise).toContainText(sample.criteria);
      await webExpect(exercise).toContainText(sample.question);
      if (entry.topic === "structured-llm-outputs") {
        const starter = exercise.getByRole("link", { name: "Download Python validation starter" });
        await webExpect(starter).toHaveAttribute(
          "href",
          "/resources/rolefoundry-structured-output-starter.py",
        );
        const saving = page.waitForEvent("download");
        await starter.click();
        const downloaded = await saving;
        const attachment = await readFile(await downloaded.path(), "utf8");
        expect(attachment).toContain('ConfigDict(extra="forbid", strict=True)');
        expect(attachment).toContain("unexpected_action");
      }
      const evidence = page.getByLabel("Outcome and supporting evidence");
      await evidence.fill("I recorded the failed cases before changing the baseline.");
      const transfer = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
      const draft = JSON.parse(await readFile(await (await transfer).path(), "utf8"));
      expect(draft.question).toContain(sample.question);
      expect(draft.role.title).toBeTruthy();
      await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
      await webExpect(
        exercise.getByRole("heading", { name: sample.translatedTitle }),
      ).toBeVisible();
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await webExpect(evidence).toHaveValue(
        "I recorded the failed cases before changing the baseline.",
      );
      page.on("dialog", (dialog) => void dialog.accept());

      await page.goto(`${stack.origin}/courses/`);
      await page
        .getByRole("region", { name: "Interview projects", exact: true })
        .getByRole("button", { name: `Find the supporting course for ${sample.title}`, exact: true })
        .click();
      expect(new URL(page.url()).searchParams.get("q")).toBe(entry.title);
      const catalogLink = page
        .locator(".learning-card")
        .filter({ has: page.getByRole("heading", { name: entry.title, exact: true }) })
        .getByRole("link", { name: /^Build an interview work sample/ });
      await webExpect(catalogLink).toHaveAttribute(
        "href",
        new RegExp(`course=${resource.id}&.*workSample=1$`),
      );
      await catalogLink.click();
      await webExpect(exercise.getByRole("heading", { name: sample.title })).toBeVisible();
      const invalid = new URL(page.url());
      invalid.searchParams.append("workSample", "1");
      await page.goto(invalid.href);
      await webExpect(
        page.getByText("This course exercise is unavailable.", { exact: false }),
      ).toBeVisible();
      await webExpect(exercise).toHaveCount(0);
    }
  } finally {
    await browser.close();
  }
});

it("labels a preferred voice requirement and opens its exact course exercise", async () => {
  const requirement = "Experience building voice agents with speech recognition";
  const role = await job([], false, requirement, "preferred");
  const matching = await course({
    sourceId: await source(false),
    title: "Building Live Voice Agents test fixture",
    url: "https://www.deeplearning.ai/courses/building-live-voice-agents-with-googles-adk",
    skills: ["agents"],
    practice: {
      prompt: "Test a voice assistant during a tool timeout.",
      completionCriteria: "Record one failed conversation and the recovery.",
      minutes: 15,
    },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/roles/${role}/`);
    const section = page.locator("details.public-role-learning");
    await section.getByText("Courses for this role", { exact: true }).click();
    await webExpect(section.getByText("Preferred by the employer", { exact: true })).toBeVisible();
    await webExpect(section.getByText(requirement, { exact: true })).toBeVisible();
    await section.getByRole("link", { name: /^Practice with this course/ }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("course")).toBe(matching.id);
    expect(url.searchParams.get("topic")).toBe("voice-agents");
    expect(url.searchParams.get("lesson")).toBe("first-voice-agent");
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(
      "Run a voice agent on three synthetic requests.",
    );
  } finally {
    await browser.close();
  }
});

it("prioritizes courses for skills shared by compared roles without a private session", async () => {
  const realSource = await source(false);
  const first = await job(["python", "rag"], false);
  const second = await job(["python", "rag", "sql"], false);
  const third = await job(["rag"], false);
  const demo = await job(["sql"], true);
  const matching = await course({
    sourceId: realSource,
    title: "Authored course for shared retrieval skills",
    skills: ["rag"],
    officialMinutes: 25,
    practice: {
      prompt: "Compare retrieved passages for a shared question.",
      completionCriteria: "Keep the best passage and the reason you chose it.",
      minutes: 15,
    },
  });
  const published = await stack.request(`courses/${matching.id}`);
  expect(published.status).toBe(200);
  const fixture = courseSchema.parse((await published.json()).data);
  const secondRoleResponse = await stack.request(`jobs/${second}`);
  expect(secondRoleResponse.status).toBe(200);
  const secondRole = (await secondRoleResponse.json()).data;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const requests: { path: string; skill: string | null; method: string }[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/v1/")) {
        requests.push({
          path: url.pathname,
          skill: url.searchParams.get("skill"),
          method: request.method(),
        });
      }
    });
    const ragCourseRequest = /\/api\/v1\/courses\/?\?skill=rag$/;
    // Reuse the public response across navigations, including the signed-in saved roles visit.
    const catalog = await stack.request("courses?skill=rag");
    expect(catalog.status).toBe(200);
    const result = coursePageSchema.parse(await catalog.json());
    await page.route(ragCourseRequest, (route) =>
      route.fulfill({ json: { ...result, data: [fixture], nextCursor: null } }),
    );
    await page.route(
      ragCourseRequest,
      (route) =>
        route.fulfill({
          status: 503,
          json: { error: { code: "RF_UNAVAILABLE", message: "Fixture lookup failed" } },
        }),
      { times: 1 },
    );
    await page.goto(`${stack.origin}/compare/?jobs=${[first, second, third].join(",")}`);
    const section = page.locator("details.comparison-learning");
    const summary = section.locator(":scope > summary");
    await webExpect(summary).toHaveText("Study for multiple roles");
    expect(requests).toEqual([]);
    await summary.click();
    const topics = section.locator(".comparison-learning-topic");
    await webExpect(topics).toHaveCount(2);
    await webExpect(topics.nth(0)).toContainText("Required by 3 of 3 available roles");
    await webExpect(topics.nth(1)).toContainText("Required by 2 of 3 available roles");
    await webExpect(
      topics.nth(0).getByText("Course suggestions could not be checked for this skill."),
    ).toBeVisible();
    const retried = page.waitForResponse(
      (response) => ragCourseRequest.test(response.url()) && response.ok(),
    );
    await section.getByRole("button", { name: "Retry course suggestions" }).click();
    await retried;
    await webExpect(
      section.getByRole("link", { name: /Authored course for shared retrieval skills/ }),
    ).toHaveAttribute(
      "href",
      matching.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_comparison",
    );
    await webExpect(
      topics.nth(0).getByText("Compare retrieved passages for a shared question."),
    ).toBeVisible();
    const practice = topics.nth(0).getByRole("link", { name: "Practice this requirement" });
    const href = new URL((await practice.getAttribute("href"))!, stack.origin);
    expect(href.pathname).toBe("/warmup/");
    expect(href.searchParams.get("job")).toBe(first);
    expect(href.searchParams.get("requirement")).toBe("0");
    expect(href.searchParams.get("version")).toMatch(/^[a-f\d-]{36}$/);
    const retrievalTarget = section.getByRole("combobox", {
      name: "Role for RAG & retrieval practice",
    });
    await webExpect(retrievalTarget).toHaveValue(first);
    await retrievalTarget.selectOption(second);
    const selectedPractice = new URL((await practice.getAttribute("href"))!, stack.origin);
    expect(selectedPractice.searchParams.get("job")).toBe(second);
    expect(selectedPractice.searchParams.get("version")).toBe(secondRole.versionId);
    expect(selectedPractice.searchParams.get("requirement")).toBe("0");
    const week = section.locator("details.comparison-week");
    await week.locator("summary").click();
    const budget = week.getByLabel("Time you have this week");
    await webExpect(week.locator(".comparison-week-steps > li")).toHaveCount(2);
    await budget.selectOption("30");
    await webExpect(week.locator(".comparison-week-steps > li")).toHaveCount(1);
    await webExpect(week).toContainText("Study a section · 15 min");
    await webExpect(week).toContainText("Hands-on practice · 15 min");
    await webExpect(week).toContainText("Required by 3 of 3 available roles");
    await webExpect(week).toContainText("Keep the best passage and the reason you chose it.");
    await webExpect(week).toContainText("Interview rehearsal question");
    const exerciseHref = new URL(
      (await week.getByRole("link", { name: "Practice this requirement" }).getAttribute("href"))!,
      stack.origin,
    );
    expect(exerciseHref.searchParams.get("job")).toBe(second);
    expect(exerciseHref.searchParams.get("version")).toBe(secondRole.versionId);
    expect(exerciseHref.searchParams.get("course")).toBe(matching.id);
    expect(exerciseHref.searchParams.get("courseVersion")).toMatch(/^[a-f\d-]{36}$/);
    expect(exerciseHref.searchParams.get("skill")).toBe("rag");
    const waitingForDownload = page.waitForEvent("download");
    await week.getByRole("button", { name: "Download this week’s plan" }).click();
    const download = await waitingForDownload;
    expect(download.suggestedFilename()).toBe("rolefoundry-weekly-study.txt");
    const contents = await readFile(await download.path(), "utf8");
    expect(contents).toContain(matching.draft.url);
    expect(contents).toContain(exerciseHref.href);
    expect(contents).toContain(`Practice for ${secondRole.title}`);
    expect(contents).toContain("Compare retrieved passages for a shared question.");
    expect(contents).toContain("Keep the best passage and the reason you chose it.");
    expect(contents).toMatch(/How did you use .*what did you measure/);
    expect(
      requests.every(
        ({ path, skill, method }) =>
          /^\/api\/v1\/courses\/?$/.test(path) &&
          ["python", "rag"].includes(skill ?? "") &&
          method === "GET",
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(summary).toHaveText("準備多個職缺");
    await webExpect(week.locator("summary")).toHaveText("本週學習計畫");
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(summary).toHaveText("複数の求人に向けた学習");
    await page.evaluate(async () => {
      await Promise.allSettled(
        document
          .getAnimations()
          .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
          .map((animation) => animation.finished),
      );
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.goto(`${stack.origin}/compare/?jobs=${[first, demo].join(",")}`);
    await webExpect(page.locator("details.comparison-learning")).toHaveCount(0);

    await page.getByRole("button", { name: "EN English", exact: true }).click();
    const staleExercise = new URL(exerciseHref);
    staleExercise.searchParams.set("courseVersion", crypto.randomUUID());
    await page.goto(staleExercise.href);
    await webExpect(
      page.getByText(
        "This course exercise is unavailable. You can still practice the role requirement.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.getByLabel("Focus on one published requirement")).toHaveValue("0");
    await webExpect(page.locator(".warmup-course-exercise")).toHaveCount(0);

    await page.goto(exerciseHref.href);
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    const exercise = page.locator(".warmup-course-exercise");
    await webExpect(
      exercise.getByRole("heading", { name: "Reviewed course exercise" }),
    ).toBeVisible();
    await webExpect(
      exercise.getByText("Compare retrieved passages for a shared question."),
    ).toBeVisible();
    await webExpect(
      exercise.getByText("Keep the best passage and the reason you chose it."),
    ).toBeVisible();
    const evidence = page.getByLabel("Outcome and supporting evidence", { exact: true });
    await webExpect(evidence).toHaveValue("");
    await evidence.fill("I checked three passages and recorded the two that supported the claim.");
    const waitingForEvidence = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this practice", exact: true }).click();
    const exported = await readFile(await (await waitingForEvidence).path(), "utf8");
    expect(exported).toContain("Keep the best passage and the reason you chose it.");
    expect(exported).toContain(
      "\nOutcome and supporting evidence\nI checked three passages and recorded the two that supported the claim.",
    );
    await page.getByLabel("Focus on one published requirement").selectOption("");
    await webExpect(exercise).toHaveCount(0);
    await webExpect(evidence).toHaveValue(
      "I checked three passages and recorded the two that supported the claim.",
    );
    expect(requests.every(({ method }) => method === "GET")).toBe(true);

    const learner = await stack.member();
    for (const id of [first, second, third]) {
      expect((await stack.request(`bookmarks/${id}`, learner, "PUT", {})).status).toBe(200);
    }
    await context.addCookies(
      learner.cookie.split("; ").map((cookie) => {
        const split = cookie.indexOf("=");
        return { name: cookie.slice(0, split), value: cookie.slice(split + 1), url: stack.origin };
      }),
    );
    await page.goto(`${stack.origin}/jobs/`);
    await page.getByRole("button", { name: "My saved roles" }).click();
    const saved = page.locator(".catalog-results article");
    await webExpect(saved).toHaveCount(3);
    const compare = saved.getByRole("checkbox", { name: /^Compare / });
    await compare.nth(0).check();
    await compare.nth(1).check();
    const study = page.getByRole("link", { name: "Find courses for selected roles" });
    const target = new URL((await study.getAttribute("href"))!, stack.origin);
    const selected = target.searchParams.get("jobs")!.split(",");
    expect(selected).toHaveLength(2);
    expect(selected.every((id) => [first, second, third].includes(id))).toBe(true);
    await compare.nth(0).uncheck();
    await webExpect(study).toHaveCount(0);
    await compare.nth(0).check();
    await study.click();
    await webExpect(page).toHaveURL(/&study=1#shared-role-study$/);
    await webExpect(section).toHaveJSProperty("open", true);
    await webExpect(
      section.getByRole("link", { name: /Authored course for shared retrieval skills/ }),
    ).toHaveAttribute(
      "href",
      matching.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_comparison",
    );
  } finally {
    await browser.close();
  }
});

it.each([
  {
    requirement: "Apply prompt engineering to ticket triage.",
    title: "ChatGPT Prompt Engineering for Developers",
    sitePath: "/courses/chatgpt-prompt-eng",
    skills: ["prompting"],
    link: "Compare three prompts on ten tickets",
    exercisePath: "/courses/prompt-benchmark/",
    worksheet: "Prompt comparison worksheet",
  },
  {
    requirement: "Deliver an AI prototype for real users.",
    title: "AI for Everyone",
    sitePath: "/courses/ai-for-everyone",
    skills: ["product"],
    link: "Decide whether to launch an AI pilot",
    exercisePath: "/courses/ai-product-pilot/",
    worksheet: "AI product pilot worksheet",
  },
  {
    requirement: "Compare recommendation systems on a time-based split.",
    title: "Machine Learning Specialization",
    sitePath: "/specializations/machine-learning",
    skills: ["python", "evaluation"],
    link: "Compare two recommenders",
    exercisePath: "/courses/recommendation-review/",
    worksheet: "Did we recommend the next track?",
    chooseRanking: true,
  },
  {
    requirement: "Monitor deployed ML models for concept drift.",
    title: "Machine Learning in Production",
    sitePath: "/courses/machine-learning-in-production",
    skills: ["evaluation", "automation"],
    link: "Practice monitoring a model rollout",
    exercisePath: "/courses/ml-monitoring/",
    worksheet: "ML monitoring worksheet",
    chooseRollout: true,
  },
  {
    requirement: "Build and maintain reliable batch data pipelines.",
    title: "Data Engineering",
    sitePath: "/specializations/data-engineering",
    skills: ["python", "sql"],
    link: "Practice replaying a data pipeline",
    exercisePath: "/courses/data-pipeline-replay/",
    worksheet: "Data pipeline replay worksheet",
    chooseReplay: true,
  },
  {
    requirement: "Benchmark vLLM under representative platform traffic.",
    title: "Fast & Efficient LLM Inference with vLLM",
    sitePath: vllmCoursePath,
    skills: ["evaluation"],
    link: "Compare LLM inference configurations",
    exercisePath: "/courses/vllm-benchmark/",
    worksheet: "Fictional inference benchmark",
  },
  {
    requirement: "Evaluate AI agents against held-out traces before release.",
    title: "Evaluating AI Agents",
    sitePath: "/courses/evaluating-ai-agents",
    skills: ["evaluation", "agents"],
    link: "Practice evaluating AI agents",
    exercisePath: "/courses/agent-evaluation/",
    worksheet: "Agent trace worksheet",
    chooseTraceLabels: true,
  },
])("connects $title to the exact requirement and focused warm-up", async (entry) => {
  const role = await job([], false, entry.requirement);
  if (entry.chooseTraceLabels) {
    await publishedAgentEvaluationCourse();
  } else if (entry.chooseRollout) {
    await publishedProductionMLCourse();
  } else if (entry.sitePath === vllmCoursePath) {
    await publishedVllmCourse();
  } else {
    await course({
      sourceId: await source(false),
      title: entry.title,
      url: `https://www.deeplearning.ai${entry.sitePath}`,
      skills: entry.skills,
    });
  }
  const alternateRequirement = "Audit SQL event counts after retries.";
  const alternateRole = entry.chooseReplay
    ? await job(["sql"], false, alternateRequirement, "mandatory", "Toronto")
    : undefined;
  if (alternateRole) {
    await stack.sql.query(
      "update public.job_sources set last_validated_at=now(), freshness='current' where job_id=$1",
      [alternateRole],
    );
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/roles/${role}/#role-weekly-study`);
    const suggestion = page.locator(".role-learning-topic").filter({ hasText: entry.requirement });
    await webExpect(
      suggestion.getByRole("heading", { name: entry.title, exact: false }).getByRole("link"),
    ).toBeVisible();
    const exercise = suggestion.getByRole("link", { name: entry.link });
    if (!entry.chooseTraceLabels) {
      const direct = page.getByRole("group", { name: entry.requirement, exact: true })
        .getByRole("link", { name: "Try a practice scenario" });
      await webExpect(direct).toHaveAttribute("href", (await exercise.getAttribute("href"))!);
    }
    await exercise.click();
    const worksheet = page.getByRole("region", { name: entry.worksheet });
    await webExpect(worksheet).toBeVisible();
    const project = new URL(page.url());
    expect(project.pathname).toBe(entry.exercisePath);
    expect(project.searchParams.get("job")).toBe(role);

    const context = page.getByRole("region", { name: "Prepare for this job requirement" });
    await webExpect(context).toContainText(entry.requirement);
    await webExpect(context.getByRole("link", { name: "Return to this role" })).toHaveAttribute(
      "href",
      `/roles/${role}/#role-weekly-study`,
    );
    const warmup = context.getByRole("link", { name: "Practice this requirement" });
    const warmupHref =
      `/warmup/?job=${role}&version=${project.searchParams.get("version")}&requirement=0`;
    await webExpect(warmup).toHaveAttribute("href", warmupHref);
    if (entry.chooseRanking) {
      await worksheet.getByLabel(/investigate new listeners/).check();
      await worksheet.getByRole("button", { name: "Check my rollout decision" }).click();
      await webExpect(warmup).toHaveAttribute("href", warmupHref + "&ranking=3-hold");
    }
    if (entry.chooseRollout) {
      for (const [index, choice] of ["continue", "hold", "rollback"].entries()) {
        await worksheet.getByLabel(`Decision for window ${index + 1}`).selectOption(choice);
      }
      await worksheet.getByRole("button", { name: "Check rollout decisions" }).click();
      await webExpect(warmup).toHaveAttribute(
        "href",
        `${warmupHref}&rollout=continue%2Chold%2Crollback`,
      );
    }
    if (entry.chooseReplay) {
      await worksheet.getByRole("radio", { name: "Upsert only a newer version" }).check();
      await webExpect(warmup).toHaveAttribute("href", `${warmupHref}&replay=versioned`);
    }
    if (alternateRole) {
      const matches = page.locator("details.learning-role-matches");
      await matches.locator(":scope > summary").click();
      const matchingItem = matches.getByRole("listitem").filter({
        has: page.locator(`a[href="/roles/${alternateRole}/"]`),
      });
      const matchedWarmup = matchingItem.getByRole("link", { name: /^Practice this requirement/ });
      const alternateHref = (await matchedWarmup.getAttribute("href"))!;
      expect(new URL(alternateHref, stack.origin).searchParams.get("replay")).toBe("versioned");
      const matched = await browser.newPage({ viewport: { width: 390, height: 844 } });
      try {
        await matched.goto(stack.origin + alternateHref);
        await webExpect(matched.locator(".warmup-role-offer")).toContainText(alternateRequirement);
        await matched.getByRole("button", { name: "Use this role for practice" }).click();
        await matched.getByText("Preview simulated replay results", { exact: true }).click();
        await webExpect(matched.getByText(/After retry: 3 rows, 29 units/)).toBeVisible();
      } finally {
        await matched.close();
      }
    }
    if (entry.chooseTraceLabels) {
      for (const [index, choice] of ["route", "argument", "pass", "pass"].entries()) {
        await worksheet.getByLabel(`First issue in trace ${index + 1}`).selectOption(choice);
      }
      await worksheet.getByRole("button", { name: "Check trace labels" }).click();
      await webExpect(warmup).toHaveAttribute(
        "href",
        `${warmupHref}&traceReview=route%2Cargument%2Cpass%2Cpass`,
      );
    }
    await warmup.click();
    await webExpect(page.locator(".warmup-role-offer")).toContainText(entry.requirement);
    await page.getByRole("button", { name: "Use this role for practice" }).click();
    await webExpect(page.getByLabel("Focus on one published requirement")).toHaveValue("0");
    if (entry.chooseReplay) {
      const evidence = page.getByLabel("Outcome and supporting evidence");
      await webExpect(evidence).toHaveValue("");
      await evidence.fill("I tested the retry behavior of our import independently.");
      await page.getByText("Preview simulated replay results", { exact: true }).click();
      const append = page.getByRole("button", { name: "Add simulated results to this answer" });
      await append.click();
      await webExpect(evidence).toHaveValue(
        /^I tested the retry behavior of our import independently\.\n\nFictional order replay/,
      );
      await webExpect(evidence).toHaveValue(/After retry: 3 rows, 29 units\./);
      await webExpect(append).toBeDisabled();
      page.once("dialog", (dialog) => void dialog.accept());
    }

    if (entry.chooseRanking) {
      await page.getByText("Preview simulated recommendation results", { exact: true }).click();
      await webExpect(page.getByText(/Simulation only · Recommendation review/)).toBeVisible();
      await webExpect(page.locator("#warmup-evidence")).toBeEmpty();
    }
    if (entry.chooseRollout) {
      await page.getByText("Preview simulated rollout results", { exact: true }).click();
      await webExpect(page.getByText(/Your decision: Roll back to the baseline/)).toBeVisible();
    }

    if (entry.chooseTraceLabels) {
      await page.getByText("Preview simulated agent trace results", { exact: true }).click();
      await webExpect(page.getByText(/3 of 4 trace labels match the rubric/)).toBeVisible();
    }

    project.searchParams.set("version", crypto.randomUUID());
    await page.goto(project.href);
    await webExpect(worksheet).toBeVisible();
    await webExpect(page.getByText(/This job requirement is no longer available/)).toBeVisible();
    await webExpect(context).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("rehearses the PyTorch classifier against the selected untagged role requirement", async () => {
  const requirement = "Develop PyTorch classifiers on labeled images.";
  const role = await job([], false, requirement);
  const reviewed = await course({
    sourceId: await source(false),
    title: "PyTorch for Deep Learning",
    url: "https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate",
    skills: ["evaluation"],
  });
  const published = publishedJobSchema.parse(
    (await (await stack.request(`jobs/${role}`)).json()).data,
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/roles/${role}/`);
    await page
      .getByRole("group", { name: requirement, exact: true })
      .getByRole("link", { name: "Build a project for this requirement" })
      .click();
    await webExpect(page).toHaveURL(/\/courses\/practice\/pytorch-classifier\//);
    await webExpect(
      page.getByRole("region", { name: "Requirement from the job posting" }),
    ).toContainText(requirement);
    await webExpect(
      page.getByRole("link", { name: /^Open official course outline/ }),
    ).toHaveAttribute("href", reviewed.draft.url);
    await page.getByRole("link", { name: "Practise the selected requirement" }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
      job: role,
      version: published.versionId,
      requirement: "0",
      course: reviewed.id,
      topic: "pytorch",
      workSample: "1",
    });
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    const project = page.locator(".warmup-course-exercise");
    await webExpect(project).toContainText("Evaluate a PyTorch image classifier");
    await project.getByText("Read the classifier results", { exact: true }).click();
    await project.getByRole("button", { name: /Try example counts/ }).click();
    await webExpect(project).toContainText("Classifier 69/100");
    await webExpect(
      page.getByLabel("Outcome and supporting evidence", { exact: true }),
    ).toHaveValue("");
    await webExpect(
      page.getByRole("link", { name: /^Mock interview for this requirement/ }),
    ).toHaveAttribute(
      "href",
      `/interviews/?job=${role}&version=${published.versionId}&requirement=0`,
    );
  } finally {
    await browser.close();
  }
});

it("switches projects for one published requirement and downloads only validated practice links", async () => {
  const first = await publishedAgentEvaluationCourse();
  const second = await publishedPydanticCourse();
  const text =
    "Evaluate AI agents and validate structured LLM outputs with Pydantic. [Example](https://invalid.test/demo)";
  const role = await job([], false, text);
  const published = publishedJobSchema.parse(
    (await (await stack.request(`jobs/${role}`)).json()).data,
  );
  const params = new URLSearchParams({ job: role, version: published.versionId, requirement: "0" });
  const path = (slug: string) => `/courses/practice/${slug}/?${params}`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 740 } });
    await page.goto(stack.origin + path("agent-evaluation") + "&note=do-not-export");
    const start = page.getByRole("link", { name: "Practise the selected requirement" });
    await webExpect(start).toHaveAttribute("href", new RegExp(`course=${first.id}&`));
    const region = page.getByRole("region", { name: "Requirement from the job posting" });
    const other = region.getByRole("link", { name: "Build an LLM output validation work sample" });
    await webExpect(other).toHaveAttribute("href", path("validate-llm-output"));
    await other.click();
    await webExpect(page).toHaveURL(stack.origin + path("validate-llm-output"));
    await webExpect(region).toContainText(text);
    await webExpect(
      region.getByRole("link", { name: "Build an agent evaluation report" }),
    ).toHaveAttribute("href", path("agent-evaluation"));
    const warmup = await start.getAttribute("href");
    expect(warmup).toContain(`course=${second.id}&`);
    await page.goto(page.url() + "&note=do-not-export");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download project brief (Markdown)" }).click(),
    ]);
    const brief = await readFile(await file.path(), "utf8");
    expect(brief).toContain("\n    " + text);
    expect(brief).toContain(stack.origin + path("agent-evaluation"));
    expect(brief).toContain(stack.origin + warmup);
    expect(brief).toContain(second.draft.url);
    expect(brief).toContain(`/roles/${role}/#requirement-${published.versionId}-0`);
    expect(brief).not.toContain("do-not-export");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    params.set("version", crypto.randomUUID());
    await page.goto(stack.origin + path("validate-llm-output"));
    await webExpect(region).toHaveCount(0);
    await webExpect(page.getByText("Other projects for this requirement")).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("keeps the exact Python scripting requirement in the CSV exercise and mock interview", async () => {
  const requirement = "Automate CSV file checks with Python.";
  const role = await job(["python"], false, requirement);
  const reviewed = await publishedPythonCourse();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${stack.origin}/roles/${role}/`);
    await page.getByRole("group", { name: requirement, exact: true })
      .getByRole("link", { name: "Build a project for this requirement" }).click();
    await webExpect(page).toHaveURL(/\/courses\/practice\/python-csv\//);
    const version = new URL(page.url()).searchParams.get("version");
    await webExpect(page.getByRole("link", { name: /^Open official course outline/ }))
      .toHaveAttribute("href", reviewed.draft.url);
    await page.getByRole("link", { name: "Practise the selected requirement" }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
      job: role, version, requirement: "0", course: reviewed.id, topic: "python-files", workSample: "1",
    });
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    const project = page.locator(".warmup-course-exercise");
    await webExpect(project).toContainText("Audit a CSV export with Python");
    await project.getByText("Try the ticket audit", { exact: true }).click();
    await project.getByLabel("Keep the first valid row").fill("25");
    await project.getByLabel("Keep the last valid row").fill("33");
    await project.getByRole("button", { name: "Check my totals" }).click();
    await webExpect(project).toContainText("Without timestamps");
    await webExpect(page.getByLabel("Outcome and supporting evidence", { exact: true })).toHaveValue("");
    await webExpect(page.getByRole("link", { name: /^Mock interview for this requirement/ }))
      .toHaveAttribute("href", `/interviews/?job=${role}&version=${version}&requirement=0`);
  } finally {
    await browser.close();
  }
});

it("keeps SQL and Python options on one requirement while checking a join without installing tools", async () => {
  const requirement = "Experimental design, Python, advanced SQL and distributed data processing.";
  const id = await job(["python", "sql"], false, requirement);
  const resource = await publishedAnalyticsCourse();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    await page.goto(stack.origin + "/roles/" + id + "/");
    await page.getByRole("group", { name: requirement, exact: true })
      .getByRole("link", { name: "Build a project for this requirement" }).click();
    await webExpect(page).toHaveURL(/\/courses\/practice\/sql-analytics\//);
    const query = new URL(page.url()).search;
    await webExpect(page.getByRole("link", { name: /Audit a CSV export/ }))
      .toHaveAttribute("href", "/courses/practice/python-csv/" + query);
    await page.getByText("Practice validating a SQL join", { exact: true }).click();
    const sheet = page.getByRole("region", { name: "SQL join worksheet" });
    await webExpect(sheet.getByRole("table")).toHaveCount(2);
    for (const [i, n] of [6, 6, 2, 1, 8].entries())
      await sheet.getByRole("textbox").nth(i).fill(String(n));
    await sheet.getByRole("button", { name: "Check SQL results" }).click();
    await webExpect(sheet.getByRole("status")).toHaveText("5 of 5 SQL counts match.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Practise the selected requirement" }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
      job: id, version: new URLSearchParams(query).get("version"), requirement: "0",
      course: resource.id, topic: "sql-analytics", workSample: "1",
    });
  } finally {
    await browser.close();
  }
});

it("previews an AI pilot decision only after explicit transfer and preserves notes if storage fails", async () => {
  const member = await stack.member();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        request.url().includes("pilot-marker") ||
        (path.startsWith("/api/v1/") &&
          !path.startsWith("/api/v1/identity/") &&
          request.method() !== "GET")
      )
        writes.push(path);
    });
    await page.goto(stack.origin + "/courses/ai-product-pilot/");
    const sheet = page.getByRole("region", { name: "AI product pilot worksheet" });
    const preview = sheet.getByRole("link", { name: "Preview my answers in my portfolio" });
    await webExpect(preview).toHaveCount(0);
    await sheet.getByRole("radio").nth(1).check();
    await sheet.getByRole("button", { name: "Check the pilot decision" }).click();
    for (const [i, value] of [
      "pilot-marker context",
      "Review every urgent ticket",
      "Only fifty cases",
      "Stop on the first miss",
    ].entries())
      await sheet.getByRole("textbox").nth(i).fill(value);
    await webExpect(preview).toHaveAttribute(
      "href",
      "/skills/?draft=ai-product-pilot#capability-evidence",
    );
    const key = "rolefoundry.ai-product-pilot-portfolio";
    expect(await page.evaluate((key) => sessionStorage.getItem(key), key)).toBeNull();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      sheet.getByRole("button", { name: "Download decision notes (TXT)" }).click(),
    ]);
    const summary = await readFile(await file.path(), "utf8");
    for (const phrase of [
      "Fictional pilot.",
      "pilot-marker context",
      "2.5 minutes",
      "Stop on the first miss",
      "AI for Everyone",
    ])
      expect(summary).toContain(phrase);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), key)).toBeNull();
    await page.evaluate(() => {
      Object.defineProperty(sessionStorage, "setItem", {
        configurable: true,
        value: () => {
          throw Error("Unavailable");
        },
      });
    });
    await preview.click();
    await webExpect(sheet.getByRole("alert")).toContainText("Download the JSON draft");
    await webExpect(sheet.getByRole("textbox").first()).toHaveValue("pilot-marker context");
    await page.evaluate(() => {
      Reflect.deleteProperty(sessionStorage, "setItem");
    });
    await preview.click();
    const signIn = page.getByRole("link", { name: "Sign in to your account" });
    await webExpect(signIn).toHaveAttribute("href", "/account/?returnWorkSample=ai-product-pilot");
    await signIn.click();
    await page.getByLabel("Email address").fill(member.email);
    await page.getByRole("button", { name: "Send sign-in code" }).click();
    await page.getByLabel("Sign-in code").fill(await stack.mailCode(member));
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    await webExpect(page).toHaveURL(
      stack.origin + "/skills/?draft=ai-product-pilot#capability-evidence",
    );
    const context = page.getByLabel("Context", { exact: true });
    await webExpect(context).toHaveValue("");
    await webExpect(page.getByText(/pilot-marker context/)).toBeVisible();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), key)).toBeNull();
    await page.getByRole("button", { name: "Use this warm-up draft" }).click();
    await webExpect(context).toHaveValue(/Fictional pilot/);
    await webExpect(context).toHaveValue(/pilot-marker context/);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("takes an untagged model deployment requirement into the exact exercise without changing its skill tags", async () => {
  const requirement = "Experience deploying machine learning models in production environments.";
  const role = await job([], false, requirement);
  const match = await publishedProductionMLCourse();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
    await page.goto(`${stack.origin}/roles/${role}/`);
    const section = page.locator("details.public-role-learning");
    await section.getByText("Courses for required skills", { exact: true }).click();
    await webExpect(section.getByText(requirement, { exact: true })).toBeVisible();
    await section.getByRole("link", { name: /^Practice with this course/ }).click();
    await webExpect(page).toHaveURL(/\/warmup\/\?/);
    const query = new URL(page.url()).searchParams;
    expect(query.get("course")).toBe(match.id);
    expect(query.get("topic")).toBe("production-ml-deployment");
    expect(query.has("skill")).toBe(false);
    expect(query.has("lesson")).toBe(false);
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(
      match.draft.practice.prompt,
    );
    await webExpect(page.locator("#warmup-action")).toBeEmpty();
  } finally {
    await browser.close();
  }
});

it("chooses a course by public requirement on demand and discards stale topic matches", async () => {
  const text = "Experience deploying machine learning models in production environments.";
  const first = await job(["python"], false, text);
  const second = await job([], false, "Run weekly stakeholder meetings.");
  const demo = await job([], true, text);
  const lookup = async (id: string) =>
    publishedJobSchema.parse((await (await stack.request(`jobs/${id}`)).json()).data);
  const [one, two, excluded] = await Promise.all([lookup(first), lookup(second), lookup(demo)]);
  const course = await publishedProductionMLCourse();
  const current = courseSchema.parse((await (await stack.request(`courses/${course.id}`)).json()).data);
  const browser = await chromium.launch();
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
    const page = await context.newPage();
    const writes: string[] = [],
      reads: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET") writes.push(r.method());
      if (r.url().includes("/api/v1/jobs/")) reads.push(r.url());
    });
    await page.goto(stack.origin + "/courses/");
    const summary = page.getByText("Choose a course for a job opening", { exact: true });
    const panel = page.locator("details").filter({ has: summary });
    await webExpect(summary).toBeVisible();
    expect(reads).toEqual([]);
    await summary.click();
    const picker = panel.getByLabel("Target role for course suggestions");
    await webExpect(picker).toBeVisible();
    await webExpect(picker.locator(`option[value="${excluded.versionId}"]`)).toHaveCount(0);
    let pending = false;
    await page.route("**/api/v1/courses/**", async (route) => {
      const url = new URL(route.request().url());
      if (
        url.searchParams.get("q")?.toLowerCase() === "machine learning in production" &&
        !pending
      ) {
        pending = true;
        await wait;
      }
      await route.continue();
    });
    await picker.selectOption(one.versionId);
    await webExpect.poll(() => pending).toBe(true);
    await picker.selectOption(two.versionId);
    await webExpect(panel).toContainText("No reviewed course mapping");
    release();
    await webExpect(panel.getByRole("link", { name: "Practice this requirement" })).toHaveAttribute(
      "href",
      new RegExp(second),
    );
    await webExpect(panel.getByRole("article")).toHaveCount(0);
    await picker.selectOption(one.versionId);
    await webExpect(
      panel.getByRole("heading", { name: /Machine Learning in Production/ }),
    ).toBeVisible();
    const rehearsal = panel.getByRole("link", { name: "Rehearse this excerpt with the course" });
    const link = new URL((await rehearsal.getAttribute("href"))!, stack.origin);
    expect(Object.fromEntries(link.searchParams)).toMatchObject({
      job: first,
      version: one.versionId,
      requirement: "0",
      topic: "production-ml-deployment",
      course: course.id,
      courseVersion: current.versionId,
    });
    await webExpect(panel.locator("blockquote")).toHaveText(text);
    expect(reads).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).include("details[open]").analyze()).violations).toEqual([]);
    await rehearsal.click();
    await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
    await webExpect(page.locator(".warmup-course-exercise")).toContainText(
      course.draft.practice.prompt,
    );
    expect(writes).toEqual([]);
  } finally {
    release();
    await browser.close();
  }
});

it("checks a named DeepLearning.AI course only after opening marked practice and keeps selection out of public links", async () => {
  const requirement = "Deploying machine learning models in production.";
  const role = await job([], false, requirement);
  const other = await job([], false, "Meet project stakeholders.");
  const course = await publishedProductionMLCourse();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
    const page = await context.newPage();
    const reads: string[] = [],
      writes: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/courses/")) reads.push(r.url());
      if (r.method() !== "GET") writes.push(r.method());
    });
    const comparison = stack.origin + "/compare/?jobs=" + role + "," + other;
    await page.goto(comparison);
    await page.getByRole("button", { name: "Mark requirements to revisit" }).click();
    await page.getByRole("checkbox", { name: requirement, exact: true }).check();
    expect(reads).toEqual([]);
    await page.getByText("Practice a marked requirement", { exact: true }).click();
    const panel = page.locator(".comparison-review");
    const exercise = panel.getByRole("link", { name: /Rehearse this excerpt with the course/ });
    await webExpect(exercise).toBeVisible();
    expect(reads).toHaveLength(1);
    expect(new URL(reads[0]).searchParams.get("q")?.toLowerCase()).toBe(
      "machine learning in production",
    );
    expect(reads[0]).not.toContain(role);
    const url = new URL((await exercise.getAttribute("href"))!, stack.origin);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      job: role,
      requirement: "0",
      course: course.id,
      topic: "production-ml-deployment",
    });
    expect(url.searchParams.has("marks")).toBe(false);
    await webExpect(exercise).toHaveAttribute("target", "_blank");
    expect(
      (await new AxeBuilder({ page }).include(".comparison-review").analyze()).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole("button", { name: "Close and clear my selections" }).click();
    await webExpect(panel).toHaveCount(0);
    expect(page.url()).toBe(comparison);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("shares a clean challenge without leaking answers or making third-party requests", async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || new URL(r.url()).host === "www.deeplearning.ai")
      requests.push(r.method());
  });
  try {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw new Error("Clipboard disabled");
          },
        },
      }),
    );
    const path = "/courses/challenges/rag-citations/";
    const canonical = "https://rolefoundry.vercel.app" + path;
    const response = await page.goto(stack.origin + path + "?private=test#answer");
    expect(response?.status()).toBe(200);
    await webExpect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
    await webExpect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      canonical + "share-card/",
    );
    const card = await fetch(stack.origin + path + "share-card/");
    expect(card.headers.get("content-type")).toContain("image/png");
    const png = Buffer.from(await card.arrayBuffer());
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    const quiz = page.locator('article[aria-labelledby="challenge-title"]');
    const choices = quiz.getByRole("group").getByRole("button");
    await choices.first().click();
    await webExpect(quiz.getByRole("status")).toContainText("What this misses");
    await choices.nth(1).click();
    await webExpect(quiz.getByRole("status")).toContainText("Strong choice");
    const course = quiz.locator('a[href^="https://www.deeplearning.ai/"]');
    await webExpect(course).toHaveCount(1);
    await webExpect(course).toHaveAttribute("rel", "noopener noreferrer");
    await webExpect(course).toHaveAttribute(
      "href",
      /^https:\/\/www\.deeplearning\.ai\/courses\/building-evaluating-advanced-rag\?utm_source=rolefoundry&.*utm_content=rag-citations$/,
    );
    await quiz.getByRole("button", { name: "Copy challenge link" }).click();
    await webExpect(quiz.getByLabel("Copy this public link")).toHaveValue(canonical);
    await quiz.getByRole("link", { name: /Next challenge/ }).click();
    await webExpect(page).toHaveURL(stack.origin + "/courses/challenges/prompt-testing/");
    await webExpect(quiz.getByRole("status")).toBeEmpty();
    await webExpect(
      quiz.getByRole("link", { name: "Rehearse a related question" }),
    ).toHaveAttribute("href", "/warmup/?path=ai-design-content&prompt=2");
    expect(requests).toEqual([]);
    expect((await fetch(stack.origin + "/courses/challenges/missing/")).status).toBe(404);
  } finally {
    await browser.close();
  }
});

it("localizes exact editorial text once and preserves reviews, changed prompts and removals", async () => {
  const migration = await readFile(
    "supabase/migrations/20261218181000_localize_course_exercises.sql",
    "utf8",
  );
  const { readdir } = await import("node:fs/promises");
  const files = (await readdir("data/courses")).filter(
    (name) => name.startsWith("deeplearning-ai-") && name.endsWith(".json"),
  );
  const versions = (
    await Promise.all(
      files.map(async (file) => {
        const bundle = JSON.parse(await readFile("data/courses/" + file, "utf8"));
        return bundle.courses.map((item: { course: CourseDraft }) => item.course) as CourseDraft[];
      }),
    )
  )
    .flat()
    .filter((c) => migration.includes('"url":"' + c.url + '"'));
  expect(versions.length).toBe(44);
  const connection = await stack.sql.connect();
  try {
    await connection.query("begin");
    const marker = "translation-" + crypto.randomUUID();
    const provider = "deeplearning-ai";
    const source = crypto.randomUUID();
    await connection.query(
      "insert into public.sources(id,kind,name,publisher,authorization_basis,rights_summary,allowed_hosts,permitted_fields) values($1,'courses',$2,'Fixture','Fixture','Fixture',$3,$4)",
      [source, marker, [...new Set(versions.map((c) => new URL(c.url).hostname))], courseFields],
    );
    await connection.query("insert into public.course_source_providers values($1,$2)", [
      source,
      provider,
    ]);
    const fixture = [...versions, versions[0], versions[1], versions[2]].map((c, i) => ({
      course: crypto.randomUUID(),
      version: crypto.randomUUID(),
      key: marker + i,
      metadata: i === 44 ? { ...c, practice: { ...c.practice, prompt: "New exercise" } } : c,
    }));
    await connection.query(
      "insert into public.courses(id,provider_id,canonical_key,published_version,stage,availability) select (f->>'course')::uuid,$1,f->>'key',1,'published','available' from jsonb_array_elements($2) f",
      [provider, JSON.stringify(fixture)],
    );
    await connection.query(
      "insert into public.course_versions(id,course_id,version,source_id,metadata,dictionary_version) select (f->>'version')::uuid,(f->>'course')::uuid,1,$1,f->'metadata',public.dictionary_current_version() from jsonb_array_elements($2) f",
      [source, JSON.stringify(fixture)],
    );
    await connection.query(
      "insert into public.course_audit(action,resource_id,reason) values('course.translation_removed',$1,'Removed by editor')",
      [fixture[45].course],
    );
    await connection.query(
      "insert into public.course_version_translations(course_version_id,locale,summary,practice_prompt,completion_criteria,review_note) values($1,'ja','Edited','Task','Criteria','Local review')",
      [fixture[46].version],
    );
    const catalogRevision = async () =>
      (await connection.query("select revision from public.course_catalog_state where singleton"))
        .rows[0].revision;
    const revision = await catalogRevision();
    await connection.query(migration);
    await connection.query(migration);
    const rows = await connection.query(
      "select course_version_id,locale,summary,practice_prompt,completion_criteria from public.course_version_translations where course_version_id=any($1::uuid[])",
      [fixture.map((f) => f.version)],
    );
    expect(rows.rows).toHaveLength(90);
    for (const { version } of fixture.slice(0, 44)) {
      const pair = rows.rows.filter((row) => row.course_version_id === version);
      expect(pair.map((row) => row.locale).sort()).toEqual(["ja", "zh-TW"]);
      for (const item of pair) {
        for (const text of [item.summary, item.practice_prompt, item.completion_criteria]) {
          expect(text).toMatch(item.locale === "ja" ? /[ぁ-んァ-ン]/u : /\p{Script=Han}/u);
        }
      }
    }
    expect(
      rows.rows.filter(
        (row) => row.course_version_id === fixture[46].version && row.locale === "ja",
      )[0].summary,
    ).toBe("Edited");
    expect(
      rows.rows.some((row) =>
        [fixture[44].version, fixture[45].version].includes(row.course_version_id),
      ),
    ).toBe(false);
    const logs = await connection.query(
      "select count(*)::int as n from public.course_audit where resource_id=any($1::uuid[]) and action='course.translated' and actor_id is null",
      [fixture.map((f) => f.course)],
    );
    expect(logs.rows[0].n).toBe(89);
    expect(await catalogRevision()).toBe(revision);
  } finally {
    await connection.query("rollback");
    connection.release();
  }
});

it("publishes a course career guide only for live versions and keeps interview notes private", async () => {
  const nearby = await job(["content"], false, undefined, "mandatory", "Taipei, Taiwan");
  const role = await job(["python", "content"], false, undefined, "mandatory", "Tokyo");
  const fixture = await course({
    sourceId: await source(false),
    skills: ["python", "content"],
    title: "Career guide " + crypto.randomUUID(),
    url: "https://www.deeplearning.ai/courses/" + prefix + "-guide/",
  });
  const route = "/courses/jobs/" + prefix + "-guide/";
  const url = stack.origin + route;
  const bot = { headers: { "user-agent": "Twitterbot/1.0" } };
  expect((await fetch(url + "ja/", bot)).status).toBe(404);
  const details = (await (await stack.request("courses/" + fixture.id)).json()).data;
  const reviewNote = "Internal guide notes for review";
  const prompt = "比較した結果と制約を記録しましょう。";
  const response = await stack.request(
    "admin/courses/" + fixture.id + "/translations",
    admin,
    "POST",
    {
      versionId: details.versionId,
      locale: "ja",
      summary: "学んだことを仕事に生かす練習です。",
      practicePrompt: prompt,
      completionCriteria: "結果と一つの制約を記録する。",
      reviewNote,
    },
  );
  expect(response.ok).toBe(true);
  const html = await (await fetch(url + "ja/?q=private", bot)).text();
  expect(html).toContain(prompt);
  expect(html).toContain('href="https://rolefoundry.vercel.app' + route + 'ja/"');
  expect(html).toContain("/roles/" + role + "/#requirement-");
  expect(html).not.toContain(reviewNote);
  const sitemap = await (await fetch(stack.origin + "/sitemap.xml")).text();
  expect(sitemap).toContain(route + "ja/</loc>");
  expect(sitemap).not.toContain(route + "zh-tw/");
  const card = await fetch(url + "share-card/");
  expect(card.headers.get("content-type")).toContain("image/png");
  expect((await card.arrayBuffer()).byteLength).toBeGreaterThan(5000);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 360, height: 810 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();
    await page.goto(stack.origin + "/courses/?" + new URLSearchParams({ q: fixture.draft.title }));
    const guide = page.getByRole("link", { name: /^Related jobs and portfolio exercise/ }).first();
    await webExpect(guide).toHaveAttribute("href", route);
    await guide.click();
    await webExpect(page.getByRole("heading", { level: 1 })).toHaveText(fixture.draft.title);
    await webExpect(page.getByRole("link", { name: /^Study on/ })).toHaveAttribute(
      "href",
      /utm_campaign=course_jobs$/,
    );
    await webExpect(page.locator('a[href*="job=' + role + '"]')).toHaveAttribute(
      "href",
      new RegExp("courseVersion=" + details.versionId),
    );
    const input = page.getByLabel("What did you build, and for whom?");
    await input.fill("draft stays private");
    const results = page.locator('section[aria-labelledby="guide-jobs-heading"]');
    const taipei = results.locator('a[href*="job=' + nearby + '"]');
    await results.getByRole("button", { name: /Show more jobs/ }).click();
    await webExpect(taipei).toBeVisible();
    const selectRole = (id: string) =>
      results.locator("article").filter({ has: page.locator('a[href*="job=' + id + '"]') })
        .locator("button[aria-pressed]");
    await selectRole(nearby).click();
    const comparison = results.locator("#guide-comparison");
    await webExpect(comparison.locator("summary")).toHaveCount(0);
    await results.getByText("Filter and follow jobs", { exact: true }).click();
    const location = results.getByLabel("City or country");
    await location.fill("臺北");
    await webExpect(taipei).toBeVisible();
    await webExpect(results.locator('a[href*="job=' + role + '"]')).toHaveCount(0);
    await webExpect(results.getByText("Follow new jobs via RSS")).toHaveCount(0);
    await results.getByLabel("Required skill").selectOption("content");
    await webExpect(taipei).toHaveAttribute("href", /skill=content/);
    await results.getByText("Follow new jobs via RSS").click();
    const feed = results.getByLabel("RSS subscription link");
    await webExpect(feed).toBeVisible();
    const rss = new URL(await feed.inputValue());
    expect(rss.pathname).toBe("/jobs/feed.xml");
    expect(rss.searchParams.get("location")).toBe("臺北");
    expect(rss.searchParams.get("requiredSkill")).toBe("content");
    const confirmed = results.getByLabel("Employer posting found in the past 7 days");
    await confirmed.check();
    await webExpect(taipei).toHaveCount(0);
    await webExpect(results.getByRole("link", { name: /Preview in job radar/ })).toHaveAttribute(
      "href",
      /freshness=employer-confirmed/,
    );
    await confirmed.uncheck();
    await webExpect(taipei).toBeVisible();
    await results.getByLabel("Salary disclosed").check();
    await webExpect(results.getByText(/No matches with these filters/)).toBeVisible();
    await webExpect(feed).toHaveCount(0);
    await webExpect(results.getByRole("link", { name: /Preview in job radar/ })).toHaveAttribute(
      "href",
      /salaryDisclosure=stated/,
    );
    await results.getByRole("button", { name: "Clear filters" }).click();
    await location.fill("東京");
    await results.getByLabel("Required skill").selectOption("content");
    await webExpect(results.locator('a[href*="job=' + role + '"]')).toHaveAttribute(
      "href",
      /skill=content/,
    );
    await selectRole(role).click();
    await webExpect(comparison.locator("a[href^='/compare/']")).toHaveAttribute(
      "href",
      "/compare/?jobs=" + nearby + "," + role + "&lang=en",
    );
    await comparison.locator("summary").click();
    const preview = comparison.getByLabel("Study invitation preview");
    const invitation = await preview.inputValue();
    expect(invitation).toContain(fixture.draft.title);
    expect(invitation).not.toMatch(/draft stays private|東京|臺北|requiredSkill=|location=/);
    const links = invitation.split("\n").filter((line) => line.startsWith("https://"));
    expect(links).toHaveLength(3);
    expect(new URL(links[0]).searchParams.get("jobs")).toBe(nearby + "," + role);
    expect(new URL(links[1]).pathname).toBe(route);
    expect(new URL(links[1]).hash).toBe("#exercise");
    expect(links[2]).toBe(
      fixture.draft.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_study_invite",
    );
    await comparison.getByRole("button", { name: "Copy study invitation" }).click();
    await webExpect(comparison.getByText("Invitation copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(invitation);
    expect((await new AxeBuilder({ page }).include("#guide-comparison").analyze()).violations).toEqual([]);
    await selectRole(role).click();
    await webExpect(preview).toHaveCount(0);
    await webExpect(input).toHaveValue("draft stays private");
    await page.getByRole("button", { name: "Copy public guide link" }).click();
    await webExpect(page.getByText("Guide link copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "https://rolefoundry.vercel.app" +
        route +
        "?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=course_jobs",
    );
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download notes" }).click();
    expect(await readFile(await (await download).path(), "utf8")).toContain("draft stays private");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.reload();
    await webExpect(input).toHaveValue("");
    await page.goto(url + "ja/");
    await webExpect(page.locator("html")).toHaveAttribute("lang", "ja");
    const [tab] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator('#exercise a[href^="/warmup/"]').click(),
    ]);
    await webExpect(tab.locator("html")).toHaveAttribute("lang", "ja");
    await webExpect(tab.locator(".warmup-course-exercise").first()).toContainText(prompt);
    expect(await tab.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBeNull();
  } finally {
    await browser.close();
  }
  await transition(fixture, "retire");
  expect((await fetch(url, bot)).status).toBe(404);
  expect(await (await fetch(stack.origin + "/sitemap.xml")).text()).not.toContain(route);
}, 90000);

it("links checklist practice to the selected public course only on request and keeps saved choices private", async () => {
  const role = await job([], false, "Discuss the team culture", "preferred", null, [
    { text: "Deploying machine learning models in production.", skills: [], priority: "mandatory" },
    { text: "Record a private question", skills: [], priority: "mandatory" },
  ]);
  const course = await publishedProductionMLCourse();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 840 } });
    const page = await context.newPage();
    const reads: string[] = [],
      writes: string[] = [],
      leaks: string[] = [];
    const marker = "my-private-interview-question";
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/courses/")) reads.push(r.url());
      if (r.method() !== "GET") writes.push(r.method());
      if (r.url().includes(marker)) leaks.push(r.url());
    });
    const path = stack.origin + "/roles/" + role + "/#preparation-checklist";
    await page.goto(path);
    const list = page.locator("#preparation-checklist");
    const fields = list.locator("ol select");
    await fields.nth(0).selectOption("practice");
    await fields.nth(1).selectOption("practice");
    await fields.nth(2).selectOption("clarify");
    await list.locator(".role-inquiry button[aria-expanded]").click();
    await list.locator(".role-inquiry textarea").fill(marker);
    await list.getByRole("button", { name: "Save role and choices in this browser" }).click();
    await webExpect(list).toContainText("Choices saved in this browser");
    await page.reload();
    await webExpect(fields.nth(1)).toHaveValue("practice");
    const study = list.locator(".checklist-study");
    const toggle = study.locator("button[aria-expanded]");
    await webExpect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(reads).toEqual([]);
    let fail = true;
    await page.route("**/api/v1/courses/**", async (route) => {
      if (fail) {
        fail = false;
        await route.fulfill({ status: 503, json: {} });
      } else await route.continue();
    });
    await toggle.click();
    await study.getByRole("button", { name: "Retry course suggestions" }).click();
    const choice = study.getByLabel("Choose a requirement to practice");
    await webExpect(choice).toHaveValue("1");
    await webExpect(choice.locator("option")).toHaveCount(2);
    await webExpect(study.locator("blockquote")).toHaveCount(0);
    expect(
      await list
        .locator("select")
        .evaluateAll((items) => items.every((item) => item.getBoundingClientRect().height >= 44)),
    ).toBe(true);
    const external = study.getByRole("link", {
      name: /DeepLearning.AI · Machine Learning in Production/,
    });
    await webExpect(external).toHaveAttribute(
      "href",
      "https://www.deeplearning.ai/courses/machine-learning-in-production?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_checklist",
    );
    await webExpect(external).toHaveAttribute("rel", "noopener noreferrer");
    await webExpect(external).toHaveAttribute("target", "_blank");
    const next = study.getByRole("link", { name: /Rehearse this excerpt with the course/ });
    const url = new URL((await next.getAttribute("href"))!, stack.origin);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      job: role,
      requirement: "1",
      course: course.id,
      topic: "production-ml-deployment",
    });
    expect(url.searchParams.has("utm_source")).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include(".checklist-study").analyze()).violations,
    ).toEqual([]);
    await choice.selectOption("0");
    await webExpect(external).toHaveCount(0);
    await webExpect(study).toContainText("No reviewed course mapping");
    await webExpect(study.locator("blockquote")).toHaveText("Discuss the team culture");
    await webExpect(study.getByRole("link", { name: /Practice this requirement/ })).toHaveAttribute(
      "href",
      /requirement=0/,
    );
    await fields.nth(0).selectOption("example");
    await webExpect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(reads.map((u) => Object.fromEntries(new URL(u).searchParams))).toEqual(
      Array(2).fill({ q: "Machine Learning in Production" }),
    );
    expect(writes).toEqual([]);
    expect(leaks).toEqual([]);
    expect(page.url()).toBe(path);
  } finally {
    await browser.close();
  }
}, 60000);

it("finds reviewed courses by employer and required skill with the original requirement link", async () => {
  const slug = prefix + "-directory";
  const fixture = await course({
    sourceId: await source(false),
    skills: ["python", "content"],
    title: "Skill directory " + crypto.randomUUID(),
    url: "https://www.deeplearning.ai/courses/" + slug + "/",
  });
  const id = await job(["python"], false, "Build an evaluation", "mandatory", "Tokyo", [
    { text: "Optional research", priority: "preferred", skills: [] },
    { text: "Write content", priority: "mandatory", skills: ["content"] },
  ]);
  await stack.sql.query("update public.job_sources set last_validated_at=now() where job_id=$1", [
    id,
  ]);
  const version = (await (await stack.request("jobs/" + id)).json()).data.versionId;
  const lesson = (await (await stack.request("courses/" + fixture.id)).json()).data;
  const path = "/courses/by-skill/";
  const href = stack.origin + path;
  const bot = { headers: { "user-agent": "Twitterbot/1.0" } };
  const html = await (await fetch(href + "zh-tw/", bot)).text();
  expect(html).toContain("AI 職缺都要求哪些技能？");
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
  expect(html).toContain('property="og:image" content="https://rolefoundry.vercel.app/skill-directory/zh-tw.jpg"');
  expect(html).toContain('href="https://rolefoundry.vercel.app/courses/by-skill/zh-tw/"');
  expect(html).toContain(fixture.draft.title);
  expect((await fetch(href + "fr/", bot)).status).toBe(404);
  expect(await (await fetch(stack.origin + "/sitemap.xml")).text()).toContain(path + "ja/");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 854 } });
    const page = await context.newPage();
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => { document.body.dataset.link = text; } },
    }));
    await page.goto(href);
    const root = page.locator('article[lang="en"]');
    const card = page.locator("article article").filter({ hasText: fixture.draft.title });
    await webExpect(card).toBeVisible();
    const calls: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("/api/v1/")) calls.push(r.url());
    });
    await root
      .getByRole("combobox", { name: "Employer", exact: true })
      .selectOption({ label: prefix });
    await root
      .getByRole("combobox", { name: "Required skill", exact: true })
      .selectOption("content");
    await webExpect(card.locator('a[href^="/roles/"]')).toHaveAttribute(
      "href",
      "/roles/" + id + "/#requirement-" + version + "-2",
    );
    await webExpect(card.locator('a[href^="/courses/jobs/"]')).toHaveAttribute(
      "href",
      "/courses/jobs/" + slug + "/",
    );
    await webExpect(card.locator('a[href^="https://www.deeplearning.ai"]')).toHaveAttribute(
      "href",
      fixture.draft.url +
        "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=skill_directory",
    );
    const target = root.getByRole("combobox", { name: "Target job", exact: true });
    await root.getByRole("button", { name: "Copy courses for this skill across all employers" }).click();
    const skillLink = path + "?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=skill_courses#skill=content";
    await webExpect(page.locator("body")).toHaveAttribute("data-link", "https://rolefoundry.vercel.app" + skillLink);
    await target.selectOption(id);
    await root.getByRole("button", { name: "Copy all course matches for this job" }).click();
    const fragment = "#job=" + id + "&version=" + version;
    const shared = path + "?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=role_courses" + fragment;
    await webExpect(page.locator("body")).toHaveAttribute("data-link", "https://rolefoundry.vercel.app" + shared);
    const guest = await context.newPage();
    await guest.goto(stack.origin + shared);
    const guestTarget = guest.getByRole("combobox", { name: "Target job", exact: true });
    await webExpect(guestTarget).toHaveValue(id);
    await webExpect(guest.getByRole("combobox", { name: "Required skill", exact: true })).toHaveValue("");
    await webExpect(guest.getByRole("combobox", { name: "Employer", exact: true })).toHaveValue("");
    await guest.goto(stack.origin + skillLink);
    await webExpect(guest.getByRole("combobox", { name: "Required skill", exact: true })).toHaveValue("content");
    await webExpect(guest.getByRole("combobox", { name: "Employer", exact: true })).toHaveValue("");
    await webExpect(guestTarget).toHaveValue("");
    await guest.goto(stack.origin + skillLink + "&notes=secret");
    await webExpect(guest.getByText(/^This skill has no current matches/)).toBeVisible();
    await guest.goto(stack.origin + shared.replace(version, crypto.randomUUID()));
    await webExpect(guestTarget).toHaveValue("");
    await webExpect(guest.getByText(/^This posting version has no current matches/)).toBeVisible();
    await guest.goto(stack.origin + "/roles/" + id + "/");
    await guest.locator("details.public-role-learning > summary").click();
    await webExpect(guest.getByRole("link", { name: /^See courses for this job/ })).toHaveAttribute("href", path + fragment);
    await guest.close();
    await webExpect(target.locator("option:checked")).toContainText("Tokyo");
    const link = card.locator('a[href^="/warmup/"]');
    const practice = "/warmup/?job=" + id + "&version=" + version +
      "&requirement=2&course=" + fixture.id + "&courseVersion=" + lesson.versionId + "&skill=content";
    await webExpect(link).toHaveAttribute("href", practice + "#course-en");
    await webExpect(link).toHaveAttribute("target", "_blank");
    const confirmed = root.getByRole("checkbox");
    await confirmed.check();
    await webExpect(card).toHaveCount(0);
    await webExpect(target).toHaveValue("");
    await webExpect(root.getByText(/^That job no longer matches/)).toBeVisible();
    await confirmed.uncheck();
    await webExpect(target).toHaveValue("");
    await target.selectOption(id);
    await webExpect(card).toBeVisible();
    expect((await new AxeBuilder({ page }).include("article[lang]").analyze()).violations).toEqual(
      [],
    );
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "AI の求人ではどんなスキルが必要？" }),
    ).toBeVisible();
    await webExpect(page.getByRole("combobox", { name: "必須スキル", exact: true })).toHaveValue(
      "content",
    );
    await webExpect(page.getByRole("combobox", { name: "目標の求人", exact: true })).toHaveValue(id);
    await webExpect(link).toHaveAttribute("href", practice + "#course-ja");
    const [exercise] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await webExpect(exercise.locator("html")).toHaveAttribute("lang", "ja");
    await webExpect(exercise.locator(".warmup-role-requirement")).toHaveText("Write content");
    await exercise.getByRole("button", { name: "この求人で練習する", exact: true }).click();
    await webExpect(exercise.locator(".warmup-course-exercise").first()).toContainText(
      fixture.draft.practice.prompt,
    );
    await exercise.close();
    await page.getByRole("button", { name: "絞り込みを解除", exact: true }).click();
    await webExpect(page.getByRole("combobox", { name: "目標の求人", exact: true })).toHaveValue("");
    await webExpect(page.getByRole("combobox", { name: "企業", exact: true })).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    expect(calls).toEqual([]);
    expect(page.url()).toBe(href);
  } finally {
    await browser.close();
  }
}, 60000);

it("chooses a timed project for one job, retries a lookup and rejects changed versions", async () => {
  const id = await job(["content"], false, "Write editorial content.", "mandatory", null, [
    { text: "Build a content checker using Python.", skills: ["python"], priority: "mandatory" },
  ]);
  await stack.sql.query("update public.job_sources set last_validated_at=now() where job_id=$1", [
    id,
  ]);
  const policy = await source(false);
  const project = await course({
    sourceId: policy,
    title: "Directory project " + crypto.randomUUID(),
    skills: ["content", "python"],
    difficulty: "Advanced",
    url: "https://www.deeplearning.ai/courses/" + prefix + "-project/",
    practice: {
      prompt: "Build the timed Python content checker",
      completionCriteria: "Keep two valid and two invalid examples",
      minutes: 25,
    },
  });
  const other = await course({
    sourceId: policy,
    title: "Another project " + crypto.randomUUID(),
    skills: ["content", "python"],
    difficulty: "Advanced",
    url: "https://www.deeplearning.ai/courses/" + prefix + "-other/",
    practice: {
      prompt: "Another project for the same job",
      completionCriteria: "Check the result",
      minutes: 30,
    },
  });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      colorScheme: "dark",
    });
    const page = await context.newPage();
    const reads: string[] = [];
    let fail = true,
      stale = false;
    await page.route("**/api/v1/courses/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url());
      reads.push(request.method() + " " + path.pathname + path.search);
      if (fail) {
        fail = false;
        return route.abort();
      }
      if (stale) {
        const response = await route.fetch();
        const body = await response.json();
        body.data.versionId = crypto.randomUUID();
        return route.fulfill({ response, json: body });
      }
      return route.continue();
    });
    await page.goto(stack.origin + "/courses/by-skill/");
    const select = page.getByRole("combobox", { name: "Target job", exact: true });
    await select.selectOption(id);
    const panel = page
      .locator("article details")
      .filter({ hasText: "Pick one project for this job" })
      .first();
    expect(reads).toEqual([]);
    await panel.locator("summary").click();
    const level = panel.getByRole("combobox", { name: "Course level", exact: true });
    const time = panel.getByRole("combobox", { name: "Time to build", exact: true });
    await panel.getByRole("button", { name: "Retry project" }).click();
    await webExpect(panel.locator("h2")).toBeVisible();
    await level.selectOption("Advanced");
    await webExpect(panel).toContainText(project.draft.practice.prompt);
    await time.selectOption("15");
    await webExpect(panel).toContainText("The shortest project takes about 25 min");
    await webExpect(panel.getByRole("link")).toHaveCount(0);
    await time.selectOption("30");
    await webExpect(panel).toContainText(project.draft.practice.completionCriteria);
    const focus = panel.getByRole("combobox", { name: "Skill to rehearse" });
    await focus.selectOption("content");
    await webExpect(panel.locator('a[href^="/warmup/"]')).toHaveAttribute("href", /requirement=0&.*skill=content#course-en$/);
    const beforeFocus = reads.length;
    await focus.selectOption("python");
    expect(reads.length).toBe(beforeFocus);
    await webExpect(panel.locator('a[href^="/roles/"]')).toHaveAttribute("href", /-1$/);
    await webExpect(panel.locator('a[href^="/warmup/"]')).toHaveAttribute(
      "href",
      new RegExp("requirement=1&course=" + project.id + "&courseVersion=.+&skill=python#course-en$"),
    );
    await panel.getByRole("button", { name: "Next project", exact: true }).click();
    await webExpect(panel).toContainText(other.draft.practice.prompt);
    await webExpect(panel).not.toContainText(project.draft.practice.prompt);
    expect(
      (await new AxeBuilder({ page }).include("article details").analyze()).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    stale = true;
    await panel.getByRole("button", { name: "Previous project", exact: true }).click();
    await webExpect(panel).toContainText("This project has changed");
    await webExpect(panel.getByRole("link")).toHaveCount(0);
    expect(reads.every((path) => /^GET \/api\/v1\/courses\/[a-f0-9-]{36}\/$/.test(path))).toBe(
      true,
    );
    await select.selectOption("");
    await webExpect(panel).toHaveCount(0);
  } finally {
    await browser.close();
  }
}, 60000);
