"use client";
import { useI18n } from "@/lib/i18n";
import { courseDiscussionHref } from "@/modules/learning/course-lessons";

export function CourseDiscussionLink({ courseUrl }: { courseUrl: string }) {
  const { t } = useI18n();
  const href = courseDiscussionHref(courseUrl);
  if (!href) return null;
  return (
    <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
      {t("DeepLearning.AI course Q&A")}
      <span className="sr-only"> · {t("Opens in a new tab")}</span>
    </a>
  );
}
