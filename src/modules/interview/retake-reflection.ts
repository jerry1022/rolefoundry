import { minimizeText } from "../gateway/prompt";
import type { InterviewSession } from "./model";
import { sessionQuestions } from "./questions";

export function sameQuestionReflections(previous: InterviewSession, current: InterviewSession) {
  if (
    previous.state !== "completed" ||
    current.state !== "completed" ||
    current.retake_mode !== "same" ||
    current.retake_of !== previous.id ||
    !previous.report ||
    !current.report ||
    previous.locale !== current.locale ||
    previous.level !== current.level
  )
    return [];

  const previousQuestions = new Map(
    sessionQuestions(previous).map((question) => [question.id, question]),
  );
  const before = new Map(
    previous.report.feedback.reviews.map((review) => [review.answerRef, review]),
  );
  const after = new Map(
    current.report.feedback.reviews.map((review) => [review.answerRef, review]),
  );
  const plan = previous.report.plan;
  const pairs = sessionQuestions(current).flatMap((question) => {
    const earlier = previousQuestions.get(question.id);
    const firstLessonForQuestion = plan.findIndex(
      (task) => task.lesson && task.answerRef.replace(/-followup$/, "") === question.id,
    );
    return (
      [
        [question.id, question.prompt, earlier?.prompt],
        [`${question.id}-followup`, question.followup, earlier?.followup],
      ] as const
    ).flatMap(([ref, prompt, original]) => {
      if (!prompt || prompt !== original) return [];
      const first = before.get(ref);
      const second = after.get(ref);
      const firstAnswer = previous.answers[ref];
      const secondAnswer = current.answers[ref];
      if (
        !first ||
        !second ||
        !firstAnswer ||
        !secondAnswer ||
        !minimizeText(firstAnswer).includes(first.quote) ||
        !minimizeText(secondAnswer).includes(second.quote)
      )
        return [];
      const exactLesson = plan.findIndex((task) => task.lesson && task.answerRef === ref);
      const lessonIndex = exactLesson >= 0 ? exactLesson : firstLessonForQuestion;
      const lesson = plan[lessonIndex]?.lesson;
      return [
        {
          ref,
          prompt,
          skill: question.skill,
          first,
          second,
          firstAnswer,
          secondAnswer,
          lesson,
          lessonIndex,
        },
      ];
    });
  });
  return pairs.sort((a, b) => Number(Boolean(b.lesson)) - Number(Boolean(a.lesson)));
}
