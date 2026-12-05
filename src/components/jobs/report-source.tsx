"use client";

import Link from "next/link";
import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { roleSignInHref } from "@/modules/jobs/role-signin";
import {
  sourceReportReason,
  type SourceReportClient,
  type SourceReportReason,
} from "@/modules/jobs/source-reports";

export const sourceReportLabels = {
  "link-broken": msg("The application link is broken"),
  "posting-closed": msg("The employer is no longer accepting applications"),
  "details-mismatch": msg("The listing details differ from the source"),
} satisfies Record<SourceReportReason, string>;

export function ReportSource({
  jobId,
  sourceId,
  client,
}: {
  jobId: string;
  sourceId: string;
  client: SourceReportClient;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [login, setLogin] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const input = sourceReportReason.safeParse(reason);
    if (busy || !input.success) return;
    setBusy(true);
    setError("");
    setLogin(false);
    try {
      const receipt = await client.report(jobId, sourceId, input.data);
      setResult(
        receipt === "already-reported"
          ? msg("You already reported this source.")
          : msg("Report received for review."),
      );
    } catch (failure) {
      if (failure instanceof ApplicationError && failure.status === 401) setLogin(true);
      else
        setError(
          failure instanceof ApplicationError
            ? failure.message
            : msg("Unable to send the job report. Try again."),
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="section-block">
      <summary>{t("Report a problem with this source")}</summary>
      {result ? (
        <p role="status">{t(result)}</p>
      ) : (
        <form
          className="profile-form-fields"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label>
            {t("Reason for report")}
            <select
              className="text-input"
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            >
              <option value="">{t("Choose a reason")}</option>
              {sourceReportReason.options.map((option) => (
                <option key={option} value={option}>
                  {t(sourceReportLabels[option])}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="button secondary" disabled={!reason || busy}>
            {t("Send report")}
          </button>
          {error && <p role="alert">{t(error)}</p>}
          {login && (
            <p role="status">
              <Link href={roleSignInHref(jobId)}>{t("Sign in to report this source")}</Link>
            </p>
          )}
        </form>
      )}
    </details>
  );
}
