"use client";
import { ListChecks, CircleCheck } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  clearReviewedVersions,
  reviewLimit,
  setReviewedVersion,
  useReviewedVersions,
} from "./reviewed-versions";

export function useCatalogReview(jobs: PublishedJob[]) {
  const { t, locale } = useI18n();
  const [active, setActive] = useState(false);
  const [hide, setHide] = useState(false);
  const [failed, setFailed] = useState(false);
  const hideControl = useRef<HTMLInputElement>(null);
  const id = useId();
  const marks = useReviewedVersions();
  const count = jobs.filter((job) => marks.has(job.versionId)).length;
  const visible = active && hide ? jobs.filter((job) => !marks.has(job.versionId)) : jobs;

  function mark(job: PublishedJob, index: number, button: HTMLButtonElement) {
    const reviewed = !marks.has(job.versionId);
    const saved = setReviewedVersion(job.versionId, reviewed);
    setFailed(!saved);
    if (!saved || !hide || !reviewed) return;
    // Keep keyboard navigation in the list when the current card disappears.
    const buttons = button
      .closest(".catalog-results")
      ?.querySelectorAll<HTMLButtonElement>(".catalog-mark");
    const next = buttons?.[index + 1] ?? buttons?.[index - 1];
    requestAnimationFrame(() => {
      if (next?.isConnected) next.focus();
      else hideControl.current?.focus();
    });
  }

  return {
    visible,
    toggle: (
      <button
        type="button"
        aria-expanded={active}
        aria-controls={id}
        onClick={() => setActive(!active)}
      >
        <ListChecks size={16} aria-hidden="true" />
        {t("Review mode")}
        {!!count && <span> · {count}</span>}
      </button>
    ),
    options: (
      <div id={id} className="catalog-review" hidden={!active}>
        <div>
          <strong role="status">
            {t("{count} of {total} loaded roles reviewed", { count, total: jobs.length })}
          </strong>
          <label>
            <input
              ref={hideControl}
              type="checkbox"
              checked={hide}
              onChange={(event) => setHide(event.target.checked)}
            />
            {t("Hide reviewed roles")}
          </label>
          <button
            type="button"
            disabled={!marks.size}
            onClick={() => {
              if (
                window.confirm(
                  t(
                    "Clear all review marks in this browser? Saved roles and comparisons will stay.",
                  ),
                )
              )
                setFailed(!clearReviewedVersions());
            }}
          >
            {t("Clear all marks")}
          </button>
        </div>
        <p className="muted">
          {t(
            "This browser remembers your last {limit} marks. Updated roles appear again. Only the list below is filtered.",
            { limit: reviewLimit },
          )}
        </p>
        {failed && <p role="alert">{t("This browser could not update your review marks.")}</p>}
      </div>
    ),
    action: (job: PublishedJob, index: number) =>
      active ? (
        <button
          type="button"
          className="catalog-mark"
          aria-pressed={marks.has(job.versionId)}
          onClick={(event) => mark(job, index, event.currentTarget)}
        >
          <CircleCheck size={16} aria-hidden="true" />
          {t("Reviewed")}
          <span className="sr-only"> · {localizedJobText(job, locale).title}</span>
        </button>
      ) : null,
  };
}
