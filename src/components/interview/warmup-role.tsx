"use client";
import { Suspense, useEffect, useId, useState } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { msg, useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  publishedRequirementIndex,
} from "@/modules/jobs/requirement-focus";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import type { LearningCourse } from "@/modules/learning/model";
import {
  courseJobLocation,
  courseJobLocationFromSearch,
  courseJobLocationKey,
  courseWorkSampleKey,
} from "@/modules/learning/course-links";
import { courseWorkSample, type CourseWorkSample } from "@/modules/learning/course-work-samples";
import { matchingCourseLesson, type CourseLessonId } from "@/modules/learning/course-lessons";
import {
  courseMatchesRequirement,
  isReviewedDeepLearningCourse,
  requirementCourseTeachingSkill,
} from "@/modules/learning/role-resources";
import { WarmupCourseExercise, WarmupResources } from "./warmup-resources";
import type { StructuredOutputEvidence } from "./structured-output-practice";
import { WarmupStudyReturn } from "./warmup-study-return";
import { studyExerciseKey } from "@/modules/learning/role-study-link";

const catalog = createCatalogClient();
const courseCatalog = createCourseClient();
type Offer =
  | null
  | { status: "loading" }
  | { status: "error" }
  | ({ status: "ready"; focusUnavailable: boolean; courseUnavailable: boolean } & WarmupRole);
export type WarmupRole = {
  job: PublishedJob;
  focus: number | null;
  course?: LearningCourse;
  lesson?: CourseLessonId;
  workSample?: CourseWorkSample;
};
const priorities = { mandatory: msg("Mandatory"), preferred: msg("Preferred") };
const courseKeys = ["course", "courseVersion", "skill", "topic", courseWorkSampleKey] as const;

async function publishedExercise(params: URLSearchParams, signal: AbortSignal) {
  const id = z.uuid().safeParse(params.get("course"));
  const version = z.uuid().safeParse(params.get("courseVersion"));
  if (!id.success || !version.success || courseKeys.some((key) => params.getAll(key).length > 1))
    return;
  try {
    const response = await courseCatalog.find(
      id.data,
      AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    );
    if (
      response.id === id.data &&
      response.versionId === version.data &&
      isReviewedDeepLearningCourse(response)
    )
      return response;
  } catch {
    return;
  }
}

async function linkedCourse(
  params: URLSearchParams,
  requirement: PublishedJob["requirements"][number],
  signal: AbortSignal,
) {
  const skill = params.get("skill");
  const topic = params.get("topic");
  if (
    params.has("skill") === params.has("topic") ||
    (!topic && (!skill || !requirement.skills.includes(skill)))
  )
    return;
  const course = await publishedExercise(params, signal);
  if (
    !course ||
    !(topic
      ? courseMatchesRequirement(course, requirement, topic)
      : !!skill && course.skills.includes(skill))
  )
    return;
  const teachingSkill = topic ? requirementCourseTeachingSkill(topic) : skill;
  const lesson = teachingSkill ? matchingCourseLesson(course.url, teachingSkill) : undefined;
  const workSample = params.get(courseWorkSampleKey) === "1" ? courseWorkSample(course) : undefined;
  if (params.has(courseWorkSampleKey) && !workSample) return;
  return {
    course,
    workSample,
    lesson:
      lesson && params.getAll("lesson").length === 1 && params.get("lesson") === lesson
        ? lesson
        : undefined,
  };
}

export function useWarmupPublicCourse() {
  const search = useSearchParams().toString();
  const params = new URLSearchParams(search);
  const requested =
    (params.has("course") || params.has("courseVersion") || params.has(courseWorkSampleKey)) &&
    !params.has("job") &&
    !params.has("application");
  const [result, setResult] = useState<{
    search: string;
    course?: LearningCourse;
    workSample?: CourseWorkSample;
    lesson?: CourseLessonId;
  }>();
  useEffect(() => {
    if (!requested) return;
    const query = new URLSearchParams(search);
    const controller = new AbortController();
    const workSampleRequested = query.has(courseWorkSampleKey);
    const lessons = query.getAll("lesson");
    const [requestedLesson] = lessons;
    void (
      query.size ===
        2 +
          Number(query.has(courseJobLocationKey)) +
          Number(workSampleRequested) +
          Number(!!lessons.length) &&
      lessons.length <= 1 &&
      !(workSampleRequested && lessons.length) &&
      query.has("course") &&
      query.has("courseVersion")
        ? publishedExercise(query, controller.signal)
        : Promise.resolve(undefined)
    ).then((course) => {
      if (controller.signal.aborted) return;
      const workSample =
        course && query.get(courseWorkSampleKey) === "1" ? courseWorkSample(course) : undefined;
      const lesson = course?.skills
        .map((skill) => matchingCourseLesson(course.url, skill))
        .find((id) => id !== undefined && id === requestedLesson);
      setResult(
        (workSampleRequested && !workSample) || (lessons.length && !lesson)
          ? { search }
          : { search, course, workSample, lesson },
      );
    });
    return () => controller.abort();
  }, [search, requested]);
  if (!requested) return { status: "general" } as const;
  if (result?.search !== search) return { status: "loading" } as const;
  if (!result.course) return { status: "unavailable" } as const;
  return {
    status: "ready",
    course: result.course,
    workSample: result.workSample,
    lesson: result.lesson,
    jobLocation: courseJobLocationFromSearch(search),
  } as const;
}

function RoleRequest({ onChange }: { onChange: (offer: Offer) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (!params.has("job")) {
      onChange(null);
      return;
    }
    const id = z.uuid().safeParse(params.get("job"));
    if (
      params.getAll("job").length !== 1 ||
      params.has("application") ||
      !id.success ||
      process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true"
    ) {
      onChange({ status: "error" });
      return;
    }
    const focusRequested = params.has("version") || params.has("requirement");
    const courseRequested = courseKeys.some((key) => params.has(key));
    const controller = new AbortController();
    onChange({ status: "loading" });
    void catalog
      .find(id.data)
      .then(async (job) => {
        if (controller.signal.aborted) return;
        if (
          job.id.toLowerCase() !== id.data.toLowerCase() ||
          !job.sources.some((source) => !source.isDemo)
        ) {
          onChange({ status: "error" });
          return;
        }
        const focus = publishedRequirementIndex(params, job);
        const exercise =
          courseRequested && focus !== null
            ? await linkedCourse(params, job.requirements[focus], controller.signal)
            : undefined;
        if (controller.signal.aborted) return;
        onChange({
          status: "ready",
          job,
          focus,
          ...exercise,
          courseUnavailable: courseRequested && !exercise,
          focusUnavailable: focusRequested && focus === null,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) onChange({ status: "error" });
      });
    return () => controller.abort();
  }, [search, onChange]);
  return null;
}

export function WarmupRoleContext({
  value,
  onChange,
  structuredOutputAnswer,
}: {
  value: WarmupRole | null;
  onChange: (value: WarmupRole | null) => void;
  structuredOutputAnswer: StructuredOutputEvidence;
}) {
  const { t, locale } = useI18n(),
    selectId = useId();
  const [offer, setOffer] = useState<Offer>(null);
  const focused = value && value.focus !== null ? value.job.requirements[value.focus] : null;
  const requirementHref =
    value && focused && value.focus !== null
      ? publicRoleRequirementHref(value.job, value.focus)
      : null;
  return (
    <>
      <Suspense fallback={null}>
        <RoleRequest onChange={setOffer} />
      </Suspense>
      {offer?.status === "loading" && <p role="status">{t("Loading public role context…")}</p>}
      {offer?.status === "error" && (
        <p className="notice" role="status">
          {t(
            "The linked public role is unavailable. Your answers and current practice context are unchanged.",
          )}
        </p>
      )}
      {offer?.status === "ready" && (
        <section className="panel warmup-role-offer">
          <h2>{t("A role to practice for")}</h2>
          <p lang={localizedJobText(offer.job, locale).lang}>
            {localizedJobText(offer.job, locale).title} · {offer.job.company}
          </p>
          <p>
            {t(
              "Using a role keeps your current answers. Review their relevance when changing the role or requirement.",
            )}
          </p>
          {offer.focus !== null && (
            <p className="warmup-role-requirement" lang="en">
              {offer.job.requirements[offer.focus].text}
            </p>
          )}
          {offer.focusUnavailable && (
            <p className="notice">
              {t(
                "This requirement link could not be matched. Use the current role and choose a requirement to practice.",
              )}
            </p>
          )}
          {offer.courseUnavailable && (
            <p className="notice">
              {t(
                "This course exercise is unavailable. You can still practice the role requirement.",
              )}
            </p>
          )}
          <div className="button-row">
            <button
              className="button secondary"
              onClick={() => {
                onChange({
                  job: offer.job,
                  focus: offer.focus,
                  course: offer.course,
                  lesson: offer.lesson,
                  workSample: offer.workSample,
                });
                setOffer(null);
              }}
            >
              {t("Use this role for practice")}
            </button>
            <button className="button secondary" onClick={() => setOffer(null)}>
              {t("Keep general practice")}
            </button>
          </div>
        </section>
      )}
      {value && (
        <section className="panel warmup-role-context">
          <h2>{t("Role practice context")}</h2>
          <p lang={localizedJobText(value.job, locale).lang}>
            {localizedJobText(value.job, locale).title} · {value.job.company}
          </p>
          <p className="muted">
            {t(
              "Published requirements are practice context, not an eligibility assessment. These prompts are independently authored, not employer questions.",
            )}
          </p>
          <p>{t("RoleFoundry version: {version}", { version: value.job.version })}</p>
          <div className="button-row">
            <a
              className="text-link"
              href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${requirementHref ?? `/roles/${value.job.id}/`}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {requirementHref
                ? t("View this requirement in the posting")
                : t("View published role details")}
            </a>
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
              <WarmupStudyReturn
                jobId={value.job.id}
                requirement={
                  focused && value.focus !== null
                    ? { versionId: value.job.versionId, index: value.focus }
                    : undefined
                }
                exerciseKey={
                  value.focus === null || value.workSample
                    ? undefined
                    : studyExerciseKey(
                        value.job.versionId,
                        value.focus,
                        value.course?.versionId,
                        value.lesson,
                      )
                }
              />
            )}
          </div>
          <label htmlFor={selectId}>{t("Focus on one published requirement")}</label>
          <select
            id={selectId}
            autoComplete="off"
            value={value.focus ?? ""}
            onChange={(event) => {
              const next = event.target.value === "" ? null : Number(event.target.value);
              onChange({
                ...value,
                course: undefined,
                lesson: undefined,
                workSample: undefined,
                focus:
                  next !== null &&
                  Number.isInteger(next) &&
                  next >= 0 &&
                  next < value.job.requirements.length
                    ? next
                    : null,
              });
            }}
          >
            <option value="">{t("No requirement selected")}</option>
            {(["mandatory", "preferred"] as const).map((priority) => (
              <optgroup key={priority} label={t(priorities[priority])}>
                {value.job.requirements.map(
                  (requirement, i) =>
                    requirement.priority === priority && (
                      <option key={i} value={i} lang="en">
                        {requirement.text}
                      </option>
                    ),
                )}
              </optgroup>
            ))}
          </select>
          {focused && (
            <p className="warmup-role-requirement" lang="en">
              {focused.text}
            </p>
          )}
          {focused && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
            <WarmupResources requirement={focused} />
          )}
          {focused && value.course && (
            <WarmupCourseExercise
              key={`${value.job.versionId}:${value.focus}:${value.course.versionId}`}
              course={value.course}
              lesson={value.lesson}
              workSample={value.workSample}
              requirement={focused}
              jobLocation={courseJobLocation(value.job.location)}
              structuredOutputAnswer={structuredOutputAnswer}
            />
          )}
          <p className="muted">
            {t(
              "Relate your example to the selected requirement. Explain what your evidence supports and what you still need to learn.",
            )}
          </p>
          <p className="muted">
            {t(
              "Your answers stay unchanged when you change this context. Review them before downloading.",
            )}
          </p>
          <button className="button secondary" onClick={() => onChange(null)}>
            {t("Remove role context")}
          </button>
        </section>
      )}
    </>
  );
}
