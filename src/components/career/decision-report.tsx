import { Download, ArrowUpRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { sampleHref } from "@/modules/interview/sample-href";
import { reviewCases } from "./review-cases";
import { downloadFile } from "@/lib/download-file";
import type { Locale } from "@/lib/i18n";
import { firstCourse } from "@/modules/learning/role-finder";
import {
  practiceCourseHref,
  practicePaths,
  rolePracticeHref,
  type PracticeCase,
} from "@/modules/learning/role-practice";
import { courseTasks, decisions, type Decision } from "./practice-decisions";
import { prompts } from "./practice-prompts";
import styles from "./role-practice.module.css";

export type PickedCase = { item: PracticeCase; first: Decision; reviewChoice?: Decision };

export function DecisionReport({
  picks,
  openings,
  onReview,
  jump,
  locale,
  origin,
  t,
  loading,
}: {
  picks: PickedCase[];
  openings: React.ReactNode;
  onReview: (item: PracticeCase, choice: Decision) => void;
  jump: (item: PracticeCase) => void;
  locale: Locale;
  origin: string;
  t: (key: string) => string;
  loading: boolean;
}) {
  const missed = picks.filter(({ item, first }) => decisions[item.id].supported !== first);
  const [topic, selectTopic] = useState<string>();
  const ordered = [
    ...missed,
    ...picks.filter(({ item, first }) => decisions[item.id].supported === first),
  ];
  const current = ordered.find(({ item }) => item.id === topic) ?? ordered[0];
  const scenario = reviewCases[current.item.id];
  const score = picks.length - missed.length + " / " + picks.length;
  const title = t("Decision review");
  const label = t("First choices supported by the data");
  const review = t("Review these cases first");
  const success = t(
    "Every first choice so far fits the data. Explain one of them in your own words.",
  );
  const scope = t(
    "This report covers your first picks in this language. Written answers are private and ungraded.",
  );
  function download() {
    const rows = [title, label + " · " + score, scope, "", missed.length ? review : success];
    for (const { item } of missed)
      rows.push(t(prompts[item.id].label), origin + rolePracticeHref(locale, item));
    for (const path of practicePaths) {
      const attempts = picks.filter(({ item }) => item.path === path);
      if (!attempts.length) continue;
      const course = firstCourse[path].title;
      rows.push("", "DeepLearning.AI · " + course, t(courseTasks[path]), practiceCourseHref(path));
      for (const { item, first, reviewChoice } of attempts) {
        const d = decisions[item.id];
        rows.push(
          "",
          t(prompts[item.id].label),
          t(d.scenario),
          t("First choice") + " · " + t(d.options[first]),
          t("Best supported choice") + " · " + t(d.options[d.supported]),
          t(d.reasoning),
          origin + rolePracticeHref(locale, item),
        );
        if (reviewChoice !== undefined) {
          const extra = reviewCases[item.id];
          rows.push(
            t("New scenario"),
            t(extra.scenario),
            t("New scenario · latest choice") + " · " + t(extra.options[reviewChoice]),
            t("Best supported choice") + " · " + t(extra.options[extra.supported]),
            t(extra.reasoning),
          );
        }
      }
    }
    downloadFile(
      "rolefoundry-decisions-" + locale + ".txt",
      rows.join("\n"),
      "text/plain;charset=utf-8",
    );
  }
  return (
    <details className={styles.report}>
      <summary>{t("View decision report")}</summary>
      <h3>
        {label} · <span>{score}</span>
      </h3>
      <p>{scope}</p>
      {missed.length > 0 ? (
        <>
          <strong>{review}</strong>
          <div className={styles.reviewLinks}>
            {missed.map(({ item }) => (
              <button key={item.id} type="button" className="text-link" onClick={() => jump(item)}>
                {t(prompts[item.id].label)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>{success}</p>
      )}
      {openings}
      <div className={styles.retry}>
        <h4>{t("Apply the same skill to a new scenario")}</h4>
        <p>
          {t(
            "Topics you missed come first. Your latest choice here is separate from your original score.",
          )}
        </p>
        {ordered.length > 1 ? (
          <label>
            {t("Choose a topic to revisit")}
            <select value={current.item.id} onChange={(e) => selectTopic(e.currentTarget.value)}>
              {ordered.map(({ item }) => (
                <option key={item.id} value={item.id}>
                  {t(prompts[item.id].label)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <strong>{t(prompts[current.item.id].label)}</strong>
        )}
        <p id="review-scenario">{t(scenario.scenario)}</p>
        <div
          key={current.item.id}
          className={styles.options}
          role="group"
          aria-labelledby="review-scenario"
        >
          {scenario.options.map((option, index) => (
            <button
              key={option}
              disabled={loading}
              type="button"
              aria-pressed={current.reviewChoice === index}
              onClick={() => onReview(current.item, index === 0 ? 0 : 1)}
            >
              <span aria-hidden="true">{index + 1}</span>
              {t(option)}
            </button>
          ))}
        </div>
        <div role="status">
          {current.reviewChoice !== undefined && (
            <>
              <strong>
                {current.reviewChoice === scenario.supported
                  ? t("This choice fits the new facts.")
                  : t("Recheck the evidence in the new scenario.")}
              </strong>
              <p>{t(scenario.reasoning)}</p>
            </>
          )}
        </div>
        <div className={styles.lesson}>
          <strong>
            <BookOpen size={17} aria-hidden="true" /> {t("Practice with DeepLearning.AI")}
          </strong>
          <p>{t(courseTasks[current.item.path])}</p>
          <a
            className="text-link"
            href={practiceCourseHref(current.item.path)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">{firstCourse[current.item.path].title}</span>
            <ArrowUpRight size={15} aria-hidden="true" />
            <span className="sr-only"> · {t("Opens separately")}</span>
          </a>
        </div>
      </div>
      <button className="button secondary" type="button" disabled={loading} onClick={download}>
        <Download size={16} aria-hidden="true" />
        {t("Download decision report")}
      </button>
      <div className={styles.sample}>
        <p>
          {t(
            "See how a mock interview report reviews a written answer. This example opens separately and receives none of your responses.",
          )}
        </p>
        <Link
          className="text-link"
          href={sampleHref(locale)}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
        >
          {t("View sample feedback")} <ArrowUpRight size={15} aria-hidden="true" />
          <span className="sr-only"> · {t("Opens separately")}</span>
        </Link>
      </div>
    </details>
  );
}
