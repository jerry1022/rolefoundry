"use client";
import { useDetailsOpen } from "./use-details-open";
import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { applicationTopics, type ApplicationTopic } from "@/modules/jobs/application-topics";
import {
  publicRoleRequirementHref,
  publishedRequirementAnchor,
} from "@/modules/jobs/requirement-focus";
import "./application-mentions.css";

const labels: Record<ApplicationTopic, string> = {
  deadlines: msg("Application deadlines"),
  studies: msg("Enrollment and graduation"),
  permit: msg("Work permits and relocation"),
  schedule: msg("Attendance, hours and travel"),
  languages: msg("Language skills"),
  cap: msg("Experience limits"),
};

export function ApplicationMentions({
  job,
  requirements,
  comparison = false,
}: {
  job: { id: string; versionId: string };
  requirements: { text: string; index: number }[];
  comparison?: boolean;
}) {
  const { t } = useI18n();
  const { details, open, setOpen } = useDetailsOpen(false);
  const [filter, setFilter] = useState<ApplicationTopic | null>(null);
  const matches = requirements
    .map(({ text, index }) => ({ text, index, topics: applicationTopics(text) }))
    .filter(({ topics }) => topics.length);
  if (!matches.length) return null;
  const topics = (Object.keys(labels) as ApplicationTopic[]).filter((topic) =>
    matches.some((row) => row.topics.includes(topic)),
  );
  const visible = matches.filter((row) => !filter || row.topics.includes(filter));
  const heading = t("Check before applying · {count}", { count: matches.length });
  return (
    <details
      ref={details}
      className="application-mentions"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {heading}
        {!open && <span>{topics.map((x) => t(labels[x])).join(" · ")}</span>}
      </summary>
      {open && (
        <>
          <p className="muted">
            {t(
              "These excerpts match keywords in the mandatory requirements. Read the full posting to check which rules and dates apply to you.",
            )}
          </p>
          {topics.length > 1 && (
            <div
              className="application-topic-options"
              role="group"
              aria-label={t("Filter by topic")}
            >
              <button type="button" aria-pressed={!filter} onClick={() => setFilter(null)}>
                {t("All topics")}
              </button>
              {topics.map((topic) => (
                <button
                  type="button"
                  key={topic}
                  aria-pressed={filter === topic}
                  onClick={() => setFilter(topic)}
                >
                  {t(labels[topic])}
                </button>
              ))}
            </div>
          )}
          <ul>
            {visible.map(({ text, index, topics }) => (
              <li key={index}>
                <strong>{topics.map((topic) => t(labels[topic])).join(" · ")}</strong>
                <p lang="en">{text}</p>
                <a
                  className="text-link"
                  href={
                    comparison
                      ? (process.env.NEXT_PUBLIC_BASE_PATH || "") +
                        publicRoleRequirementHref(job, index)
                      : "#" + publishedRequirementAnchor(job, index)
                  }
                  target={comparison ? "_blank" : undefined}
                  rel={comparison ? "noopener noreferrer" : undefined}
                >
                  {t("View this requirement in the posting")}
                  {comparison && <span className="sr-only"> · {t("Opens in a new tab")}</span>}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
