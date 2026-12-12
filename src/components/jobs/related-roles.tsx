"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { comparisonHref, comparisonStudyHref } from "@/modules/jobs/comparison";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { relatedRoleQueries, relatedRoles } from "@/modules/jobs/related-roles";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";

const catalog = createCatalogClient();
const newTab = { target: "_blank", rel: "noopener noreferrer", prefetch: false } as const;

export function RelatedRoles({ job }: { job: PublishedJob }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    items: ReturnType<typeof relatedRoles>;
    partial: boolean;
  } | null>(null);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]);
    void Promise.allSettled(
      relatedRoleQueries(job).map((query) => catalog.list(query, signal)),
    ).then((pages) => {
      if (controller.signal.aborted) return;
      const candidates = pages.flatMap((page) =>
        page.status === "fulfilled" ? page.value.data : [],
      );
      setResult({
        items: relatedRoles(job, candidates, Date.now()),
        partial: pages.some((page) => page.status === "rejected"),
      });
    });
    return () => controller.abort();
  }, [open, job, retry]);

  const tabHint = <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  return (
    <details
      className="role-alternatives"
      onToggle={(event) => {
        setResult(null);
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>{t("Compare similar openings")}</summary>
      <p className="muted">
        {t(
          "See up to three openings with shared required skills or the same specialization. Check the original postings before applying.",
        )}
      </p>
      {!result && <p role="status">{t("Looking for similar roles…")}</p>}
      {result?.partial && (
        <div role="status">
          {t("Some related searches could not be loaded.")}{" "}
          <button
            className="text-link"
            type="button"
            onClick={() => {
              setResult(null);
              setRetry((n) => n + 1);
            }}
          >
            {t("Try again")}
          </button>
        </div>
      )}
      {result && !result.partial && !result.items.length && (
        <p role="status">{t("No other openings in these results match this role.")}</p>
      )}
      {result && result.items.length > 0 && (
        <ul className="role-alternative-list">
          {result.items.map(({ job: other, recent, shared, other: additional }) => {
            const text = localizedJobText(other, locale);
            const ids = [job.id, other.id];
            const skills = (values: typeof shared) => (
              <div className="tags">
                {values.slice(0, 3).map(({ skill, index, labels, labelsZhTw }) => (
                  <Link
                    key={skill}
                    className="text-link"
                    href={publicRoleRequirementHref(other, index)}
                    {...newTab}
                  >
                    {t(
                      skillLabel(skill, labelsForLocale(locale, { en: labels, zhTw: labelsZhTw })),
                    )}
                    {tabHint}
                  </Link>
                ))}
              </div>
            );
            return (
              <li key={other.id}>
                <Link className="text-link" href={`/roles/${other.id}/`} {...newTab}>
                  <span lang={text.lang}>{text.title}</span>
                  {tabHint}
                </Link>
                <p>
                  {other.company} · {other.location || t("Location not specified")}
                </p>
                <p className="muted">
                  {recent ? t("Source verified in the past 7 days") : t("No recent verification")}
                </p>
                {shared.length ? (
                  <>
                    <strong>{t("Required by both roles")}</strong>
                    {skills(shared)}
                  </>
                ) : (
                  <p>{t("Same specialization. No shared required skills are tagged.")}</p>
                )}
                {additional.length > 0 && (
                  <>
                    <strong>{t("Also required in this posting")}</strong>
                    {skills(additional)}
                  </>
                )}
                <div className="role-learning-actions">
                  <Link className="text-link" href={comparisonHref(ids)} {...newTab}>
                    {t("Compare these two roles")}
                    {tabHint}
                  </Link>
                  {shared.length > 0 && (
                    <Link className="text-link" href={comparisonStudyHref(ids)} {...newTab}>
                      {t("Practice for both roles")}
                      {tabHint}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Link className="text-link" href={jobSearchHref(relatedRoleQueries(job)[0])} {...newTab}>
        {t("Browse this specialization")}
        {tabHint}
      </Link>
    </details>
  );
}
