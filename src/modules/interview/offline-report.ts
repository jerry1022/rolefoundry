import { lessonPractice, lessonPracticeCriteria } from "../../lib/course-lesson-practice";
import {
  courseDiscussionHref,
  courseLessons,
  matchingCourseLesson,
} from "../learning/course-lessons";
import type { InterviewSession } from "./model";
import { minimizeText } from "../gateway/prompt";
import { reportStudyForAnswer } from "./next-actions";
import { sessionQuestions } from "./questions";
type Translate = (key: string, vars?: Record<string, string | number>) => string;
/** A deliberately selected saved report. No full transcript, identity or private evidence URLs. */
export function offlineInterviewReport(session: InterviewSession, t: Translate): string | null {
  const report = session.report;
  if (session.state !== "completed" || !report) return null;
  const questions = sessionQuestions(session);
  const prompt = (ref: string) => {
    const question = questions.find((q) => ref === q.id || ref === `${q.id}-followup`);
    return question ? (ref.endsWith("-followup") ? question.followup : question.prompt) : null;
  };
  // Do not attach a quote to an inferred or missing source answer.
  if (
    report.feedback.reviews.some(
      (r) =>
        !prompt(r.answerRef) || !minimizeText(session.answers[r.answerRef] ?? "").includes(r.quote),
    )
  )
    return null;
  const lines = [
    "RoleFoundry",
    t("Your practice report"),
    t(
      "Formative AI feedback, grounded in your submitted answers. Review suggestions critically; no ability score is assigned.",
    ),
    `${report.provider} · ${report.model} · ${report.generatedAt}`,
    "",
  ];
  for (const review of report.feedback.reviews) {
    lines.push(prompt(review.answerRef)!, `“${review.quote}”`);
    if (review.strength) lines.push(t("Observed strength"), review.strength);
    if (review.improvement) lines.push(t("What to strengthen"), review.improvement);
    if (review.practice) lines.push(t("Try this next"), review.practice);
    const study = reportStudyForAnswer(report, review.answerRef);
    if (study) {
      lines.push(
        t("Study recommended for this answer"),
        [
          study.course.title,
          study.lesson?.title,
          t("{minutes} minutes", { minutes: study.minutes }),
        ]
          .filter(Boolean)
          .join(" · "),
      );
    }
    lines.push("");
  }
  lines.push(t("Coverage and limits"));
  for (const question of questions.filter((q) => (session.answers[q.id]?.trim().length ?? 0) < 4))
    lines.push(`${question.prompt} — ${t("Not enough evidence")}`);
  lines.push(
    "",
    t("Your next two weeks"),
    report.plan.some((item) => item.studyMinutes)
      ? t("Study and hands-on practice both count toward your weekly budget.")
      : t(
          "Practice time includes resource exploration, not a promise to complete an entire course.",
        ),
  );
  for (const item of report.plan) {
    lines.push(
      `${t("Week {number}", { number: item.week })} · ${t("{minutes} minutes", { minutes: item.minutes })}`,
    );
    const course = report.courses.find((course) => course.id === item.courseId);
    if (item.studyMinutes && course) {
      lines.push(
        t("Study {study} min · Practice {practice} min", {
          study: item.studyMinutes,
          practice: item.minutes - item.studyMinutes,
        }),
        `${course.title} · ${course.url}`,
      );
      const lesson = item.lesson;
      if (lesson && matchingCourseLesson(course.url, courseLessons[lesson].skill) === lesson)
        lines.push(
          `${t("Recommended lesson")} · ${courseLessons[lesson].title}`,
          t("Practice prompt"),
          t(lessonPractice[lesson]),
          t("Completion criteria"),
          t(lessonPracticeCriteria),
        );
    }
    lines.push(item.practice, "");
  }
  lines.push(t("Resources for your gaps"));
  if (report.courseCoverage === "limited")
    lines.push(t("Only part of the reviewed course catalog was available for this report."));
  if (report.courseCoverage === "unavailable")
    lines.push(
      t("The course catalog could not be checked. Your practice tasks are still available."),
    );

  for (const course of report.courses) {
    lines.push(
      course.title,
      course.url,
      `${course.skill} · ${course.language ?? t("Language unknown")}`,
    );
    const discussion = courseDiscussionHref(course.url);
    if (discussion) lines.push(t("DeepLearning.AI course Q&A"), discussion);
    lines.push("");
  }
  if (
    !report.courses.length &&
    (report.courseCoverage === "complete" || report.courseCoverage === undefined)
  )
    lines.push(
      t(
        "No matching published DeepLearning.AI resource is available yet. Use the original practice tasks above.",
      ),
    );
  lines.push(
    t("Course availability, teaching language and pricing are controlled by the provider."),
  );
  return lines.join("\n") + "\n";
}
