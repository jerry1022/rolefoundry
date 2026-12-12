"use client";

import { lazy, Suspense, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { requirementCourseMatches } from "@/modules/learning/role-resources";
import styles from "./personal-question-study.module.css";

const Options = lazy(async () => ({
  default: (await import("../outcomes/preparation-learning")).RequirementPracticeOptions,
}));

export function PersonalQuestionStudy({ question }: { question: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const matches = useMemo(
    () => requirementCourseMatches([{ text: question, priority: null }]),
    [question],
  );
  const chosen = useMemo(
    () => matches.filter(({ topic }) => topic.key === selected),
    [matches, selected],
  );
  if (!matches.length) return null;
  return (
    <details className={styles.study} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t("DeepLearning.AI practice for my question")}</summary>
      <p>
        {t(
          "These topics matched your question on this device. Choose one to search the public catalog using only the term shown. Your question and answer stay here.",
        )}
      </p>
      <div className="button-row">
        {matches.map(({ topic }) => (
          <button
            type="button"
            className={selected === topic.key ? "button primary" : "button secondary"}
            key={topic.key}
            aria-pressed={selected === topic.key}
            onClick={() => setSelected(selected === topic.key ? null : topic.key)}
          >
            <span lang="en">{topic.query}</span>
          </button>
        ))}
      </div>
      {chosen.length > 0 && (
        <Suspense fallback={<p role="status">{t("Checking DeepLearning.AI courses…")}</p>}>
          <Options key={selected} personal matches={chosen} open={open} />
        </Suspense>
      )}
    </details>
  );
}
