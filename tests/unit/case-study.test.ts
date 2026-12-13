import { it, expect } from "vitest";
import { caseStudyPage, type StudyLabels } from "../../src/modules/learning/case-study";
import { labTrial } from "../../src/modules/learning/lab-trials";
import { careerPathIds } from "../../src/modules/jobs/specializations";
import { firstCourse } from "../../src/modules/learning/role-finder";

const labels: StudyLabels = {
  title: "A & B",
  role: "Role",
  practice: "Practice only",
  setup: "Setup",
  change: "Change",
  question: "Interview",
  metrics: ["First", "Second"],
  original: "Before",
  result: "After",
  headings: ["Recommend", "Limits", "Next"],
  tryCase: "Replay",
  study: "Study",
};
const origin = "https://rolefoundry.vercel.app";

it.each(careerPathIds)(
  "links the %s study to only its public case and course in every language",
  (id) => {
    for (const locale of ["en", "zh-TW", "ja"] as const) {
      const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
      for (const index of [0, 1] as const) {
        const html = caseStudyPage(id, index, locale, origin + "/?private=1#private", labels, [
          "My <b>work</b>",
          "A & B",
          "Next\nTrial",
        ]);
        expect(html).toContain(`<html lang="${locale}">`);
        expect(html).toContain("My &lt;b&gt;work&lt;/b&gt;");
        expect(html).toContain("A &amp; B");
        expect(html).toContain("Next\nTrial");
        expect(html).not.toMatch(/private|<script|<img|<iframe|<link |<form|<base /);
        const hrefs = [...html.matchAll(/<a href="(.*?)"/g)].map(([, href]) =>
          href.replaceAll("&amp;", "&"),
        );
        expect(hrefs).toEqual([
          origin +
            "/courses/portfolio-labs/" +
            (locale === "en" ? "" : locale.toLowerCase() + "/") +
            "#lab=" +
            id,
          "https://www.deeplearning.ai" +
            firstCourse[id].path +
            "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=portfolio_case_study&utm_content=" +
            id,
        ]);
        const before = labTrial(id, "original");
        const after = labTrial(id, index === 0 ? "first" : "second");
        for (const n of [0, 1]) {
          expect(html).toContain(
            `<td>${number.format(before[n])}</td><td>${number.format(after[n])}</td>`,
          );
        }
      }
    }
  },
);
it("requires a public HTTPS origin and rejects embedded credentials", () => {
  for (const host of ["http://example.org", "https://example@example.org"])
    expect(() => caseStudyPage(careerPathIds[0], 0, "en", host, labels, ["1", "2", "3"])).toThrow();
});
