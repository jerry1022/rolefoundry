"use client";

import { useState } from "react";
import Link from "next/link";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import {
  portableWarmupSchema,
  serializeWarmupDraft,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";
import {
  agentEvaluationPracticeHref,
  interviewBriefingCaseId,
  type InterviewBriefingCaseId,
} from "@/modules/learning/course-links";
import { PageHeading } from "../ui/page-heading";
import { PracticeRoleRequirement } from "./practice-role-requirement";

const briefings = [
  {
    id: "support-agent",
    topic: "agent-evaluation",
    title: msg("Evaluate a support agent on real work"),
    article:
      "https://www.deeplearning.ai/the-batch/toward-agent-benchmarks-that-reflect-human-work",
    course: {
      title: "Evaluating AI Agents",
      url: "https://www.deeplearning.ai/courses/evaluating-ai-agents",
    },
    context: msg(
      "A team wants to automate support requests. Its candidate agent performs well on coding benchmarks, but the support queue includes account changes, policy exceptions and ambiguous requests.",
    ),
    question: msg(
      "How would you build a representative evaluation before launching the support agent?",
    ),
  },
  {
    id: "coding-agent",
    topic: "llm-regression-testing",
    title: msg("Decide whether to release a coding agent"),
    article: "https://www.deeplearning.ai/the-batch/agentic-tests-beyond-the-bug-hunt",
    course: {
      title: "Automated Testing for LLMOps",
      url: "https://www.deeplearning.ai/courses/automated-testing-llmops",
    },
    context: msg(
      "A coding agent fixes more isolated bugs than your baseline. The team also needs it to implement multi-file features and preserve existing behavior under a fixed review budget.",
    ),
    question: msg("What evidence would justify rolling out the coding agent to one team?"),
  },
] as const;

const prompts = {
  action: msg("Choose a baseline and name two cases to test"),
  evidence: msg("Define a pass criterion and one failure that blocks release"),
  next: msg("State a rollout decision and what would change it"),
} as const;
const fields = Object.keys(prompts) as (keyof typeof prompts)[];

export function InterviewBriefings({ initialCase }: { initialCase?: InterviewBriefingCaseId }) {
  const { t, locale } = useI18n();
  const [selected, setSelected] = useState(initialCase ?? briefings[0].id);
  const [answers, setAnswers] = useState<
    Record<string, Partial<Record<keyof typeof prompts, string>>>
  >({});
  const briefing = briefings.find(({ id }) => id === selected) ?? briefings[0];
  const draftAnswers = answers[briefing.id];
  const draft = {
    format: "rolefoundry-interview-warmup",
    version: 2,
    course: { title: briefing.course.title },
    locale,
    role: null,
    question: t(briefing.question),
    fields: {
      context: [t("Fictional interview case"), t(briefing.context), briefing.article].join("\n\n"),
      action: draftAnswers?.action?.trim() ?? "",
      evidence: draftAnswers?.evidence?.trim() ?? "",
      next: draftAnswers?.next?.trim() ?? "",
    },
    checked: [],
  } satisfies PortableWarmup;
  const complete = fields.every((field) => draft.fields[field]);
  const valid = complete && portableWarmupSchema.safeParse(draft).success;

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("AI interview briefings")}
        description={t(
          "Read an article from DeepLearning.AI’s The Batch, then rehearse an engineering decision using an original interview case.",
        )}
        action={
          process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? (
            <Link href="/courses/" className="button secondary">
              {t("Course resources")}
            </Link>
          ) : undefined
        }
      />
      {process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && selected === initialCase && (
        <PracticeRoleRequirement topic={briefing.topic} showWarmup={false} />
      )}
      <section className="panel learning-interview-briefing" aria-labelledby="briefing-question">
        <label className="learning-briefing-field">
          {t("Choose an interview case")}
          <select
            className="text-input"
            value={selected}
            onChange={(event) =>
              setSelected(interviewBriefingCaseId(event.target.value) ?? briefings[0].id)
            }
          >
            {briefings.map(({ id, title }) => (
              <option value={id} key={id}>
                {t(title)}
              </option>
            ))}
          </select>
        </label>
        <div className="learning-actions">
          <a
            href={briefing.article}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            {t("Read the original article in The Batch")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
          <a
            href={briefing.course.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            <span lang="en">{briefing.course.title}</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
          {selected === "support-agent" && (
            <Link
              href={agentEvaluationPracticeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
            >
              {t("Practice evaluating AI agents")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
        </div>
        <h2 id="briefing-question">{t(briefing.question)}</h2>
        <p>{t(briefing.context)}</p>
        {fields.map((field) => (
          <label key={field} className="learning-briefing-field">
            {t(prompts[field])}
            <textarea
              className="text-input"
              value={draftAnswers?.[field] ?? ""}
              rows={3}
              maxLength={1200}
              onChange={(event) => {
                const value = event.target.value;
                setAnswers((previous) => ({
                  ...previous,
                  [briefing.id]: { ...previous[briefing.id], [field]: value },
                }));
              }}
            />
          </label>
        ))}
        {complete && !valid && (
          <p role="alert">
            {t("Remove unsupported characters from your answer before downloading.")}
          </p>
        )}
        <div className="learning-actions">
          <button
            type="button"
            className="button primary"
            disabled={!valid}
            onClick={() =>
              downloadFile(
                "rolefoundry-ai-interview-briefing.json",
                serializeWarmupDraft(draft),
                "application/json;charset=utf-8",
              )
            }
          >
            {t("Download reusable draft (JSON)")}
          </button>
          {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
            <Link href="/feedback/" className="text-link">
              {t("Review a saved warm-up draft")}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
