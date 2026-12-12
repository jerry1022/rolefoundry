import { reminderCalendar } from "../applications/calendar";
import { deadlineInstant } from "../applications/deadline";
import { localDateInput } from "../applications/record-state";
import { courseLessons } from "../learning/course-lessons";
import type { InterviewReport } from "./model";
import { practiceLessonId } from "./next-actions";

export type PracticeChoice = { selected: boolean; local: string };
type Task = InterviewReport["plan"][number];

// Distribute each week's tasks over seven local dates, starting tomorrow.
// Do date arithmetic on calendar days so a clock change keeps the same wall time.
export function suggestedPracticeTimes(plan: Task[], now: Date): PracticeChoice[] {
  const today = localDateInput(now.toISOString()).slice(0, 10);
  return plan.map(({ week }, index) => {
    const count = plan.filter((item) => item.week === week).length;
    const position = plan.slice(0, index).filter((item) => item.week === week).length;
    const offset = 1 + 7 * (week - 1) + Math.floor((position * 7) / count);
    const day = new Date(today + "T00:00Z");
    day.setUTCDate(day.getUTCDate() + offset);
    return { selected: true, local: day.toISOString().slice(0, 10) + "T19:00" };
  });
}

export function calendarLesson(report: InterviewReport, task: Task) {
  const course = report.courses.find((entry) => entry.id === task.courseId);
  const id = practiceLessonId(task, course);
  if (!id) return;
  // The saved URL may include private or tracking parameters. Rebuild from reviewed metadata.
  const lesson = courseLessons[id];
  return { title: lesson.title, url: "https://www.deeplearning.ai" + lesson.path };
}

type Slot = {
  number: number;
  start: string;
  minutes: number;
  lesson?: ReturnType<typeof calendarLesson>;
};
type Preview =
  { issue: "empty" | "invalid" | "overlap"; index?: number } | { issue: null; slots: Slot[] };

export function previewPracticeCalendar(
  report: InterviewReport,
  choices: PracticeChoice[],
  includeLessons: boolean,
  now: Date,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): Preview {
  if (choices.length !== report.plan.length) return { issue: "invalid" };
  const slots: Slot[] = [];
  for (const [index, task] of report.plan.entries()) {
    const choice = choices[index];
    if (!choice?.selected) continue;
    const start = deadlineInstant(choice.local, timeZone);
    if (
      !start ||
      Date.parse(start) <= now.getTime() ||
      !Number.isSafeInteger(task.minutes) ||
      task.minutes < 1 ||
      task.minutes > 600
    )
      return { issue: "invalid", index };
    slots.push({
      number: index + 1,
      start,
      minutes: task.minutes,
      lesson: includeLessons ? calendarLesson(report, task) : undefined,
    });
  }
  if (!slots.length) return { issue: "empty" };
  slots.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  for (let i = 1; i < slots.length; i++) {
    const previous = slots[i - 1];
    if (Date.parse(slots[i].start) < Date.parse(previous.start) + previous.minutes * 60_000)
      return { issue: "overlap", index: slots[i].number - 1 };
  }
  return { issue: null, slots };
}

export function practiceCalendarFile(
  slots: Slot[],
  now: Date,
  label: (number: number) => { title: string; description: string },
) {
  return reminderCalendar(
    slots.map(({ number, start, minutes, lesson }) => {
      const { title, description } = label(number);
      return {
        uid: crypto.randomUUID() + "@rolefoundry",
        title,
        description: [description, ...(lesson ? [lesson.title, lesson.url] : [])].join("\n"),
        stamp: now.toISOString(),
        dueAt: start,
        durationMinutes: minutes,
      };
    }),
  );
}
