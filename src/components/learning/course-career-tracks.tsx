import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import {
  agentEvaluationPracticeHref,
  aiProductPilotHref,
  dataPipelineReplayHref,
  interviewBriefingHref,
  llmRegressionPracticeHref,
  mlMonitoringPracticeHref,
  vllmBenchmarkPracticeHref,
  sqlJoinPracticeHref,
} from "@/modules/learning/course-links";
import { courseWorkSamples, type CourseWorkSample } from "@/modules/learning/course-work-samples";
import type { CourseQuery } from "@/modules/learning/model";
import type { CourseCatalog } from "@/modules/learning/ports";
import { RagPortfolioPath } from "./rag-portfolio-path";

const tracks = [
  {
    title: msg("LLM application engineering"),
    project: msg("Build a document Q&A demo with citations and document where it fails."),
    topics: [
      { skill: "rag", label: msg("Retrieval and RAG") },
      { skill: "evaluation", label: msg("AI evaluation") },
      { skill: "agents", label: msg("Agent workflows") },
    ],
  },
  {
    title: msg("Data and workflow automation"),
    project: msg("Automate a recurring report with sample data and document a manual fallback."),
    topics: [
      { skill: "python", label: msg("Python practice") },
      { skill: "sql", label: msg("SQL practice") },
      { skill: "automation", label: msg("Workflow automation") },
    ],
  },
  {
    title: msg("AI product and content"),
    project: msg(
      "Prototype a content workflow and compare two outputs against your quality criteria.",
    ),
    topics: [
      { skill: "product", label: msg("AI product decisions") },
      { skill: "prompting", label: msg("Prompt design") },
      { skill: "content", label: msg("Content workflows") },
    ],
  },
];

export function CourseCareerTracks({
  catalog,
  onChoose,
  ready,
}: {
  catalog: Pick<CourseCatalog, "list">;
  onChoose: (query: CourseQuery) => void;
  ready: boolean;
}) {
  const { t } = useI18n();
  return (
    <section className="learning-career-tracks" aria-labelledby="course-career-tracks">
      <h2 id="course-career-tracks">{t("DeepLearning.AI career tracks")}</h2>
      <p className="muted">
        {t(
          "Choose a skill to find reviewed courses, then build a sample you can discuss in an interview.",
        )}
      </p>
      <div className="learning-track-grid">
        {tracks.map(({ title, project, topics }) => (
          <article className="panel learning-career-track" key={title}>
            <h3>{t(title)}</h3>
            <p>{t(project)}</p>
            <ul className="learning-track-topics">
              {topics.map(({ skill, label }) => (
                <li key={skill}>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={!ready}
                    onClick={() => onChoose({ skill })}
                  >
                    {t(label)}
                  </button>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <RagPortfolioPath catalog={catalog} />
      <h3>{t("Guided work samples")}</h3>
      <ul className="learning-track-topics">
        <li>
          <Link className="text-link" href={interviewBriefingHref}>
            {t("AI interview briefings")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={agentEvaluationPracticeHref}>
            {t("Practice evaluating AI agents")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={llmRegressionPracticeHref}>
            {t("Practice LLM regression testing")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={sqlJoinPracticeHref}>
            {t("Practice validating a SQL join")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={dataPipelineReplayHref}>
            {t("Practice replaying a data pipeline")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={vllmBenchmarkPracticeHref}>
            {t("Compare LLM inference configurations")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={mlMonitoringPracticeHref}>
            {t("Practice monitoring a model rollout")}
          </Link>
        </li>
        <li>
          <Link className="text-link" href={aiProductPilotHref}>
            {t("Decide whether to launch an AI pilot")}
          </Link>
        </li>
      </ul>
      <ul className="learning-track-topics">
        {(Object.keys(courseWorkSamples) as CourseWorkSample[]).map((id) => (
          <li key={id}>
            <button
              type="button"
              className="button secondary"
              disabled={!ready}
              onClick={() =>
                onChoose({ q: courseWorkSamples[id].search, skill: courseWorkSamples[id].skill })
              }
            >
              {t(workSampleCopy[id].title)}
            </button>
          </li>
        ))}
      </ul>
      <p>
        <a
          className="text-link"
          href="https://info.deeplearning.ai/how-to-build-a-career-in-ai-book"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Andrew Ng’s guide to building an AI career")}
          <span className="sr-only"> · {t("Opens in a new tab")}</span>
        </a>
      </p>
    </section>
  );
}
