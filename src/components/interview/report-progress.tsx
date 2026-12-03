"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
/** Real elapsed time with an indeterminate indicator, never an invented percentage. */
export function ReportProgress() {
  const { t } = useI18n();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="interview-processing">
      <p role="status">{t("AI is reviewing your submitted answers and checking references.")}</p>
      <progress aria-label={t("Report generation in progress")} />
      <p aria-hidden="true">{t("Elapsed: {seconds} seconds", { seconds })}</p>
      <small>{t("Your saved transcript stays available if generation fails.")}</small>
    </div>
  );
}
