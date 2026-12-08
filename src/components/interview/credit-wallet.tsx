"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  interviewCheckoutSchema,
  interviewWalletSchema,
} from "@/modules/interview/credit-checkout";
import { ApplicationError } from "@/modules/platform/errors";
import type { z } from "zod";
import { openSandboxCheckout } from "./paddle-checkout";
import type { useInterviewOwnerScope } from "./use-owner-scope";

type Scope = ReturnType<typeof useInterviewOwnerScope>;
type Wallet = z.infer<typeof interviewWalletSchema>;
type Notice = "wallet" | "checkout" | "complete";

export function InterviewCreditWallet({
  ownerId,
  scope,
  busy,
  onUseCredit,
}: {
  ownerId: string;
  scope: Pick<Scope, "request" | "isCurrent">;
  busy: boolean;
  onUseCredit: () => void;
}) {
  const { request, isCurrent } = scope;
  const { locale, t } = useI18n();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const cleanupCheckout = useRef<(() => void) | undefined>(undefined);
  const checkoutKey = useRef<string | null>(null);
  const checkoutInFlight = useRef(false);
  const sequence = useRef(0);
  const timers = useRef<number[]>([]);

  const stop = useCallback(() => {
    lifetime.current?.abort();
    checkoutInFlight.current = false;
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    cleanupCheckout.current?.();
    cleanupCheckout.current = undefined;
  }, []);
  const denyAccess = useCallback(() => {
    stop();
    setWallet(null);
    setAccessDenied(true);
  }, [stop]);
  const failed = useCallback(
    (error: unknown) => {
      if (error instanceof ApplicationError && [401, 403].includes(error.status)) {
        denyAccess();
        return true;
      }
      return false;
    },
    [denyAccess],
  );
  const refresh = useCallback(async () => {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || !isCurrent()) return;
    const generation = ++sequence.current;
    const current = () => !signal.aborted && isCurrent() && generation === sequence.current;
    setLoading(true);
    try {
      const result = interviewWalletSchema.parse(
        (await request("interviews/credit-wallet", { signal })).data,
      );
      if (!current()) return;
      if (result.ownerId !== ownerId) {
        denyAccess();
        return;
      }
      setWallet(result);
      setNotice((previous) => (previous === "wallet" ? null : previous));
    } catch (error) {
      if (!current() || failed(error)) return;
      setWallet(null);
      setNotice("wallet");
    } finally {
      if (current()) setLoading(false);
    }
  }, [denyAccess, failed, isCurrent, ownerId, request]);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const read = () => void refresh();
    read();
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("focus", read);
      stop();
    };
  }, [refresh, stop]);

  async function checkout() {
    const signal = lifetime.current?.signal;
    if (!wallet || !signal || signal.aborted || !isCurrent() || checkoutInFlight.current) return;
    const current = () => !signal.aborted && isCurrent();
    checkoutInFlight.current = true;
    const unlock = () => {
      checkoutInFlight.current = false;
      setOpening(false);
    };
    setOpening(true);
    setNotice(null);
    try {
      const result = interviewCheckoutSchema.parse(
        (
          await request("interviews/credit-checkout", {
            method: "POST",
            body: { expectedOwnerId: ownerId },
            idempotencyKey: (checkoutKey.current ??= crypto.randomUUID()),
            signal,
          })
        ).data,
      );
      if (!current()) return;
      if (result.ownerId !== ownerId) {
        denyAccess();
        return;
      }
      const close = await openSandboxCheckout(
        wallet.clientToken,
        result.transactionId,
        current,
        (event) => {
          if (!current()) return;
          if (event === "checkout.completed") {
            checkoutKey.current = null;
            setNotice("complete");
            void refresh();
            for (const timer of timers.current) window.clearTimeout(timer);
            timers.current = [1_500, 4_000].map((delay) =>
              window.setTimeout(() => void refresh(), delay),
            );
            return;
          }
          unlock();
          if (event === "checkout.error") setNotice("checkout");
          else void refresh();
        },
      );
      if (current()) cleanupCheckout.current = close;
      else close?.();
    } catch (error) {
      if (!current() || failed(error)) return;
      unlock();
      setNotice("checkout");
    }
  }

  if (accessDenied) return null;

  const price = wallet
    ? new Intl.NumberFormat(locale, { style: "currency", currency: wallet.offer.currency })
    : null;
  const amount =
    wallet && price
      ? price.format(
          wallet.offer.subtotalMinor / 10 ** (price.resolvedOptions().maximumFractionDigits ?? 2),
        )
      : null;

  return (
    <section className="notice interview-credit-wallet" aria-label={t("Sandbox report credits")}>
      <h4>{t("Sandbox report credits")}</h4>
      {wallet && (
        <>
          <p aria-live="polite">{t("Available credits: {count}", { count: wallet.available })}</p>
          <p>
            {t("{count} credits for {amount} before any added tax", {
              count: wallet.offer.credits,
              amount: amount ?? "",
            })}
          </p>
          <p className="muted">{t("This is a test checkout. Use a Paddle test card.")}</p>
          {wallet.available > 0 && (
            <p className="muted">
              {t(
                "Your free allowance applies first. If it is exhausted, this report uses one test credit.",
              )}
            </p>
          )}
        </>
      )}
      {loading && !wallet && <p role="status">{t("Checking report credits…")}</p>}
      {notice && (
        <p role="status">
          {notice === "complete"
            ? t("Paddle finished checkout. This balance updates when the payment is confirmed.")
            : notice === "wallet"
              ? t("Credits could not be loaded. Refresh to try again.")
              : t("Test checkout could not open. Try again.")}
        </p>
      )}
      <div className="interview-actions">
        {wallet && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || opening || loading}
            onClick={() => void checkout()}
          >
            {t("Open test checkout")}
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={loading || busy}
          onClick={() => void refresh()}
        >
          {t("Refresh credits")}
        </button>
        {!!wallet?.available && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || opening || loading}
            onClick={onUseCredit}
          >
            {t("Generate with credit backup")}
          </button>
        )}
      </div>
    </section>
  );
}
