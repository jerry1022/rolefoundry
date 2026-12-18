"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { formatCreditSubtotal } from "@/modules/interview/credit-checkout";
import { currentReportBudget, planReports } from "@/modules/interview/report-budget";
import type { useInterviewOwnerScope } from "./use-owner-scope";
import styles from "./report-budget.module.css";

type Scope = Pick<ReturnType<typeof useInterviewOwnerScope>, "request" | "isCurrent">;
type Snapshot = NonNullable<ReturnType<typeof currentReportBudget>>;

export function ReportBudget({
  ownerId,
  scope,
  live,
}: {
  ownerId: string;
  scope: Scope;
  live: boolean;
}) {
  const { t, locale } = useI18n();
  const { request, isCurrent } = scope;
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | "stale" | "error" | null>(null);
  const [reports, setReports] = useState(1);
  const [revision, reload] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    const active = () => !controller.signal.aborted && isCurrent();
    let expires: number | undefined;
    void request("interviews/report-budget", { signal })
      .then(({ data }) => {
        if (!active()) return;
        const now = Date.now();
        const current = currentReportBudget(data, ownerId, now);
        if (!current || current.funding.mode !== (live ? "live" : "free")) {
          setSnapshot("error");
          return;
        }
        setSnapshot(current);
        expires = window.setTimeout(
          () => {
            if (active()) setSnapshot("stale");
          },
          Math.min(300000, current.resetAt - now),
        );
      })
      .catch(() => {
        if (active()) setSnapshot("error");
      });
    return () => {
      controller.abort();
      window.clearTimeout(expires);
    };
  }, [ownerId, isCurrent, request, open, revision, live]);

  const current = typeof snapshot === "object" ? snapshot : null;
  const plan = current && planReports(current, reports);
  const wallet = current?.funding.mode === "live" ? current.funding : null;
  const estimate = plan?.estimate;
  return (
    <details
      className={styles.budget}
      onToggle={(event) => {
        setSnapshot(null);
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>
        {live ? t("Estimate the cost of extra reports") : t("Plan this week’s interview reports")}
      </summary>
      {open && (
        <>
          <p>
            {t(
              "Coaching and AI reports share your weekly allowance. This estimate does not reserve a report or start a payment.",
            )}
          </p>
          {!snapshot && <p role="status">{t("Checking this week’s interview allowance…")}</p>}
          {snapshot === "error" && (
            <p role="status">
              {t("Could not check the allowance for this account. Refresh to retry.")}
            </p>
          )}
          {snapshot === "stale" && (
            <p role="status">
              {t("This estimate has expired. Refresh to see your current allowance.")}
            </p>
          )}
          {current && plan && (
            <>
              <p>
                <strong>
                  {t("Free uses left this week · {left} of {limit}", {
                    left: plan.remaining,
                    limit: current.allowance.limit,
                  })}
                </strong>
                <br />
                {t("Used · {used} · Reserved · {reserved}", {
                  used: current.allowance.consumed,
                  reserved: current.allowance.reserved,
                })}
                <br />
                {t("Next weekly reset · {date}", {
                  date: new Intl.DateTimeFormat(locale, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZoneName: "short",
                  }).format(current.resetAt),
                })}
              </p>
              {wallet && <p>{t("Available credits: {count}", { count: wallet.available })}</p>}
              <label>
                {t("Reports you still plan to generate this week")}
                <select value={reports} onChange={(e) => setReports(Number(e.currentTarget.value))}>
                  {Array.from({ length: 20 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.result} role="status" aria-atomic="true">
                <span>{t("Covered by free allowance · {n}", { n: plan.free })}</span>
                {wallet && <span>{t("From existing credits · {n}", { n: plan.existing })}</span>}
                {plan.uncovered === 0 ? (
                  <strong>
                    {plan.existing
                      ? t("Your balance covers these reports.")
                      : t("Your free allowance covers this plan.")}
                  </strong>
                ) : (
                  <>
                    <strong>
                      {t("Reports beyond your current balance · {n}", { n: plan.uncovered })}
                    </strong>
                    {estimate && wallet?.offer ? (
                      <>
                        <strong>
                          {t("Estimated subtotal · {amount}", {
                            amount: formatCreditSubtotal(
                              locale,
                              wallet.offer.currency,
                              estimate.subtotalMinor,
                            ),
                          })}
                        </strong>
                        <span>
                          {t("Packs needed · {packs} · Credits left after use · {left}", {
                            packs: estimate.packs,
                            left: estimate.remaining,
                          })}
                        </span>
                      </>
                    ) : (
                      <span>{t("Plan fewer reports or check again after the weekly reset.")}</span>
                    )}
                  </>
                )}
              </div>
              {wallet?.offer && plan.uncovered > 0 && (
                <>
                  <p>
                    {t("{count} credits for {amount} before any added tax", {
                      count: wallet.offer.credits,
                      amount: formatCreditSubtotal(
                        locale,
                        wallet.offer.currency,
                        wallet.offer.subtotalMinor,
                      ),
                    })}
                  </p>
                  <p className="muted">
                    {t(
                      "Each purchase covers one pack. Review the current price and any tax after submitting your answers, before you pay.",
                    )}
                  </p>
                </>
              )}
              {wallet && !wallet.offer && (
                <p>{t("You can use your existing credits while purchases are paused.")}</p>
              )}
            </>
          )}
          {snapshot && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setSnapshot(null);
                reload((n) => n + 1);
              }}
            >
              {t("Refresh allowance and estimate")}
            </button>
          )}
        </>
      )}
    </details>
  );
}
