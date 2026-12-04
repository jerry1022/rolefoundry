import { test, expect } from "@playwright/test";
test("role questions and answer coaching stay bound to the saved revision", async ({ page }) => {
  test.skip(
    process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
    "Requires connected UI flag; provider transport mocked.",
  );
  const id = "00000000-0000-4000-8000-000000000001";
  let session = {
    id,
    locale: "en",
    level: "mid",
    weekly_hours: 2,
    revision: 1,
    state: "active",
    answers: {} as Record<string, string>,
    custom_questions: {} as Record<string, unknown>,
    coaching: {} as Record<string, unknown>,
    role_context: "Build a reliable retrieval application.",
    report: null,
    error_code: null,
    attempts: 0,
    retake_of: null,
    created_at: "2026-12-03T00:00:00Z",
    updated_at: "2026-12-03T00:00:00Z",
    lease_until: null,
  };
  await page.route("**/api/v1/interviews**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() === "PATCH") {
      const input = req.postDataJSON();
      expect(input.expectedRevision).toBe(session.revision);
      session = { ...session, answers: input.answers, revision: session.revision + 1 };
    }
    if (path.includes("/coach")) {
      const input = req.postDataJSON();
      expect(input.expectedRevision).toBe(session.revision);
      if (input.kind === "questions")
        session = {
          ...session,
          custom_questions: {
            project: {
              prompt: "How would you measure retrieval quality for this role?",
              quote: "retrieval application",
              hint: "Define a baseline.",
            },
          },
          revision: session.revision + 1,
        };
      else {
        expect(session.answers.project).toContain("fixed evaluation set");
        session = {
          ...session,
          coaching: {
            project: {
              prompt: "How did you choose examples for that evaluation set?",
              quote: "fixed evaluation set",
              hint: "Describe how you selected your own test examples.",
            },
          },
          revision: session.revision + 1,
        };
      }
    }
    const list = req.method() === "GET" && !path.includes(id);
    await route.fulfill({
      json: {
        data: list
          ? {
              ownerId: "00000000-0000-4000-8000-0000000000a1",
              sessions: [session],
              reportEnabled: true,
              coachingEnabled: true,
              recipients: ["lunaroute"],
            }
          : session,
      },
    });
  });
  await page.goto(`/interviews/?session=${id}`);
  await page.getByRole("button", { name: "Create questions for this role", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "How would you measure retrieval quality for this role?",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Your answer", exact: true })
    .fill("I compared retrieval precision with a fixed evaluation set.");
  await page.getByRole("button", { name: "Ask an answer-specific follow-up", exact: true }).click();
  await page.getByText("Optional follow-up", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Answer coach", exact: true })).toBeVisible();
  await expect(
    page.getByText("Describe how you selected your own test examples.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", {
      name: "How did you choose examples for that evaluation set?",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ask an answer-specific follow-up", exact: true }),
  ).toHaveCount(0);
});
