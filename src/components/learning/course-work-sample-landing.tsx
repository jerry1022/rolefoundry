"use client";

import { ProjectChecklistLink } from "../jobs/practice-checklist";
import FeatureValidation from "./feature-validation";
import { SqlJoinWorksheet } from "./sql-join-practice";
import { PythonCsvAudit } from "./python-csv-audit";
import { PytorchResults } from "./pytorch-results";
import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import { downloadFile } from "@/lib/download-file";
import {
  coursePracticeHref,
  courseWorkSampleHref,
  publicCoursePracticeHref,
} from "@/modules/learning/course-links";
import {
  courseWorkSampleCatalogHref,
  courseWorkSamplePageHref,
  courseWorkSamples,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";

const relatedTopicLabels = {
  "advanced-rag-pipeline": msg("Browse roles mentioning RAG evaluation"),
  "agent-evaluation": msg("Browse roles mentioning agent evaluation"),
  "validate-llm-output": msg("Browse roles mentioning structured outputs"),
  "pytorch-classifier": msg("Browse roles mentioning PyTorch"),
  "feature-validation": msg("Browse roles mentioning spec-driven development"),
  "python-csv": msg("Browse roles mentioning Python"),
  "sql-analytics": msg("Browse roles mentioning SQL analytics"),
} satisfies Record<CourseWorkSample, string>;

type CourseResource = { id: string; versionId: string; url: string; enrollmentHref?: string };
type RequirementContext = {
  role: string;
  company: string;
  requirement: string;
  reference: { id: string; versionId: string; index: number };
  postingHref: string;
  projectHref: string;
  alternatives: { id: CourseWorkSample; href: string }[];
  practiceHref?: string;
};

export function CourseWorkSampleLanding({
  sample,
  resource,
  context,
  unavailableContext,
}: {
  sample: CourseWorkSample;
  resource?: CourseResource;
  context?: RequirementContext;
  unavailableContext?: boolean;
}) {
  const { t } = useI18n();
  const copy = workSampleCopy[sample];
  const course = courseWorkSamples[sample];
  const topic = course.topic;
  const practiceHref = context
    ? context.practiceHref
    : resource && courseWorkSampleHref(publicCoursePracticeHref(resource));
  const warmupParams =
    resource &&
    courseWorkSampleHref(coursePracticeHref("/warmup/", resource, course.skill)).split("?")[1];
  const topicWarmupParams =
    resource &&
    courseWorkSampleHref(coursePracticeHref("/warmup/", resource, { topic })).split("?")[1];

  function downloadProjectBrief() {
    const absolute = (href: string) =>
      new URL((process.env.NEXT_PUBLIC_BASE_PATH ?? "") + href, window.location.origin).href;
    // Indent source lines so employer text stays literal in Markdown readers.
    const quote = (text: string) =>
      text
        .split(/\r\n?|\n/)
        .map((line) => "    " + line)
        .join("\n");
    const markdown = [
      `# ${t(copy.title)}`,
      "",
      `[${course.search}](${absolute(context?.projectHref ?? courseWorkSamplePageHref(sample))})`,
      "",
      ...(context
        ? [
            `## ${t("Requirement from the job posting")}`,
            "",
            quote(context.role + " · " + context.company),
            quote(context.requirement),
            "",
            `[${t("View this requirement in the posting")}](${absolute(context.postingHref)})`,
            "",
          ]
        : []),
      ...(resource
        ? [`[${t("Open official course outline")}](https://www.deeplearning.ai${course.path})`, ""]
        : []),
      ...(copy.starter
        ? [
            `[${t(copy.starter.label)}](${absolute(copy.starter.path)})`,
            "",
            t(copy.starter.instructions),
            "",
          ]
        : []),
      ...(practiceHref
        ? [
            `[${t(context ? msg("Practise the selected requirement") : msg("Start the interview project"))}](${absolute(practiceHref)})`,
            "",
          ]
        : []),
      `## ${t("Practice prompt")}`,
      "",
      t(copy.prompt),
      "",
      `## ${t("Completion criteria")}`,
      "",
      t(copy.criteria),
      "",
      `## ${t("Interview rehearsal question")}`,
      "",
      t(copy.question),
      "",
      ...(context?.alternatives.length
        ? [
            `## ${t("Other projects for this requirement")}`,
            "",
            ...context.alternatives.map(
              ({ id, href }) => `- [${t(workSampleCopy[id].title)}](${absolute(href)})`,
            ),
            "",
          ]
        : []),
      `## ${t("Project notes")}`,
      "",
      `- ${t("How to reproduce your work")}`,
      `- ${t("Observed results and supporting evidence")}`,
      `- ${t("One limitation and what you would test next")}`,
      "",
    ].join("\n");
    downloadFile(`rolefoundry-${sample}-brief.md`, markdown, "text/markdown;charset=utf-8");
  }

  return (
    <div className="section-block course-project-brief">
      <PageHeading
        eyebrow={t("Independent course practice")}
        title={t(copy.title)}
        description={course.search}
        action={
          practiceHref && (
            <Link className="button primary" href={practiceHref} prefetch={false}>
              {t(
                context
                  ? msg("Practise the selected requirement")
                  : msg("Start the interview project"),
              )}
            </Link>
          )
        }
      />
      {context && (
        <section className="panel section-block" aria-labelledby="project-role-requirement">
          <h2 id="project-role-requirement">{t("Requirement from the job posting")}</h2>
          <p>
            {context.role} · {context.company}
          </p>
          <p lang="en">{context.requirement}</p>
          <Link className="text-link" href={context.postingHref} prefetch={false}>
            {t("View this requirement in the posting")}
          </Link>
          <div>
            <ProjectChecklistLink {...context.reference} />
          </div>
          {context.alternatives.length > 0 && (
            <div className="learning-actions course-alternatives">
              <strong>{t("Other projects for this requirement")}</strong>
              {context.alternatives.map(({ id, href }) => (
                <Link className="text-link" key={id} href={href} prefetch={false}>
                  {t(workSampleCopy[id].title)}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
      {unavailableContext && (
        <p className="notice" role="status">
          {t("The linked job requirement is unavailable. You can still use the project brief.")}
        </p>
      )}
      <section className="panel section-block">
        <h2>{t("Practice prompt")}</h2>
        <p>{t(copy.prompt)}</p>
        <h2>{t("Completion criteria")}</h2>
        <p>{t(copy.criteria)}</p>
        <h2>{t("Interview rehearsal question")}</h2>
        <p>{t(copy.question)}</p>
      </section>
      <div className="learning-actions">
        <button className="button secondary" type="button" onClick={downloadProjectBrief}>
          {t("Download project brief (Markdown)")}
        </button>
        {copy.starter && (
          <a
            className="button secondary"
            href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${copy.starter.path}`}
            download
          >
            {t(copy.starter.label)}
          </a>
        )}
        {resource && (
          <a className="text-link" href={resource.url} target="_blank" rel="noopener noreferrer">
            {t("Open official course outline")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        )}
        {resource?.enrollmentHref && (
          <a
            className="text-link"
            href={resource.enrollmentHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("View enrollment on Coursera")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        )}
        <Link href={courseWorkSampleCatalogHref(sample)} prefetch={false} className="text-link">
          {t("Find the course in the catalog")}
        </Link>
      </div>
      {copy.starter && <p className="muted">{t(copy.starter.instructions)}</p>}
      {sample === "sql-analytics" && (
        <details className="panel">
          <summary>{t("Practice validating a SQL join")}</summary>
          <SqlJoinWorksheet embedded />
        </details>
      )}
      {sample === "feature-validation" && <FeatureValidation />}
      {sample === "python-csv" && <PythonCsvAudit />}
      {sample === "pytorch-classifier" && <PytorchResults />}
      <PracticeRelatedRoles
        skill={course.skill}
        topicalSearch={{ topic, requirementTopic: topic, label: relatedTopicLabels[sample] }}
        warmupParams={warmupParams}
        topicWarmupParams={topicWarmupParams}
        warmupHint={msg("Use this project to rehearse an answer for the selected requirement.")}
      />
    </div>
  );
}
