"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { PublicRolePreview } from "@/modules/jobs/preview";
export function CareerOpenings({
  roles = [],
  catalogError = false,
  loading = false,
}: {
  roles?: PublicRolePreview[];
  catalogError?: boolean;
  loading?: boolean;
}) {
  const { t, locale } = useI18n();
  return (
    <section
      aria-busy={loading}
      id="openings"
      className="section-block"
      aria-label={t("Recently added to RoleFoundry")}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("Recently added to RoleFoundry")}</p>
          <h2>{t("Start with an opening.")}</h2>
        </div>
        <Link prefetch={false} className="text-link" href="/jobs/">
          {t("See the published catalog")}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {loading ? (
        <div className="panel">
          <p role="status">{t("Loading published openings…")}</p>
        </div>
      ) : catalogError ? (
        <div className="panel">
          <p role="status">{t("Published roles could not load. Please try again.")}</p>
          <button className="button secondary" onClick={() => location.reload()}>
            {t("Reload catalog")}
          </button>
        </div>
      ) : roles.length ? (
        <div className="landing-role-grid">
          {roles.map((job) => {
            const text =
                locale === "zh-TW" && job.zhTw
                  ? { ...job.zhTw, lang: "zh-Hant" }
                  : { title: job.title, summary: job.summary, lang: "en" },
              source = job.source;
            return (
              <article className="panel landing-role" key={job.id}>
                <small>{job.company}</small>
                <h3>
                  <Link prefetch={false} href={`/roles/${job.id}/`} lang={text.lang}>
                    {text.title}
                  </Link>
                </h3>
                <div className="tags">
                  <span className="skill-tag">{job.location || t("Location not specified")}</span>
                  <span className="skill-tag">
                    {job.workplace ? t(job.workplace) : t("Workplace not specified")}
                  </span>
                </div>
                <p className="landing-role-summary" lang={text.lang}>
                  {text.summary}
                </p>
                {job.uncertain && <p className="muted">{t("Freshness uncertain")}</p>}
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link landing-source"
                >
                  {t("Source: {publisher}", { publisher: source.publisher })}
                </a>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="panel">
          <p>
            {t(
              "No roles in this preview. Browse the catalog for current listings, or bring a job description of your own.",
            )}
          </p>
          <Link prefetch={false} className="button secondary" href="/prepare/">
            {t("Application preparation")}
          </Link>
        </div>
      )}
    </section>
  );
}
