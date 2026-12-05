import { it, expect } from "vitest";
import {
  dailySuggestions,
  selectDailyActions,
  type DailySnapshot,
} from "../../src/modules/outcomes/daily";
import {
  careerDailyHref,
  dailyMinutesFromSearch,
  dailyTimeOptions,
} from "../../src/modules/outcomes/daily-time";
import { interviewPracticeHref } from "../../src/modules/interview/practice-portfolio";
const id = () => crypto.randomUUID(),
  date = "2026-12-01T00:00:00Z";
function snapshot(): DailySnapshot {
  return {
    ownerId: id(),
    weeklyHours: 5,
    packets: [
      {
        id: id(),
        title: "Authored role",
        company: "Fixture",
        checked: ["source"],
        updatedAt: date,
      },
    ],
    projects: [{ id: id(), title: "Project role", completed: ["baseline"], createdAt: date }],
    feedback: [
      { id: id(), title: "Interview role", reviewed: false, hasNextAnswer: false, createdAt: date },
    ],
    radar: { hasPreferences: true, lastReviewedAt: date },
  };
}
it("uses stored progress to propose one next step and preserves literal owner titles", () => {
  const s = snapshot(),
    suggestions = dailySuggestions(s, Date.parse(date) + 86400000);
  expect(suggestions.map((a) => a.kind)).toEqual([
    "feedback-review",
    "packet-evidence",
    "project-evaluation",
    "radar-review",
  ]);
  expect(suggestions[1].href).toBe(`/prepare/?record=${s.packets[0].id}`);
  expect(suggestions[0].detail).toBe("Interview role");
  expect(s.packets[0].checked).toEqual(["source"]);
});
it("omits completed steps and project work under an explicit zero weekly budget", () => {
  const s = snapshot();
  s.weeklyHours = 0;
  s.packets[0].checked = ["source", "evidence", "letter", "destination"];
  s.feedback[0].reviewed = true;
  s.feedback[0].hasNextAnswer = true;
  s.radar.lastReviewedAt = date;
  expect(dailySuggestions(s, Date.parse(date))).toEqual([]);
  s.feedback[0].hasNextAnswer = false;
  expect(dailySuggestions(s, Date.parse(date))[0].kind).toBe("feedback-draft");
});
it("fits the selected time, prioritizes real due follow-ups and avoids repeated activity categories", () => {
  const actions = [
    { key: "due1", minutes: 10, priority: 0, order: 1, category: "followup" },
    { key: "due2", minutes: 10, priority: 0, order: 2, category: "followup" },
    { key: "packet1", minutes: 10, priority: 20, order: 1, category: "packet" },
    { key: "packet2", minutes: 10, priority: 20, order: 2, category: "packet" },
    { key: "report", minutes: 5, priority: 40, order: 1, category: "practice" },
  ];
  expect(selectDailyActions(actions, 15).map((a) => a.key)).toEqual(["due1", "report"]);
  expect(selectDailyActions(actions, 30).map((a) => a.key)).toEqual(["due1", "due2", "packet1"]);
  expect(selectDailyActions(actions.slice(2), 60).map((a) => a.key)).toEqual(["packet1", "report"]);
  expect(selectDailyActions(actions, 0)).toEqual([]);
  expect(selectDailyActions([actions[0], actions[0]], 60)).toHaveLength(1);
});

it("reopens saved radar searches without hiding a due active radar review", () => {
  const s = snapshot();
  s.radar = { hasPreferences: false, hasSavedSearches: true, lastReviewedAt: null };
  const now = Date.parse(date);
  const radar = () => dailySuggestions(s, now).filter((action) => action.key === "radar");
  expect(radar()).toMatchObject([
    { kind: "radar-saved-searches", href: "/radar/#saved-radar-searches", detail: "" },
  ]);
  s.radar = { hasPreferences: true, hasSavedSearches: true, lastReviewedAt: null };
  expect(radar()).toMatchObject([{ kind: "radar-review", href: "/radar/" }]);
  s.radar.lastReviewedAt = date;
  expect(radar()).toMatchObject([{ kind: "radar-saved-searches" }]);
  delete s.radar.hasSavedSearches;
  expect(radar()).toEqual([]);
});

it("carries only an allowed time preset between a private practice task and Career Center", () => {
  const session = id();
  for (const minutes of dailyTimeOptions) {
    const practice = new URL(
      interviewPracticeHref(session, 2, minutes),
      "https://rolefoundry.test",
    );
    expect(practice.hash).toBe("#interview-practice-2");
    expect(practice.searchParams.get("session")).toBe(session);
    expect(dailyMinutesFromSearch(practice.searchParams, "returnDailyMinutes")).toBe(minutes);
    const workspace = new URL(careerDailyHref(minutes), practice);
    expect(workspace.pathname + workspace.hash).toBe("/workspace/#daily-actions");
    expect(workspace.search).toBe(`?dailyMinutes=${minutes}`);
    expect(dailyMinutesFromSearch(workspace.searchParams)).toBe(minutes);
  }
  expect(interviewPracticeHref(session, 2)).toBe(
    `/interviews/?session=${session}#interview-practice-2`,
  );
  for (const value of ["", "015", "120", "https://invalid.test", "15&returnDailyMinutes=30"]) {
    expect(
      dailyMinutesFromSearch(
        new URLSearchParams(`returnDailyMinutes=${value}`),
        "returnDailyMinutes",
      ),
    ).toBeUndefined();
  }
});
