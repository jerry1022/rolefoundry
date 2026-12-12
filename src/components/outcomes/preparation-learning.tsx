"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { lessonPractice, lessonPracticeCriteria } from "@/lib/course-lesson-practice";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import {
  comparisonWeekBudgets,
  planComparisonWeek,
  type ComparisonWeekBudget,
} from "@/modules/learning/comparison-week";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import {
  courseWorkSampleHref,
  publicCoursePracticeHref,
  skillCoursesHref,
} from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import { localizedCourseText } from "@/modules/learning/model";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import {
  loadRequirementCourses,
  loadRoleCourses,
  requirementCourseMatches,
  requirementCourseTeachingSkill,
  studyCoursePreviewLimit,
} from "@/modules/learning/role-resources";
import type { preparePacket } from "@/modules/outcomes/planner";
import { preparationPracticeTopics } from "@/modules/outcomes/preparation-practice";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCourseClient();

export function packetTopics(plan: ReturnType<typeof preparePacket>) {
  const topics = preparationPracticeTopics(plan);
  const matches = requirementCourseMatches(plan.requirements);
  return topics.length || matches.length ? { topics, matches } : null;
}

export function PreparationLearning({
  plan,
  suggestions,
  dictionary,
}: {
  plan: ReturnType<typeof preparePacket>;
  suggestions: NonNullable<ReturnType<typeof packetTopics>>;
  dictionary: SkillDictionary;
}) {
  const { t, locale } = useI18n();
  const { topics, matches } = suggestions;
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
    <section className="panel preparation-learning">
      <h3 id="packet-learning" tabIndex={-1}>{t("Resources for detected JD topics")}</h3>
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
      {!!matches.length && (
        <PreparationRequirementPractice
          key={matches
            .map(({ topic, requirementIndex }) => `${topic.key}:${requirementIndex}`)
            .join(",")}
          requirements={plan.requirements}
          matches={matches}
        />
      )}
      {!!options.length && (
        <PreparationQuickPractice key={topics.map(({ id }) => id).join(",")} options={options} />
      )}
    </section>
  );
}

function PracticeTime({
  value,
  onChange,
}: {
  value: ComparisonWeekBudget;
  onChange: (value: ComparisonWeekBudget) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="preparation-practice-time">
      <label htmlFor={id}>{t("Time for one exercise")}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const minutes = comparisonWeekBudgets.find((n) => n === Number(event.target.value));
          if (minutes) onChange(minutes);
        }}
      >
        {comparisonWeekBudgets.map((minutes) => (
          <option key={minutes} value={minutes}>
            {t("{minutes} minutes", { minutes })}
          </option>
        ))}
      </select>
    </div>
  );
}

function PreparationRequirementPractice({
  requirements,
  matches,
}: {
  requirements: ReturnType<typeof preparePacket>["requirements"];
  matches: ReturnType<typeof requirementCourseMatches>;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <details
      className="preparation-requirement-practice"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Find a course for a specific requirement")}</summary>
      <RequirementPracticeOptions open={open} requirements={requirements} matches={matches} />
    </details>
  );
}

export function RehearsalCourses({
  selected,
  onStudy,
}: {
  selected: ReturnType<typeof preparePacket>["requirements"][number];
  onStudy: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const id = useId();
  // A selected excerpt can be outside the three suggestions for the entire packet.
  const matches = useMemo(() => requirementCourseMatches([selected]), [selected]);
  if (!matches.length) return null;
  return (
    <div className="preparation-learning rehearsal-courses">
      <button
        className="button secondary"
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (!open) onStudy();
          setOpen(!open);
        }}
      >
        {t("DeepLearning.AI practice for this excerpt")}
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      <div id={id} hidden={!open}>
        <RequirementPracticeOptions open={open} matches={matches} />
      </div>
    </div>
  );
}

export function RequirementPracticeOptions({
  personal = false,
  open,
  matches,
  requirements,
}: {
  personal?: boolean;
  open: boolean;
  matches: ReturnType<typeof requirementCourseMatches>;
  requirements?: ReturnType<typeof preparePacket>["requirements"];
}) {
  const { t } = useI18n();
  const [budget, setBudget] = useState<ComparisonWeekBudget>(30);
  const [results, setResults] = useState<Awaited<ReturnType<typeof loadRequirementCourses>> | null>(
    null,
  );
  useEffect(() => {
    if (!open || results) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    // A newly mounted choice can be discarded before the first effect turn
    // completes. Do not issue a catalog query for an already cancelled choice.
    queueMicrotask(() => {
      if (signal.aborted) return;
      void loadRequirementCourses(catalog, matches, signal).then((courses) => {
        if (!controller.signal.aborted) setResults(courses);
      });
    });
    return () => controller.abort();
  }, [matches, open, results]);

  const hasCourse = results?.some(({ course }) => course);
  return (
    <>
      {!results && (
        <p role="status">
          {personal ? t("Checking DeepLearning.AI courses…") : t("Checking courses for this role…")}
        </p>
      )}
      {results && !hasCourse && (
        <>
          <p role="status">
            {personal
              ? t("No reviewed exercise was found for this topic.")
              : t("No reviewed course could be loaded for these requirements.")}
          </p>
          <button type="button" className="button secondary" onClick={() => setResults(null)}>
            {t("Retry course suggestions")}
          </button>
        </>
      )}
      {hasCourse && (
        <>
          <PracticeTime value={budget} onChange={setBudget} />
          {results && results.filter((result) => result.course).length > 1 && (
            <p className="muted">{t("Choose one option below. Each includes study and practice.")}</p>
          )}
        </>
      )}
      {results?.map(({ key, requirementIndex, course }) => {
        if (!course) return null;
        const [step] = planComparisonWeek(
          [
            {
              skill: requirementCourseTeachingSkill(key) ?? "",
              label: course.title,
              practiceHref: "/warmup/",
              course,
            },
          ],
          budget,
        );
        return (
          <div key={key}>
            {requirements && <blockquote>{requirements[requirementIndex].text}</blockquote>}
            <PreparationCoursePractice course={course} step={step} />
            {personal && (
              <p className="muted">
                {t("After practicing, revisit your answer. What did you check, what happened, and what is still uncertain? Label any exercise as practice.")}
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}

function PreparationQuickPractice({ options }: { options: { id: string; label: string }[] }) {
  const { t } = useI18n();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [budget, setBudget] = useState<ComparisonWeekBudget>(30);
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
    budget,
  );
  const course = step.course;

  return (
    <details
      className="preparation-quick-practice"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Find an exercise by skill")}</summary>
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
      <PracticeTime value={budget} onChange={setBudget} />
      {!result && <p role="status">{t("Checking courses for this role…")}</p>}
      {result?.failed && (
        <p role="status">
          {t("Course suggestions could not be loaded. You can still do the practice below.")}
        </p>
      )}
      {course && <PreparationCoursePractice course={course} step={step} />}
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

function PreparationCoursePractice({
  course,
  step,
}: {
  course: NonNullable<ReturnType<typeof planComparisonWeek>[number]["course"]>;
  step: ReturnType<typeof planComparisonWeek>[number];
}) {
  const { t, locale } = useI18n();
  const courseText = localizedCourseText(course, locale);
  const deferred = !step.lesson && matchingCourseLesson(course.url, step.skill);
  const longerLesson = deferred ? courseLessons[deferred] : undefined;
  const longerBudget = longerLesson
    ? comparisonWeekBudgets.find((minutes) => minutes / 2 >= longerLesson.minutes)
    : undefined;
  const practiceHref = publicCoursePracticeHref(course, undefined, step.lessonId);
  const sampleHref = courseWorkSample(course)
    ? courseWorkSampleHref(publicCoursePracticeHref(course))
    : undefined;
  return (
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
      <p aria-live="polite">
        {t("Hands-on practice · {minutes} min", { minutes: step.practiceMinutes })}
      </p>
      {longerLesson && longerBudget && (
        <p className="muted">
          {t("Choose {budget} minutes to include the full lesson and leave time to practice.", {
            budget: longerBudget,
          })}{" "}
          <span lang="en">{longerLesson.title}</span> ·{" "}
          {t("{minutes} minutes", { minutes: longerLesson.minutes })}
        </p>
      )}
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
  );
}
