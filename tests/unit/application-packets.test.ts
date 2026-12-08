import { describe, expect, it } from "vitest";
import { preparePacket } from "../../src/modules/outcomes/planner";
import { preparationPracticeTopics } from "../../src/modules/outcomes/preparation-practice";
import { packetInputSchema } from "../../src/modules/outcomes/model";
import type { SkillDictionary } from "../../src/modules/skills/model";
import type { ResumeVersion } from "../../src/modules/resume/model";

const dictionary: SkillDictionary = {
  version: 1,
  createdAt: "2026-12-04",
  skills: [
    {
      id: "python",
      nameEn: "Python",
      nameZhTw: "Python",
      description: "",
      status: "active",
      redirectTo: null,
    },
  ],
  aliases: [],
  relations: [],
  trackSkills: [],
};
const id = "11111111-1111-4111-8111-111111111111";
const resume: ResumeVersion = {
  id,
  documentId: id,
  version: 1,
  createdAt: "2026-12-04",
  content: {
    sections: [{ id, heading: "Experience", factIds: [id] }],
    facts: [
      {
        id,
        text: "Built a Python parser",
        kind: "project",
        state: "completed",
        skillIds: ["python"],
        sourceBlockId: null,
      },
    ],
  },
};
const input = {
  title: "Engineer",
  company: "Example",
  description: "  Python experience needed.\nReview production systems.",
  resumeVersionId: id,
  locale: "en" as const,
};
describe("application preparation", () => {
  it("resolves merged skill references without changing confirmed facts", () => {
    const revised = structuredClone(dictionary);
    revised.skills.push({
      ...revised.skills[0],
      id: "old-python",
      status: "merged",
      redirectTo: "python",
    });
    const old = structuredClone(resume);
    old.content.facts[0].skillIds = ["old-python"];
    expect(preparePacket(input, old, revised).requirements[0].factIds).toEqual([id]);
    expect(old.content.facts[0].skillIds).toEqual(["old-python"]);
  });
  it("prioritizes practice for detected skills without completed evidence", () => {
    const revised = structuredClone(dictionary);
    revised.skills.push(
      { ...dictionary.skills[0], id: "sql", nameEn: "SQL", nameZhTw: "SQL" },
      { ...dictionary.skills[0], id: "old-python", status: "merged", redirectTo: "python" },
    );
    const candidate = structuredClone(resume);
    candidate.content.facts[0].skillIds = ["old-python"];
    const target = { ...input, description: "Build Python services.\nAdd SQL for analysis." };
    const completed = preparePacket(target, candidate, revised);
    expect(preparationPracticeTopics(completed).map(({ id }) => id)).toEqual(["sql", "python"]);
    candidate.content.facts[0].state = "learning";
    const learningOnly = preparePacket(target, candidate, revised);
    expect(preparationPracticeTopics(learningOnly).map(({ id }) => id)).toEqual(["python", "sql"]);
  });

  it("starts with explicitly required topics without completed evidence, even with a capped display", () => {
    const revised = structuredClone(dictionary);
    revised.skills.push(
      { ...dictionary.skills[0], id: "sql", nameEn: "SQL", nameZhTw: "SQL" },
      { ...dictionary.skills[0], id: "docker", nameEn: "Docker", nameZhTw: "Docker" },
    );
    const candidate = structuredClone(resume);
    const [completed] = candidate.content.facts;
    candidate.content.facts = [
      ...Array.from({ length: 5 }, () => ({
        ...completed,
        id: crypto.randomUUID(),
        text: "Learning Python",
        state: "learning" as const,
      })),
      completed,
    ];
    const description =
      "Preferred: Docker.\n必須要件：SQL.\nMandatory: Python.\nPython familiarity helps.";
    const plan = preparePacket({ ...input, description }, candidate, revised);
    expect(plan.requirements.map(({ priority }) => priority)).toEqual([
      "preferred",
      "mandatory",
      "mandatory",
      null,
    ]);
    expect(plan.relevantFacts.some(({ state }) => state === "completed")).toBe(false);
    expect(plan.completedSkillIds).toEqual(["python"]);
    expect(preparationPracticeTopics(plan)).toEqual([
      { id: "sql", missingRequired: true },
      { id: "docker", missingRequired: false },
      { id: "python", missingRequired: false },
    ]);
  });

  it("quotes exact JD spans and links only confirmed relevant facts", () => {
    const plan = preparePacket(input, resume, dictionary);
    for (const line of plan.requirements)
      expect(packetInputSchema.parse(input).description.slice(line.start, line.end)).toBe(
        line.text,
      );
    expect(plan.requirements[0].factIds).toEqual([id]);
    expect(plan.requirements[1].factIds).toEqual([]);
    expect(plan.draftLetter).toContain("Built a Python parser");
    expect(plan.draftLetter).not.toContain("expert");
  });
  it("does not turn learning, contact or unconfirmed claims into letter accomplishments", () => {
    for (const change of [{ state: "learning" as const }, { kind: "contact" as const }]) {
      const altered = structuredClone(resume);
      Object.assign(altered.content.facts[0], change);
      expect(preparePacket(input, altered, dictionary).draftLetter).not.toContain(
        "Built a Python parser",
      );
    }
    expect(
      preparePacket({ ...input, resumeVersionId: null }, null, dictionary).draftLetter,
    ).toContain("[Add a truthful");
  });
  it("rejects mismatched source versions and bounds huge one-line and multiline input", () => {
    expect(() => preparePacket(input, null, dictionary)).toThrow();
    const plan = preparePacket(
      { ...input, description: ("Python 🧑‍💻".repeat(50) + "\n").repeat(21) },
      resume,
      dictionary,
    );
    expect(plan.requirements).toHaveLength(20);
    expect(plan.omittedLines).toBe(1);
    expect(plan.requirements.every((line) => !/[\uD800-\uDBFF]$/.test(line.text))).toBe(true);
  });
  it("retains the selected language and never invents achievements when no facts exist", () => {
    for (const locale of ["zh-TW", "ja"] as const) {
      const plan = preparePacket({ ...input, locale, resumeVersionId: null }, null, dictionary);
      expect(plan.relevantFacts).toEqual([]);
      expect(plan.draftLetter).not.toContain("Dear hiring team");
    }
  });
});
