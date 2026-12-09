"use client";

import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import {
  coursePracticeHref,
  courseWorkSampleHref,
  publicCoursePracticeHref,
} from "@/modules/learning/course-links";
import {
  courseWorkSampleCatalogHref,
  courseWorkSamples,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import type { LearningRadarTopic } from "@/modules/jobs/search-link";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";

const relatedTopics = {
  "advanced-rag-pipeline": {
    topic: "rag-evaluation",
    label: msg("Browse roles mentioning RAG evaluation"),
  },
  "agent-evaluation": {
    topic: "agent-evaluation",
    label: msg("Browse roles mentioning agent evaluation"),
  },
  "validate-llm-output": {
    topic: "structured-llm-outputs",
    label: msg("Browse roles mentioning structured outputs"),
  },
  "sql-analytics": {
    topic: "sql-analytics",
    label: msg("Browse roles mentioning SQL analytics"),
  },
} satisfies Record<CourseWorkSample, { topic: LearningRadarTopic; label: string }>;

type CourseResource = { id: string; versionId: string; url: string; enrollmentHref?: string };

export function CourseWorkSampleLanding({
  sample,
  resource,
}: {
  sample: CourseWorkSample;
  resource?: CourseResource;
}) {
  const { t } = useI18n();
  const copy = workSampleCopy[sample];
  const course = courseWorkSamples[sample];
  const topic = relatedTopics[sample];
  const practiceHref = resource && courseWorkSampleHref(publicCoursePracticeHref(resource));
  const warmupParams =
    resource &&
    courseWorkSampleHref(coursePracticeHref("/warmup/", resource, course.skill)).split("?")[1];
  const topicWarmupParams =
    resource &&
    courseWorkSampleHref(coursePracticeHref("/warmup/", resource, { topic: topic.topic })).split(
      "?",
    )[1];

  return (
    <div className="section-block">
      <PageHeading
        eyebrow={t("Independent course practice")}
        title={t(copy.title)}
        description={course.search}
        action={
          practiceHref && (
            <Link className="button primary" href={practiceHref} prefetch={false}>
              {t("Start the interview project")}
            </Link>
          )
        }
      />
      <section className="panel section-block">
        <h2>{t("Practice prompt")}</h2>
        <p>{t(copy.prompt)}</p>
        <h2>{t("Completion criteria")}</h2>
        <p>{t(copy.criteria)}</p>
        <h2>{t("Interview rehearsal question")}</h2>
        <p>{t(copy.question)}</p>
      </section>
      <div className="learning-actions">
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
      <PracticeRelatedRoles
        skill={course.skill}
        topicalSearch={{ ...topic, requirementTopic: topic.topic }}
        warmupParams={warmupParams}
        topicWarmupParams={topicWarmupParams}
        warmupHint={msg("Use this project to rehearse an answer for the selected requirement.")}
      />
    </div>
  );
}
