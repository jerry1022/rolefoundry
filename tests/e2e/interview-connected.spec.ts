import { test, expect } from "@playwright/test";
test("autosave preserves the latest edit and finish seals the saved revision", async ({ page }) => {
  test.skip(
    process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
    "Requires connected UI flag; transport is mocked.",
  );
  let session = {
    id: "00000000-0000-4000-8000-000000000001",
    locale: "en",
    level: "mid",
    weekly_hours: 2,
    revision: 1,
    state: "active",
    answers: {} as Record<string, string>,
    report: null,
    error_code: null,
    attempts: 0,
    retake_of: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    lease_until: null,
  };
  let saves = 0;
  await page.route("**/api/v1/interviews**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() === "PATCH") {
      const input = req.postDataJSON();
      expect(input.expectedRevision).toBe(session.revision);
      await new Promise((resolve) => setTimeout(resolve, 150));
      saves++;
      session = { ...session, answers: input.answers, revision: session.revision + 1 };
    } else if (path.includes("/finish")) {
      expect(req.postDataJSON().expectedRevision).toBe(session.revision);
      session = { ...session, state: "sealed" };
    }
    const list = req.method() === "GET" && !path.includes(session.id);
    await route.fulfill({
      json: {
        data: list
          ? {
              ownerId: "00000000-0000-4000-8000-0000000000a1",
              sessions: [session],
              reportEnabled: false,
              recipients: [],
            }
          : session,
      },
    });
  });
  await page.addInitScript(() => {
    class FakeSpeechRecognition {
      lang = "";
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        if (this.lang !== "en-US") throw new Error("Incorrect recognition language");
        this.onresult?.({
          results: [{ isFinal: true, 0: { transcript: "A voice draft to review." } }],
        });
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: FakeSpeechRecognition });
  });
  await page.goto("/interviews/");
  await page.getByRole("button", { name: "AI application engineering", exact: false }).click();
  const answer = page.getByRole("textbox", { name: "Your answer", exact: true });
  const startVoice = page.getByRole("button", { name: "Start voice draft", exact: true });
  await expect(startVoice).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "I agree to use my browser's speech service.", exact: false })
    .check();
  await startVoice.click();
  const transcript = page.getByRole("textbox", { name: "Review voice transcript", exact: true });
  await expect(transcript).toHaveValue("A voice draft to review.");
  await expect(transcript).toBeDisabled();
  await expect(answer).toHaveValue("");
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await transcript.fill("I measure accuracy with held-out evaluation examples.");
  await page.getByRole("button", { name: "Add transcript to answer", exact: true }).click();
  await expect(answer).toHaveValue("I measure accuracy with held-out evaluation examples.");
  await expect(transcript).toHaveValue("");
  await expect(page.getByText("All answers saved", { exact: true })).toBeVisible();
  await answer.fill("I measure accuracy and latency with held-out evaluation examples.");
  await page.getByRole("button", { name: "Finish and review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your transcript is ready" })).toBeVisible();
  expect(session.answers.project).toContain("accuracy and latency");
  expect(session.state).toBe("sealed");
  expect(saves).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole("button", { name: "Generate feedback", exact: true })).toBeDisabled();
});

test("a conflicting tab pauses autosave and keeps the unsaved draft recoverable", async ({
  page,
}) => {
  test.skip(process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true", "Requires connected UI flag.");
  const session = {
    id: "00000000-0000-4000-8000-000000000001",
    locale: "en",
    level: "mid",
    weekly_hours: 2,
    revision: 2,
    state: "active",
    answers: { project: "Saved in another tab." },
    report: null,
    error_code: null,
    attempts: 0,
    retake_of: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    lease_until: null,
  };
  let saves = 0;
  await page.route("**/api/v1/interviews**", async (route) => {
    if (route.request().method() === "PATCH") {
      saves++;
      await route.fulfill({
        status: 409,
        json: {
          error: {
            code: "RF_CONFLICT",
            message: "The resource has changed. Please refresh and try again.",
          },
        },
      });
    } else
      await route.fulfill({
        json: {
          data: route.request().url().includes(session.id)
            ? session
            : {
                ownerId: "00000000-0000-4000-8000-0000000000a1",
                sessions: [session],
                reportEnabled: false,
                recipients: [],
              },
        },
      });
  });
  await page.goto("/interviews/");
  await page.getByRole("button", { name: "AI application engineering", exact: false }).click();
  const answer = page.getByRole("textbox", { name: "Your answer", exact: true });
  await answer.fill("My unsaved work in this tab.");
  await expect(
    page.getByRole("button", { name: "Retry saving answers", exact: true }),
  ).toBeVisible();
  await expect(answer).toHaveValue("My unsaved work in this tab.");
  // Longer than the debounce verifies conflicts do not form an automatic request loop.
  await page.waitForTimeout(1400);
  expect(saves).toBe(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download unsaved answers", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("interview-draft.json");
  await page.getByText("Load the latest saved version", { exact: true }).click();
  await page.getByRole("button", { name: "Replace with saved answers", exact: true }).click();
  await expect(answer).toHaveValue("Saved in another tab.");
});
