"use client";

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { requirementPracticeHref } from "@/modules/jobs/requirement-focus";
import {
  checklistAnchor,
  practiceIndices,
  saveBrowserChecklist,
  useBrowserRoles,
} from "./browser-roles";
import styles from "./practice-checklist.module.css";

type Reference = { id: string; versionId: string; index: number };

function ChecklistLink({ id }: { id: string }) {
  const { t } = useI18n();
  return (
    <Link
      className="text-link"
      href={"/roles/" + id + "/#" + checklistAnchor}
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t("Resume checklist")}
      <span className="sr-only"> · {t("Opens in a new tab")}</span>
    </Link>
  );
}

export function ProjectChecklistLink({ id, versionId, index }: Reference) {
  const row = useBrowserRoles().find((role) => role.id === id && role.versionId === versionId);
  const choice = row?.checklist?.[index];
  return choice === "practice" || choice === "example" ? <ChecklistLink id={id} /> : null;
}

// The warm-up passes only readiness and the active public requirement. Drafts,
// recordings, self-review and tracked applications never enter the browser list.
export function PracticeChecklist({
  job,
  index,
  ready,
}: {
  job: PublishedJob;
  index: number;
  ready: boolean;
}) {
  const { t, locale } = useI18n();
  const [failed, setFailed] = useState(false);
  const row = useBrowserRoles().find(
    (role) => role.id === job.id && role.versionId === job.versionId,
  );
  const choices = row?.checklist;
  const choice = choices?.[index];
  if (
    !row ||
    !choices ||
    choices.length !== job.requirements.length ||
    (choice !== "practice" && choice !== "example") ||
    !job.sources.length ||
    job.sources.some((s) => s.isDemo)
  )
    return null;
  const practice = choice === "practice";
  const remaining = practiceIndices(job, choices);
  const next = remaining.find((i) => i !== index);
  const title = localizedJobText(job, locale);
  return (
    <section className={styles.checklist} aria-label={t("Preparation checklist")}>
      <h3>{t("Preparation checklist")}</h3>
      <p>
        <span lang={title.lang}>{title.title}</span> · {job.company}
      </p>
      <blockquote lang="en">{job.requirements[index].text}</blockquote>
      <p aria-live="polite">
        <strong>{practice ? t("I need practice") : t("I have an example")}</strong>
        {" · "}
        {t("Still to practice: {count}", { count: remaining.length })}
      </p>
      <p className="muted">
        {t(
          "Anyone using this browser can see the updated choice. Your answer and self-review stay on this page.",
        )}
      </p>
      {practice && (
        <p>
          {ready
            ? t(
                "Check that this example fits the requirement. Identify any simulated results as practice.",
              )
            : t("Describe what you did and the outcome before marking this example ready.")}
        </p>
      )}
      <div className={styles.actions}>
        <button
          className="button secondary"
          type="button"
          disabled={practice && !ready}
          onClick={() => {
            const updated = [...choices];
            updated[index] = practice ? "example" : "practice";
            setFailed(!saveBrowserChecklist(job, row, updated));
          }}
        >
          {practice ? t("Mark this requirement as having an example") : t("Move back to practice")}
        </button>
        <ChecklistLink id={job.id} />
      </div>
      {failed && (
        <p role="alert">
          {t("Could not update the saved choice. Reopen the checklist or check browser storage.")}
        </p>
      )}
      {!practice && next !== undefined && (
        <div className={styles.next}>
          <strong>{t("Next requirement to practice")}</strong>
          <p lang="en">{job.requirements[next].text}</p>
          <Link
            className="text-link"
            href={requirementPracticeHref(job, next)}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Practice this requirement")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </div>
      )}
    </section>
  );
}
