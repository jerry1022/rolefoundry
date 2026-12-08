"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { agentEvaluationCases, agentEvaluationLabels } from "@/lib/agent-evaluation-cases";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";
import { courseLessons } from "@/modules/learning/course-lessons";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PracticeRoleRequirement } from "./practice-role-requirement";

type CaseId = (typeof agentEvaluationCases)[number]["id"];
type Choice = keyof typeof agentEvaluationLabels;
const labels = Object.entries(agentEvaluationLabels) as [Choice, string][];
const lesson = courseLessons["agent-evaluation"];
const interviewPrompt = msg(
  "For your interview, pick one trace and explain what test would catch the mistake and what you would block from release.",
);

export function AgentEvaluationPractice() {
  const { t, fmt, locale } = useI18n();
  const [answers, setAnswers] = useState<Partial<Record<CaseId, Choice>>>({});
  const [review, setReview] = useState(false);
  const [returnToPractice, setReturnToPractice] = useState<string>();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return;
    const read = () => setReturnToPractice(warmupPracticeReturnHref(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const complete = agentEvaluationCases.every(({ id }) => answers[id]);
  const correct = agentEvaluationCases.filter(
    ({ id, expected }) => answers[id] === expected,
  ).length;

  function downloadReview() {
    const lines = [
      t("Fictional agent trace review"),
      t("{correct} of {total} trace labels match the rubric.", {
        correct: fmt.number(correct),
        total: fmt.number(agentEvaluationCases.length),
      }),
      ...agentEvaluationCases.flatMap(({ id, trace, answer, expected, explanation }, index) => {
        const choice = answers[id];
        return [
          "",
          t("Trace {number}", { number: fmt.number(index + 1) }),
          `${t("Tool trace")}: ${t(trace)}`,
          `${t("Agent answer")}: ${t(answer)}`,
          ...(choice
            ? [t("Your selection: {label}", { label: t(agentEvaluationLabels[choice]) })]
            : []),
          t("Rubric: {decision}", { decision: t(agentEvaluationLabels[expected]) }),
          t(explanation),
        ];
      }),
      "",
      t(interviewPrompt),
    ];
    downloadFile("rolefoundry-agent-trace-review.txt", lines.join("\n"), "text/plain;charset=utf-8");
  }

  function download() {
    const dataset = {
      format: "rolefoundry-agent-evaluation",
      version: 1,
      locale,
      fictional: true,
      cases: agentEvaluationCases.map(({ id, request, trace, answer, expected, explanation }) => ({
        id,
        request: t(request),
        trace: t(trace),
        answer: t(answer),
        expected,
        explanation: t(explanation),
      })),
    };
    downloadFile(
      "rolefoundry-agent-evaluation.json",
      JSON.stringify(dataset, null, 2),
      "application/json;charset=utf-8",
    );
  }

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Practice evaluating AI agents")}
        description={t(
          "Find the first mistake in four fictional agent traces. Check the tool, its arguments and what the agent claims.",
        )}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <section className="panel learning-agent-practice" aria-label={t("Agent trace worksheet")}>
        <p>
          <a
            className="text-link"
            href={`https://www.deeplearning.ai${lesson.path}/`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Evaluating AI Agents
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>{" "}
          · <span lang="en">{lesson.title}</span>
        </p>
        <p>
          {t(
            "The agent should report opening hours only when a lookup confirms them. If a lookup fails, it should say it could not verify the hours.",
          )}
        </p>
        <ol>
          {agentEvaluationCases.map(
            ({ id, request, trace, answer, expected, explanation }, index) => (
              <li key={id}>
                <h2>{t("Trace {number}", { number: fmt.number(index + 1) })}</h2>
                <dl>
                  <div>
                    <dt>{t("User request")}</dt>
                    <dd>{t(request)}</dd>
                  </div>
                  <div>
                    <dt>{t("Tool trace")}</dt>
                    <dd>{t(trace)}</dd>
                  </div>
                  <div>
                    <dt>{t("Agent answer")}</dt>
                    <dd>{t(answer)}</dd>
                  </div>
                </dl>
                <label>
                  {t("First issue in trace {number}", { number: fmt.number(index + 1) })}
                  <select
                    className="text-input"
                    value={answers[id] ?? ""}
                    onChange={(event) => {
                      const selected = event.currentTarget.value;
                      const value = labels.find(([choice]) => choice === selected)?.[0];
                      setAnswers((previous) => ({ ...previous, [id]: value }));
                      setReview(false);
                    }}
                  >
                    <option value="">{t("Choose outcome")}</option>
                    {labels.map(([value, label]) => (
                      <option key={value} value={value}>
                        {t(label)}
                      </option>
                    ))}
                  </select>
                </label>
                {review && (
                  <p>
                    <strong>{t(agentEvaluationLabels[expected])}</strong> · {t(explanation)}
                  </p>
                )}
              </li>
            ),
          )}
        </ol>
        <div className="learning-actions">
          <button
            className="button primary"
            type="button"
            disabled={!complete}
            onClick={() => setReview(true)}
          >
            {t("Check trace labels")}
          </button>
          <button className="button secondary" type="button" onClick={download}>
            {t("Download trace test cases (JSON)")}
          </button>
        </div>
        <div role="status">
          {review && (
            <p>
              {t("{correct} of {total} trace labels match the rubric.", {
                correct: fmt.number(correct),
                total: fmt.number(agentEvaluationCases.length),
              })}
            </p>
          )}
        </div>
        <p>{t(interviewPrompt)}</p>
        {review && (
          <div className="learning-actions">
            <button className="button secondary" type="button" onClick={downloadReview}>
              {t("Download your trace review")}
            </button>
            {returnToPractice && (
              <Link className="button primary" href={returnToPractice} prefetch={false}>
                {t("Back to interview practice task")}
              </Link>
            )}
          </div>
        )}
      </section>
      <PracticeRoleRequirement topic="agent-evaluation" />
      <PracticeRelatedRoles skill="evaluation" />
    </div>
  );
}
