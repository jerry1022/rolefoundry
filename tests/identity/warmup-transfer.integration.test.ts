import { beforeAll, afterAll, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { parseWarmupDraft } from "../../src/modules/outcomes/portable-warmup";
import { parsePracticeReview } from "../../src/modules/outcomes/portable-review";
import { sessionSchema } from "../../src/modules/interview/model";
import { sessionQuestions } from "../../src/modules/interview/questions";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember;
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
it.each(["preset", "personal"])("downloads guest work for a %s question, returns reader feedback and explicitly imports/saves it as owned practice and pins the same question in linked practice", async (kind) => {
  const browser = await chromium.launch();
  try {
    const guest = await browser.newContext({
        reducedMotion: "reduce",
        permissions: ["clipboard-read", "clipboard-write"],
      }),
      page = await guest.newPage(),
      guestWrites: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET") guestWrites.push(r.method());
    });
    await page.goto(stack.origin + "/warmup/");
    const personal = "How did you verify the quality of the held-out evaluation? 測試問題";
    if (kind === "personal") {
      await page.getByText("Practice my own question", { exact: true }).click();
      await page.locator("#personal-question").fill(personal);
      await page.getByRole("button", { name: "Practice this question", exact: true }).click();
    }
    await page.locator("#warmup-context").fill("Authored local context: a constrained evaluation.");
    await page.locator("#warmup-action").fill("I compared two approaches using held-out cases.");
    await page
      .locator("#warmup-evidence")
      .fill("I recorded observable failures; no invented metric.");
    await page.locator("#warmup-next").fill("Explain one failure case more clearly.");
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download reusable draft (JSON)", exact: true }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toBe("rolefoundry-warmup.json");
    const raw = await readFile((await download.path())!),
      draft = parseWarmupDraft(raw);
    if (kind === "personal")
      expect(draft).toMatchObject({ version: 3, kind, role: null, question: personal });
    expect(draft.fields.action).toContain("I compared two approaches");
    await page.getByRole("button", { name: "Copy reusable draft (JSON)", exact: true }).click();
    await webExpect(page.getByRole("status").filter({ hasText: "Draft copied." })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(raw.toString("utf8"));
    expect(guestWrites).toEqual([]);
    await guest.close();
    const reviewerContext = await browser.newContext({ reducedMotion: "reduce" });
    const reviewer = await reviewerContext.newPage(),
      reviewerRequests: string[] = [];
    reviewer.on("request", (r) => {
      if (r.method() !== "GET" || new URL(r.url()).pathname.startsWith("/api/"))
        reviewerRequests.push(r.url());
    });
    await reviewer.goto(stack.origin + "/review/");
    await reviewer.getByText("Paste a reusable draft (JSON)", { exact: true }).click();
    const pasted = reviewer.getByLabel("Practice draft JSON", { exact: true });
    const preview = reviewer.getByRole("button", { name: "Preview pasted draft", exact: true });
    await pasted.fill("{");
    await preview.click();
    await webExpect(
      reviewer.getByRole("alert").filter({ hasText: "Choose a valid RoleFoundry warm-up JSON file" }),
    ).toBeVisible();
    await pasted.fill(copied);
    await preview.click();
    await webExpect(pasted).toHaveValue("");
    await webExpect(reviewer.getByText(draft.fields.action, { exact: true })).toBeVisible();
    await reviewer
      .getByLabel("Which claim needs an example or stronger evidence?", { exact: true })
      .fill("Explain the held-out example and its limitation.");
    const returning = reviewer.waitForEvent("download");
    await reviewer.getByRole("button", { name: "Download review (JSON)", exact: true }).click();
    const returned = await readFile((await (await returning).path())!);
    expect(parsePracticeReview(returned).warmup).toEqual(draft);
    expect(reviewerRequests).toEqual([]);
    await reviewerContext.close();
    const context = await browser.newContext({ reducedMotion: "reduce" });
    await context.addCookies(
      owner.cookie.split("; ").map((p) => {
        const at = p.indexOf("=");
        return {
          name: p.slice(0, at),
          value: p.slice(at + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const member = await context.newPage(),
      posts: { path: string; body: Record<string, unknown> }[] = [];
    member.on("request", (r) => {
      if (r.method() === "POST")
        posts.push({ path: new URL(r.url()).pathname, body: r.postDataJSON() });
    });
    await member.goto(stack.origin + "/feedback/");
    await member.locator("summary").filter({ hasText: "Review a saved warm-up draft" }).click();
    await member.getByText("Paste a reusable draft (JSON)", { exact: true }).click();
    await member.getByLabel("Practice draft JSON", { exact: true }).fill(returned.toString("utf8"));
    await member.getByRole("button", { name: "Preview pasted draft", exact: true }).click();
    await webExpect(
      member.getByRole("button", { name: "Use this warm-up draft", exact: true }),
    ).toBeVisible();
    expect(posts).toEqual([]);
    await member.getByRole("button", { name: "Use this warm-up draft", exact: true }).click();
    await webExpect(
      member.getByRole("combobox", { name: "Record source", exact: true }),
    ).toHaveValue("practice");
    await webExpect(
      member.getByRole("combobox", { name: "Record source", exact: true }),
    ).toBeDisabled();
    await webExpect
      .poll(() =>
        member
          .getByRole("textbox", { name: "Your original answer (optional)", exact: true })
          .inputValue(),
      )
      .toContain(draft.fields.action);
    await member
      .getByRole("textbox", { name: "Role title", exact: true })
      .fill("Authored warm-up role");
    expect(posts).toEqual([]);
    const saving = member.waitForResponse(
      (r) =>
        r.status() === 201 &&
        r.request().method() === "POST" &&
        new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/outcomes/feedback",
    );
    await member.getByRole("button", { name: "Save recorded question", exact: true }).click();
    const saved = (await (await saving).json()).data;
    expect(saved.ownerId).toBe(owner.id);
    expect(saved.origin).toBe("practice");
    expect(saved.question).toBe(draft.question);
    expect(saved.feedback).toContain("Reader feedback (unverified)");
    expect(saved.feedback).toContain("Explain the held-out example and its limitation.");
    expect(saved.originalAnswer).toContain(draft.fields.action);
    expect(posts.every((p) => p.body.expectedOwnerId === owner.id)).toBe(true);
    await member
      .getByRole("combobox", { name: "Practice category", exact: true })
      .selectOption("project");
    const linking = member.waitForResponse(
      (r) =>
        r.status() === 201 &&
        r.request().method() === "POST" &&
        new URL(r.url()).pathname.endsWith("/practice/"),
    );
    await member.getByRole("button", { name: "Create linked practice", exact: true }).click();
    const linked = (await (await linking).json()).data;
    const loaded = await stack.request(`interviews/${linked.sessionId}`, owner);
    expect(loaded.status).toBe(200);
    const session = sessionSchema.parse((await loaded.json()).data);
    expect(session.feedback_ref).toBe(saved.id);
    expect(session.feedback_origin).toBe("practice");
    expect(sessionQuestions(session).find((q) => q.id === "project")?.prompt).toBe(draft.question);
    expect(session.state).toBe("active");
    expect(session.answers).toEqual({});
    expect(posts.every((p) => !p.path.includes("/report") && !p.path.includes("/coach"))).toBe(
      true,
    );
    const removed = await stack.request(`outcomes/feedback/${saved.id}`, owner, "DELETE", {
      expectedRevision: linked.record.revision,
    });
    expect(removed.status).toBe(200);
    expect((await stack.request(`interviews/${linked.sessionId}`, owner)).status).toBe(404);
  } finally {
    await browser.close();
  }
});
it("rejects a stale expected owner before creating a note while retaining legacy create compatibility", async () => {
  const input = {
    title: "Authored stale-owner draft",
    company: "Local fixture",
    question: "Which result supports your contribution?",
    originalAnswer: "Local private fixture",
    feedback: "Self-reflection",
    interviewDate: null,
    origin: "practice",
  };
  for (const actor of [owner, other]) {
    const response = await stack.request(
      "outcomes/feedback",
      actor,
      "POST",
      { ...input, expectedOwnerId: actor.id === owner.id ? other.id : owner.id },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const list = await stack.request("outcomes/feedback", actor);
    expect((await list.json()).data.data).toEqual([]);
  }
  const legacy = await stack.request("outcomes/feedback", owner, "POST", input, {
    "Idempotency-Key": crypto.randomUUID(),
  });
  expect(legacy.status).toBe(201);
  const record = (await legacy.json()).data;
  expect(
    (
      await stack.request(`outcomes/feedback/${record.id}`, owner, "DELETE", {
        expectedRevision: record.revision,
      })
    ).status,
  ).toBe(200);
});

it("previews RAG results after signing in on the same tab and saves them only on request", async () => {
  const learner = await stack.member();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    context.setDefaultTimeout(6000);
    const writes: string[] = [];
    context.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        request.method() !== "GET" &&
        path.startsWith("/api/v1/") &&
        !path.startsWith("/api/v1/identity/") &&
        !request.redirectedFrom()
      ) writes.push(path);
    });
    const page = await context.newPage();
    await page.goto(stack.origin + "/courses/#rag-portfolio-path");
    const worksheet = page.locator("details.learning-rag-benchmark");
    await worksheet.locator(":scope > summary").click();
    await worksheet
      .getByRole("combobox", { name: "Question 1 Baseline", exact: true })
      .selectOption("unsupported");
    await worksheet
      .getByRole("combobox", { name: "Question 1 Reranked", exact: true })
      .selectOption("supported");
    const waiting = page.waitForEvent("download");
    await worksheet.getByRole("button", { name: "Download portfolio draft (JSON)" }).click();
    const bytes = await readFile((await (await waiting).path())!);
    expect(parseWarmupDraft(bytes).fields.evidence).toContain("Reranked passed 1 of 1");

    await worksheet.getByRole("link", { name: "Prepare portfolio draft", exact: true }).click();
    const portfolioUrl = stack.origin + "/skills/?draft=rag-benchmark#capability-evidence";
    await webExpect(page).toHaveURL(portfolioUrl);
    const signIn = page.getByRole("link", { name: "Sign in to your account" });
    await webExpect(signIn).toHaveAttribute("href", "/account/?returnWorkSample=rag-benchmark");
    await signIn.click();
    await page.getByLabel("Email address").fill(learner.email);
    await page.getByRole("button", { name: "Send sign-in code" }).click();
    await page.getByLabel("Sign-in code").fill(await stack.mailCode(learner));
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    await webExpect(page).toHaveURL(portfolioUrl);

    const evidence = page;
    await webExpect(evidence.getByLabel("Evidence type")).toHaveValue("portfolio-reference");
    await webExpect(evidence.getByLabel("Context", { exact: true })).toHaveValue("");
    await webExpect(evidence.getByText("Review warm-up contents", { exact: true })).toBeVisible();
    await webExpect(evidence.getByText(/Self-recorded practice ratings for a RAG benchmark/))
      .toBeVisible();
    expect(writes).toEqual([]);

    const separateTab = await context.newPage();
    await separateTab.goto(portfolioUrl);
    await webExpect(separateTab.getByLabel("Evidence type")).toHaveValue("portfolio-reference");
    await webExpect(separateTab.getByText("Review warm-up contents", { exact: true })).toHaveCount(0);
    await separateTab.getByText("Review a saved warm-up draft", { exact: true }).click();
    await separateTab.getByLabel("Warm-up draft file").setInputFiles({
      name: "rolefoundry-rag-portfolio-draft.json",
      mimeType: "application/json",
      buffer: bytes,
    });
    await webExpect(separateTab.getByText("Review warm-up contents", { exact: true })).toBeVisible();
    await separateTab.close();

    await evidence.getByRole("button", { name: "Use this warm-up draft" }).click();
    await webExpect(evidence.getByLabel("Context", { exact: true })).toHaveValue(
      /Self-recorded practice ratings.*Reranked passed 1 of 1/s,
    );
    await webExpect(evidence.getByLabel("Portfolio URL")).toHaveValue("");
    await webExpect(evidence.getByLabel("Evidence label")).toHaveValue("");
    expect(writes).toEqual([]);

    await evidence.getByLabel("Evidence label").fill("RAG benchmark work sample");
    await evidence.getByLabel("Portfolio URL").fill("https://example.com/rag-work-sample");
    await evidence.getByRole("checkbox", { name: "RAG & retrieval", exact: true }).check();
    const saved = evidence.waitForResponse(
      (response) =>
        response.status() === 201 &&
        response.request().method() === "POST" &&
        /\/api\/v1\/evidence\/?$/.test(new URL(response.url()).pathname),
    );
    await evidence.getByRole("button", { name: "Add evidence", exact: true }).click();
    const receipt = (await (await saved).json()).data;
    expect(receipt.evidence).toMatchObject({
      source: "portfolio-reference",
      reviewState: "unreviewed",
      canonicalSkills: ["rag"],
      context: expect.stringContaining("Reranked passed 1 of 1"),
    });
    await webExpect(
      evidence.getByRole("heading", { name: "RAG benchmark work sample" }),
    ).toBeVisible();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatch(/\/api\/v1\/evidence\/?$/);
    await evidence.reload();
    await webExpect(evidence.getByLabel("Evidence type")).toHaveValue("portfolio-reference");
    await webExpect(evidence.getByText("Review warm-up contents", { exact: true })).toHaveCount(0);
    await context.close();
  } finally {
    await browser.close();
  }
});


it("previews Agent evaluation as editable evidence with its DeepLearning.AI lesson", async () => {
  const learner = await stack.member();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.context().addCookies(
      learner.cookie.split("; ").map((value) => {
        const at = value.indexOf("=");
        return { name: value.slice(0, at), value: value.slice(at + 1), url: stack.origin };
      }),
    );
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (/\/api\/v1\/evidence\/?$/.test(path) && request.method() === "POST" && !request.redirectedFrom())
        writes.push(path);
    });
    await page.goto(stack.origin + "/courses/agent-evaluation/");
    const worksheet = page.getByRole("region", { name: "Agent trace worksheet" });
    const portfolio = worksheet.getByRole("link", { name: "Prepare portfolio draft", exact: true });
    await webExpect(portfolio).toHaveCount(0);
    for (const [index, choice] of ["route", "argument", "pass", "pass"].entries()) {
      await worksheet.getByLabel(`First issue in trace ${index + 1}`).selectOption(choice);
    }
    await worksheet.getByRole("button", { name: "Check trace labels" }).click();
    await portfolio.click();
    await webExpect(page).toHaveURL(stack.origin + "/skills/?draft=agent-evaluation#capability-evidence");
    await webExpect(page.getByText("Practice resource: Evaluating AI Agents · Adding structure to your evaluations", { exact: true })).toBeVisible();
    const notes = page.getByLabel("Context", { exact: true });
    await webExpect(notes).toHaveValue("");
    await page.getByRole("button", { name: "Use this warm-up draft" }).click();
    await webExpect(notes).toHaveValue(/Fictional agent trace review.*3 of 4 trace labels match the rubric.*Unsupported final answer/s);
    const work = await notes.inputValue();
    const contribution = "I would add an assertion that the final time matches the lookup result.";
    await notes.fill(work + "\n\n" + contribution);
    await page.getByLabel("Evidence label").fill("Agent tool-call regression test");
    await page.getByLabel("Portfolio URL").fill("https://example.com/agent-regression");
    await page.getByRole("checkbox", { name: "AI evaluation", exact: true }).check();
    expect(writes).toEqual([]);
    const saving = page.waitForResponse(
      (response) => response.status() === 201 && /\/api\/v1\/evidence\/?$/.test(new URL(response.url()).pathname),
    );
    await page.getByRole("button", { name: "Add evidence", exact: true }).click();
    const receipt = (await (await saving).json()).data;
    expect(receipt.evidence).toMatchObject({
      source: "portfolio-reference",
      reviewState: "unreviewed",
      canonicalSkills: ["evaluation"],
      context: expect.stringContaining(contribution),
    });
    expect(writes).toHaveLength(1);
  } finally {
    await browser.close();
  }
});
