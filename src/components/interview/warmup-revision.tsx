"use client";

import Link from "next/link";
import { publicCoursePracticeHref, courseWorkSampleHref } from "@/modules/learning/course-links";
import { useEffect, useRef, useState } from "react";
import { loadMessages, msg, translate, useI18n } from "@/lib/i18n";
import { careerPaths, type CareerPathId } from "@/lib/career-paths";
import { careerWarmup } from "@/lib/career-warmup";
import {
  parsePracticeFile,
  practiceFileWarmup,
  practiceReviewLabels,
  type PracticeFile,
} from "@/modules/outcomes/portable-review";
import {
  warmupDraftMaxBytes,
  warmupFieldLabels,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";
import { findRevisionExercise, matchesExercise, type RevisionExercise } from "./revision-exercise";
import styles from "./warmup-revision.module.css";

export type RevisionTarget = { file: PracticeFile } & (
  | { path?: CareerPathId; index: number; exercise?: never; personal?: never }
  | { exercise: RevisionExercise; personal?: never }
  | { personal: string; exercise?: never }
);

// Files contain the rendered question. Only an exact, unambiguous match can select
// a preset. A role or course cannot be reconstructed from its display title.
async function matchPreset(file: PracticeFile, general: readonly string[]) {
  const draft = practiceFileWarmup(file);
  if (draft.version === 3) return { personal: draft.question, file };
  if (draft.version !== 1 || draft.role !== null) return null;
  await loadMessages(draft.locale);
  const matches: RevisionTarget[] = [];
  function match(question: string, index: number, path?: CareerPathId) {
    if (translate(draft.locale, question) === draft.question) matches.push({ path, index, file });
  }
  general.forEach((question, index) => match(question, index));
  for (const path of careerPaths) {
    careerWarmup[path.id].forEach(({ question }, index) => match(question, index, path.id));
  }
  return matches.length === 1 ? matches[0] : null;
}

export function WarmupRevision({
  general,
  activeExercise,
  canRestore,
  onApply,
}: {
  general: readonly string[];
  activeExercise?: RevisionExercise;
  canRestore: (target: RevisionTarget) => boolean;
  onApply: (target: RevisionTarget, restore: boolean) => void;
}) {
  const { t } = useI18n();
  const [preview, setPreview] = useState<RevisionTarget | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const epoch = useRef(0);
  const [pending, setPending] = useState<PracticeFile | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const catalog = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(
    () => () => {
      epoch.current++;
      inFlight.current?.abort();
    },
    [],
  );
  const invalid = msg(
    "Choose a valid RoleFoundry warm-up or reader-review JSON file of 64 KiB or less.",
  );
  const mismatch = msg(
    "This file does not match a single current exercise. Check the course, lesson and question or open it in reader feedback.",
  );
  async function lookup(file: PracticeFile) {
    const version = ++epoch.current;
    setError("");
    setReading(true);
    const controller = new AbortController();
    inFlight.current = controller;
    try {
      const exercise = await findRevisionExercise(
        practiceFileWarmup(file),
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      );
      if (version !== epoch.current) return;
      setPending(null);
      if (exercise) setPreview({ file, exercise });
      else setError(mismatch);
    } catch {
      if (version === epoch.current)
        setError(msg("The full course catalog could not be checked. Try again."));
    } finally {
      if (version === epoch.current) setReading(false);
    }
  }

  async function read(file: File) {
    inFlight.current?.abort();
    setPending(null);
    const version = ++epoch.current;
    setError("");
    setPreview(null);
    setReading(true);
    try {
      if (file.size > warmupDraftMaxBytes) throw new Error();
      const parsed = parsePracticeFile(new Uint8Array(await file.arrayBuffer()));
      const draft = practiceFileWarmup(parsed);
      if (activeExercise || (catalog && draft.version === 2 && !draft.role)) {
        await loadMessages(draft.locale);
        if (version !== epoch.current) return;
        if (!activeExercise) setPending(parsed);
        else if (matchesExercise(draft, activeExercise))
          setPreview({ file: parsed, exercise: activeExercise });
        else setError(mismatch);
        return;
      }
      const match = await matchPreset(parsed, general);
      if (version !== epoch.current) return;
      if (match) setPreview(match);
      else
        setError(
          msg(
            "This file does not match a current general or career question. Use the reader feedback tool to review other warm-up drafts.",
          ),
        );
    } catch {
      if (version === epoch.current) setError(invalid);
    } finally {
      if (version === epoch.current) setReading(false);
    }
  }
  function close() {
    epoch.current++;
    inFlight.current?.abort();
    setPending(null);
    setPreview(null);
    setError("");
    setReading(false);
  }
  function apply(target: RevisionTarget, restore: boolean) {
    if (restore && !canRestore(target)) return;
    onApply(target, restore);
    close();
    if (panel.current) panel.current.open = false;
  }
  const exercise = preview?.exercise;
  const exerciseHref =
    exercise && publicCoursePracticeHref(exercise.course, undefined, exercise.lesson);
  const original = preview && practiceFileWarmup(preview.file);
  const courseFile = pending ? practiceFileWarmup(pending) : original;
  return (
    <details
      className={styles.panel}
      ref={panel}
      onToggle={(event) => {
        if (!event.currentTarget.open) close();
      }}
    >
      <summary>{t("Continue a saved answer")}</summary>
      <p>
        {activeExercise
          ? t(
              "Compare a saved answer or reader review for this exercise in this tab. Only the original written fields can be copied.",
            )
          : catalog
            ? t(
                "Choose a general, career or course answer, or a reader’s review. The file stays in this tab. Only the original written fields can be copied.",
              )
            : t(
                "Open a general or career warm-up draft or a reader’s review. The file stays in this tab. Only the original written fields can be copied.",
              )}
      </p>
      {!activeExercise && <p>{t("You can also reopen your own questions here.")}</p>}
      <label>
        {t("Draft or review file (JSON)")}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void read(file);
          }}
        />
      </label>
      {courseFile?.version === 2 && (
        <div>
          <strong>{courseFile.course.title}</strong>
          {courseFile.course.lesson && <p>{courseFile.course.lesson}</p>}
          <p>
            {t(
              "Saved files omit the course version. Check the current exercise before continuing.",
            )}
          </p>
          {exerciseHref && !activeExercise && (
            <Link
              href={exercise?.workSample ? courseWorkSampleHref(exerciseHref) : exerciseHref}
              prefetch={false}
              rel="noreferrer noopener"
              target="_blank"
            >
              {t("Preview the current exercise in a new tab")}
            </Link>
          )}
          {pending && (
            <>
              <p>
                {t(
                  "Load the public course list to match the title, lesson and question on this device. No file contents are sent.",
                )}
              </p>
              <button
                type="button"
                className="button secondary"
                disabled={reading}
                onClick={() => void lookup(pending)}
              >
                {t("Find the matching exercise")}
              </button>
            </>
          )}
        </div>
      )}
      {reading && (
        <p role="status">
          {pending ? t("Checking DeepLearning.AI courses…") : t("Reading your warm-up draft…")}
        </p>
      )}
      {error && <p role="alert">{t(error)}</p>}
      {preview && original && (
        <>
          <p lang={original.locale}>
            <strong>{original.question}</strong>
          </p>
          <p>
            {t("Fields with text · {count}/4", {
              count: Object.values(original.fields).filter((value) => value.trim()).length,
            })}
          </p>
          {preview.file.format === "rolefoundry-practice-review" && (
            <p>{t("Reader feedback (unverified)")}</p>
          )}
          {!canRestore(preview) && (
            <p>
              {t(
                "This question already has a draft. Compare it without changing your text or checks.",
              )}
            </p>
          )}
          <div className="button-row">
            {canRestore(preview) && (
              <button
                type="button"
                className="button secondary"
                onClick={() => apply(preview, true)}
              >
                {t("Continue editing this answer")}
              </button>
            )}
            <button
              type="button"
              className="button secondary"
              onClick={() => apply(preview, false)}
            >
              {t("Compare without copying")}
            </button>
          </div>
        </>
      )}
    </details>
  );
}

export function EarlierAnswer({
  file,
  current,
  onRemove,
}: {
  file: PracticeFile;
  current: PortableWarmup["fields"];
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const original = practiceFileWarmup(file);
  return (
    <details className={styles.panel}>
      <summary>
        {file.format === "rolefoundry-practice-review"
          ? t("Compare with the original and reader feedback")
          : t("Compare with the earlier answer")}
      </summary>
      <p>
        {t(
          "Changes are shown by field. The earlier copy and reader comments are excluded from your new downloads.",
        )}
      </p>
      {file.format === "rolefoundry-practice-review" && (
        <>
          <h3>{t("Reader feedback (unverified)")}</h3>
          {Object.entries(practiceReviewLabels).map(([key, label]) => {
            const comment = file.comments[key as keyof typeof file.comments];
            return comment.trim() ? (
              <div key={key}>
                <strong>{t(label)}</strong>
                <p dir="auto" lang={file.locale}>
                  {comment}
                </p>
              </div>
            ) : null;
          })}
        </>
      )}
      {(Object.keys(warmupFieldLabels) as (keyof typeof warmupFieldLabels)[]).map((key) => {
        const before = original.fields[key].trim(),
          after = current[key].trim();
        if (!before && !after) return null;
        return (
          <div className={styles.diff} key={key}>
            <strong>{t(warmupFieldLabels[key])}</strong>
            {before === after ? (
              <p>{t("Unchanged")}</p>
            ) : (
              <>
                <div>
                  <small>{t("Earlier answer")}</small>
                  <p lang={original.locale} dir="auto">
                    {before || t("Not recorded")}
                  </p>
                </div>
                <div>
                  <small>{t("Current draft")}</small>
                  <p dir="auto">{after || t("Not recorded")}</p>
                </div>
              </>
            )}
          </div>
        );
      })}
      <button type="button" className="button secondary" onClick={onRemove}>
        {t("Remove the comparison and keep my draft")}
      </button>
    </details>
  );
}
