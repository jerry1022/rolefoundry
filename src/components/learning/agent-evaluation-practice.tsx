"use client";

import { GuardedLink as Link } from "../ui/navigation-guard";
import { useEffect, useState } from "react";
import {
  agentEvaluationCases,
  agentEvaluationLabels,
  agentInterviewPrompt,
  agentTraceEvidence,
  agentTraceScore,
  agentTraceWarmupSearch,
  serializeAgentTraceCheckpoint,
  type AgentTraceAnswers,
  type AgentTraceChoice,
} from "@/lib/agent-evaluation-cases";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { stageAgentTracePractice } from "@/lib/agent-trace-practice-transfer";
import { stageWorkshopPortfolioDraft } from "@/lib/workshop-portfolio-transfer";
import { serializeWarmupDraft, type PortableWarmup } from "@/modules/outcomes/portable-warmup";
import { workshopPortfolioRoutes } from "@/modules/outcomes/work-sample-portfolio";
import {
  interviewPracticeHref,
  warmupPracticeReturnSource,
} from "@/modules/interview/practice-portfolio";
import { interviewBriefingHref } from "@/modules/learning/course-links";
import { courseLessons } from "@/modules/learning/course-lessons";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PracticeRoleRequirement } from "./practice-role-requirement";

const labels = Object.entries(agentEvaluationLabels) as [AgentTraceChoice, string][];
const lesson = courseLessons["agent-evaluation"];
const courseTitle = "Evaluating AI Agents";

export function AgentEvaluationPractice() {
  const { t, fmt, locale } = useI18n();
  const [answers, setAnswers] = useState<AgentTraceAnswers>({});
  const [review, setReview] = useState(false);
  const [returnHash, setReturnHash] = useState("");
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return;
    const read = () => setReturnHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const complete = agentEvaluationCases.every(({ id }) => answers[id]);
  const correct = agentTraceScore(answers);
  const catalog = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
  const practiceSource = catalog ? warmupPracticeReturnSource(returnHash) : null;
  const returnToPractice = practiceSource
    ? interviewPracticeHref(practiceSource.sessionId, practiceSource.taskIndex)
    : null;
  const warmupParams = review ? agentTraceWarmupSearch(answers) : undefined;

  function downloadReview() {
    downloadFile(
      "rolefoundry-agent-trace-review.txt",
      agentTraceEvidence(answers, t, fmt.number),
      "text/plain;charset=utf-8",
    );
  }

  function portfolioDraft(): PortableWarmup {
    return {
      format: "rolefoundry-interview-warmup",
      version: 2,
      course: { title: courseTitle, lesson: lesson.title },
      locale,
      role: null,
      question: t(agentInterviewPrompt),
      fields: {
        context: "",
        action: "",
        evidence: agentTraceEvidence(answers, t, fmt.number),
        next: "",
      },
      checked: [],
    };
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
          <Link className="button secondary" href={catalog ? "/courses/" : interviewBriefingHref}>
            {catalog ? t("Course resources") : t("AI interview briefings")}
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
            {courseTitle}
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
        <p>{t(agentInterviewPrompt)}</p>
        {review && (
          <div className="learning-actions">
            <button className="button secondary" type="button" onClick={downloadReview}>
              {t("Download your trace review")}
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                downloadFile(
                  "rolefoundry-agent-trace-checkpoint.json",
                  serializeAgentTraceCheckpoint(answers),
                  "application/json;charset=utf-8",
                )
              }
            >
              {t("Download trace checkpoint (JSON)")}
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                downloadFile(
                  "rolefoundry-agent-evaluation-portfolio.json",
                  serializeWarmupDraft(portfolioDraft()),
                  "application/json;charset=utf-8",
                )
              }
            >
              {t("Download portfolio draft (JSON)")}
            </button>
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
              <Link
                className="button secondary"
                href={workshopPortfolioRoutes["agent-evaluation"].href}
                onNavigate={() => stageWorkshopPortfolioDraft("agent-evaluation", portfolioDraft())}
                prefetch={false}
              >
                {t("Prepare portfolio draft")}
              </Link>
            )}
            {warmupParams && (
              <Link
                className="button secondary"
                href={`/warmup/?${warmupParams}${returnToPractice ? returnHash : ""}`}
                prefetch={false}
              >
                {t("Rehearse these trace results")}
              </Link>
            )}
            {returnToPractice && practiceSource && (
              <Link
                className="button primary"
                href={returnToPractice}
                prefetch={false}
                onNavigate={() => stageAgentTracePractice(practiceSource, answers)}
              >
                {t("Back to interview practice task")}
              </Link>
            )}
          </div>
        )}
      </section>
      {catalog && (
        <>
          <PracticeRoleRequirement topic="agent-evaluation" warmupParams={warmupParams} />
          <PracticeRelatedRoles skill="evaluation" warmupParams={warmupParams} />
        </>
      )}
    </div>
  );
}
