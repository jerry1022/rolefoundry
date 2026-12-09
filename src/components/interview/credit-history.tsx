"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  formatCreditSubtotal,
  interviewCreditHistorySchema,
  type InterviewCreditMode,
} from "@/modules/interview/credit-checkout";
import type { z } from "zod";
import type { useInterviewOwnerScope } from "./use-owner-scope";

type Order = z.infer<typeof interviewCreditHistorySchema>["orders"][number];
type Result = { status: "loading" | "error" } | { status: "ready"; orders: Order[] };
type Scope = ReturnType<typeof useInterviewOwnerScope>;

export function InterviewCreditHistory({
  ownerId,
  mode,
  scope,
}: {
  ownerId: string;
  mode: InterviewCreditMode;
  scope: Pick<Scope, "isCurrent" | "request">;
}) {
  const sandbox = mode === "sandbox";
  const { t, fmt, locale } = useI18n();
  const { isCurrent, request } = scope;
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result>({ status: "loading" });

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]);
    const active = () => !controller.signal.aborted && isCurrent();
    void request("interviews/credit-history", { signal })
      .then(({ data }) => {
        const history = interviewCreditHistorySchema.parse(data);
        if (!active()) return;
        setResult(
          history.ownerId === ownerId && history.mode === mode
            ? { status: "ready", orders: history.orders }
            : { status: "error" },
        );
      })
      .catch(() => {
        if (active()) setResult({ status: "error" });
      });
    return () => controller.abort();
  }, [isCurrent, mode, open, ownerId, request, revision]);

  return (
    <details
      className="panel interview-credit-history"
      onToggle={(event) => {
        const visible = event.currentTarget.open;
        if (visible) setResult({ status: "loading" });
        setOpen(visible);
      }}
    >
      <summary>{sandbox ? t("Sandbox purchase history") : t("Purchase history")}</summary>
      <p className="muted">
        {sandbox
          ? t("The most recent 20 confirmed test purchases, including recorded full refunds.")
          : t("The most recent 20 confirmed purchases, including recorded full refunds.")}
      </p>
      {result.status === "loading" && <p role="status">{t("Checking purchase history…")}</p>}
      {result.status === "error" && (
        <p role="status">{t("Purchase history is temporarily unavailable.")}</p>
      )}
      {result.status === "ready" &&
        (result.orders.length ? (
          <ul>
            {result.orders.map((order, index) => (
              <li key={`${order.orderedAt}:${index}`}>
                <p>
                  <strong>
                    {t("{count} report credits", { count: fmt.number(order.credits) })}
                  </strong>
                  {" · "}
                  <span>{order.refundedAt ? t("Fully refunded") : t("Confirmed purchase")}</span>
                </p>
                <dl>
                  <div>
                    <dt>{t("Purchase date")}</dt>
                    <dd>
                      <time dateTime={order.orderedAt}>{fmt.date(order.orderedAt)}</time>
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Bundle subtotal")}</dt>
                    <dd>{formatCreditSubtotal(locale, order.currency, order.subtotalMinor)}</dd>
                  </div>
                  {order.refundedAt && (
                    <div>
                      <dt>{t("Refund date")}</dt>
                      <dd>
                        <time dateTime={order.refundedAt}>{fmt.date(order.refundedAt)}</time>
                      </dd>
                    </div>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {sandbox ? t("No confirmed sandbox purchases yet.") : t("No confirmed purchases yet.")}
          </p>
        ))}
      <button
        type="button"
        className="button secondary"
        disabled={result.status === "loading"}
        onClick={() => {
          setResult({ status: "loading" });
          setRevision((value) => value + 1);
        }}
      >
        {t("Refresh purchase history")}
      </button>
    </details>
  );
}
