"use client";
import { useWorkspace } from "@/lib/workspace";
import { courseFollowUp } from "@/lib/course-follow-up";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Search, PanelsTopLeft } from "lucide-react";
import styles from "./course-entry.module.css";
import card from "./catalog-course.module.css";
import { courseGuideHref } from "@/modules/learning/course-guide";
import { catalogCourseHref } from "@/modules/learning/course-referral";
import { challenges, challengeHref } from "@/modules/learning/interview-challenges";
import { courseTrailForUrl, courseTrailHref } from "@/modules/learning/course-trails";
import type { CourseClient } from "@/modules/learning/ports";
import type { CoursePage, CourseProgress, CourseQuery } from "@/modules/learning/model";
import type { SkillClient } from "@/modules/skills/ports";
import { useCourseSkillLabels } from "./use-course-skill-labels";
import { skillLabel } from "@/modules/skills/model";
import {
  courseQuerySchema,
  courseTimeOptions,
  localizedCourseText,
} from "@/modules/learning/model";
import { ApplicationError } from "@/modules/platform/errors";
import { msg, useI18n } from "@/lib/i18n";
import {
  courseFilterKeys,
  courseFiltersFromSearch,
  courseJobLocationFromSearch,
  courseJobLocationKey,
  courseWorkSampleHref,
  publicCoursePracticeHref,
  promptBenchmarkHref,
} from "@/modules/learning/course-links";
import {
  courseProjectPickerAnchor,
  courseWorkSample,
  courseWorkSamplePageHref,
} from "@/modules/learning/course-work-samples";
import {
  courseraEnrollmentHref,
  reviewedCourseForTopic,
  isReviewedDeepLearningCourse,
} from "@/modules/learning/role-resources";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import { englishSearchTopic } from "@/modules/skills/search-topics";
import { requiredSkillJobsHref } from "@/modules/jobs/search-link";
import { quickJobLocations } from "../jobs/location-shortcuts";
import { CourseCareerTracks } from "./course-career-tracks";
import {
  courseShortlistLimit,
  toggleShortlistedCourse,
  useCourseShortlist,
} from "@/lib/course-shortlist";
import { CourseShortlist } from "./course-shortlist";
const difficulties = [msg("Beginner"), msg("Intermediate"), msg("Advanced"), msg("Unknown")];
const timeLabels = {
  "practice-30": msg("Practice in 30 minutes"),
  "course-120": msg("Full course in 2 hours"),
  "course-360": msg("Full course in 6 hours"),
};
export function CourseShortcuts() {
  const { t } = useI18n();
  return (
    <nav className={styles.links} aria-label={t("Course page shortcuts")}>
      <a href="#course-search">
        <Search size={17} aria-hidden="true" />
        {t("Course search")}
      </a>
      <a href={`#${courseProjectPickerAnchor}`}>
        <PanelsTopLeft size={17} aria-hidden="true" />
        {t("Interview projects")}
      </a>
    </nav>
  );
}

export function CourseCatalog({
  client,
  skills,
  progress,
  busy,
  onProgress,
  version,
  privateEnabled,
  standalone = false,
}: {
  standalone?: boolean;
  client: CourseClient;
  skills: SkillClient;
  progress: CourseProgress | null;
  busy: boolean;
  onProgress: (id: string, complete: boolean) => void;
  version: number;
  privateEnabled: boolean;
}) {
  const { t, locale } = useI18n();
  const { ready } = useWorkspace();
  const searchInput = useRef<HTMLInputElement>(null);
  const shortlist = useCourseShortlist();
  const locationOptionsId = useId();
  const epoch = useRef(0);
  const firstTitle = useRef<HTMLHeadingElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const [filterReady, setFilterReady] = useState(false),
    [invalidFilter, setInvalidFilter] = useState(false);
  const [search, setSearch] = useState("");
  const [jobLocation, setJobLocation] = useState("");
  const [page, setPage] = useState<CoursePage | null>(null),
    [query, setQuery] = useState<CourseQuery>({}),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [reload, setReload] = useState(0);
  const alternative = englishSearchTopic(query.q);
  // Keep the server order for related results, including pages loaded later.
  const exactTitle = query.q;
  const courses = page?.data;
  const exactIndex = exactTitle
    ? courses?.findIndex(
        ({ title }) =>
          title.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() === exactTitle,
      )
    : undefined;
  const results =
    courses && exactIndex !== undefined && exactIndex > 0
      ? [courses[exactIndex], ...courses.slice(0, exactIndex), ...courses.slice(exactIndex + 1)]
      : courses;
  function showResources() {
    resultsHeading.current?.focus({ preventScroll: true });
    resultsHeading.current?.scrollIntoView({ block: "start" });
  }
  function changeFilters(next: CourseQuery) {
    setQuery(next);
    setInvalidFilter(false);
    const url = new URL(window.location.href);
    for (const key of courseFilterKeys) {
      url.searchParams.delete(key);
      if (next[key]) url.searchParams.set(key, next[key]);
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  function failed(error: unknown) {
    setError(
      error instanceof ApplicationError ? error.message : t("The course catalog is unavailable."),
    );
  }
  // The shortcut works before hydration, while the workspace fieldset is still
  // disabled. Finish that native fragment jump once the input can accept focus.
  useEffect(() => {
    if (!standalone || !ready || window.location.hash !== "#course-search") return;
    const active = document.activeElement;
    if (active === document.body || active?.matches('a[href="#course-search"]'))
      searchInput.current?.focus({ preventScroll: true });
  }, [ready, standalone]);
  useEffect(() => {
    const initial = courseFiltersFromSearch(window.location.search);
    setInvalidFilter(initial === null);
    setQuery(initial ?? {});
    setSearch(initial?.q ?? "");
    setJobLocation(courseJobLocationFromSearch(window.location.search) ?? "");
    setFilterReady(true);
    // Only direct, filtered catalog visits should skip the introductory tracks. Preserve
    // project anchors, browser scroll restoration and any interaction before hydration.
    if (!standalone || !initial || !courseFilterKeys.some((key) => initial[key])) return;
    const frame = window.requestAnimationFrame(() => {
      if (!window.location.hash && window.scrollY === 0 && document.activeElement === document.body)
        showResources();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [standalone]);
  useEffect(() => {
    if (!filterReady) return;
    const current = ++epoch.current;
    let present = true;
    setPage(null);
    setLoading(true);
    setError("");
    void client
      .list(query)
      .then((value) => {
        if (present && epoch.current === current) setPage(value);
      })
      .catch((error) => {
        if (present) failed(error);
      })
      .finally(() => {
        if (present) setLoading(false);
      });
    return () => {
      present = false;
    };
  }, [client, query, reload, version, filterReady]);
  const { labels, retry: retrySkills } = useCourseSkillLabels(
    skills,
    page?.dictionaryVersion,
    locale,
  );
  return (
    <section className="section-block">
      {!standalone && <CourseShortcuts />}
      <CourseShortlist
        courses={shortlist.courses}
        persistent={shortlist.persistent}
        catalog={client}
        location={jobLocation}
      />
      <CourseCareerTracks
        catalog={client}
        ready={filterReady}
        onChoose={(next) => {
          setSearch(next.q ?? "");
          changeFilters(next);
          showResources();
        }}
      />
      <h2 ref={resultsHeading} className={styles.heading} tabIndex={-1}>
        {t("Reviewed course resources")}
      </h2>
      <p className="muted">
        {t(
          "DeepLearning.AI is the initial curated provider. Course summaries, mappings and practice prompts are independent editorial metadata. Access and prices belong to the provider; check the official page.",
        )}
      </p>
      {standalone && exactIndex !== undefined && exactIndex >= 0 && results?.[0] && (
        <button
          className={card.jump}
          type="button"
          onClick={() => {
            firstTitle.current?.focus({ preventScroll: true });
            firstTitle.current?.scrollIntoView({ block: "start" });
          }}
        >
          {t("Jump to the matching course")} · {results[0].title}
        </button>
      )}
      {invalidFilter && (
        <p className="notice" role="status">
          {t("This course filter is invalid. Showing all reviewed resources.")}
        </p>
      )}
      <form
        className="learning-course-search"
        role="search"
        aria-label={t("Course search")}
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = courseQuerySchema.safeParse({ ...query, q: search });
          if (!parsed.success) {
            setError(msg("Check the course search and try again."));
            return;
          }
          setSearch(parsed.data.q ?? "");
          changeFilters(parsed.data);
        }}
      >
        <label htmlFor="course-search">{t("Search course titles, topics and skills")}</label>
        <div className="learning-filter-row">
          <input
            ref={searchInput}
            id="course-search"
            type="search"
            className={`text-input ${styles.search}`}
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="submit" className="button primary" disabled={!filterReady}>
            {t("Search courses")}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={!filterReady}
            onClick={() => {
              setSearch("");
              changeFilters({});
            }}
          >
            {t("Reset course filters")}
          </button>
        </div>
      </form>
      <div className="learning-filter-row">
        <label>
          {t("Skill")}
          <select
            aria-label={t("Course skill filter")}
            className="text-input"
            value={query.skill || ""}
            onChange={(event) =>
              changeFilters({ ...query, skill: event.target.value || undefined })
            }
          >
            <option value="">{t("All skills")}</option>
            {query.skill && !labels[query.skill] && (
              <option value={query.skill}>{query.skill}</option>
            )}
            {Object.entries(labels).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Difficulty")}
          <select
            aria-label={t("Course difficulty filter")}
            className="text-input"
            value={query.difficulty || ""}
            onChange={(event) =>
              changeFilters({
                ...query,
                difficulty: (event.target.value as CourseQuery["difficulty"]) || undefined,
              })
            }
          >
            <option value="">{t("All levels")}</option>
            {difficulties.map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Time available")}
          <select
            aria-label={t("Time available")}
            className="text-input"
            value={query.time || ""}
            onChange={(event) =>
              changeFilters({
                ...query,
                time: (event.target.value as CourseQuery["time"]) || undefined,
              })
            }
          >
            <option value="">{t("Any duration")}</option>
            {courseTimeOptions.map((value) => (
              <option key={value} value={value}>
                {t(timeLabels[value])}
              </option>
            ))}
          </select>
        </label>
      </div>
      {retrySkills && (
        <div role="status">
          <p>{t("Skill names are unavailable. You can still search courses.")}</p>
          <button type="button" className="button secondary" onClick={retrySkills}>
            {t("Retry loading skill names")}
          </button>
        </div>
      )}
      {error && (
        <div className="notice" role="alert">
          <p>{t(error)}</p>
          <button className="button secondary" onClick={() => setReload((value) => value + 1)}>
            {t("Reload course catalog")}
          </button>
        </div>
      )}
      {loading && <p role="status">{t("Loading course resources…")}</p>}
      {(query.skill ||
        page?.data.some(
          (course) =>
            !course.source.isDemo &&
            course.availability === "available" &&
            course.skills.length > 0,
        )) && (
        <div className="learning-filter-row learning-actions course-job-search">
          <label>
            {t("Location for job links")}
            <input
              type="text"
              className="text-input"
              list={locationOptionsId}
              maxLength={200}
              value={jobLocation}
              onChange={(event) => {
                setJobLocation(event.target.value);
                const url = new URL(window.location.href);
                if (url.searchParams.has(courseJobLocationKey)) {
                  url.searchParams.delete(courseJobLocationKey);
                  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
                }
              }}
              placeholder={t("City or region")}
            />
          </label>
          <datalist id={locationOptionsId}>
            {quickJobLocations.map((location) => (
              <option key={location} value={location} label={t(location)} />
            ))}
          </datalist>
          {query.skill && (
            <Link
              className="button secondary"
              href={requiredSkillJobsHref(query.skill, jobLocation)}
              prefetch={false}
            >
              {t("Find roles requiring {skill}", { skill: skillLabel(query.skill, labels) })}
            </Link>
          )}
        </div>
      )}
      {!loading && page && !page.data.length && (
        <div className="panel">
          <p role="status">
            {t(
              "No reviewed resources match these filters. This provider may not cover the topic; no course is invented to fill the list.",
            )}
          </p>
          {alternative && alternative === englishSearchTopic(search) && (
            <div className="learning-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  setSearch(alternative);
                  changeFilters(courseQuerySchema.parse({ ...query, q: alternative }));
                  showResources();
                }}
              >
                {t("Try “{topic}” in English", { topic: alternative })}
              </button>
            </div>
          )}
          {query.time && (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                changeFilters({ ...query, time: undefined });
                resultsHeading.current?.focus();
              }}
            >
              {t("Show courses of any duration")}
            </button>
          )}
        </div>
      )}
      <div
        className={`learning-course-grid ${standalone && !page && !error ? card.pending : ""}`}
        aria-busy={loading}
      >
        {results?.map((course, index) => {
          const completed =
            progress?.data.some((item) => item.courseId === course.id && item.completed) || false;
          const text = localizedCourseText(course, locale);
          const reviewed = isReviewedDeepLearningCourse(course);
          const guide = standalone && courseGuideHref(course, locale);
          const followUp = courseFollowUp(course);
          const courseraHref = courseraEnrollmentHref(course);
          const shortlisted = shortlist.courses.some(({ id }) => id === course.id);
          const shortCourse = course.format.trim().toLowerCase() === "short course";
          const workSample = courseWorkSample(course);
          const practiceHref = publicCoursePracticeHref(course, jobLocation);
          const lessonId = reviewed
            ? course.skills
                .map((skill) => matchingCourseLesson(course.url, skill))
                .find((lesson) => lesson !== undefined)
            : undefined;
          const lesson = lessonId ? courseLessons[lessonId] : undefined;
          const challenge = lessonId && challenges.find((item) => item.lesson === lessonId);
          const trail = reviewed ? courseTrailForUrl(course.url) : undefined;
          return (
            <article className={`panel learning-card ${card.course}`} key={course.id}>
              <p className="mini-label">
                {course.providerName} · {course.format}
              </p>
              <h3 ref={index === 0 ? firstTitle : undefined} tabIndex={-1}>
                {course.title}
              </h3>
              {trail && <p>{t(trail.hook)}</p>}
              {course.source.isDemo && (
                <p className="pill">{t("Demonstration metadata · fictional offering")}</p>
              )}
              <p lang={text.lang}>{text.summary}</p>
              <p className="muted">
                {t(course.difficulty)} · {course.language || t("Language not supplied")} ·{" "}
                {course.officialMinutes !== null
                  ? t("{n} official minutes", { n: course.officialMinutes })
                  : course.editorialMinutes !== null
                    ? t("{n} editorial estimated minutes", { n: course.editorialMinutes })
                    : t("Duration unknown; an estimate is needed for planning")}
              </p>
              {reviewed ? (
                <div className={card.path}>
                  {lesson && (
                    <div className={card.lesson}>
                      <BookOpen size={18} aria-hidden="true" />
                      <div>
                        <strong>{t("Recommended lesson")}</strong>
                        <p>
                          <span lang="en">{lesson.title}</span> ·{" "}
                          {t("{minutes} minutes", { minutes: lesson.minutes })}
                        </p>
                      </div>
                    </div>
                  )}
                  <a
                    className={card.open}
                    href={catalogCourseHref(course)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Explore on DeepLearning.AI")}
                    <ArrowUpRight size={17} aria-hidden="true" />
                    <span className="sr-only">
                      {" "}
                      · {course.title} · {t("Opens in a new tab")}
                    </span>
                  </a>
                  {guide && (
                    <Link prefetch={false} className="text-link" href={guide}>
                      {t("Related jobs and portfolio exercise")}
                      <span className="sr-only"> · {course.title}</span>
                    </Link>
                  )}
                  {lesson && (
                    <div className={card.actions}>
                      <Link
                        prefetch={false}
                        className="text-link"
                        href={publicCoursePracticeHref(course, jobLocation, lessonId)}
                      >
                        {t("Practice this lesson")}
                        <span className="sr-only"> · {lesson.title}</span>
                      </Link>
                      {challenge && (
                        <Link
                          className="text-link"
                          href={challengeHref(challenge, locale)}
                          prefetch={false}
                        >
                          {t("One-minute interview challenge")}
                          <span className="sr-only"> · {course.title}</span>
                        </Link>
                      )}
                    </div>
                  )}
                  {trail && (
                    <Link
                      className="text-link"
                      href={courseTrailHref(trail, locale)}
                      prefetch={false}
                    >
                      {t("Open the study trail")}
                      <span className="sr-only"> · {course.title}</span>
                    </Link>
                  )}
                </div>
              ) : (
                <p className="pill">
                  {course.availability === "available"
                    ? t("Reviewed resource")
                    : course.availability === "uncertain"
                      ? t("Availability or metadata needs confirmation")
                      : t("Retired resource")}
                </p>
              )}
              <details className={card.review}>
                <summary>
                  {t("Last reviewed: {date}.", {
                    date: course.lastReviewedAt?.slice(0, 10) || t("Not supplied"),
                  })}
                </summary>
                <p className="muted">{course.durationNote}</p>
              </details>
              {reviewed && (
                <details>
                  <summary>{t("Video, lab and credential access")}</summary>
                  <ul>
                    <li>
                      {t("Watch available course videos with a free DeepLearning.AI account.")}
                    </li>
                    <li>{t("Hosted labs and graded assignments require Pro where offered.")}</li>
                    <li>
                      {t(
                        shortCourse
                          ? msg("Short courses offer a Pro Accomplishment after completion.")
                          : msg("Certificates require Pro and completion where offered."),
                      )}
                    </li>
                  </ul>
                  <p className="muted">
                    {t(
                      "Check the official course page for its current terms. Partner platforms may differ.",
                    )}
                  </p>
                  <div className="button-row">
                    <a
                      className="text-link"
                      href="https://info.deeplearning.ai/knowledge-base/types-of-memberships"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("DeepLearning.AI membership details")}
                      <span className="sr-only"> · {t("Opens in a new tab")}</span>
                    </a>
                    {courseraHref && (
                      <a
                        className="text-link"
                        href={courseraHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("View enrollment on Coursera")}
                        <span className="sr-only"> · {t("Opens in a new tab")}</span>
                      </a>
                    )}
                  </div>
                </details>
              )}
              <div className="tags">
                {course.skills.map((skill) => {
                  const label = skillLabel(skill, labels);
                  return !course.source.isDemo && course.availability === "available" ? (
                    <Link
                      className="skill-tag text-link"
                      key={skill}
                      href={requiredSkillJobsHref(skill, jobLocation)}
                      aria-label={t("Find roles requiring {skill}", { skill: label })}
                      prefetch={false}
                    >
                      {label}
                    </Link>
                  ) : (
                    <span className="skill-tag" key={skill}>
                      {label}
                    </span>
                  );
                })}
              </div>
              <p>
                {t("Prerequisite skills: {skills}. Required foundation resources: {count}.", {
                  skills:
                    course.prerequisiteSkills
                      .map((skill) => skillLabel(skill, labels))
                      .join(", ") || t("None listed"),
                  count: course.prerequisiteCourseIds.length,
                })}
              </p>
              <details>
                <summary>{t("Practice outcome")}</summary>
                <p lang={text.lang}>{text.practicePrompt}</p>
                <p lang={text.lang}>{text.completionCriteria}</p>
                {followUp && (
                  <p>
                    <strong>{t("RoleFoundry interview follow-up")}</strong> {t(followUp)}
                  </p>
                )}
                {workSample && (
                  <Link
                    className="text-link"
                    href={courseWorkSamplePageHref(workSample)}
                    prefetch={false}
                  >
                    {t("Preview the interview project")}
                  </Link>
                )}
                {text.reviewedAt && (
                  <p className="muted">
                    {t("Reviewed translation of RoleFoundry's editorial notes.")}
                  </p>
                )}
              </details>
              <div className="learning-actions">
                {reviewed && (
                  <Link className="button primary" href={practiceHref} prefetch={false}>
                    {t("Practice with this course")}
                    <span className="sr-only"> · {course.title}</span>
                  </Link>
                )}
                {reviewedCourseForTopic(course, "prompt-benchmark") && (
                  <Link className="button secondary" href={promptBenchmarkHref} prefetch={false}>
                    {t("Compare three prompts on ten tickets")}
                  </Link>
                )}
                {workSample && (
                  <Link
                    className="button secondary"
                    href={courseWorkSampleHref(practiceHref)}
                    prefetch={false}
                  >
                    {t("Build an interview work sample")}
                    <span className="sr-only"> · {course.title}</span>
                  </Link>
                )}
                {reviewed && (
                  <button
                    type="button"
                    className="button secondary"
                    aria-label={t("Shortlist {course}", { course: course.title })}
                    aria-pressed={shortlisted}
                    disabled={!shortlisted && shortlist.courses.length >= courseShortlistLimit}
                    onClick={() => toggleShortlistedCourse(course)}
                  >
                    {shortlisted ? t("Shortlisted in this browser") : t("Shortlist course")}
                  </button>
                )}
                {!reviewed && (
                  <a
                    className="button secondary"
                    href={course.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Open official resource ↗")}
                  </a>
                )}
                {progress ? (
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() => onProgress(course.id, !completed)}
                  >
                    {completed ? t("Reported complete · undo") : t("Report entire course complete")}
                  </button>
                ) : privateEnabled ? (
                  <Link className="text-link" href="/account/">
                    {t("Sign in to save private progress")}
                  </Link>
                ) : (
                  <span className="muted">{t("Private progress is not enabled here.")}</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {page?.nextCursor && (
        <button
          className="button secondary"
          disabled={loading}
          onClick={() => {
            const current = epoch.current;
            setLoading(true);
            void client
              .list({ ...query, cursor: page.nextCursor! })
              .then((next) => {
                if (epoch.current === current)
                  setPage({ ...next, data: [...page.data, ...next.data] });
              })
              .catch((error) => {
                if (epoch.current === current) failed(error);
              })
              .finally(() => {
                if (epoch.current === current) setLoading(false);
              });
          }}
        >
          {t("Load more course resources")}
        </button>
      )}
    </section>
  );
}
