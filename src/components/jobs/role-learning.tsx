"use client";

import { catalogCourseHref } from "@/modules/learning/course-referral";
import { useDetailsOpen } from "./use-details-open";

import { GuardedLink as Link } from "../ui/navigation-guard";
import { useEffect, useMemo, useState } from "react";
import { workshops } from "@/lib/requirement-workshops";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { requirementExerciseHref, requirementPracticeHref } from "@/modules/jobs/requirement-focus";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import type { ComparisonStudyTopic } from "@/modules/learning/comparison-week";
import { courseSlug } from "@/modules/learning/course-guide";
import { directoryJobHref } from "@/modules/learning/skill-directory";
import { directoryCopy } from "@/modules/learning/skill-directory-copy";
import { matchingCourseLesson } from "@/modules/learning/course-lessons";
import {
  coursePracticeHref,
  courseWorkSampleHref,
  requirementBriefingHref,
  skillCoursesHref,
} from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import { ragPortfolioRoleHref } from "@/modules/learning/rag-portfolio-path";
import { roleStudyPlanId } from "@/modules/learning/role-study-link";
import { localizedCourseText } from "@/modules/learning/model";
import {
  loadRequirementCourses,
  loadRoleCourses,
  requirementCourseMatches,
  requirementCourseTeachingSkill,
  roleSkillTopics,
  studyCoursePreviewLimit,
} from "@/modules/learning/role-resources";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { WeeklyStudyPlan, type TrackedStudyProgress } from "./comparison-week";

const catalog = createCourseClient();
type Resources = {
  bySkill: Awaited<ReturnType<typeof loadRoleCourses>>;
  byRequirement: Awaited<ReturnType<typeof loadRequirementCourses>>;
};
export function RoleLearning({
  job,
  directoryEligible = false,
  planOnly = false,
  initialOpen = false,
  focusSkill,
  progress,
}: {
  job: PublishedJob;
  directoryEligible?: boolean;
  planOnly?: boolean;
  initialOpen?: boolean;
  focusSkill?: string;
  progress?: TrackedStudyProgress;
}) {
  const { t, locale } = useI18n();
  const { details, open, setOpen } = useDetailsOpen(
    initialOpen || Boolean(progress?.initialDeadlineId),
  );
  const [linked, setLinked] = useState(false);
  const [results, setResults] = useState<Resources | null>(null);
  const topics = useMemo(() => roleSkillTopics(job.requirements), [job.requirements]);
  const namedTopics = useMemo(() => requirementCourseMatches(job.requirements), [job.requirements]);
  const includesPreferred = namedTopics.some(
    ({ requirementIndex }) => job.requirements[requirementIndex].priority === "preferred",
  );

  useEffect(() => {
    if (planOnly) return;
    const followHash = () => setLinked(window.location.hash === `#${roleStudyPlanId}`);
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [planOnly]);

  useEffect(() => {
    if (!linked) return;
    const target = document.getElementById(roleStudyPlanId);
    if (!target) return;
    if (target instanceof HTMLDetailsElement && details.current) {
      details.current.open = true;
      target.open = true;
      setOpen(true);
    }
    const frame = requestAnimationFrame(() => {
      (target.querySelector("summary") ?? target).focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [linked]);

  useEffect(() => {
    if (!open || (!topics.length && !namedTopics.length) || results) return;
    const controller = new AbortController();
    const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void Promise.all([
      loadRoleCourses(catalog, topics, deadline, studyCoursePreviewLimit),
      loadRequirementCourses(catalog, namedTopics, deadline),
    ]).then(([bySkill, byRequirement]) => {
      if (!controller.signal.aborted) setResults({ bySkill, byRequirement });
    });
    return () => controller.abort();
  }, [open, topics, namedTopics, results]);

  if (!topics.length && !namedTopics.length) {
    return linked || planOnly ? (
      <section
        id={planOnly ? undefined : roleStudyPlanId}
        tabIndex={-1}
        className="panel role-study-unavailable"
        aria-labelledby="role-study-heading"
      >
        <h2 id="role-study-heading">{t("This week’s study plan")}</h2>
        <p>
          {t("This role has no mapped study topics yet. You can still warm up for this interview.")}
        </p>
        <Link className="text-link" prefetch={false} href={`/warmup/?job=${job.id}`}>
          {t("Practice for this role")}
        </Link>
      </section>
    ) : null;
  }
  const namedCourses =
    results?.byRequirement.flatMap(({ key, requirementIndex, course }) =>
      course ? [{ key, requirementIndex, course }] : [],
    ) ?? [];
  const namedCourseIds = new Set(namedCourses.map(({ course }) => course.id));
  const practiceHrefFor = (index: number) => requirementPracticeHref(job, index);
  const skillLabelFor = (skill: string, index: number) => {
    const { skillLabels, skillLabelsZhTw } = job.requirements[index];
    return skillLabel(skill, labelsForLocale(locale, { en: skillLabels, zhTw: skillLabelsZhTw }));
  };
  const weeklyTopics = new Map<number, ComparisonStudyTopic>();
  for (const { skill, requirementIndex: index } of topics) {
    if (weeklyTopics.has(index)) continue;
    weeklyTopics.set(index, {
      skill,
      label: skillLabelFor(skill, index),
      practiceHref: practiceHrefFor(index),
      courses: results?.bySkill.find((entry) => entry.skill === skill)?.courses,
    });
  }
  for (const { topic, requirementIndex: index } of namedTopics) {
    const generic = weeklyTopics.get(index);
    const matched = namedCourses.find(({ key }) => key === topic.key);
    if (generic && (!matched || generic.courseTopic)) continue;
    weeklyTopics.set(index, {
      skill: requirementCourseTeachingSkill(topic.key) ?? generic?.skill ?? topic.key,
      label: topic.query,
      practiceHref: practiceHrefFor(index),
      course: matched?.course,
      courseTopic: matched?.key,
    });
  }
  const studyTopics = [...weeklyTopics.entries()]
    .sort(
      ([a], [b]) =>
        Number(job.requirements[a].priority === "preferred") -
          Number(job.requirements[b].priority === "preferred") || a - b,
    )
    .map(([, topic]) => topic);
  if (planOnly) {
    return (
      <>
        <WeeklyStudyPlan
          topics={studyTopics}
          focusSkill={focusSkill}
          ragProjectHref={ragPortfolioRoleHref(job)}
          loading={!results}
          open={open}
          onToggle={setOpen}
          progress={progress}
        />
        {open && !results && <p role="status">{t("Checking courses for this role…")}</p>}
        {!!results?.bySkill.some((result) => result.failed) && (
          <button className="button secondary" type="button" onClick={() => setResults(null)}>
            {t("Retry course suggestions")}
          </button>
        )}
      </>
    );
  }
  return (
    <details
      ref={details}
      className="panel public-role-learning"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {includesPreferred ? t("Courses for this role") : t("Courses for required skills")}
      </summary>
      <p className="muted">
        {t(
          "Explore reviewed DeepLearning.AI courses for selected requirements. Use the exercises to build examples for an interview.",
        )}
      </p>
      {open && !results && <p role="status">{t("Checking courses for this role…")}</p>}
      {directoryEligible && results?.bySkill.some((item) => item.courses.some(courseSlug)) && (
        <div className="role-learning-actions">
          <Link
            className="text-link"
            prefetch={false}
            href={directoryJobHref(locale, job)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {directoryCopy[locale].viewRoleCourses}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </div>
      )}
      <WeeklyStudyPlan
        anchorId={roleStudyPlanId}
        topics={studyTopics}
        ragProjectHref={ragPortfolioRoleHref(job)}
        loading={!results}
        interviewHref={
          process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true"
            ? `/interviews/?job=${job.id}`
            : undefined
        }
        trackerHref={
          process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true"
            ? `/applications/?job=${job.id}`
            : undefined
        }
      />
      {namedCourses.map(({ key, requirementIndex, course }) => {
        const workshop = workshops[key];
        const briefingHref = requirementBriefingHref(key, job, requirementIndex);
        const practice = localizedCourseText(course, locale);
        const requirement = job.requirements[requirementIndex];
        const warmup = practiceHrefFor(requirementIndex);
        const teachingSkill = requirementCourseTeachingSkill(key);
        const lesson = teachingSkill ? matchingCourseLesson(course.url, teachingSkill) : undefined;
        const exerciseHref = coursePracticeHref(warmup, course, { topic: key }, lesson);
        return (
          <section className="role-learning-topic" key={key}>
            <h3>
              <a
                className="text-link"
                href={catalogCourseHref(course, "role_learning")}
                target="_blank"
                rel="noopener noreferrer"
              >
                {course.title}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </a>
            </h3>
            {requirement.priority === "preferred" && (
              <p className="muted">{t("Preferred by the employer")}</p>
            )}
            <blockquote className="role-learning-requirement">{requirement.text}</blockquote>
            <p lang={practice.lang}>{practice.practicePrompt}</p>
            <div className="role-learning-actions">
              <Link className="text-link" prefetch={false} href={exerciseHref}>
                {t("Practice with this course")}
                <span className="sr-only"> · {course.title}</span>
              </Link>
              {workshop && (
                <Link
                  className="text-link"
                  prefetch={false}
                  href={requirementExerciseHref(workshop.path, job, requirementIndex)}
                >
                  {t(workshop.label)}
                </Link>
              )}
              {briefingHref && (
                <Link className="text-link" href={briefingHref} prefetch={false}>
                  {t("Rehearse this skill with an interview briefing")}
                </Link>
              )}
              {courseWorkSample(course) && (
                <Link
                  className="text-link"
                  prefetch={false}
                  href={courseWorkSampleHref(exerciseHref)}
                >
                  {t("Build an interview work sample")}
                  <span className="sr-only"> · {course.title}</span>
                </Link>
              )}
            </div>
          </section>
        );
      })}
      {results && !topics.length && !namedCourses.length && (
        <p className="muted">
          {t("No reviewed DeepLearning.AI course was found in this preview.")}
        </p>
      )}
      {topics.map(({ skill, requirementIndex }) => {
        const label = skillLabelFor(skill, requirementIndex);
        const result = results?.bySkill.find((entry) => entry.skill === skill);
        const courses =
          result?.courses.slice(0, 2).filter((course) => !namedCourseIds.has(course.id)) ?? [];
        const featured = courses[0];
        const practice = featured && localizedCourseText(featured, locale);
        const practiceHref = practiceHrefFor(requirementIndex);
        return (
          <section className="role-learning-topic" key={skill}>
            <h3>{label}</h3>
            {result?.failed && (
              <p className="muted">
                {t("Course suggestions could not be checked for this skill.")}
              </p>
            )}
            {result && !result.failed && !result.courses.length && (
              <p className="muted">
                {t("No reviewed DeepLearning.AI course was found in this preview.")}
              </p>
            )}
            {!!courses.length && (
              <ul>
                {courses.map((course) => {
                  const minutes = course.officialMinutes ?? course.editorialMinutes;
                  const exerciseHref = coursePracticeHref(practiceHref, course, skill);
                  return (
                    <li key={course.id}>
                      <a
                        className="text-link"
                        href={catalogCourseHref(course, "role_learning")}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {course.title}
                        <span className="sr-only"> · {t("Opens in a new tab")}</span>
                      </a>
                      <p className="muted">
                        {t(course.difficulty)}
                        {minutes !== null && (
                          <>
                            {" "}
                            ·{" "}
                            {course.officialMinutes === null
                              ? t("{n} editorial estimated minutes", { n: minutes })
                              : t("{n} official minutes", { n: minutes })}
                          </>
                        )}
                      </p>
                      <div className="role-learning-actions">
                        <Link className="text-link" prefetch={false} href={exerciseHref}>
                          {t("Practice with this course")}
                          <span className="sr-only"> · {course.title}</span>
                        </Link>
                        {courseWorkSample(course) && (
                          <Link
                            className="text-link"
                            prefetch={false}
                            href={courseWorkSampleHref(exerciseHref)}
                          >
                            {t("Build an interview work sample")}
                            <span className="sr-only"> · {course.title}</span>
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {practice && (
              <p>
                <strong>{t("Practice prompt")}</strong>{" "}
                <span lang={practice.lang}>{practice.practicePrompt}</span>
              </p>
            )}
            <div className="role-learning-actions">
              <Link
                className="text-link"
                prefetch={false}
                href={skillCoursesHref(skill, job.location)}
              >
                {t("Explore {skill} courses", { skill: label })}
              </Link>
              <Link className="text-link" prefetch={false} href={practiceHref}>
                {t("Practice this requirement")}
              </Link>
            </div>
          </section>
        );
      })}
      {!!results?.bySkill.some((result) => result.failed) && (
        <button className="button secondary" type="button" onClick={() => setResults(null)}>
          {t("Retry course suggestions")}
        </button>
      )}
    </details>
  );
}
