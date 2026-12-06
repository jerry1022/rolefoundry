"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { courseDiscussionHref } from "@/modules/learning/course-lessons";

export function CourseDiscussionLink({ courseUrl }: { courseUrl: string }) {
  const { t } = useI18n();
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed">();
  const href = courseDiscussionHref(courseUrl);
  if (!href) return null;
  const template = t(
    "What I built and why [one sentence]\nHow I tested it [baseline, input and cases]\nWhat I observed [result and one failure]\nWhat I would like feedback on [one decision or tradeoff]",
  );
  async function copy() {
    try {
      await navigator.clipboard.writeText(template);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }
  return (
    <div>
      <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
        {t("DeepLearning.AI course Q&A")}
        <span className="sr-only"> · {t("Opens in a new tab")}</span>
      </a>
      <details>
        <summary>{t("Prepare a question for the community")}</summary>
        <p>{t("Fill in the template before posting. Use examples you can share publicly.")}</p>
        <textarea
          aria-label={t("Community question template")}
          className="text-input"
          rows={6}
          value={template}
          readOnly
        />
        <button className="button secondary" type="button" onClick={() => void copy()}>
          {t("Copy question template")}
        </button>
        {copyStatus && (
          <p className="muted" role="status">
            {copyStatus === "copied"
              ? t("Copied to clipboard")
              : t("Select and copy the template text manually.")}
          </p>
        )}
      </details>
    </div>
  );
}
