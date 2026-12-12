"use client";
import { ListChecks, CircleCheck } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  mandatoryApplicationMentions,
  type ApplicationTopic,
} from "@/modules/jobs/application-topics";
import { ApplicationMentions, applicationTopicLabels } from "./application-mentions";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  clearReviewedVersions,
  reviewLimit,
  setReviewedVersion,
  useReviewedVersions,
} from "./reviewed-versions";

const topics = Object.keys(applicationTopicLabels) as ApplicationTopic[];

export function useCatalogReview(jobs: PublishedJob[]) {
  const { t, locale } = useI18n();
  const [active, setActive] = useState(false);
  const [hide, setHide] = useState(false);
  const [failed, setFailed] = useState(false);
  const hideControl = useRef<HTMLInputElement>(null);
  const id = useId();
  const topicId = useId();
  const marks = useReviewedVersions();
  const count = jobs.filter((job) => marks.has(job.versionId)).length;
  const [topic, setTopic] = useState<ApplicationTopic | "">("");
  const remaining = active && hide ? jobs.filter((job) => !marks.has(job.versionId)) : jobs;
  const rows = useMemo(() => {
    const matches = new Map<string, ReturnType<typeof mandatoryApplicationMentions>>();
    if (active)
      for (const job of jobs) {
        if (!job.sources.some((source) => !source.isDemo)) continue;
        const entries = mandatoryApplicationMentions(job.requirements);
        if (entries.length) matches.set(job.versionId, entries);
      }
    return matches;
  }, [active, jobs]);
  const hasTopic = (job: PublishedJob, selected: ApplicationTopic) =>
    rows.get(job.versionId)?.some((row) => row.topics.includes(selected));
  const visible = active && topic ? remaining.filter((job) => hasTopic(job, topic)) : remaining;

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
    conditionEmpty: active && !!topic && remaining.length > 0 && !visible.length,
    mentions: (job: PublishedJob) => {
      const all = rows.get(job.versionId);
      if (!all) return null;
      return (
        <ApplicationMentions
          key={topic}
          comparison
          initiallyOpen={!!topic}
          job={job}
          requirements={topic ? all.filter((row) => row.topics.includes(topic)) : all}
        />
      );
    },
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
        {active && (!!rows.size || !!topic) && (
          <>
            <div className="review-condition">
              <label htmlFor={topicId}>{t("Filter by mentions in required qualifications")}</label>
              <select
                id={topicId}
                className="text-input"
                value={topic}
                onChange={(event) =>
                  setTopic(topics.find((item) => item === event.target.value) ?? "")
                }
              >
                <option value="">
                  {t("All topics")} · {remaining.length}
                </option>
                {topics.map((item) => {
                  const total = remaining.filter((job) => hasTopic(job, item)).length;
                  return (
                    <option key={item} value={item} disabled={!total && item !== topic}>
                      {t(applicationTopicLabels[item])} · {total}
                    </option>
                  );
                })}
              </select>
            </div>
            <p className="muted">
              {t(
                "Counts cover the loaded roles after hiding reviewed ones. A missing keyword does not rule out a condition. Check the full posting.",
              )}
            </p>
          </>
        )}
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
