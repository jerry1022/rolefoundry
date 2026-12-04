import { test, expect } from "@playwright/test";
import { questions } from "../../src/modules/interview/questions";
import { sessionSchema } from "../../src/modules/interview/model";
const id = "00000000-0000-4000-8000-000000000001";
for (const mode of ["alternate", "same"] as const) {
  test(`retake ${mode} preserves context and opens a clean frozen question set`, async ({
    page,
  }) => {
    test.skip(
      process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
      "Requires connected UI flag; transport mocked.",
    );
    const source = sessionSchema.parse({
      id,
      locale: "en",
      level: "mid",
      weekly_hours: 2,
      role_context: "Build a reliable retrieval assistant",
      question_set: questions("en"),
      question_form: 0,
      revision: 2,
      state: "completed",
      answers: { project: "I compared a fixed baseline." },
      custom_questions: {
        project: {
          prompt: "Describe your actual retrieval assistant project and its success metric.",
          quote: "retrieval assistant",
          hint: "Define the problem.",
        },
      },
      report: {
        feedback: {
          reviews: [
            {
              answerRef: "project",
              quote: "fixed baseline",
              strength: "A comparison is described.",
              improvement: null,
              practice: null,
            },
          ],
        },
        courses: [],
        plan: [],
        provider: "lunaroute",
        model: "fixture",
        templateVersion: "interview-report-v1",
        generatedAt: "2026-12-03T00:00:00Z",
      },
      error_code: null,
      attempts: 1,
      retake_of: null,
      created_at: "2026-12-03T00:00:00Z",
      updated_at: "2026-12-03T00:00:00Z",
      lease_until: null,
    });
    let created: ReturnType<typeof sessionSchema.parse> | undefined;
    const keys: string[] = [];
    await page.route("**/api/v1/interviews**", async (route) => {
      const req = route.request();
      if (req.method() === "POST") {
        keys.push(req.headers()["idempotency-key"]);
        const body = req.postDataJSON();
        expect(body).toMatchObject({
          retakeOf: id,
          retakeMode: mode,
          locale: source.locale,
          level: source.level,
          roleContext: source.role_context,
          weeklyHours: 2,
        });
        created ??= sessionSchema.parse({
          ...source,
          id: "00000000-0000-4000-8000-000000000002",
          state: "active",
          report: null,
          answers: {},
          revision: 1,
          attempts: 0,
          retake_of: id,
          retake_mode: mode,
          question_form: mode === "alternate" ? 1 : 0,
          question_set: questions("en", mode === "alternate" ? 1 : 0),
          custom_questions: mode === "same" ? source.custom_questions : {},
          coaching: {},
          practice: {},
        });
        if (mode === "alternate" && keys.length === 1) {
          await route.fulfill({
            status: 503,
            json: {
              error: { code: "RF_UNAVAILABLE", message: "The service is temporarily unavailable." },
            },
          });
          return;
        }
        await route.fulfill({ json: { data: created } });
      } else
        await route.fulfill({
          json: {
            data: {
              ownerId: "00000000-0000-4000-8000-0000000000a1",
              sessions: [source, ...(created ? [created] : [])],
              reportEnabled: false,
              coachingEnabled: false,
              recipients: [],
            },
          },
        });
    });
    await page.goto(`/interviews/?session=${id}`);
    await expect(
      page.getByRole("heading", { name: "Your practice report", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: mode === "alternate" ? "Practice again" : "Repeat core questions",
        exact: true,
      })
      .click();
    if (mode === "alternate") {
      await expect(page.locator("main").getByRole("alert")).toBeVisible();
      await page.getByRole("button", { name: "Practice again", exact: true }).click();
      expect(keys).toHaveLength(2);
      expect(keys[1]).toBe(keys[0]);
    }
    await expect(
      page.getByText(`Question set ${mode === "alternate" ? 2 : 1}`, { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue("");
    const expectedPrompt =
      mode === "alternate" ? questions("en", 1)[0].prompt : source.custom_questions.project.prompt;
    await expect(
      page.getByRole("heading", { name: expectedPrompt, exact: true, level: 2 }),
    ).toBeVisible();
    await expect(page.getByText(source.role_context, { exact: true })).toHaveCount(1);
    expect(source.answers.project).toBe("I compared a fixed baseline.");
  });
}
