import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { challengeOpenings, openingKeywords } from "@/modules/learning/challenge-openings";
import type { InterviewChallenge } from "@/modules/learning/interview-challenges";
import styles from "./challenge-openings.module.css";

const catalog = createCatalogClient();
export default function ChallengeOpenings({ topic }: { topic: InterviewChallenge["slug"] }) {
  const { t } = useI18n();
  const [examples, setExamples] = useState<ReturnType<typeof challengeOpenings> | "failed" | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  const q = openingKeywords[topic];
  useEffect(() => {
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)]);
    queueMicrotask(() => {
      if (request.signal.aborted) return;
      void catalog
        .list({ q, sort: "newest", limit: 50 }, signal)
        .then((result) => {
          if (!request.signal.aborted)
            setExamples(challengeOpenings(topic, result.data, Date.now()));
        })
        .catch(() => {
          if (!request.signal.aborted) setExamples("failed");
        });
    });
    return () => request.abort();
  }, [topic, q, attempt]);
  return (
    <div className={styles.body}>
      <p>
        {t(
          "Use these published requirements as examples. Check the employer’s site for current availability.",
        )}
      </p>
      {examples === null ? (
        <p role="status">{t("Loading published roles…")}</p>
      ) : examples === "failed" ? (
        <button
          className="button secondary"
          type="button"
          onClick={() => {
            setExamples(null);
            setAttempt((x) => x + 1);
          }}
        >
          {t("Job list unavailable. Retry search")}
        </button>
      ) : examples.length === 0 ? (
        <p role="status">{t("No matching requirement found in the latest search results.")}</p>
      ) : (
        <ul>
          {examples.map(({ job, requirement, index, checked }) => (
            <li key={job.id}>
              <h3>
                {job.company} · {job.title}
              </h3>
              <p className={styles.info}>
                {job.location && <>{job.location} · </>}
                {requirement.priority === "mandatory" ? t("Mandatory") : t("Preferred")} ·{" "}
                {checked
                  ? t("Source checked on {date}", { date: checked.slice(0, 10) })
                  : t("Source check date unavailable")}
              </p>
              <blockquote>{requirement.text}</blockquote>
              <div>
                <Link
                  className="text-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                  href={publicRoleRequirementHref(job, index)}
                >
                  {t("Read the requirement in context")}
                  <span className="sr-only">
                    {" "}
                    · {job.company} · {t("Opens in a new tab")}
                  </span>
                </Link>
                <Link
                  className="text-link"
                  prefetch={false}
                  href={requirementPracticeHref(job, index)}
                >
                  {t("Practice this requirement")}
                  <span className="sr-only"> · {job.company}</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link className="text-link" prefetch={false} href={jobSearchHref({ q, limit: 20 })}>
        {t("Browse all keyword results for “{term}”", { term: q })}
      </Link>
    </div>
  );
}
