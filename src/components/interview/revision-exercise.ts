import { translate } from "@/lib/i18n";
import { lessonPractice } from "@/lib/course-lesson-practice";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import {
  courseLessons,
  matchingCourseLesson,
  type CourseLessonId,
} from "@/modules/learning/course-lessons";
import {
  courseWorkSample,
  courseWorkSamples,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import { localizedCourseText, type LearningCourse } from "@/modules/learning/model";
import { isReviewedDeepLearningCourse } from "@/modules/learning/role-resources";
import type { PortableWarmup } from "@/modules/outcomes/portable-warmup";

export type RevisionExercise = {
  course: LearningCourse;
  lesson?: CourseLessonId;
  workSample?: CourseWorkSample;
};

export function exerciseDraftKey({ course, lesson, workSample }: RevisionExercise) {
  const key = `${course.id}:${course.versionId}`;
  if (workSample) return `work-sample:${key}:standalone:`;
  return lesson ? `lesson:${key}:${lesson}` : `course:${key}`;
}

export function matchesExercise(
  draft: PortableWarmup,
  { course, lesson, workSample }: RevisionExercise,
) {
  if (
    draft.version !== 2 ||
    draft.role !== null ||
    course.title !== draft.course.title ||
    !isReviewedDeepLearningCourse(course)
  )
    return false;
  const unit = workSample ? courseWorkSamples[workSample].lesson : lesson;
  if ((unit ? courseLessons[unit].title : undefined) !== draft.course.lesson) return false;
  const question = workSample
    ? translate(draft.locale, workSampleCopy[workSample].question)
    : lesson
      ? translate(draft.locale, lessonPractice[lesson])
      : localizedCourseText(course, draft.locale).practicePrompt;
  return draft.question === question;
}

function exercises(course: LearningCourse) {
  const list: RevisionExercise[] = [{ course }];
  const sample = courseWorkSample(course);
  if (sample) list.push({ course, workSample: sample });
  for (const lesson of new Set(
    course.skills.map((skill) => matchingCourseLesson(course.url, skill)),
  )) {
    if (lesson) list.push({ course, lesson });
  }
  return list;
}

// The legacy JSON has no course ID. Never send a title or other file content
// as a search term. Require a single match in a complete, consistent catalog.
export async function findRevisionExercise(
  draft: PortableWarmup,
  signal: AbortSignal,
  client = createCourseClient(),
) {
  if (draft.version !== 2 || draft.role !== null) return null;
  const matches: RevisionExercise[] = [];
  let cursor: string | undefined, revision: number | undefined, dictionary: number | undefined;
  for (let i = 0; i < 10; i++) {
    const page = await client.list(cursor ? { cursor } : {}, signal);
    revision ??= page.revision;
    dictionary ??= page.dictionaryVersion;
    if (page.revision !== revision || page.dictionaryVersion !== dictionary)
      throw new Error("Catalog changed");
    for (const course of page.data) {
      if (course.title === draft.course.title)
        matches.push(...exercises(course).filter((item) => matchesExercise(draft, item)));
    }
    if (!page.nextCursor) return matches.length === 1 ? matches[0] : null;
    cursor = page.nextCursor;
  }
  throw new Error("Incomplete catalog");
}
