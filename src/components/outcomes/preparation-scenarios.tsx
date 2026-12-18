"use client";

import { useState } from "react";
import { ArrowUpRight, BookOpen, ChevronDown, MessagesSquare } from "lucide-react";
import { useI18n, msg } from "@/lib/i18n";
import { preparationQuestions } from "@/modules/learning/preparation-questions";
import { prompts as challengePrompts } from "../learning/challenge-prompts";
import type { RequirementEvidence } from "@/modules/outcomes/planner";
import { prompts as rolePrompts } from "../career/practice-prompts";
import { GuardedLink as Link } from "../ui/navigation-guard";
import styles from "./preparation-scenarios.module.css";

const prompts = {
  ...rolePrompts,
  "python-retries": {
    label: msg("Python · Retry handling"),
    question: challengePrompts["python-retries"].scenario,
    follow: challengePrompts["python-retries"].followUp,
    example: msg(
      "Check both the saved value and the total before and after replaying the same rows.",
    ),
  },
};

export function PreparationScenarios({
  requirements,
  locate,
  busy,
}: {
  requirements: RequirementEvidence[];
  locate: (start: number, end: number) => void;
  busy: boolean;
}) {
  const { locale, t } = useI18n();
  const [topic, choose] = useState<keyof typeof prompts>();
  const matches = preparationQuestions(requirements, locale);
  const selected = matches.find((row) => row.topic === topic) ?? matches[0];
  if (!selected) return null;
  const { topic: id, index, start, term, course, href } = selected;
  const row = requirements[index];
  const prompt = prompts[id];
  const hint = <span className="sr-only"> · {t("Opens separately")}</span>;
  return (
    <details className={styles.panel} id="packet-scenarios">
      <summary>
        <MessagesSquare size={19} aria-hidden="true" />
        <span>
          {t("Interview questions for this description")} · {matches.length}
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <p className="muted">
        {t(
          "These practice questions match words in your description. The links open public pages without your text or resume.",
        )}
      </p>
      {matches.length > 1 && (
        <label>
          {t("Choose a question by topic")}
          <select
            value={id}
            onChange={(event) =>
              choose(matches.find((m) => m.topic === event.currentTarget.value)?.topic)
            }
          >
            {matches.map((m) => (
              <option value={m.topic} key={m.topic}>
                {t(prompts[m.topic].label)} · {m.term}
              </option>
            ))}
          </select>
        </label>
      )}
      <div key={id} className={styles.body}>
        <div className={styles.source}>
          {row.priority && (
            <span className="tag">
              {row.priority === "mandatory" ? t("Mandatory") : t("Preferred")}
            </span>
          )}
          <blockquote dir="auto">
            {row.text.slice(0, start)}
            <mark>{term}</mark>
            {row.text.slice(start + term.length)}
          </blockquote>
          <button
            type="button"
            disabled={busy}
            className="text-link"
            onClick={() => locate(row.start + start, row.start + start + term.length)}
          >
            {t("Find the matched words in my description")}
          </button>
        </div>
        <div>
          <strong>{t(prompt.label)}</strong>
          <p>{t(prompt.question)}</p>
          <details className={styles.follow}>
            <summary>{t("Reveal a follow-up question")}</summary>
            <p>{t(prompt.follow)}</p>
            <p className="muted">{t(prompt.example)}</p>
          </details>
          <Link
            className="button primary"
            href={href}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {id === "python-retries"
              ? t("Try the one-minute code review")
              : t("Try this scenario and get a report")}{" "}
            <ArrowUpRight size={16} aria-hidden="true" />
            {hint}
          </Link>
          <a
            className="text-link"
            href={"https://www.deeplearning.ai" + course.path}
            target="_blank"
            rel="noopener noreferrer"
          >
            <BookOpen size={17} aria-hidden="true" />
            <span lang="en">DeepLearning.AI · {course.title}</span>
            <ArrowUpRight size={16} aria-hidden="true" />
            {hint}
          </a>
        </div>
      </div>
    </details>
  );
}
