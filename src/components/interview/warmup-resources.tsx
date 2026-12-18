"use client";

import { catalogCourseHref } from "@/modules/learning/course-referral";
import dynamic from "next/dynamic";
import { lessonBenchmark } from "@/modules/interview/next-actions";
import { warmupPracticeReturnSource } from "@/modules/interview/practice-portfolio";
import { usePracticeReturnHash } from "../ui/use-practice-return-hash";
import { InterviewWorkshopLink } from "./workshop-link";
import { PythonCsvAudit } from "../learning/python-csv-audit";
import { PytorchResults } from "../learning/pytorch-results";
import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import {
  StructuredOutputPractice,
  type StructuredOutputEvidence,
} from "./structured-output-practice";
import { CourseDiscussionLink } from "../learning/course-discussion-link";
import { PracticeRelatedRoles } from "../learning/practice-related-roles";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import type { PublishedJob } from "@/modules/jobs/model";
import { requiredSkillJobsHref } from "@/modules/jobs/search-link";
import { localizedCourseText, type LearningCourse } from "@/modules/learning/model";
import { lessonPractice, lessonPracticeCriteria } from "@/lib/course-lesson-practice";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import { courseWorkSamples, type CourseWorkSample } from "@/modules/learning/course-work-samples";
import { courseLessons, type CourseLessonId } from "@/modules/learning/course-lessons";
import { courseraEnrollmentHref } from "@/modules/learning/role-resources";
import {
  coursePracticeHref,
  courseWorkSampleHref,
  sqlJoinPracticeHref,
} from "@/modules/learning/course-links";

const FeatureValidation = dynamic(() => import("../learning/feature-validation"));
const RagRouting = dynamic(() => import("./rag-routing"));

type Requirement = PublishedJob["requirements"][number];
/** Only the published skill identifier enters the link; answers and role details never do. */
export function warmupResources(requirement: Requirement, locale: string) {
  const labels = labelsForLocale(locale, {
    en: requirement.skillLabels,
    zhTw: requirement.skillLabelsZhTw,
  });
  return requirement.skills.map((id) => ({
    id,
    label: skillLabel(id, labels),
    path: `/courses/?${new URLSearchParams({ skill: id })}`,
  }));
}

export function WarmupResources({ requirement }: { requirement: Requirement }) {
  const { t, locale } = useI18n();
  const resources = warmupResources(requirement, locale);
  return (
    <section className="warmup-resources" aria-label={t("Learn for this requirement")}>
      <h3>{t("Learn for this requirement")}</h3>
      <p className="muted">
        {t(
          "These topics come from the published requirement, not an assessment of your ability. Explore reviewed resources in a new tab while keeping this answer open.",
        )}
      </p>
      {resources.length ? (
        <ul>
          {resources.map((resource) => (
            <li key={resource.id}>
              <a
                className="text-link"
                href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${resource.path}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Explore {skill} courses", { skill: resource.label })}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {t("This requirement has no mapped skill topics. Browse the catalog to choose your own.")}
        </p>
      )}
      <a
        className="text-link"
        href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/courses/`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("Browse all reviewed resources")}
        <span className="sr-only"> · {t("Opens in a new tab")}</span>
      </a>
      <p>
        {t(
          "After learning, build one small example. Record what you did, an observable result and a limitation, then use that evidence to improve this answer.",
        )}
      </p>
    </section>
  );
}

export function WarmupCourseExercise({
  course,
  lesson,
  workSample,
  requirement,
  jobLocation,
  structuredOutputAnswer,
  standalone = false,
}: {
  course: LearningCourse;
  lesson?: CourseLessonId;
  workSample?: CourseWorkSample;
  requirement?: Requirement;
  jobLocation?: string;
  structuredOutputAnswer: StructuredOutputEvidence;
  standalone?: boolean;
}) {
  const { t, locale } = useI18n();
  const sample = workSample ? workSampleCopy[workSample] : undefined;
  const sampleConfig = workSample ? courseWorkSamples[workSample] : undefined;
  const suggestedLesson = sampleConfig?.lesson ?? lesson;
  const benchmark = !sample && lessonBenchmark(lesson);
  const source = warmupPracticeReturnSource(usePracticeReturnHash());
  const exercise = sample
    ? { lang: locale, practicePrompt: t(sample.prompt), completionCriteria: t(sample.criteria) }
    : lesson
      ? {
          lang: locale,
          practicePrompt: t(lessonPractice[lesson]),
          completionCriteria: t(lessonPracticeCriteria),
        }
      : localizedCourseText(course, locale);
  const Heading = standalone ? "h2" : "h3";
  const enrollment = courseraEnrollmentHref(course);
  const practiceSkill =
    sampleConfig?.skill ?? (suggestedLesson && courseLessons[suggestedLesson].skill);
  const searchSkills = course.skills.filter((skill) =>
    practiceSkill ? practiceSkill === skill : requirement?.skills.includes(skill),
  );
  const labels = labelsForLocale(locale, {
    en: requirement?.skillLabels,
    zhTw: requirement?.skillLabelsZhTw,
  });
  return (
    <section
      className="warmup-resources warmup-course-exercise"
      aria-label={t("Reviewed course exercise")}
    >
      <Heading>{sample ? t(sample.title) : t("Reviewed course exercise")}</Heading>
      <div className="learning-actions">
        <a
          className="text-link"
          href={catalogCourseHref(course, "course_practice")}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span lang="en">{course.title}</span>
          <span className="sr-only"> · {t("Opens in a new tab")}</span>
        </a>
        {enrollment && (
          <a className="text-link" href={enrollment} target="_blank" rel="noopener noreferrer">
            {t("View enrollment on Coursera")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        )}
      </div>
      {suggestedLesson && (
        <p className="muted">
          <span lang="en">{courseLessons[suggestedLesson].title}</span> ·{" "}
          {t("{minutes} minutes", { minutes: courseLessons[suggestedLesson].minutes })}
        </p>
      )}
      {benchmark && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
        <p>
          <InterviewWorkshopLink workshop={benchmark} source={source} />
        </p>
      )}
      {sample?.module && <p className="muted">{t(sample.module)}</p>}
      {sample?.source && (
        <p>
          <a
            className="text-link"
            href={sample.source.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t(sample.source.label)}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        </p>
      )}
      {sample?.starter && (
        <p>
          <a
            className="text-link"
            href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${sample.starter.path}`}
            download
          >
            {t(sample.starter.label)}
          </a>{" "}
          {t(sample.starter.instructions)}
        </p>
      )}
      {workSample === "sql-analytics" && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
        <p>
          <Link
            className="text-link"
            href={sqlJoinPracticeHref}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Practice validating a SQL join")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </p>
      )}
      {standalone && !sample && (
        <p className="muted">
          {t("Hands-on practice · {minutes} min", { minutes: course.practice.minutes })}
        </p>
      )}
      <p>
        <strong>{t("Practice prompt")}</strong>{" "}
        <span lang={exercise.lang}>{exercise.practicePrompt}</span>
      </p>
      <p>
        <strong>{t("Completion criteria")}</strong>{" "}
        <span lang={exercise.lang}>{exercise.completionCriteria}</span>
      </p>
      {lesson === "rag-query-routing" && !sample && (
        <RagRouting answer={structuredOutputAnswer} />
      )}
      {(workSample === "feature-validation" || lesson === "feature-validation") && (
        <FeatureValidation answer={structuredOutputAnswer} />
      )}
      {workSample === "python-csv" && <PythonCsvAudit />}
      {workSample === "pytorch-classifier" && <PytorchResults />}
      {workSample === "validate-llm-output" && (
        <StructuredOutputPractice
          heading={standalone ? "h3" : "h4"}
          answer={structuredOutputAnswer}
        />
      )}
      {sample && (
        <p>
          <strong>{t("Interview rehearsal question")}</strong> {t(sample.question)}
        </p>
      )}
      <p>
        {t("Describe what you tested, what you observed and one limitation in your answer below.")}
      </p>
      <CourseDiscussionLink courseUrl={course.url} />
      {standalone && workSample === "validate-llm-output" && (
        <PracticeRelatedRoles
          skill="agents"
          heading={msg("Find roles using structured LLM outputs")}
          topicalSearch={{
            topic: "structured-llm-outputs",
            requirementTopic: "structured-llm-outputs",
            label: msg("Browse roles mentioning structured outputs"),
          }}
          topicWarmupParams={
            courseWorkSampleHref(
              coursePracticeHref("/warmup/", course, { topic: "structured-llm-outputs" }),
            ).split("?")[1]
          }
          jobLocation={jobLocation}
        />
      )}
      <ul aria-label={t("Job searches for this practice")}>
        {(searchSkills.length ? searchSkills : course.skills).map((skill) => (
          <li key={skill}>
            <a
              className="text-link"
              href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${requiredSkillJobsHref(skill, jobLocation)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Find roles requiring {skill}", { skill: skillLabel(skill, labels) })}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
