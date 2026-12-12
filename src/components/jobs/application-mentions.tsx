"use client";
import { useDetailsOpen } from "./use-details-open";
import { lazy, Suspense, useMemo, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  applicationContext,
  applicationDescriptionLines,
  applicationTopics,
  type ApplicationTopic,
} from "@/modules/jobs/application-topics";
import {
  publicRoleRequirementHref,
  publishedRequirementAnchor,
} from "@/modules/jobs/requirement-focus";
import "./application-mentions.css";

const DeadlineCalendar = lazy(() => import("./deadline-calendar"));

export const applicationTopicLabels: Record<ApplicationTopic, string> = {
  deadlines: msg("Application deadlines"),
  studies: msg("Enrollment and graduation"),
  permit: msg("Work permits and relocation"),
  schedule: msg("Attendance, hours and travel"),
  languages: msg("Language skills"),
  cap: msg("Experience limits"),
};

type Source =
  | {
      job: { id: string; versionId: string; company: string };
      requirements: { text: string; index: number }[];
      comparison?: boolean;
      initiallyOpen?: boolean;
    }
  | {
      description: string;
      busy: boolean;
      locate: (start: number, end: number) => void;
    };

export function ApplicationMentions(source: Source) {
  const description = "description" in source ? source.description : null;
  const requirements = "requirements" in source ? source.requirements : null;
  const comparison = "comparison" in source && source.comparison;
  const [deadline, setDeadline] = useState<number | null>(null);
  const [limit, setLimit] = useState(8);

  const { t } = useI18n();
  const { details, open, setOpen } = useDetailsOpen(
    "initiallyOpen" in source && source.initiallyOpen,
  );
  const [filter, setFilter] = useState<ApplicationTopic | null>(null);
  const matches = useMemo(
    () =>
      requirements
        ? requirements
            .map(({ text, index }) => ({ text, index, topics: applicationTopics(text) }))
            .filter(({ topics }) => topics.length)
        : applicationDescriptionLines(description ?? ""),
    [requirements, description],
  );
  if (!matches.length) return null;
  const topics = (Object.keys(applicationTopicLabels) as ApplicationTopic[]).filter((topic) =>
    matches.some((row) => row.topics.includes(topic)),
  );
  const visible = matches.filter((row) => !filter || row.topics.includes(filter));
  const heading = t("Check before applying · {count}", { count: matches.length });
  return (
    <details
      ref={details}
      className="application-mentions"
      open={"initiallyOpen" in source ? open : undefined}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {heading}
        {!open && <span>{topics.map((x) => t(applicationTopicLabels[x])).join(" · ")}</span>}
      </summary>
      {open && (
        <>
          <p className="muted">
            {description !== null
              ? t(
                  "Keywords in the full description may flag dates or conditions, even outside the preview. Check the original wording before applying.",
                )
              : t(
                  "These excerpts match keywords in the mandatory requirements. Read the full posting to check which rules and dates apply to you.",
                )}
          </p>
          {topics.length > 1 && (
            <div
              className="application-topic-options"
              role="group"
              aria-label={t("Filter by topic")}
            >
              <button
                type="button"
                aria-pressed={!filter}
                onClick={() => {
                  setFilter(null);
                  setLimit(8);
                }}
              >
                {t("All topics")}
              </button>
              {topics.map((topic) => (
                <button
                  type="button"
                  key={topic}
                  aria-pressed={filter === topic}
                  onClick={() => {
                    setFilter(topic);
                    setLimit(8);
                  }}
                >
                  {t(applicationTopicLabels[topic])}
                </button>
              ))}
            </div>
          )}
          <ul>
            {visible.slice(0, description === null ? visible.length : limit).map((row) => {
              const { index, topics } = row;
              const context =
                description === null
                  ? { text: row.text, start: 0, end: 0 }
                  : applicationContext(row, filter);
              return (
                <li key={index}>
                  <strong>
                    {topics.map((topic) => t(applicationTopicLabels[topic])).join(" · ")}
                  </strong>
                  <p lang={description === null ? "en" : undefined}>
                    {context.text !== row.text && context.start > index && "…"}
                    {context.text}
                    {context.text !== row.text && context.end < index + row.text.length && "…"}
                  </p>
                  {"locate" in source ? (
                    <button
                      type="button"
                      className="text-link"
                      disabled={source.busy}
                      onClick={() => source.locate(context.start, context.end)}
                    >
                      {t("Locate in job description")}
                    </button>
                  ) : (
                    <a
                      className="text-link"
                      href={
                        comparison
                          ? (process.env.NEXT_PUBLIC_BASE_PATH || "") +
                            publicRoleRequirementHref(source.job, index)
                          : "#" + publishedRequirementAnchor(source.job, index)
                      }
                      target={comparison ? "_blank" : undefined}
                      rel={comparison ? "noopener noreferrer" : undefined}
                    >
                      {t("View this requirement in the posting")}
                      {comparison && <span className="sr-only"> · {t("Opens in a new tab")}</span>}
                    </a>
                  )}
                  {topics.includes("deadlines") && (
                    <div>
                      <button
                        type="button"
                        className="text-link"
                        aria-expanded={deadline === index}
                        onClick={() => setDeadline(deadline === index ? null : index)}
                      >
                        {t("Add a deadline to my calendar")}
                      </button>
                      {deadline === index && (
                        <Suspense fallback={<p role="status">{t("Loading…")}</p>}>
                          <DeadlineCalendar
                            posting={
                              "job" in source
                                ? {
                                    company: source.job.company,
                                    href: publicRoleRequirementHref(source.job, index),
                                  }
                                : undefined
                            }
                          />
                        </Suspense>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {description !== null && visible.length > limit && (
            <button
              className="button secondary"
              type="button"
              onClick={() => setLimit((n) => n + 8)}
            >
              {t("Show more excerpts ({count} left)", { count: visible.length - limit })}
            </button>
          )}
        </>
      )}
    </details>
  );
}
