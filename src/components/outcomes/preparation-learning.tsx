"use client";

import { useEffect, useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { lessonPractice, lessonPracticeCriteria } from "@/lib/course-lesson-practice";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { planComparisonWeek } from "@/modules/learning/comparison-week";
import {
  courseWorkSampleHref,
  publicCoursePracticeHref,
  skillCoursesHref,
} from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import { localizedCourseText } from "@/modules/learning/model";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import { loadRoleCourses, studyCoursePreviewLimit } from "@/modules/learning/role-resources";
import type { preparePacket } from "@/modules/outcomes/planner";
import { preparationPracticeTopics } from "@/modules/outcomes/preparation-practice";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCourseClient();

export function PreparationLearning({
  plan,
  dictionary,
}: {
  plan: ReturnType<typeof preparePacket>;
  dictionary: SkillDictionary;
}) {
  const { t, locale } = useI18n();
  const topics = preparationPracticeTopics(plan);
  if (!topics.length) return null;

  const options = topics.map(({ id, missingRequired }) => {
    const skill = dictionary.skills.find((item) => item.id === id);
    return { id, label: skill ? localizedSkillName(skill, locale) : id, missingRequired };
  });
  const required = options.filter((option) => option.missingRequired);
  const other = options.filter((option) => !option.missingRequired);
  const links = (list: typeof options) => (
    <div className="tags">
      {list.map(({ id, label }) => (
        <Link
          key={id}
          className="button secondary"
          href={skillCoursesHref(id)}
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Explore {skill} resources ↗", { skill: label })}
        </Link>
      ))}
    </div>
  );
  return (
    <section className="panel">
      <h3>{t("Resources for detected JD topics")}</h3>
      <p className="muted">
        {t(
          "These topics were detected in the JD. Resource links do not assess your ability or mark anything complete.",
        )}
      </p>
      {!!required.length && (
        <>
          <h4>{t("Required topics without a completed resume example")}</h4>
          {links(required)}
          {!!other.length && <h4>{t("Other detected topics")}</h4>}
        </>
      )}
      {!!other.length && links(other)}
      <PreparationQuickPractice key={topics.map(({ id }) => id).join(",")} options={options} />
    </section>
  );
}

function PreparationQuickPractice({ options }: { options: { id: string; label: string }[] }) {
  const { t, locale } = useI18n();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activeSkill, setActiveSkill] = useState(options[0].id);
  const [lookup, setLookup] = useState<Awaited<ReturnType<typeof loadRoleCourses>>[number] | null>(
    null,
  );
  useEffect(() => {
    if (!open || lookup?.skill === activeSkill) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void loadRoleCourses(catalog, [{ skill: activeSkill }], signal, studyCoursePreviewLimit).then(
      ([result]) => {
        if (!controller.signal.aborted) setLookup(result);
      },
    );
    return () => controller.abort();
  }, [activeSkill, open, lookup]);

  const label = options.find(({ id }) => id === activeSkill)?.label ?? activeSkill;
  const result = lookup?.skill === activeSkill ? lookup : null;
  const [step] = planComparisonWeek(
    [{ skill: activeSkill, label, practiceHref: "/warmup/", courses: result?.courses }],
    30,
  );
  const course = step.course;
  const courseText = course && localizedCourseText(course, locale);
  const practiceHref = course && publicCoursePracticeHref(course, undefined, step.lessonId);
  const sampleHref =
    course && courseWorkSample(course)
      ? courseWorkSampleHref(publicCoursePracticeHref(course))
      : undefined;

  return (
    <details
      className="preparation-quick-practice"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Find a 30-minute practice")}</summary>
      <p className="muted">
        {t(
          "Required topics without a completed resume example come first, then other topics still missing an example.",
        )}
      </p>
      <label htmlFor={id}>{t("Practice topic")}</label>
      <select
        id={id}
        value={activeSkill}
        onChange={(event) => {
          setLookup(null);
          setActiveSkill(event.target.value);
        }}
      >
        {options.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      {!result && <p role="status">{t("Checking courses for this role…")}</p>}
      {result?.failed && (
        <p role="status">
          {t("Course suggestions could not be loaded. You can still do the practice below.")}
        </p>
      )}
      {result && course && courseText && practiceHref && (
        <>
          <p>
            {step.lesson ? (
              <>
                <span lang="en">{step.lesson.title}</span> ·{" "}
                {t("{minutes} minutes", { minutes: step.studyMinutes })}
              </>
            ) : (
              t("Study a section · {minutes} min", { minutes: step.studyMinutes })
            )}
            {" · "}
            <a className="text-link" href={course.url} target="_blank" rel="noopener noreferrer">
              <span lang="en">{course.title}</span>
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </a>
          </p>
          <p>{t("Hands-on practice · {minutes} min", { minutes: step.practiceMinutes })}</p>
          <p lang={step.lessonId ? locale : courseText.lang}>
            {step.lessonId ? t(lessonPractice[step.lessonId]) : courseText.practicePrompt}
          </p>
          <p lang={step.lessonId ? locale : courseText.lang}>
            {step.lessonId ? t(lessonPracticeCriteria) : courseText.completionCriteria}
          </p>
          <div className="button-row">
            <Link
              className="button secondary"
              href={practiceHref}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Practice with this course")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
            {sampleHref && (
              <Link
                className="button secondary"
                href={sampleHref}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Build an interview work sample")}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </Link>
            )}
          </div>
        </>
      )}
      {result && !course && (
        <>
          <p>
            {t(
              "Design a small demo using {skill}. Write one success check and one edge case before building.",
              { skill: label },
            )}
          </p>
          {result.failed && (
            <button type="button" className="button secondary" onClick={() => setLookup(null)}>
              {t("Retry course suggestions")}
            </button>
          )}
        </>
      )}
      {activeSkill === "rag" && (
        <p>
          <Link
            className="text-link"
            href={ragPortfolioPathHref}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Build a RAG portfolio project")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </p>
      )}
    </details>
  );
}
