"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, ChartColumn, Link2 } from "lucide-react";
import {
  companyGuideHref,
  companySharing,
  companyShareSkill,
  companySkillAnchor,
} from "@/modules/jobs/company-share";
import { useI18n } from "@/lib/i18n";
import { companySkills, type CompanyOpening } from "@/modules/jobs/company-directory";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { companyCourseChoices } from "@/modules/learning/company-courses";
import { courseLessons } from "@/modules/learning/course-lessons";
import { skillCoursesHref, coursePracticeHref } from "@/modules/learning/course-links";
import { courseGuideHref } from "@/modules/learning/course-guide";
import { catalogCourseHref } from "@/modules/learning/course-referral";
import { localizedCourseText, type LearningCourse } from "@/modules/learning/model";
import { roleCourses } from "@/modules/learning/role-resources";
import { skillLabel } from "@/modules/skills/model";
import { useDetailsOpen } from "./use-details-open";
import styles from "./company-skills.module.css";

type Row = ReturnType<typeof companySkills>[number];
const catalog = createCourseClient();

function SkillShare({ skill, origin }: { skill: string; origin: string }) {
  const { t } = useI18n();
  const [copy, setCopy] = useState<"pending" | "done" | "manual">();
  const topic = companyShareSkill(skill);
  if (!topic) return null;
  const { share } = companySharing(origin, topic);
  async function copyLink() {
    setCopy("pending");
    try {
      await navigator.clipboard.writeText(share);
      setCopy("done");
    } catch {
      setCopy("manual");
    }
  }
  return (
    <div className={styles.share}>
      <button
        type="button"
        className="text-link"
        disabled={copy === "pending"}
        onClick={() => void copyLink()}
      >
        <Link2 size={16} aria-hidden="true" />
        {t("Copy skill guide link")}
      </button>
      <p role="status">
        {copy === "done"
          ? t("Skill link copied.")
          : copy === "manual"
            ? t("Select and copy the skill link below.")
            : t("Shares this skill only. Your searches and followed companies stay private.")}
      </p>
      {copy === "manual" && (
        <input
          aria-label={t("Public skill guide link")}
          readOnly
          value={share}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}

function SkillPractice({
  row,
  label,
  origin,
  initialSkill,
}: {
  row: Row;
  label: string;
  origin: string;
  initialSkill?: string;
}) {
  const { t, locale } = useI18n();
  const [selected, setSelected] = useState("");
  const [courses, setCourses] = useState<LearningCourse[] | "error">();
  const [picked, setPicked] = useState<{ version: string; course: string }>();
  const [attempt, setAttempt] = useState(0);
  const { skill, examples } = row;
  const entries = Array.from(examples.entries());
  const [key, { role, index }] = entries.find(([key]) => key === selected) ?? entries[0];
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    void roleCourses(catalog, skill, signal, 20)
      .then((courses) => {
        if (!signal.aborted) setCourses(courses);
      })
      .catch(() => {
        if (!signal.aborted) setCourses("error");
      });
    return () => controller.abort();
  }, [skill, attempt]);
  const choices = companyCourseChoices(Array.isArray(courses) ? courses : [], skill, role.required);
  const chosen =
    choices.find(
      (item) => picked?.version === role.versionId && picked.course === item.course.id,
    ) ?? choices[0];
  const result = chosen?.course;
  const lesson = chosen?.lesson;
  const matches = chosen?.overlap.map((id) => {
    const tag = role.required.find((row) => row.skill === id);
    return (locale === "zh-TW" && tag?.zh) || t(tag?.en || skillLabel(id));
  });
  const text = result && localizedCourseText(result, locale);
  const guideHref = result && courseGuideHref(result, locale);
  const practice = requirementPracticeHref(role, index);
  const guide = companyShareSkill(skill);
  const title = locale === "zh-TW" && role.translatedTitle ? role.translatedTitle : role.title;
  return (
    <div className={styles.path}>
      <strong>{t("Practice {skill} for a real opening", { skill: label })}</strong>
      <label>
        {t("Choose a company for practice")}
        <select value={key} onChange={(e) => setSelected(e.target.value)}>
          {entries.map(([company, example]) => (
            <option key={company} value={company}>
              {example.role.company}
            </option>
          ))}
        </select>
      </label>
      <Link href={publicRoleRequirementHref(role, index)} className="text-link" prefetch={false}>
        {title} <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
      {courses === undefined && <p role="status">{t("Checking DeepLearning.AI courses…")}</p>}
      {courses === "error" && (
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setCourses(undefined);
            setAttempt(attempt + 1);
          }}
        >
          {t("Retry course lookup")}
        </button>
      )}
      {Array.isArray(courses) && !choices.length && (
        <p>{t("No reviewed DeepLearning.AI course was found in this preview.")}</p>
      )}
      {result && text && (
        <div className={styles.course}>
          <span>DeepLearning.AI</span>
          {choices.length > 1 && (
            <label className={styles.courseChoice}>
              {t("Choose a course · {count}", { count: choices.length })}
              <select
                value={result.id}
                onChange={(e) => setPicked({ version: role.versionId, course: e.target.value })}
              >
                {choices.map(({ course }) => (
                  <option key={course.id} value={course.id}>
                    {course.difficulty === "Unknown" ? "" : t(course.difficulty) + " · "}
                    {course.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <a
            href={catalogCourseHref(result, "company_skills")}
            rel="noopener noreferrer"
            target="_blank"
          >
            <strong lang="en">{result.title}</strong>
            <ArrowUpRight size={17} aria-hidden="true" />
            <span className="sr-only">{t("Opens in a new tab")}</span>
          </a>
          <div className={styles.relevance} aria-live="polite">
            <small>{t("Required skills in this course")}</small>
            <ul>
              {matches.map((name, i) => (
                <li key={chosen.overlap[i]}>{name}</li>
              ))}
            </ul>
          </div>
          {lesson && (
            <p>
              {t("Lesson · {minutes} min", { minutes: courseLessons[lesson].minutes })} ·{" "}
              <span lang="en">{courseLessons[lesson].title}</span>
            </p>
          )}
          <details key={result.versionId} className={styles.assignment}>
            <summary>{t("What to build after studying")}</summary>
            <p>
              {t("Practice · {minutes} min", { minutes: result.practice.minutes })}
            </p>
            <p lang={text.lang}>{text.practicePrompt}</p>
            <strong>{t("How to check your work")}</strong>
            <p lang={text.lang}>{text.completionCriteria}</p>
          </details>
        </div>
      )}
      <div className={styles.links}>
        <Link
          className="button primary"
          prefetch={false}
          href={
            result ? coursePracticeHref(practice, result, skill, lesson || undefined) : practice
          }
        >
          {t("Practice this requirement")}
        </Link>
        {guideHref && (
          <Link className="text-link" prefetch={false} href={guideHref}>
            {t("Related jobs and portfolio exercise")}
          </Link>
        )}
        <Link className="text-link" prefetch={false} href={skillCoursesHref(skill)}>
          {t("Browse courses for {skill}", { skill: label })}
        </Link>
      </div>
      {guide && guide !== initialSkill && (
        <Link prefetch={false} className="text-link" href={companyGuideHref(guide)}>
          {t("View the {skill} company guide", { skill: label })}
        </Link>
      )}
      <SkillShare skill={skill} origin={origin} />
    </div>
  );
}

export function CompanySkills({
  openings,
  total,
  origin,
  initialSkill,
}: {
  openings: CompanyOpening[];
  total: number;
  origin: string;
  initialSkill?: string;
}) {
  const { t, locale } = useI18n();
  const [skill, setSkill] = useState(initialSkill ?? "");
  const { details, open, setOpen } = useDetailsOpen();
  useEffect(() => {
    if (!initialSkill) return;
    function navigate() {
      if (initialSkill && window.location.hash === "#" + companySkillAnchor) {
        setSkill(initialSkill);
        setOpen(true);
      }
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, [initialSkill, setOpen]);
  const rows = companySkills(openings);
  if (!rows.length) return null;
  const chosen = rows.find((row) => row.skill === skill);
  function label(row: Row) {
    return (locale === "zh-TW" && row.zh) || t(row.en || skillLabel(row.skill));
  }
  return (
    <details
      id={companySkillAnchor}
      ref={details}
      className={styles.skills}
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <ChartColumn size={17} aria-hidden="true" /> {t("Which skills do these companies require?")}
      </summary>
      <div className={styles.body}>
        <div>
          <p>
            {t(
              "Each company counts once per required skill in these results. Choose a skill to see an opening and a DeepLearning.AI course.",
            )}
          </p>
          <div className={styles.chart}>
            {rows.map((row) => (
              <button
                type="button"
                key={row.skill}
                aria-pressed={row === chosen}
                onClick={() => setSkill(row.skill)}
              >
                <strong>{label(row)}</strong>
                <span>
                  {t("Companies · {companies} / Openings · {jobs}", {
                    companies: row.examples.size,
                    jobs: row.count,
                  })}
                </span>
                <span aria-hidden="true" className={styles.track}>
                  <span style={{ width: (row.examples.size / total) * 100 + "%" }} />
                </span>
              </button>
            ))}
          </div>
        </div>
        {open && chosen && (
          <SkillPractice
            initialSkill={initialSkill}
            key={chosen.skill}
            row={chosen}
            label={label(chosen)}
            origin={origin}
          />
        )}
      </div>
    </details>
  );
}
