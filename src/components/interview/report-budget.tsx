"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { z } from "zod";
import {
  formatCreditSubtotal,
  interviewWalletSchema,
  reportCreditEstimate,
} from "@/modules/interview/credit-checkout";
import type { useInterviewOwnerScope } from "./use-owner-scope";
import styles from "./report-budget.module.css";

type Scope = Pick<ReturnType<typeof useInterviewOwnerScope>, "request" | "isCurrent">;
type Wallet = z.infer<typeof interviewWalletSchema>;
type Snapshot = Pick<Wallet, "available"> & {
  offer?: Extract<Wallet, { clientToken: string }>["offer"];
};

export function ReportBudget({ ownerId, scope }: { ownerId: string; scope: Scope }) {
  const { t, locale } = useI18n();
  const { request, isCurrent } = scope;
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | "error" | null>(null);
  const [reports, setReports] = useState(1);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    const active = () => !controller.signal.aborted && isCurrent();
    void request("interviews/credit-wallet", { signal })
      .then(({ data }) => {
        const wallet = interviewWalletSchema.parse(data);
        if (!active()) return;
        if (wallet.ownerId !== ownerId || wallet.mode !== "live") {
          setSnapshot("error");
          return;
        }
        setSnapshot({
          available: wallet.available,
          offer: wallet.checkoutPaused ? undefined : wallet.offer,
        });
      })
      .catch(() => {
        if (active()) setSnapshot("error");
      });
    return () => controller.abort();
  }, [ownerId, isCurrent, request, open]);

  const wallet = snapshot && snapshot !== "error" ? snapshot : null;
  const estimate = wallet?.offer && reportCreditEstimate(reports, wallet.available, wallet.offer);
  return (
    <details
      className={styles.budget}
      onToggle={(event) => {
        setSnapshot(null);
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>{t("Estimate the cost of extra reports")}</summary>
      <p>
        {t(
          "Your free allowance comes first. Each additional AI report uses one credit. This estimate never starts checkout.",
        )}
      </p>
      {!snapshot && <p role="status">{t("Checking report credits…")}</p>}
      {snapshot === "error" && (
        <p role="status">{t("Could not check the current offer. Close and reopen to retry.")}</p>
      )}
      {wallet && (
        <>
          <p>{t("Available credits: {count}", { count: wallet.available })}</p>
          {wallet.offer && estimate ? (
            <>
              <label>
                {t("Reports beyond your free allowance")}
                <select
                  value={reports}
                  onChange={(event) => setReports(Number(event.target.value))}
                >
                  {Array.from({ length: 20 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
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
              <div className={styles.result} role="status" aria-atomic="true">
                <strong>
                  {estimate.packs === 0
                    ? t("Your balance covers these reports.")
                    : t("Estimated subtotal · {amount}", {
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
              </div>
              <p className="muted">
                {t(
                  "Each purchase covers one pack. Review the current price and any tax after submitting your answers, before you pay.",
                )}
              </p>
            </>
          ) : (
            <p>{t("You can use your existing credits while purchases are paused.")}</p>
          )}
        </>
      )}
    </details>
  );
}
