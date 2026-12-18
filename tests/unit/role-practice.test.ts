import { reviewCases } from "../../src/components/career/review-cases";
import { decisionInvitation } from "../../src/components/career/decision-invitation";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";

import { describe, expect, it } from "vitest";
import {
  externalTrackerContext,
  externalTrackerDraftHref,
} from "../../src/modules/applications/external-entry";
import {
  practiceSources,
  practicePaths,
  practiceCourseHref,
  rolePracticeHref,
  practiceFromHash,
} from "../../src/modules/learning/role-practice";
import { firstCourse } from "../../src/modules/learning/role-finder";
import { prompts } from "../../src/components/career/practice-prompts";

import { decisions, courseTasks } from "../../src/components/career/practice-decisions";
import { rolePractice as zh } from "../../src/lib/messages/zh-TW/role-practice";
import { rolePractice as ja } from "../../src/lib/messages/ja/role-practice";

describe("Interview role practice", () => {
  it("uses a distinct source and complete scenario per question", () => {
    expect(Object.keys(prompts).sort()).toEqual(practiceSources.map((row) => row.id).sort());
    expect(new Set(practiceSources.map((s) => s.url)).size).toBe(9);
    expect(new Set(practiceSources.map((s) => prompts[s.id].question)).size).toBe(9);
    for (const path of practicePaths) {
      expect(practiceSources.filter((s) => s.path === path)).toHaveLength(3);
      expect(practiceCourseHref(path)).toBe(
        "https://www.deeplearning.ai" +
          firstCourse[path].path +
          "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_practice",
      );
    }
  });
  it.each(practiceSources)(
    "gives $id a localized decision, explanation and course task",
    (item) => {
      const data = decisions[item.id];
      for (const locale of [zh, ja] as Record<string, string>[]) {
        const labels = [data.scenario, ...data.options, data.reasoning, courseTasks[item.path]];
        expect(new Set(labels.map((label) => locale[label])).size).toBe(labels.length);
        for (const label of labels) expect(locale[label]?.trim()).toBeTruthy();
        expect(locale[data.options[data.supported]]).toBeTruthy();
      }
    },
  );
  it.each(practiceSources)("limits the $id tracker handoff to public fields", (item) => {
    const input = { title: item.title, company: item.company, externalUrl: item.url };
    const link = new URL(externalTrackerDraftHref(input), "https://example.org");
    expect(link.pathname + link.search).toBe("/applications/?add=external");
    expect(externalTrackerContext(link.search, link.hash)).toEqual({
      adding: true,
      catalogQuery: null,
      prefill: input,
    });
    const url = new URL(item.url);
    expect([
      "https://jobs.lever.co",
      "https://job-boards.greenhouse.io",
      "https://lifeattiktok.com",
    ]).toContain(url.origin);
    expect(url.search + url.hash).toBe("");
    for (const locale of ["en", "zh-TW", "ja"] as const) {
      const href = rolePracticeHref(locale, item);
      const hash = "#case=" + item.id;
      expect(href).toBe(
        "/courses/role-practice/" + (locale === "en" ? "" : locale.toLowerCase() + "/") + hash,
      );
      expect(practiceFromHash(hash)).toBe(item);
    }
  });
  it("discards invalid, duplicated or extended fragments", () => {
    for (const hash of [
      "",
      "#case=unknown",
      "#case=conflict&case=undo",
      "#case=undo?answer=private",
      "#case=undo#more",
      "#case=%75ndo",
    ])
      expect(practiceFromHash(hash)).toBe(practiceSources[0]);
  });
});

it.each(practiceSources)(
  "invites friends to $id without exposing the answer or an inbound URL",
  (item) => {
    const origin = "https://rolefoundry.vercel.app";
    for (const locale of ["en", "zh-TW", "ja"] as const) {
      const messages: Record<string, string> = locale === "zh-TW" ? zh : locale === "ja" ? ja : {};
      const t = (s: string) => messages[s] ?? s;
      const { text, url } = decisionInvitation({ item, locale, origin, t });
      const { scenario, options, reasoning } = decisions[item.id];
      expect(text).toBe([t(scenario), "", "1. " + t(options[0]), "2. " + t(options[1])].join("\n"));
      expect(text).not.toContain(t(reasoning));
      const link =
        origin +
        rolePracticeHref(locale) +
        "?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=role_practice";
      expect(url).toBe(link + "#case=" + item.id);
      expect(safeAnalyticsEvent({ type: "pageview", url }, origin)?.url).toBe(link);
    }
  },
);

it.each(practiceSources)("provides a distinct translated second exercise for $id", ({ id }) => {
  const extra = reviewCases[id];
  expect(extra.scenario).not.toBe(decisions[id].scenario);
  expect(new Set(extra.options).size).toBe(2);
  expect(extra.options[extra.supported]).toBeTruthy();
  for (const locale of [zh, ja] as Record<string, string>[]) {
    for (const key of [extra.scenario, ...extra.options, extra.reasoning]) {
      expect(locale[key]?.trim()).toBeTruthy();
    }
    expect(locale[extra.options[0]]).not.toBe(locale[extra.options[1]]);
  }
});
