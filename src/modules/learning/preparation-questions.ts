import type { Locale } from "../../lib/i18n";
import { courseLessons } from "./course-lessons";
import { pythonChallenge, challengeHref } from "./interview-challenges";
import {
  descriptionOrder,
  descriptionScenarios,
  type DescriptionLine,
} from "./practice-requirements";
import { pythonMention } from "./related-challenge";
import { rolePracticeHref } from "./role-practice";
import { scenarioCourses } from "./scenario-course";

export function preparationQuestions(requirements: readonly DescriptionLine[], locale: Locale) {
  const order = descriptionOrder(requirements);
  const scenarios = descriptionScenarios(requirements).map(({ item, ...match }) => ({
    ...match,
    href: rolePracticeHref(locale, item),
    course: scenarioCourses[item.id],
  }));
  const python = requirements
    .flatMap(({ text }, index) => {
      const match = pythonMention.exec(text);
      return match ? [{ index, start: match.index, term: match[0] }] : [];
    })
    .sort(order)[0];
  if (!python) return scenarios;
  return [
    ...scenarios,
    {
      ...python,
      topic: pythonChallenge.slug,
      href: challengeHref(pythonChallenge, locale),
      course: { title: pythonChallenge.course, path: courseLessons[pythonChallenge.lesson].path },
    },
  ].sort(order);
}
