"use client";

import { useState } from "react";
import type { CareerPath } from "@/lib/career-paths";
import { careerWarmup } from "@/lib/career-warmup";
import { downloadFile } from "@/lib/download-file";
import { useI18n, useLocaleChange } from "@/lib/i18n";
import {
  warmupCheckLabels,
  warmupFieldLabels,
  warmupPracticeNotes,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";

type WrittenAnswer = PortableWarmup["fields"] & { checked: number[] };
type Field = keyof PortableWarmup["fields"];
const order: Field[] = ["context", "action", "evidence", "next"];

export function CareerReview({
  path,
  answers,
  onSelect,
}: {
  path: CareerPath;
  answers: (WrittenAnswer | undefined)[];
  onSelect: (index: number, field: Field | undefined) => void;
}) {
  const { t } = useI18n();
  const rows = careerWarmup[path.id].map((guide, index) => {
    const answer = answers[index];
    const missing = order.filter((key) => !answer?.[key].trim());
    const first = missing[0];
    const started = missing.length < order.length;
    const checks = answer?.checked.length ?? 0;
    const step = !started
      ? t("Start with the situation and its constraints.")
      : first
        ? t("Add a missing detail · {field}", { field: t(warmupFieldLabels[first]) })
        : checks < warmupCheckLabels.length
          ? t("Check your answer against the self-review points.")
          : t("Read your answer aloud and test your explanation against the evidence.");
    const progress = t("{fields}/4 fields filled · {checks}/4 self-checks", {
      fields: order.length - missing.length,
      checks,
    });
    return { guide, answer, first, started, step, progress };
  });
  const count = rows.filter((row) => row.started).length;
  const title = t("Practice plan · {count} of 3 questions started", { count });
  const disclaimer = t(
    "This plan uses filled fields and your own checks. It does not evaluate the quality of an answer.",
  );
  function download(includeAnswers: boolean) {
    const absolute = (path: string) =>
      new URL(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${path}`, window.location.origin).href;
    const text = [
      t("Simulated interview practice"),
      t(path.title),
      title,
      disclaimer,
      "",
      ...rows.flatMap(({ guide, answer, started, progress, step }, index) => [
        `${index + 1}. ${t(guide.question)}`,
        progress,
        step,
        t(guide.hint),
        ...(process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true"
          ? [
              `${t("Related DeepLearning.AI course")} · ${guide.course}`,
              absolute(`/courses/?${new URLSearchParams({ q: guide.course })}`),
              ...(guide.exercise ? [absolute(guide.exercise)] : []),
            ]
          : []),
        ...(includeAnswers && answer && started ? ["", warmupPracticeNotes(answer, t)] : []),
        "",
      ]),
    ].join("\n");
    downloadFile(`rolefoundry-${path.id}-practice.txt`, text, "text/plain;charset=utf-8");
  }
  return (
    <details className="warmup-career-review">
      <summary>{title}</summary>
      <p className="muted">{disclaimer}</p>
      <ol>
        {rows.map(({ guide, first, step, progress }, index) => (
          <li key={guide.question}>
            <strong>{t(guide.question)}</strong>
            <p className="muted">{progress}</p>
            <p>{step}</p>
            <button
              className="button secondary"
              type="button"
              onClick={() => onSelect(index, first)}
            >
              {t("Practice question {number}", { number: index + 1 })}
            </button>
          </li>
        ))}
      </ol>
      <p>
        {t(
          "Download the prompts and evidence tips for this path. Recordings and resume lines are always excluded.",
        )}
      </p>
      <CareerPlanDownload key={count} count={count} download={download} />
    </details>
  );
}

// Starting or clearing an answer resets the opt-in for the current set.
function CareerPlanDownload({
  count,
  download,
}: {
  count: number;
  download: (includeAnswers: boolean) => void;
}) {
  const { loading: switching } = useLocaleChange();
  const { t } = useI18n();
  const [includeAnswers, setIncludeAnswers] = useState(false);
  return (
    <>
      {count > 0 && (
        <label className="warmup-check">
          <input
            type="checkbox"
            autoComplete="off"
            checked={includeAnswers}
            onChange={(e) => setIncludeAnswers(e.target.checked)}
          />
          {t("Include my written answers for these three questions")}
        </label>
      )}
      <button
        className="button secondary"
        type="button"
        disabled={!!switching}
        onClick={() => {
          download(includeAnswers);
          setIncludeAnswers(false);
        }}
      >
        {includeAnswers
          ? t("Download plan with answers (TXT)")
          : t("Download plan without answers (TXT)")}
      </button>
    </>
  );
}
