"use client";

import Link from "next/link";
import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  sourceReportReason,
  type SourceReportAdminClient,
  type SourceReportGroup,
} from "@/modules/jobs/source-reports";
import { ApplicationError } from "@/modules/platform/errors";
import { EmployerCheckStatus } from "./employer-check-status";
import { sourceReportLabels } from "./report-source";

export function SourceReportAdministration({ client }: { client: SourceReportAdminClient }) {
  const { t, fmt } = useI18n();
  const [items, setItems] = useState<SourceReportGroup[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function refresh(item?: SourceReportGroup) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (item) {
        const reviewed = await client.review({
          sourceId: item.sourceId,
          latestReportAt: item.latestReportAt,
        });
        setNotice(
          reviewed
            ? msg("Reports marked reviewed.")
            : msg("This report batch has already changed."),
        );
        setItems((current) => current?.filter((entry) => entry !== item) ?? null);
      }
      setItems(await client.list());
    } catch (failure) {
      setError(
        failure instanceof ApplicationError
          ? failure.message
          : msg("Unable to load or review job reports. Try again."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        className="button secondary"
        type="button"
        disabled={busy}
        onClick={() => void refresh()}
      >
        {t("Load pending job reports")}
      </button>
      {notice && <p role="status">{t(notice)}</p>}
      {error && <p role="alert">{t(error)}</p>}
      {items?.length === 0 && <p role="status">{t("No pending job reports.")}</p>}
      {items?.map((item) => (
        <section className="section-block" key={item.sourceId}>
          <h3>
            <Link href={`/roles/${item.jobId}/`} prefetch={false}>
              {item.title}
            </Link>{" "}
            · {item.company}
          </h3>
          <p>
            {item.publisher} · {item.sourceName}
          </p>
          <p>
            {t("Latest report")} ·{" "}
            <time dateTime={item.latestReportAt}>{fmt.date(item.latestReportAt)}</time>
          </p>
          <p>
            {item.freshness === "closed"
              ? t("Source already closed")
              : item.freshness === "uncertain"
                ? t("Freshness uncertain")
                : t("Last observed as active; check the original source before applying.")}
          </p>
          <p className="muted">
            {item.lastValidatedAt
              ? t("Last successful validation: {date}.", { date: fmt.date(item.lastValidatedAt) })
              : t("Last successful validation: Not yet independently validated.")}
          </p>
          {item.employerCheck && <EmployerCheckStatus check={item.employerCheck} />}
          <ul>
            {sourceReportReason.options
              .filter((reason) => item.counts[reason] > 0)
              .map((reason) => (
                <li key={reason}>
                  {t(sourceReportLabels[reason])} · {fmt.number(item.counts[reason])}
                </li>
              ))}
          </ul>
          <div className="button-row">
            <a
              className="button secondary"
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Visit original source ↗")}
            </a>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => void refresh(item)}
            >
              {t("Mark reports reviewed")}
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
