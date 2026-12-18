import { expect, it } from "vitest";
import { exampleOpening } from "../support/example-opening";
import {
  availableEntries,
  maxProgressBytes,
  mergeProgress,
  practiceProgress,
  readProgress,
  type PracticeDrafts,
} from "../../src/modules/learning/practice-progress";
import { practiceSources } from "../../src/modules/learning/role-practice";

const job = exampleOpening();
const notes = {
  answer: "📝 First",
  follow: "Private follow-up",
  revealed: true,
  checked: [true, false, true],
  choice: 1 as const,
  first: 0 as const,
  revision: "Correction",
};
const drafts: PracticeDrafts = {
  "en/late-events": {
    ...notes,
    pinned: { job, index: 0, checked: null, start: 0, term: "Python" },
  },
  "ja/undo": { ...notes, answer: "日本語だけ" },
  "en/voice": notes,
};
const progress = practiceProgress(drafts, "en", "voice");
it("round trips only selected language and ID references, without source data", () => {
  const data = JSON.stringify(progress);
  expect(data).not.toMatch(/日本語だけ|Python|https:|Authored/);
  const parsed = readProgress(data)!;
  expect(parsed.entries).toHaveLength(2);
  const next = mergeProgress(parsed, {}, "en");
  expect(next["en/late-events"]).toEqual({
    ...notes,
    reference: { id: job.id, versionId: job.versionId, index: 0 },
  });
  expect(next["en/voice"]).toEqual(notes);
  expect(JSON.stringify(practiceProgress(next, "en", "voice"))).toBe(data);
});
it("never replaces a draft edited after preview, another language or an existing choice of zero", () => {
  expect(availableEntries(progress, {}, "en")).toHaveLength(2);
  const existing = {
    "en/late-events": { ...notes, answer: "Changed since preview" },
    "ja/undo": notes,
  };
  const merged = mergeProgress(progress, existing, "en");
  expect(merged["en/late-events"]).toBe(existing["en/late-events"]);
  expect(merged["ja/undo"]).toBe(notes);
  expect(merged["en/voice"]).toBeDefined();
  expect(availableEntries(progress, merged, "en")).toHaveLength(0);
  expect(mergeProgress(progress, {}, "ja")).toEqual({});
});
it("accepts every writable text field filled to its limit across all nine questions", () => {
  const full = "練".repeat(4000);
  const all = Object.fromEntries(
    practiceSources.map((row) => [
      "en/" + row.id,
      { ...notes, answer: full, follow: full, revision: full },
    ]),
  );
  const raw = JSON.stringify(practiceProgress(all, "en", "formats"));
  expect(readProgress(raw)?.entries).toHaveLength(9);
});
it("rejects malformed and oversized files by bytes", () => {
  expect(readProgress("{")).toBeNull();
  expect(readProgress(" ".repeat(maxProgressBytes) + JSON.stringify(progress))).toBeNull();
  expect(readProgress("\u3000".repeat(maxProgressBytes / 2))).toBeNull();
});
it.each([
  { format: "next-version" },
  { locale: "en-US" },
  { resume: "__proto__" },
  { token: "unexpected" },
  { entries: [] },
  { entries: [progress.entries[0], progress.entries[0]] },
  ...[
    { question: "unknown" },
    { choice: 2 },
    { first: undefined },
    { revealed: false },
    { checked: [false] },
    { answer: "".padEnd(4001, "a") },
    { reference: { id: "https://example.org", versionId: job.versionId, index: 1 } },
    { reference: { id: job.id, versionId: job.versionId, index: -1 } },
    { pinned: { job } },
  ].map((patch) => ({ entries: [{ ...progress.entries[0], ...patch }] })),
])("rejects an incompatible file without accepting a partial draft %#", (patch) => {
  expect(readProgress(JSON.stringify({ ...progress, ...patch }))).toBeNull();
});

it("preserves review choices separately and rejects reviews without a first attempt", () => {
  const original = progress.entries[0];
  const file = (patch: object) => JSON.stringify({ ...progress, entries: [{ ...original, ...patch }] });
  const parsed = readProgress(file({ reviewChoice: 0 }))!;
  const resumed = mergeProgress(parsed, {}, "en");
  expect(resumed["en/late-events"]).toMatchObject({ first: 0, choice: 1, reviewChoice: 0 });
  expect(practiceProgress(resumed, "en", "late-events").entries[0]).toEqual(parsed.entries[0]);
  expect(readProgress(file({ reviewChoice: 2 }))).toBeNull();
  expect(readProgress(file({ reviewChoice: 1, first: undefined, choice: undefined }))).toBeNull();
});
