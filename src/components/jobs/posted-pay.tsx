"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ChartNoAxesCombined } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { remoteCopy } from "@/modules/jobs/remote-copy";
import { payCopy } from "@/modules/jobs/pay-copy";
import {
  payGroups,
  comparePostedPay,
  readPayTarget,
  type PostedPay as Pay,
} from "@/modules/jobs/posted-pay";
import type { RemoteOpening } from "@/modules/jobs/remote-guide";
import styles from "./posted-pay.module.css";

export function postedAmount(salary: Pay, locale: Locale) {
  const labels = remoteCopy(locale);
  const f = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const { min, max } = salary;
  if (min === null) return labels.upTo + " " + f.format(max!);
  if (max === null) return labels.from + " " + f.format(min);
  return f.format(min) + " – " + f.format(max);
}

export function PostedPay({
  openings,
  visible,
  locale,
}: {
  openings: RemoteOpening[];
  visible: RemoteOpening[];
  locale: Locale;
}) {
  const labels = payCopy(locale),
    units = payGroups(openings),
    period = remoteCopy(locale);
  const [selected, setSelected] = useState("");
  const [input, setInput] = useState("");
  const [hide, setHide] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function show() {
      if (window.location.hash !== "#remote-pay" || !box.current) return;
      box.current.open = true;
      box.current.scrollIntoView({ block: "start" });
    }
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, []);
  const relevant = payGroups(visible);
  const unit = units.find((group) => group.key === selected) ?? relevant[0] ?? units[0];
  if (!unit) return null;
  const value = readPayTarget(input);
  const target = value ?? undefined;
  const { rows, totals, ceiling } = comparePostedPay(visible, unit.key, target);
  const showing = rows.filter((row) => !hide || row.status !== "below");
  function reset() {
    setInput("");
    setHide(false);
  }
  return (
    <details className={styles.panel} id="remote-pay" ref={box}>
      <summary>
        <ChartNoAxesCombined aria-hidden="true" size={18} />
        {labels.title}
      </summary>
      <div className={styles.body}>
        <p>{labels.lead}</p>
        <div className={styles.fields}>
          <label>
            {labels.unit}
            <select
              className="text-input"
              value={unit.key}
              onChange={(e) => {
                setSelected(e.target.value);
                reset();
              }}
            >
              {units.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.currency} / {period[option.interval]} ·{" "}
                  {relevant.find((item) => item.key === option.key)?.count ?? 0}
                </option>
              ))}
            </select>
          </label>
          <label>
            {labels.amount}
            <input
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              className="text-input"
              placeholder={labels.optional}
              aria-describedby="pay-help"
              aria-invalid={value === null}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setSelected(unit.key);
                if (!e.target.value.trim()) setHide(false);
              }}
            />
          </label>
          <button type="button" className="text-link" onClick={reset}>
            {labels.reset}
          </button>
        </div>
        <p className="muted" id="pay-help">
          {labels.note}
        </p>
        {value === null && <p role="alert">{labels.invalid}</p>}
        {target !== undefined && (
          <>
            <div className={styles.counts} aria-live="polite">
              {(["meets", "overlaps", "below", "unknown"] as const).map((key) => (
                <span key={key}>
                  {labels[key]} <strong>{totals[key]}</strong>
                </span>
              ))}
            </div>
            <label className={styles.hide}>
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
              {labels.hide}
            </label>
          </>
        )}
        {showing.length > 0 ? (
          <>
            <p className="muted">{labels.legend}</p>
            <ul>
              {showing.map(({ job, salary, status }) => {
                const lo = salary.min ?? salary.max!,
                  hi = salary.max ?? salary.min!;
                return (
                  <li key={job.id}>
                    <a className={styles.job} href={"#remote-" + job.id}>
                      <span>
                        {job.company} · {job.location || period.missing}
                      </span>
                      <strong>
                        {(locale === "zh-TW" && job.translatedTitle) || job.title}{" "}
                        <ArrowDown size={14} aria-hidden="true" />
                      </strong>
                      <span className="sr-only">{labels.view}</span>
                    </a>
                    <div className={styles.range}>
                      <div>
                        <strong>
                          {unit.currency} {postedAmount(salary, locale)}
                        </strong>
                        {status && <span data-status={status}>{labels[status]}</span>}
                      </div>
                      <div className={styles.track} aria-hidden="true">
                        <span
                          style={{
                            left: (lo / ceiling) * 100 + "%",
                            width: ((hi - lo) / ceiling) * 100 + "%",
                          }}
                          data-dot={lo === hi}
                        />
                        {target !== undefined && (
                          <i style={{ left: (target / ceiling) * 100 + "%" }} />
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p role="status">{rows.length ? labels.noMatch : labels.noUnit}</p>
        )}
      </div>
    </details>
  );
}
