import { z } from "zod";
import type { Locale } from "../../lib/i18n";
import { practiceSources, type PracticeCase } from "./role-practice";
import type { PracticeMatch } from "./practice-requirements";

export const maxProgressBytes = 700_000;
const choice = z.union([z.literal(0), z.literal(1)]);
const text = z.string().max(4000);
const questionId = z.enum(practiceSources.map((item) => item.id));
const reference = z.strictObject({
  id: z.uuid(),
  versionId: z.uuid(),
  index: z.number().int().min(0).max(999),
});
const entry = z
  .strictObject({
    question: questionId,
    answer: text,
    follow: text,
    revealed: z.boolean(),
    checked: z.array(z.boolean()).length(3),
    revision: text.optional(),
    first: choice.optional(),
    choice: choice.optional(),
    reviewChoice: choice.optional(),
    reference: reference.optional(),
  })
  .refine(
    (row) =>
      (row.choice === undefined) === (row.first === undefined) &&
      (row.reviewChoice === undefined || row.first !== undefined) &&
      (row.revealed || (!row.follow && row.revision === undefined && !row.checked.some(Boolean))) &&
      (!row.checked[2] || !!row.follow.trim()) &&
      (!(row.checked[0] || row.checked[1]) || !!row.answer.trim()),
  );
const progress = z
  .strictObject({
    format: z.literal("rolefoundry.interview-progress.v1"),
    locale: z.enum(["en", "zh-TW", "ja"]),
    resume: questionId,
    entries: z.array(entry).min(1).max(practiceSources.length),
  })
  .refine((file) => new Set(file.entries.map((e) => e.question)).size === file.entries.length);

export type ProgressFile = z.infer<typeof progress>;
export type PracticeNotes = Omit<z.infer<typeof entry>, "question"> & { pinned?: PracticeMatch };
export type PracticeDrafts = Record<string, PracticeNotes>;

function hasWork(note?: PracticeNotes) {
  return (
    !!note &&
    !!(note.answer || note.revealed || note.first !== undefined || note.pinned || note.reference)
  );
}

// Never serialize a catalog record, a source URL, or another language's notes.
export function practiceProgress(
  drafts: PracticeDrafts,
  locale: Locale,
  resume: PracticeCase["id"],
): ProgressFile {
  const entries: ProgressFile["entries"] = [];
  for (const { id: question } of practiceSources) {
    const row = drafts[locale + "/" + question];
    if (!hasWork(row)) continue;
    const pin = row.pinned;
    entries.push({
      question,
      answer: row.answer,
      follow: row.follow,
      checked: row.checked,
      revealed: row.revealed,
      revision: row.revision,
      choice: row.choice,
      reviewChoice: row.reviewChoice,
      first: row.first,
      reference: pin
        ? { id: pin.job.id, versionId: pin.job.versionId, index: pin.index }
        : row.reference,
    });
  }
  return { format: "rolefoundry.interview-progress.v1", locale, resume, entries };
}

export function readProgress(raw: string): ProgressFile | null {
  if (raw.length > maxProgressBytes || new TextEncoder().encode(raw).length > maxProgressBytes)
    return null;
  try {
    const result = progress.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function availableEntries(file: ProgressFile, drafts: PracticeDrafts, locale: Locale) {
  if (file.locale !== locale) return [];
  return file.entries.filter((row) => !hasWork(drafts[locale + "/" + row.question]));
}

export function mergeProgress(file: ProgressFile, drafts: PracticeDrafts, locale: Locale) {
  const next = { ...drafts };
  for (const { question, ...notes } of availableEntries(file, drafts, locale))
    next[locale + "/" + question] = notes;
  return next;
}
