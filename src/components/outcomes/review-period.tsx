"use client";
import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  recentOutcomePeriod,
  validOutcomePeriod,
  type OutcomePeriod,
} from "@/modules/outcomes/review-period";

export function ReviewPeriod({
  period,
  onChange,
}: {
  period: OutcomePeriod | null;
  onChange: (value: OutcomePeriod | null) => void;
}) {
  const { t } = useI18n(),
    id = useId();
  const [draft, setDraft] = useState(() => period ?? { from: "", to: "" });
  const [invalid, setInvalid] = useState(false);
  function choose(value: OutcomePeriod | null) {
    setInvalid(false);
    setDraft(value ?? { from: "", to: "" });
    onChange(value);
  }
  return (
    <section className="panel outcome-review-period" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("Review an application period")}</h2>
      <p>
        {t(
          "Filter statistics by the recorded Applied date, using inclusive UTC calendar days. Replies, interviews and offers include everything recorded afterward, not only events within these dates.",
        )}
      </p>
      <div className="button-row">
        {([14, 30, 90] as const).map((days) => (
          <button
            key={days}
            className="button secondary"
            onClick={() => choose(recentOutcomePeriod(days, new Date()))}
          >
            {t("Last {n} UTC days", { n: days })}
          </button>
        ))}
        <button className="button secondary" onClick={() => choose(null)}>
          {t("All retained history")}
        </button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!validOutcomePeriod(draft)) {
            setInvalid(true);
            return;
          }
          choose(draft);
        }}
      >
        <label htmlFor={`${id}-from`}>{t("Applied from (UTC)")}</label>
        <input
          id={`${id}-from`}
          type="date"
          required
          autoComplete="off"
          value={draft.from}
          onChange={(e) => setDraft({ ...draft, from: e.target.value })}
        />
        <label htmlFor={`${id}-to`}>{t("Applied through (UTC)")}</label>
        <input
          id={`${id}-to`}
          type="date"
          required
          autoComplete="off"
          value={draft.to}
          onChange={(e) => setDraft({ ...draft, to: e.target.value })}
        />
        <button className="button secondary">{t("Apply review dates")}</button>
      </form>
      {invalid && (
        <p role="alert">
          {t(
            "Choose valid dates with the start on or before the end. The current statistics are unchanged.",
          )}
        </p>
      )}
      <p role="status" className="outcome-active-period">
        {period
          ? t("Review period: {from} through {to} (UTC).", period)
          : t("Review period: all retained history.")}
      </p>
      <p className="muted">
        {t(
          "Only retained records in your account are available. Deleted history is not included. This filter does not change your records or the editor below.",
        )}
      </p>
    </section>
  );
}
