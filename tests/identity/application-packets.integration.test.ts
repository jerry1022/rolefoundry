import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { packetSchema, packetPageSchema } from "../../src/modules/outcomes/model";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember;
const input = {
  title: "Authored AI role",
  company: "Fictional employer",
  description: "Python engineering experience required.\nEvaluate a small synthetic model.",
  resumeVersionId: null,
  locale: "en",
};
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
async function create(key = crypto.randomUUID(), data: unknown = input, user = owner) {
  return stack.request("outcomes/packets", user, "POST", data, { "Idempotency-Key": key });
}
it("stores private packets idempotently, enforces revisions and prevents deleted request resurrection", async () => {
  const key = crypto.randomUUID();
  const response = await create(key);
  expect(response.status).toBe(201);
  const packet = packetSchema.parse((await response.json()).data);
  expect(packet.ownerId).toBe(owner.id);
  expect(packet.resume).toBeNull();
  const repeated = await create(key);
  expect((await repeated.json()).data.id).toBe(packet.id);
  expect((await create(key, { ...input, title: "Changed input" })).status).toBe(409);
  const edit = {
    expectedRevision: 1,
    letter: "Owner-authored draft, not submitted.",
    checked: ["source"],
  };
  expect((await stack.request(`outcomes/packets/${packet.id}`, other, "PATCH", edit)).status).toBe(
    404,
  );
  const saved = await stack.request(`outcomes/packets/${packet.id}`, owner, "PATCH", edit);
  expect(saved.status).toBe(200);
  expect((await saved.json()).data.revision).toBe(2);
  expect((await stack.request(`outcomes/packets/${packet.id}`, owner, "PATCH", edit)).status).toBe(
    409,
  );
  const listed = await stack.request("outcomes/packets", owner);
  const page = packetPageSchema.parse((await listed.json()).data);
  expect(page.data.find((p) => p.id === packet.id)?.letter).toBe(edit.letter);
  const otherPage = await stack.request("outcomes/packets", other);
  expect((await otherPage.json()).data.data).toEqual([]);
  expect(
    (await stack.request(`outcomes/packets/${packet.id}`, owner, "DELETE", { expectedRevision: 1 }))
      .status,
  ).toBe(409);
  expect(
    (await stack.request(`outcomes/packets/${packet.id}`, owner, "DELETE", { expectedRevision: 2 }))
      .status,
  ).toBe(200);
  expect((await create(key)).status).toBe(404);
});
it("requires a verified owner and bounds both HTTP and direct RPC input", async () => {
  expect((await stack.request("outcomes/packets")).status).toBe(401);
  expect((await create(crypto.randomUUID(), { ...input, ownerId: other.id })).status).toBe(400);
  expect(
    (await create(crypto.randomUUID(), { ...input, resumeVersionId: crypto.randomUUID() })).status,
  ).toBe(404);
  const direct = await owner.client.rpc("application_packet_create", {
    p_input: { ...input, title: { unsafe: "object" } },
    p_key: crypto.randomUUID(),
  });
  expect(direct.error?.message).toContain("RF_INVALID_INPUT");
  const raw = await owner.client.from("application_packets").select("*");
  expect(raw.error).not.toBeNull();
});
it("exports private packets and purges derived text when its source resume is deleted", async () => {
  const doc = crypto.randomUUID(),
    version = crypto.randomUUID(),
    fact = crypto.randomUUID();
  await stack.sql.query(
    "insert into public.resume_documents(id,user_id,filename,source_kind,request_key,request_hash,status,current_version) values($1,$2,'authored-fixture.txt','text',$3,'authored','confirmed',1)",
    [doc, owner.id, crypto.randomUUID()],
  );
  const content = {
    facts: [
      {
        id: fact,
        text: "Authored Python project",
        kind: "project",
        state: "completed",
        skillIds: ["python"],
        sourceBlockId: null,
      },
    ],
    sections: [{ id: fact, heading: "Projects", factIds: [fact] }],
  };
  await stack.sql.query(
    "insert into public.resume_versions(id,document_id,version,content,dictionary_version) values($1,$2,1,$3,(select max(version) from public.dictionary_versions))",
    [version, doc, content],
  );
  expect(
    (await create(crypto.randomUUID(), { ...input, resumeVersionId: version }, other)).status,
  ).toBe(404);
  const response = await create(crypto.randomUUID(), { ...input, resumeVersionId: version });
  expect(response.status).toBe(201);
  const packet = packetSchema.parse((await response.json()).data);
  expect(packet.resume?.content.facts[0].text).toBe("Authored Python project");
  const snapshot = await stack.sql.query("select public.account_export_snapshot($1) as data", [
    owner.id,
  ]);
  expect(
    snapshot.rows[0].data.data.applicationPackets.some((p: { id: string }) => p.id === packet.id),
  ).toBe(true);
  await stack.sql.query(
    "update public.resume_documents set deleted_at=clock_timestamp(),status='deleted' where id=$1",
    [doc],
  );
  const remaining = await stack.sql.query(
    "select count(*) from public.application_packets where id=$1",
    [packet.id],
  );
  expect(Number(remaining.rows[0].count)).toBe(0);
});
it("preserves an anonymous JD draft when initial authorization finishes after typing", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const description = "Preferred: Python for automation.\nMandatory: SQL for data analysis.";
  try {
    const page = await context.newPage();
    await page.route("**/api/v1/outcomes/packets**", async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    await page.goto(`${stack.origin}/prepare/`);
    await webExpect(
      page.getByRole("button", { name: "Build preparation packet", exact: true }),
    ).toBeEnabled();
    await page.getByLabel("Role title", { exact: true }).fill("Anonymous authored role");
    await page.getByLabel("Job description", { exact: true }).fill(description);
    release();
    await webExpect(
      page.getByRole("status").filter({
        hasText:
          "Preview a pasted JD without an account. Sign in when you want to save your preparation.",
      }),
    ).toBeVisible();
    await webExpect(page.locator(".preparation-workspace").getByRole("alert")).toHaveCount(0);
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Anonymous authored role",
    );
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(description);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "Requirements and evidence", exact: true }),
    ).toBeVisible();
    await webExpect(
      page.getByRole("heading", { name: "Required topics without a completed resume example" }),
    ).toBeVisible();
    await webExpect(page.getByRole("link", { name: /^Explore SQL resources/ })).toHaveAttribute(
      "href",
      "/courses/?skill=sql",
    );
    await page.getByText("Find an exercise by skill", { exact: true }).click();
    await webExpect(page.getByLabel("Practice topic")).toHaveValue("sql");
    await webExpect(
      page.getByRole("button", { name: "Save preparation", exact: true }),
    ).toBeDisabled();
    await webExpect(
      page.getByRole("status").filter({ hasText: "3 known template placeholders remain." }),
    ).toBeVisible();
    const nextPlaceholder = page.getByRole("button", {
      name: "Select next placeholder",
      exact: true,
    });
    const editable = page.locator("#packet-letter");
    const original = await editable.inputValue();
    const selectedPrompt = () =>
      editable.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd));
    await nextPlaceholder.click();
    await webExpect(editable).toBeFocused();
    expect(await selectedPrompt()).toBe("[Add a truthful, specific example relevant to this role.]");
    await nextPlaceholder.click();
    expect(await selectedPrompt()).toBe(
      "[Explain your interest in this team and verify every statement before sending.]",
    );
    await nextPlaceholder.click();
    expect(await selectedPrompt()).toBe("[Your name]");
    expect(await editable.inputValue()).toBe(original);
    await page.keyboard.insertText("Test applicant");
    await nextPlaceholder.click();
    expect(await selectedPrompt()).toBe("[Add a truthful, specific example relevant to this role.]");
    const authoredLetter =
      "Dear hiring team,\n\nThis is an authored practice draft for a browser download check.\n\nLocal fixture author";
    await page.getByLabel("Editable cover-letter draft", { exact: true }).fill(authoredLetter);
    await webExpect(
      page.getByRole("status").filter({ hasText: "known template placeholders remain." }),
    ).toHaveCount(0);
    await webExpect(nextPlaceholder).toHaveCount(0);
    const pendingDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download letter only", exact: true }).click();
    const download = await pendingDownload;
    expect(download.suggestedFilename()).toBe("cover-letter.txt");
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(chunk);
    expect(Buffer.concat(chunks).toString("utf8")).toBe(authoredLetter);
    const resources = page.getByRole("link", { name: "Explore Python resources ↗", exact: true });
    await webExpect(resources).toHaveAttribute("href", "/courses/?skill=python");
    await webExpect(resources).toHaveAttribute("target", "_blank");
    const popupPromise = page.waitForEvent("popup");
    await resources.click();
    const popup = await popupPromise;
    await webExpect(popup.getByLabel("Course skill filter", { exact: true })).toHaveValue("python");
    expect(new URL(popup.url()).search).toBe("?skill=python");
    await popup.close();
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(description);
    await page.getByRole("button", { name: /繁體中文/ }).click();
    await webExpect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
    expect(new URL(page.url()).pathname).toBe("/prepare/");
    await webExpect(page.locator(".preparation-input input").first()).toHaveValue(
      "Anonymous authored role",
    );
    await webExpect(page.locator(".preparation-input textarea").first()).toHaveValue(description);
  } finally {
    release();
    await context.close();
    await browser.close();
  }
});
it("turns a pasted JD into reviewed practice using only public identifiers and course titles", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const courseId = crypto.randomUUID();
    const versionId = crypto.randomUUID();
    const marker = "Private authored description marker";
    const course = {
      id: courseId,
      versionId,
      providerId: "deeplearning-ai",
      providerName: "DeepLearning.AI",
      title: "AI Python for Beginners",
      url: "https://www.deeplearning.ai/courses/ai-python-for-beginners",
      summary: "A fixture course for checking reviewed practice.",
      skills: ["python"],
      prerequisiteSkills: [],
      prerequisiteCourseIds: [],
      language: "en",
      difficulty: "Beginner",
      format: "Course",
      officialMinutes: 690,
      editorialMinutes: null,
      durationNote: "Publisher running time",
      practice: {
        prompt: "Authored general Python exercise",
        completionCriteria: "Keep one test",
        minutes: 10,
      },
      version: 1,
      revision: 1,
      availability: "available",
      lastReviewedAt: null,
      dictionaryVersion: 1,
      source: {
        id: crypto.randomUUID(),
        name: "Course lookup fixture",
        publisher: "DeepLearning.AI",
        rightsSummary: "Synthetic test record",
        isDemo: false,
      },
    };
    const evaluation = {
      ...course,
      id: crypto.randomUUID(),
      versionId: crypto.randomUUID(),
      title: "Evaluating AI Agents",
      url: "https://www.deeplearning.ai/courses/evaluating-ai-agents",
      skills: ["evaluation", "agents"],
    };
    const memory = {
      ...course,
      id: crypto.randomUUID(),
      versionId: crypto.randomUUID(),
      title: "Building Memory-Aware Agents",
      url: "https://www.deeplearning.ai/courses/agent-memory-building-memory-aware-agents",
      skills: ["agents"],
    };
    const searches: string[] = [];
    let sqlUnavailable = true;
    await context.route("**/api/v1/courses**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.replace(/\/$/, "").endsWith(courseId))
        return route.fulfill({ json: { data: course } });
      if (url.pathname.replace(/\/$/, "").endsWith(evaluation.id))
        return route.fulfill({ json: { data: evaluation } });
      searches.push(url.search);
      if (url.searchParams.get("q") === course.title)
        return route.fulfill({
          json: { data: [course], nextCursor: null, revision: 1, dictionaryVersion: 1 },
        });
      if (url.searchParams.get("q") === memory.title)
        return route.fulfill({
          json: { data: [memory], nextCursor: null, revision: 1, dictionaryVersion: 1 },
        });
      if (url.searchParams.get("q") === evaluation.title)
        return route.fulfill({
          json: {
            data: [
              { ...evaluation, url: course.url },
              { ...evaluation, title: evaluation.title + " with long example course names" },
            ],
            nextCursor: null,
            revision: 1,
            dictionaryVersion: 1,
          },
        });
      if (sqlUnavailable && url.searchParams.get("skill") === "sql")
        return route.fulfill({
          status: 503,
          json: {
            error: { code: "RF_UNAVAILABLE", message: "Fixture course service unavailable." },
          },
        });
      return route.fulfill({
        json: {
          data: url.searchParams.get("skill") === "python" ? [course] : [],
          nextCursor: null,
          revision: 1,
          dictionaryVersion: 1,
        },
      });
    });
    await page.goto(`${stack.origin}/prepare/`);
    await page.getByLabel("Role title", { exact: true }).fill("Authored external role");
    const requirement = `Preferred: Evaluate AI agents. ${marker}`;
    const description = `Python experience is required.\nSQL analytics for reporting.\nRAG (Retrieval-Augmented Generation) experience.\n${requirement}\nPreferred: Agent memory.\nPython scripts on CSV files. ${marker}`;
    await page.getByLabel("Job description", { exact: true }).fill(description);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const practice = page.locator(".preparation-quick-practice");
    await webExpect(practice.locator("summary")).toBeVisible();
    expect(searches).toEqual([]);
    await practice.locator("summary").click();
    const topic = practice.getByLabel("Practice topic");
    await webExpect(topic).toHaveValue("python");
    await webExpect(practice).toContainText("Using files in Python");
    const time = practice.getByLabel("Time for one exercise");
    await webExpect(time).toHaveValue("30");
    await webExpect(practice).toContainText("Hands-on practice · 25 min");
    await time.selectOption("90");
    await webExpect(practice).toContainText("Hands-on practice · 85 min");
    expect(searches).toEqual(["?skill=python"]);
    const link = practice.getByRole("link", { name: /^Practice with this course/ });
    const open = page.waitForEvent("popup");
    await link.click();
    const warmup = await open;
    const resource = new URL(warmup.url());
    expect([...resource.searchParams.keys()]).toEqual(["course", "courseVersion", "lesson"]);
    expect(resource.searchParams.get("lesson")).toBe("python-file-handling");
    await webExpect(warmup.locator(".warmup-course-exercise")).toContainText(
      "Using files in Python",
    );
    await warmup.close();
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(description);

    await topic.selectOption("sql");
    await webExpect(practice.getByRole("status")).toContainText(
      "Course suggestions could not be loaded",
    );
    await webExpect(practice).not.toContainText("Using files in Python");
    await webExpect(practice).toContainText("Write one success check and one edge case");
    sqlUnavailable = false;
    await practice.getByRole("button", { name: "Retry course suggestions" }).click();
    await webExpect(practice.getByRole("status")).toHaveCount(0);
    await webExpect(practice).toContainText("Write one success check and one edge case");
    expect(searches).toEqual(["?skill=python", "?skill=sql", "?skill=sql"]);

    await topic.selectOption("rag");
    await webExpect(practice.getByRole("status")).toHaveCount(0);
    const linkToPortfolio = practice.getByRole("link", { name: /^Build a RAG portfolio project/ });
    await webExpect(linkToPortfolio).toHaveAttribute("href", "/courses/rag-project/");
    const nextTab = page.waitForEvent("popup");
    await linkToPortfolio.click();
    const portfolio = await nextTab;
    await webExpect(portfolio).toHaveURL(`${stack.origin}/courses/rag-project/`);
    await webExpect(portfolio.locator("#rag-portfolio-path")).toBeVisible();
    await webExpect(portfolio.getByText("RAG benchmark worksheet", { exact: true })).toBeVisible();
    await portfolio.close();

    await page.setViewportSize({ width: 320, height: 844 });
    const mapped = page.locator(".preparation-requirement-practice");
    await mapped.locator("summary").click();
    await webExpect(mapped.getByRole("blockquote")).toHaveText([
      requirement,
      "Preferred: Agent memory.",
    ]);
    const longer = mapped.locator("div").filter({ hasText: "Preferred: Agent memory." });
    const memoryPractice = longer.getByRole("link", { name: /^Practice with this course/ });
    await webExpect(longer).toContainText("Choose 60 minutes to include the full lesson");
    await webExpect(memoryPractice).not.toHaveAttribute("href", /lesson=/);
    await webExpect(mapped.getByRole("link", { name: /^Evaluating AI Agents/ })).toHaveAttribute(
      "href",
      evaluation.url,
    );
    await webExpect(mapped).toContainText("Adding structure to your evaluations");
    await webExpect(mapped).toContainText("Hands-on practice · 23 min");
    const optionTime = mapped.getByLabel("Time for one exercise");
    await webExpect(optionTime).toHaveValue("30");
    await optionTime.selectOption("60");
    await webExpect(mapped).toContainText("Hands-on practice · 53 min");
    await webExpect(longer).not.toContainText("Choose 60 minutes");
    await webExpect(longer).toContainText("Hands-on practice · 43 min");
    await webExpect(memoryPractice).toHaveAttribute("href", /lesson=agent-tool-memory/);
    await webExpect(time).toHaveValue("90");
    const evaluationTab = page.waitForEvent("popup");
    await mapped
      .locator("div")
      .filter({ hasText: requirement })
      .getByRole("link", { name: /^Practice with this course/ })
      .click();
    const evaluationPractice = await evaluationTab;
    const params = new URL(evaluationPractice.url()).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      course: evaluation.id,
      courseVersion: evaluation.versionId,
      lesson: "agent-evaluation",
    });
    await webExpect(evaluationPractice.locator(".warmup-course-exercise")).toContainText(
      "Adding structure to your evaluations",
    );
    await evaluationPractice.close();
    const requests = searches.map((search) => Object.fromEntries(new URLSearchParams(search)));
    expect(requests.slice(0, 4)).toEqual([
      { skill: "python" },
      { skill: "sql" },
      { skill: "sql" },
      { skill: "rag" },
    ]);
    // Changing the budget reuses the results of these three public catalog searches.
    expect(requests.slice(4).sort((a, b) => a.q.localeCompare(b.q))).toEqual([
      { q: memory.title },
      { q: "Data Analytics" },
      { q: evaluation.title },
    ]);
    // The fourth mapped topic is only requested on an explicit per-excerpt action.
    const actions = page.locator(".preparation-evidence").getByRole("button", {
      name: "Practice this requirement",
    });
    await actions.last().click();
    const rehearsal = page.locator("details").filter({
      has: page.locator("summary", { hasText: "Rehearse one requirement" }),
    });
    const panel = rehearsal.locator(".rehearsal-courses");
    const expand = panel.getByRole("button", { name: "DeepLearning.AI practice for this excerpt" });
    await webExpect(expand).toHaveAttribute("aria-expanded", "false");
    expect(searches).toHaveLength(7);
    await rehearsal.getByRole("button", { name: "Start timer" }).click();
    await expand.click();
    await webExpect(rehearsal.getByRole("button", { name: "Pause timer" })).toHaveCount(0);
    await webExpect(panel).toContainText("Using files in Python");
    await panel.getByLabel("Time for one exercise").selectOption("60");
    await webExpect(panel).toContainText("Hands-on practice · 55 min");
    await webExpect(panel.getByRole("link", { name: /^Practice with this course/ }))
      .toHaveAttribute("href", /lesson=python-file-handling/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expand.click();
    await expand.click();
    await webExpect(panel).toContainText("Hands-on practice · 55 min");
    await actions.nth(3).click();
    await webExpect(expand).toHaveAttribute("aria-expanded", "false");
    await webExpect(panel).not.toContainText("Using files in Python");
    expect(searches.slice(7).map((s) => Object.fromEntries(new URLSearchParams(s)))).toEqual([
      { q: course.title },
    ]);
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(description);
    expect(
      searches.every((search) => !search.includes("Private") && !search.includes("marker")),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await context.close();
  } finally {
    await browser.close();
  }
});

it("round trips a guest private draft locally and requires confirmation before replacement", async () => {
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
    await page.goto(stack.origin + "/prepare/");
    await webExpect(
      page.getByRole("button", { name: "Build preparation packet", exact: true }),
    ).toBeEnabled();
    await page.getByLabel("Role title", { exact: true }).fill("Local portable draft");
    await page.getByLabel("Job description", { exact: true }).fill(input.description);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const letter = "Authored private letter · 日本語 · 繁體中文\nKeep this exact text.";
    const letterField = page.getByLabel("Editable cover-letter draft", { exact: true });
    await letterField.fill(letter);
    const firstCheck = page.locator(".preparation-result fieldset input").first();
    await firstCheck.check();

    const rebuilding = page.waitForEvent("dialog");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    expect((await rebuilding).message()).toBe(
      "Discard the unsaved letter and checklist changes for this preview?",
    );
    await webExpect(letterField).toHaveValue(letter);
    await webExpect(firstCheck).toBeChecked();

    const leaving = page.waitForEvent("dialog");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.locator("main").getByRole("link", { name: "Applications", exact: true }).click();
    expect((await leaving).message()).toBe(
      "You have unsaved application preparation. Leave this draft?",
    );
    await webExpect(page).toHaveURL(/\/prepare\/$/);
    await webExpect(letterField).toHaveValue(letter);
    await webExpect(firstCheck).toBeChecked();
    const unload = await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(unload).toBe(true);
    await page.locator(".preparation-transfer summary").click();
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download private draft", exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe("rolefoundry-private-draft.json");
    const stream = await download.createReadStream(),
      chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(chunk);
    const buffer = Buffer.concat(chunks),
      payload = JSON.parse(buffer.toString("utf8"));
    expect(payload.letter).toBe(letter);
    expect(payload.target).not.toHaveProperty("resumeVersionId");
    expect(payload).not.toHaveProperty("checked");
    expect(payload).not.toHaveProperty("ownerId");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByLabel("Role title", { exact: true }).fill("Unsaved current draft");
    await page
      .getByLabel("Restore private draft", { exact: true })
      .setInputFiles({ name: "private.json", mimeType: "application/json", buffer });
    await webExpect(page.locator(".preparation-transfer h3")).toHaveText("Local portable draft");
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Unsaved current draft",
    );
    await page.getByRole("button", { name: "Replace current draft", exact: true }).click();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Local portable draft",
    );
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(
      input.description,
    );
    await webExpect(page.getByLabel("Editable cover-letter draft", { exact: true })).toHaveValue(
      letter,
    );
    await webExpect(page.locator(".preparation-input select")).toHaveValue("");
    await webExpect(page.locator(".preparation-result fieldset input:checked")).toHaveCount(0);
    await page.getByLabel("Restore private draft", { exact: true }).setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          ...payload,
          target: { ...payload.target, resumeVersionId: crypto.randomUUID() },
        }),
      ),
    });
    await webExpect(
      page
        .getByRole("alert")
        .filter({ hasText: "This private draft file is invalid or too large." }),
    ).toBeVisible();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Local portable draft",
    );
    await page.getByLabel("Restore private draft", { exact: true }).setInputFiles({
      name: "oversize.json",
      mimeType: "application/json",
      buffer: Buffer.alloc(256 * 1024 + 1, 120),
    });
    await webExpect(
      page
        .getByRole("alert")
        .filter({ hasText: "This private draft file is invalid or too large." }),
    ).toBeVisible();
    for (const language of ["中文 繁體中文", "日本語 日本語"]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await webExpect(page.locator(".preparation-result textarea[aria-label]")).toHaveValue(letter);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: ".local/portable-draft-mobile.png", fullPage: true });
    expect(writes).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("supports a narrow mobile preview, private save and reload without applying", async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
        const index = part.indexOf("=");
        return {
          name: part.slice(0, index),
          value: part.slice(index + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    await page.goto(`${stack.origin}/prepare/`);
    await page.getByLabel("Role title", { exact: true }).fill("Synthetic mobile role");
    await page.getByLabel("Job description", { exact: true }).fill(input.description);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    await webExpect(page.getByRole("heading", { name: "Requirements and evidence" })).toBeVisible();
    await page
      .getByLabel("Editable cover-letter draft")
      .fill("Owner-authored mobile letter. No application sent.");
    const save = page.getByRole("button", { name: "Save preparation", exact: true });
    await webExpect(save).toBeEnabled();
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.status() === 200 &&
        response.url().includes("/outcomes/packets/"),
    );
    await save.click();
    await saved;
    await webExpect(save).toBeEnabled();
    await webExpect(
      page.getByRole("button", { name: "Delete preparation", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      }),
    ).toBe(false);
    await page.reload();
    await page.getByRole("button", { name: "Synthetic mobile role", exact: true }).click();
    const loadedLetter = page.getByLabel("Editable cover-letter draft");
    await webExpect(loadedLetter).toHaveValue("Owner-authored mobile letter. No application sent.");
    await loadedLetter.fill("Unsaved edit to the stored letter.");
    const replacing = page.waitForEvent("dialog");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("button", { name: "Synthetic mobile role", exact: true }).click();
    expect((await replacing).message()).toBe(
      "You have unsaved application preparation. Leave this draft?",
    );
    await webExpect(loadedLetter).toHaveValue("Unsaved edit to the stored letter.");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: ".local/application-preparation-mobile.png", fullPage: true });
  } finally {
    await context.close();
    await browser.close();
  }
});
it("keeps an explicit local restore when an owner saved-record lookup finishes later", async () => {
  const created = await create(crypto.randomUUID(), { ...input, title: "Saved deep-link record" }),
    saved = (await created.json()).data;
  const browser = await chromium.launch(),
    context = await browser.newContext();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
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
    await page.route("**/api/v1/outcomes/packets/**", async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    await page.goto(stack.origin + "/prepare/?record=" + saved.id);
    await page.locator(".preparation-transfer summary").click();
    await webExpect(page.getByLabel("Restore private draft", { exact: true })).toBeEnabled();
    const draft = {
      format: "rolefoundry-preparation-draft",
      version: 1,
      target: {
        title: "Explicit file restore",
        company: "Fictional",
        description: input.description,
        locale: "en",
      },
      letter: "Locally restored authored letter",
    };
    await page.getByLabel("Restore private draft", { exact: true }).setInputFiles({
      name: "draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(draft)),
    });
    await page.getByRole("button", { name: "Replace current draft", exact: true }).click();
    release();
    await webExpect(page.getByRole("button", { name: /Saved deep-link record/ })).toBeVisible();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Explicit file restore",
    );
    await webExpect(page.getByLabel("Editable cover-letter draft", { exact: true })).toHaveValue(
      draft.letter,
    );
  } finally {
    release();
    await context.close();
    await browser.close();
  }
});
it("clears previously loaded private preparation when the owner session is lost", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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
    await page.goto(`${stack.origin}/prepare/`);
    await page.getByRole("button", { name: "Synthetic mobile role", exact: true }).click();
    await webExpect(page.getByLabel("Editable cover-letter draft")).toHaveValue(
      "Owner-authored mobile letter. No application sent.",
    );
    await page.locator(".preparation-transfer summary").click();
    const staged = {
      format: "rolefoundry-preparation-draft",
      version: 1,
      target: {
        title: "Owner-staged local draft",
        company: "Fictional",
        description: input.description,
        locale: "en",
      },
      letter: "Private authored file",
    };
    await page.getByLabel("Restore private draft", { exact: true }).setInputFiles({
      name: "private.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(staged)),
    });
    await webExpect(page.locator(".preparation-transfer h3")).toHaveText(
      "Owner-staged local draft",
    );
    await context.clearCookies();
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await webExpect(
      page.getByRole("alert").filter({ hasText: "Sign in to continue." }),
    ).toBeVisible();
    await webExpect(page.locator(".preparation-transfer h3")).toHaveCount(0);
    await webExpect(page.getByLabel("Editable cover-letter draft")).toHaveCount(0);
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue("");
    await webExpect(
      page.getByRole("button", { name: "Synthetic mobile role", exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
    await browser.close();
  }
});

it("locates the exact required bullet after a long introduction without changing the draft", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const repeated = "①Pythonでデータ分析";
    const description = [
      "Preferred qualifications",
      repeated,
      ...Array.from({ length: 21 }, (_, i) => `Team introduction 🌱 ${i}`),
      "◆〖必須スキル・経験〗",
      repeated,
      "［加分條件］SQL reports",
    ].join("\n");
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill("Demo developer");
    const source = page.getByLabel("Job description", { exact: true });
    await source.fill(description);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const excerpt = page.locator(".preparation-evidence article");
    await webExpect(excerpt).toHaveCount(20);
    await webExpect(page.getByRole("link", { name: /^Explore Python resources/ })).toHaveAttribute(
      "href",
      "/courses/?skill=python",
    );
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    await letter.fill("Keep my edited draft");
    const toggle = page.getByRole("checkbox", {
      name: "Show only required items in this preview (1)",
    });
    await toggle.check();
    await webExpect(excerpt).toHaveCount(1);
    await webExpect(excerpt).toContainText(repeated);
    await webExpect(excerpt).toContainText("Mandatory");
    await excerpt.getByRole("button", { name: "Locate in job description" }).click();
    await webExpect(source).toBeFocused();
    expect(
      await source.evaluate((node: HTMLTextAreaElement) => [
        node.selectionStart,
        node.selectionEnd,
      ]),
    ).toEqual([
      description.lastIndexOf(repeated),
      description.lastIndexOf(repeated) + repeated.length,
    ]);
    await webExpect(source).toHaveValue(description);
    await toggle.uncheck();
    await webExpect(excerpt).toHaveCount(20);
    await webExpect(letter).toHaveValue("Keep my edited draft");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  } finally {
    await browser.close();
  }
});

it("rehearses one pasted excerpt locally and keeps the other excerpts and letter out of downloads", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" || request.url().includes("private-marker"))
        sent.push(request.url());
    });
    const selected = "Mandatory: Run Python scripts on CSV files.";
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill("Private fixture");
    await page
      .getByLabel("Job description", { exact: true })
      .fill("Preferred: SQL experience private-marker\n" + selected);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    await letter.fill("private-marker letter");
    const rehearsal = page
      .locator("details")
      .filter({ has: page.locator("summary", { hasText: "Rehearse one requirement" }) });
    const practice = page.locator(".preparation-evidence").getByRole("button", {
      name: "Practice this requirement",
    });
    await practice.first().click();
    await webExpect(rehearsal.getByRole("combobox")).toBeFocused();
    await webExpect(rehearsal.locator("blockquote")).toContainText("SQL experience");
    await rehearsal.getByRole("button", { name: "Try the follow-up" }).click();
    await rehearsal.getByRole("button", { name: "Start timer" }).click();
    await rehearsal.getByRole("button", { name: "Back to this requirement and evidence" }).click();
    await webExpect(practice.first()).toBeFocused();
    await webExpect(practice.first()).toBeInViewport();
    await webExpect(rehearsal.getByRole("button", { name: "Pause timer" })).toHaveCount(0);
    await practice.last().click();
    await webExpect(rehearsal.getByRole("combobox")).toBeFocused();
    await webExpect(rehearsal.getByRole("timer")).toHaveText("60 seconds remaining");
    await webExpect(rehearsal.locator("blockquote")).toHaveText(selected);
    const project = rehearsal.getByRole("link", { name: /Audit a CSV/ });
    await webExpect(project).toHaveAttribute("href", "/courses/practice/python-csv/");
    await webExpect(project).toHaveAttribute("rel", "noopener noreferrer");
    const download = page.waitForEvent("download");
    await rehearsal.getByRole("button", { name: /Download this excerpt/ }).click();
    const notes = await readFile(await (await download).path(), "utf8");
    expect(notes).toContain(selected);
    expect(notes).toContain("repeated ticket");
    expect(notes).toContain(stack.origin + "/courses/practice/python-csv/");
    expect(notes).not.toContain("private-marker");
    const timer = rehearsal.getByRole("timer");
    await webExpect(timer).toHaveText("60 seconds remaining");
    await rehearsal.getByRole("button", { name: "Start timer" }).click();
    await webExpect(timer).not.toHaveText("60 seconds remaining");
    await rehearsal.getByRole("button", { name: "Pause timer" }).click();
    await rehearsal.getByRole("button", { name: "Resume timer" }).click();
    await rehearsal.getByRole("button", { name: "Try the follow-up" }).click();
    await webExpect(timer).toHaveText("30 seconds remaining");
    await webExpect(rehearsal).toContainText("repeated ticket");
    await rehearsal.getByRole("combobox").selectOption("1");
    await webExpect(timer).toHaveText("60 seconds remaining");
    await webExpect(project).toHaveCount(0);
    await rehearsal.getByRole("button", { name: "Try the follow-up" }).click();
    await webExpect(rehearsal).toContainText("missing or duplicated rows");
    for (const [name, language] of [
      ["中文 繁體中文", "zh-TW"],
      ["日本語 日本語", "ja"],
      ["EN English", "en"],
    ]) {
      await page.getByRole("button", { name, exact: true }).click();
      await webExpect(page.locator("html")).toHaveAttribute("lang", language);
      await webExpect(page.getByRole("timer")).toContainText("30");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await page.getByRole("checkbox", { name: /Show only required items/ }).check();
    await rehearsal.locator("summary").click();
    await webExpect(rehearsal.getByRole("combobox").locator("option")).toHaveCount(1);
    await webExpect(rehearsal.locator("blockquote")).toHaveText(selected);
    await webExpect(letter).toHaveValue("private-marker letter");
    await page.clock.install({ time: new Date("2026-12-11T10:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-11T10:01:00Z"));
    await rehearsal.getByRole("button", { name: "Start timer" }).click();
    await page.clock.fastForward(15_000);
    await webExpect(timer).toHaveText("45 seconds remaining");
    await webExpect(rehearsal.locator('[aria-current="step"]')).toContainText("30 sec");
    await page.clock.fastForward(45_000);
    await webExpect(timer).toHaveText("0 seconds remaining");
    await webExpect(rehearsal.getByRole("status")).toContainText("Time is up.");
    await rehearsal.getByRole("button", { name: "Reset timer" }).click();
    await webExpect(timer).toHaveText("60 seconds remaining");
    expect(sent).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("opens a fixed pilot workshop from pasted text without including the applicant's details", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" || request.url().includes("private-marker"))
        sent.push(request.url());
    });
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill("private-marker");
    await page.getByLabel("Job description", { exact: true })
      .fill("Required: Deliver an AI prototype for private-marker customers.");
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const rehearsal = page.locator("details")
      .filter({ has: page.locator("summary", { hasText: "Rehearse one requirement" }) });
    await rehearsal.locator("summary").click();
    const link = rehearsal.getByRole("link", { name: /Decide whether to launch an AI pilot/ });
    await webExpect(link).toHaveAttribute("href", "/courses/ai-product-pilot/");
    await webExpect(link).toHaveAttribute("rel", "noopener noreferrer");
    const [workshop] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await webExpect(workshop.getByRole("region", { name: "AI product pilot worksheet" })).toBeVisible();
    expect(await workshop.evaluate(() => document.referrer)).toBe("");
    expect(await workshop.locator("body").innerText()).not.toContain("private-marker");
    expect(sent).toEqual([]);
  } finally {
    await browser.close();
  }
});
it("rehearses in another language without changing the site, the selected excerpt or the running stage", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const page = await context.newPage();
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" || request.url().includes("private-marker"))
        sent.push(request.url());
    });
    await page.goto(stack.origin + "/prepare/");
    const selected = "Required: Run Python scripts on CSV files.";
    await page.getByLabel("Role title", { exact: true }).fill("private-marker");
    await page
      .getByLabel("Job description", { exact: true })
      .fill(selected + "\nPreferred: private-marker");
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const rehearsal = page.locator('details:has([role="timer"])');
    await rehearsal.locator("summary").click();
    const group = rehearsal.getByRole("group", { name: "Question language" });
    const japanese = group.getByRole("button", { name: "日本語", exact: true });
    await japanese.click();
    await webExpect(japanese).toHaveAttribute("aria-pressed", "true");
    await webExpect(page.locator("html")).toHaveAttribute("lang", "en");
    await webExpect(rehearsal.locator("blockquote")).toHaveText(selected);
    await webExpect(rehearsal.locator("ol")).toContainText("目標と制約");
    await webExpect(rehearsal.locator("ol")).not.toContainText("What was the goal");
    await group.getByRole("checkbox").check();
    await webExpect(rehearsal.locator("ol")).toContainText("What was the goal");
    await rehearsal.getByRole("button", { name: "Try the follow-up" }).click();
    await webExpect(rehearsal.locator('p [lang="ja"]')).toContainText("同じチケット");
    await webExpect(rehearsal.locator('p [lang="en"]')).toContainText("repeated ticket");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      rehearsal.getByRole("button", { name: /Download this excerpt/ }).click(),
    ]);
    const text = await readFile(await download.path(), "utf8");
    expect(text).toContain(selected);
    expect(text).toContain("同じチケット");
    expect(text).toContain("repeated ticket");
    expect(text).toContain("目標と制約");
    expect(text).not.toContain("private-marker");
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
    await webExpect(rehearsal.locator('p [lang="ja"]')).toContainText("同じチケット");
    await webExpect(rehearsal.locator('p [lang="zh-TW"]')).toContainText("同一張工單");
    await webExpect(rehearsal.getByRole("timer")).toContainText("30");
    await rehearsal.getByRole("button", { name: "跟隨介面", exact: true }).click();
    await webExpect(rehearsal.locator('p [lang="ja"]')).toHaveCount(0);
    await webExpect(rehearsal.locator('p [lang="zh-TW"]')).toHaveCount(1);
    await webExpect(rehearsal.locator("blockquote")).toHaveText(selected);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(sent).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("pairs private examples locally and exports only explicitly selected visible lines", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" || request.url().includes("private-marker"))
        writes.push(request.url());
    });
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill("Data role");
    await page
      .getByLabel("Job description", { exact: true })
      .fill("Mandatory: Analyze CSV files with Python.\nPreferred: Write SQL reports.");
    const build = page.getByRole("button", { name: "Build preparation packet", exact: true });
    await build.click();
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    const baseline = await letter.inputValue();
    const box = page
      .locator("details")
      .filter({ has: page.locator("summary", { hasText: "Compare resume examples privately" }) });
    await box.locator("summary").click();
    const area = box.getByRole("textbox");
    const compare = box.getByRole("button", { name: "Compare examples", exact: true });
    const lines = [
      "Prepared private-marker SQL queries.",
      "我用Python處理工單 private-marker A.",
      "Presented results to my team private-marker B.",
    ].join("\n");
    await area.fill("x".repeat(6001));
    await webExpect(compare).toBeDisabled();
    await webExpect(box.getByRole("alert")).toBeVisible();
    await area.fill(lines);
    await compare.click();
    const pairs = box.getByRole("combobox");
    await webExpect(pairs).toHaveCount(2);
    const download = box.getByRole("button", { name: /Download selected pairs/ });
    await webExpect(download).toBeDisabled();
    await webExpect(box.locator("blockquote").first()).toContainText("private-marker A");
    await pairs.first().selectOption("2");
    await webExpect(box.getByRole("listitem").first()).toContainText("No shared skill terms");
    await pairs.first().selectOption("1");
    await pairs.last().selectOption("0");
    const required = page.getByRole("checkbox", { name: /Show only required/ });
    await required.check();
    await webExpect(box.getByRole("status")).toContainText("1 of 1");
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    const selected = await readFile(await file.path(), "utf8");
    expect(selected).toContain("private-marker A");
    expect(selected).toContain("Analyze CSV files");
    expect(selected).not.toMatch(/SQL|private-marker B/);
    await required.uncheck();
    await webExpect(box.getByRole("status")).toContainText("2 of 2");
    await webExpect(letter).toHaveValue(baseline);
    await page.locator(".preparation-transfer summary").click();
    const [draft] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download private draft" }).click(),
    ]);
    expect(await readFile(await draft.path(), "utf8")).not.toContain("private-marker");
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      "private-marker",
    );
    expect(
      (await new AxeBuilder({ page }).include(".preparation-result").analyze()).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    page.once("dialog", (d) => d.dismiss());
    await build.click();
    await webExpect(area).toHaveValue(lines);
    await area.fill("Edited Python bullet");
    await webExpect(pairs).toHaveCount(0);
    await compare.click();
    await webExpect(download).toBeDisabled();
    await box.getByRole("button", { name: "Clear examples and pairings" }).click();
    await webExpect(area).toHaveValue("");
    await area.fill("private-marker");
    page.once("dialog", (d) => d.accept());
    await build.click();
    await webExpect(box).not.toHaveAttribute("open", "");
    await box.locator("summary").click();
    await webExpect(area).toHaveValue("");
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("locates application conditions beyond the preparation preview, locally and without erasing edits", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("condition-marker")) writes.push(r.url());
    });
    await page.goto(stack.origin + "/prepare/");
    const deadline = "応募締切は卒業予定日により異なる。";
    const long =
      "Read before applying. " + "🌿".repeat(600) + " Work permit required. condition-marker";
    const description = [
      "Required: Write SQL queries",
      ...Array(23).fill("A short introduction."),
      deadline,
      ...Array(8).fill("需具備英文能力。"),
      long,
      deadline,
    ].join("\n");
    const field = page.getByLabel("Job description", { exact: true });
    await page.getByLabel("Role title", { exact: true }).fill("Demo specialist");
    await field.fill(description);
    const build = page.getByRole("button", { name: "Build preparation packet", exact: true });
    await build.click();
    await webExpect(page.locator(".preparation-evidence")).not.toContainText(deadline);
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    await letter.fill("Keep this edit");
    const section = page.locator(".preparation-result .application-mentions");
    await section.locator("summary").click();
    const list = section.getByRole("listitem");
    await webExpect(list).toHaveCount(8);
    await section.getByRole("button", { name: "Show more excerpts (3 left)" }).click();
    await webExpect(list).toHaveCount(11);
    await section.getByRole("button", { name: "Application deadlines" }).click();
    await webExpect(list).toHaveCount(2);
    await list.last().getByRole("button", { name: "Add a deadline to my calendar" }).click();
    const calendar = section.getByRole("group", { name: "Application deadline", exact: true });
    await calendar.getByLabel("Deadline date").fill("2090-05-01");
    await calendar.getByLabel("Deadline time").fill("01:00");
    await calendar.getByLabel("Posting time zone").selectOption("Asia/Taipei");
    await calendar.getByLabel("Calendar alert").selectOption("0");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      calendar.getByRole("button", { name: "Download deadline (ICS)" }).click(),
    ]);
    const ics = (await readFile(await download.path(), "utf8")).replace(/\r\n /g, "");
    expect(ics).toContain("DTSTART:20900430T170000Z");
    expect(ics).not.toMatch(/VALARM|https?:|condition-marker|Demo specialist|Keep this edit|応募締切/);
    await list.last().getByRole("button", { name: "Locate in job description" }).click();
    await webExpect(field).toBeFocused();
    expect(await field.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(
      description.lastIndexOf(deadline),
    );
    await section.getByRole("button", { name: "Work permits and relocation" }).click();
    await webExpect(list).toHaveCount(1);
    await webExpect(list).toContainText("Work permit required");
    await list.getByRole("button").click();
    expect(
      await field.evaluate((el: HTMLTextAreaElement) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
    ).toContain("Work permit required");
    await webExpect(letter).toHaveValue("Keep this edit");
    await webExpect(field).toHaveValue(description);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include(".application-mentions").analyze()).violations,
    ).toEqual([]);
    expect(writes).toEqual([]);
    page.on("dialog", (d) => d.accept());
    await field.fill("Required: Design and build an accessible web page.");
    await build.click();
    await webExpect(section).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

it("takes a mobile applicant to invalid fields and then to the selected packet section", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 620 },
      reducedMotion: "reduce",
    });
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("applicant-marker")) sent.push(r.url());
    });
    await page.goto(stack.origin + "/prepare/");
    const build = page.getByRole("button", { name: "Build preparation packet", exact: true });
    const title = page.getByLabel("Role title", { exact: true });
    const description = page.getByLabel("Job description", { exact: true });
    await build.click();
    await webExpect(title).toBeFocused();
    await webExpect(title).toHaveAttribute("aria-invalid", "true");
    await webExpect(title).toHaveAccessibleDescription(/Enter a role title/);
    await title.fill("applicant-marker");
    await description.fill("too short");
    await build.click();
    await webExpect(description).toBeFocused();
    await webExpect(description).toHaveAttribute("aria-invalid", "true");
    await webExpect(page.locator("#packet-input-error")).toBeInViewport();
    await description.fill("Required: Review the editorial calendar every month.");
    await build.click();
    const heading = page.getByRole("heading", { name: "Requirements and evidence", exact: true });
    await webExpect(heading).toBeFocused();
    await webExpect(heading).toBeInViewport();
    const shortcuts = page.getByRole("group", { name: "Preparation shortcuts" });
    await webExpect(shortcuts.getByText("Study options")).toHaveCount(0);
    await description.fill(
      Array.from(
        { length: 20 },
        (_, i) => `Required: Run Python scripts on CSV files for project ${i}.`,
      ).join("\n"),
    );
    await build.click();
    await webExpect(heading).toBeFocused();
    await webExpect(page.locator("#packet-input-error")).toHaveCount(0);
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    for (const [name, target] of [
      ["Draft letter", letter],
      ["Study options", page.locator("#packet-learning")],
      ["Oral practice", page.locator("#packet-rehearsal summary")],
      ["Final checks", page.locator("#packet-checks")],
    ] as const) {
      await shortcuts.getByRole("button", { name }).click();
      await webExpect(target).toBeFocused();
      await webExpect(target).toBeInViewport();
      await webExpect
        .poll(() =>
          target.evaluate(
            (el) =>
              el.getBoundingClientRect().top -
              document.querySelector(".topbar")!.getBoundingClientRect().bottom,
          ),
        )
        .toBeGreaterThanOrEqual(0);
      if (name === "Draft letter") await letter.fill("applicant-marker private letter");
    }
    await webExpect(letter).toHaveValue("applicant-marker private letter");
    await webExpect(page.locator("#packet-rehearsal")).toHaveAttribute("open", "");
    expect(page.url()).toBe(stack.origin + "/prepare/");
    expect(sent).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("links local JD keywords to translated decision scenarios and fixed courses without exposing the draft", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 856 } });
    const page = await context.newPage();
    const leaks: string[] = [];
    context.on("request", (r) => {
      if (
        (r.url() + (r.postData() ?? "")).includes("jd-marker") ||
        r.url().includes("deeplearning.ai/")
      )
        leaks.push(r.url());
    });
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill("JD author role");
    const input = page.getByLabel("Job description", { exact: true });
    const text =
      "Preferred: Build a RAG service for jd-marker.\nMandatory: 使用SQL製作報表。\nPreferred: 動画編集の経験。\nPreferred: Python3.12 scripting.";
    await input.fill(text);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const letter = page.getByLabel("Editable cover-letter draft", { exact: true });
    await letter.fill("jd-marker private letter");
    const box = page.locator("#packet-scenarios");
    await box.locator(":scope > summary").click();
    const select = box.getByRole("combobox");
    await webExpect(select).toHaveValue("reconcile");
    await webExpect(select.locator("option")).toHaveCount(4);
    await webExpect(box.locator("mark")).toHaveText("SQL");
    await box.getByRole("button", { name: "Find the matched words in my description" }).click();
    await webExpect(input).toBeFocused();
    expect(
      await input.evaluate((el: HTMLTextAreaElement) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
    ).toBe("SQL");
    await select.selectOption("python-retries");
    await webExpect(box.locator("mark")).toHaveText("Python3.12");
    await webExpect(box.locator('a[href^="/courses/challenges/"]')).toHaveAttribute(
      "href",
      "/courses/challenges/python-retries/",
    );
    await webExpect(box.locator('a[href^="https://www.deeplearning.ai/"]')).toHaveAttribute(
      "href",
      "https://www.deeplearning.ai/courses/ai-python-for-beginners",
    );
    await select.selectOption("formats");
    await box.locator("details summary").click();
    const link = box.locator('a[href^="/courses/role-practice/"]');
    await webExpect(link).toHaveAttribute("href", "/courses/role-practice/#case=formats");
    const provider = box.locator('a[href^="https://www.deeplearning.ai/"]');
    await webExpect(provider).toHaveAttribute(
      "href",
      "https://www.deeplearning.ai/courses/ai-agents-for-image-and-video-generation",
    );
    await webExpect(provider).toHaveAttribute("rel", "noopener noreferrer");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include("#packet-scenarios").analyze()).violations,
    ).toEqual([]);
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(link).toHaveAttribute("href", "/courses/role-practice/ja/#case=formats");
    const [popup] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await webExpect(popup.locator('article[aria-labelledby="practice-title"]')).toHaveAttribute(
      "lang",
      "ja",
    );
    await webExpect(
      popup.locator('button[aria-pressed="true"]').filter({ hasText: "Lalamove" }),
    ).toBeVisible();
    await popup.close();
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.getByRole("checkbox", { name: /Show only required items/ }).check();
    await webExpect(box.locator("mark")).toHaveText("SQL");
    await webExpect(select).toHaveCount(0);
    await webExpect(link).toHaveAttribute("href", "/courses/role-practice/#case=reconcile");
    await webExpect(letter).toHaveValue("jd-marker private letter");
    await webExpect(input).toHaveValue(text);
    expect(leaks).toEqual([]);
  } finally {
    await browser.close();
  }
});

it("reviews an edited letter locally against completed resume facts without changing the export", async () => {
  const doc = crypto.randomUUID(),
    version = crypto.randomUUID(),
    fact = crypto.randomUUID(),
    learning = crypto.randomUUID();
  const browser = await chromium.launch();
  try {
    await stack.sql.query(
      "insert into public.resume_documents(id,user_id,filename,source_kind,request_key,request_hash,status,current_version) values($1,$2,'letter-check.txt','text',$3,'authored','confirmed',1)",
      [doc, owner.id, crypto.randomUUID()],
    );
    const content = {
      facts: [
        {
          id: fact,
          text: "Synthetic Python service reduced latency by 12.5%.",
          kind: "project",
          state: "completed",
          skillIds: ["python"],
          sourceBlockId: null,
        },
        {
          id: learning,
          text: "Target improvement of 25%.",
          kind: "project",
          state: "learning",
          skillIds: ["python"],
          sourceBlockId: null,
        },
      ],
      sections: [{ id: fact, heading: "Projects", factIds: [fact, learning] }],
    };
    await stack.sql.query(
      "insert into public.resume_versions(id,document_id,version,content,dictionary_version) values($1,$2,1,$3,(select max(version) from public.dictionary_versions))",
      [version, doc, content],
    );
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
        const index = part.indexOf("=");
        return {
          name: part.slice(0, index),
          value: part.slice(index + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    const leaks: string[] = [];
    page.on("request", (r) => {
      if ((r.url() + (r.postData() ?? "")).includes("private-letter-marker"))
        leaks.push(r.method());
    });
    await page.goto(stack.origin + "/prepare/");
    await page.getByLabel("Role title", { exact: true }).fill(input.title);
    await page.getByLabel("Company", { exact: true }).fill(input.company);
    await page.getByLabel("Job description", { exact: true }).fill(input.description);
    await page.getByLabel("Confirmed resume version", { exact: true }).selectOption(version);
    await page.getByRole("button", { name: "Build preparation packet", exact: true }).click();
    const letter = page.locator("#packet-letter");
    await webExpect(letter).toHaveValue(/Synthetic Python service/);
    const line = "🧪 private-letter-marker １２．５％";
    const value = [input.title, line, "", line, "25%"].join("\n");
    await letter.fill(value);
    const review = page.locator("#packet-letter-review");
    await review.locator("summary").click();
    await webExpect(review.locator("blockquote")).toHaveText([
      content.facts[0].text,
      content.facts[0].text,
    ]);
    await webExpect(
      review.getByText("No matching percentage in completed resume entries."),
    ).toBeVisible();
    await webExpect(
      review.getByText("Exact wording missing. Check the intended recipient."),
    ).toHaveCount(1);
    const selected = () =>
      letter.evaluate((el: HTMLTextAreaElement) => [
        el.selectionStart,
        el.value.slice(el.selectionStart, el.selectionEnd),
      ]);
    await review.getByRole("button", { name: "Select line 4 repeated from line 2" }).click();
    expect(await selected()).toEqual([value.lastIndexOf(line), line]);
    await review.getByRole("button", { name: "Select １２．５％ on line 4" }).click();
    expect(await selected()).toEqual([value.lastIndexOf("１２．５％"), "１２．５％"]);
    await review.getByRole("button", { name: "Select 25% on line 5" }).click();
    expect(await selected()).toEqual([value.indexOf("25%"), "25%"]);
    const cap = review.getByRole("textbox");
    await cap.fill("0");
    await webExpect(cap).toHaveAttribute("aria-invalid", "true");
    await cap.fill(String(value.length - 3));
    await review.getByRole("button", { name: "Select text beyond the limit" }).click();
    expect(await selected()).toEqual([value.length - 3, "25%"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).include("#packet-letter-review").analyze()).violations.map(
        (v) => v.id,
      ),
    ).toEqual([]);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download letter only" }).click(),
    ]);
    expect(await readFile(await download.path(), "utf8")).toBe(value);
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(review.locator("summary")).toHaveText("応募前に応募文を確認");
    await webExpect(cap).toHaveValue(String(value.length - 3));
    await webExpect(letter).toHaveValue(value);
    expect(leaks).toEqual([]);
  } finally {
    await browser.close();
    await stack.sql.query("delete from public.resume_documents where id=$1 and user_id=$2", [
      doc,
      owner.id,
    ]);
  }
});
