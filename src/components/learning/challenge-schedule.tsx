"use client";

import { useId, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { careerWarmup } from "@/lib/career-warmup";
import { downloadFile } from "@/lib/download-file";
import { reminderCalendar } from "@/modules/applications/calendar";
import { challengeSchedule } from "@/modules/learning/challenge-schedule";
import { courseLessons } from "@/modules/learning/course-lessons";
import {
  challengeCourseHref,
  challengeHref,
  type InterviewChallenge,
} from "@/modules/learning/interview-challenges";
import { prompts } from "./challenge-prompts";
import css from "./challenge-schedule.module.css";

export default function ChallengeSchedule({
  first,
  origin,
}: {
  first: InterviewChallenge;
  origin: string;
}) {
  const { locale, t } = useI18n();
  const [start, setStart] = useState("");
  const [series, setSeries] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const id = useId();
  const sessions = challengeSchedule(first, start, series);
  function save() {
    const now = new Date();
    if (!sessions || Date.parse(sessions[0].dueAt) <= now.getTime()) {
      setInvalid(true);
      return;
    }
    const file = reminderCalendar(
      sessions.map(({ item, dueAt }) => {
        const lesson = courseLessons[item.lesson];
        const exercise = careerWarmup[item.career][item.prompt - 1].exercise;
        const content = prompts[item.slug];
        const course = new URL(challengeCourseHref(item));
        course.searchParams.set("utm_campaign", "study_calendar");
        return {
          uid: `study-${item.slug}-${Date.parse(dueAt)}@rolefoundry`,
          stamp: now.toISOString(),
          dueAt,
          durationMinutes: 25,
          title: "RoleFoundry · " + t(content.title),
          description: [
            t(content.scenario),
            origin + challengeHref(item, locale),
            "",
            "DeepLearning.AI · " + item.course,
            t("Suggested lesson · {n} min", { n: lesson.minutes }) + " · " + lesson.title,
            course.href,
            "",
            t(content.goal),
            ...(exercise ? [origin + exercise] : []),
          ].join("\n"),
        };
      }),
    );
    downloadFile("rolefoundry-study.ics", file, "text/calendar;charset=utf-8");
  }
  return (
    <div className={css.plan}>
      <p>
        {t(
          "Each 25-minute session includes a question, a DeepLearning.AI lesson link and an exercise. Import the file into your calendar to save it.",
        )}
      </p>
      <label>
        {t("Start in your local time")}
        <input
          className="text-input"
          type="datetime-local"
          aria-invalid={invalid}
          aria-describedby={invalid ? id : undefined}
          value={start}
          max="2100-12-31T23:59"
          onChange={(e) => {
            setStart(e.target.value);
            setInvalid(false);
          }}
        />
      </label>
      <label className={css.series}>
        <input
          type="checkbox"
          checked={series}
          onChange={(e) => {
            setSeries(e.target.checked);
            setInvalid(false);
          }}
        />
        {t("All three topics, one per day at the same time")}
      </label>
      {sessions && (
        <ol>
          {sessions.map(({ item, dueAt }) => (
            <li key={item.slug}>
              <time dateTime={dueAt}>
                {new Intl.DateTimeFormat(locale, {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(dueAt))}
              </time>
              {t(prompts[item.slug].title)}
            </li>
          ))}
        </ol>
      )}
      {invalid && (
        <p id={id} role="alert">
          {t("Choose a future time that exists on every selected day, through 2100.")}
        </p>
      )}
      <button type="button" onClick={save}>
        <CalendarPlus aria-hidden="true" size={17} />
        {t("Download study calendar (.ics)")}
      </button>
    </div>
  );
}
