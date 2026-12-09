"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  formatCreditSubtotal,
  interviewCheckoutSchema,
  interviewReceiptCheckSchema,
  interviewWalletSchema,
  paddleTransactionId,
  sameInterviewCreditOffer,
  type InterviewCreditMode,
} from "@/modules/interview/credit-checkout";
import { ApplicationError } from "@/modules/platform/errors";
import { z } from "zod";
import { openPaddleCheckout } from "./paddle-checkout";
import type { useInterviewOwnerScope } from "./use-owner-scope";

type Scope = ReturnType<typeof useInterviewOwnerScope>;
type Wallet = z.infer<typeof interviewWalletSchema>;
type Notice = "wallet" | "checkout" | "offer" | "confirming" | "confirmed" | "refunded" | "receipt";
const confirmationDelays = [1_500, 2_500, 5_000, 10_000] as const;

const pendingCheckoutKey = (ownerId: string, mode: InterviewCreditMode) =>
  `rolefoundry:${mode}-credit-pending:${ownerId}`;

function readPendingCheckout(ownerId: string, mode: InterviewCreditMode) {
  try {
    return paddleTransactionId.safeParse(sessionStorage.getItem(pendingCheckoutKey(ownerId, mode)))
      .data;
  } catch {
    return undefined;
  }
}

function writePendingCheckout(
  ownerId: string,
  mode: InterviewCreditMode,
  transactionId: string | null,
) {
  try {
    const key = pendingCheckoutKey(ownerId, mode);
    if (transactionId) sessionStorage.setItem(key, transactionId);
    else sessionStorage.removeItem(key);
  } catch {
    // The open wallet can still confirm a purchase with its in-memory transaction.
  }
}

const checkoutReportKey = (ownerId: string, mode: InterviewCreditMode) =>
  `rolefoundry:${mode}-credit-report:${ownerId}`;
const savedInterviewId = z.uuid();

export function readCheckoutReport(ownerId: string, mode: InterviewCreditMode) {
  try {
    return savedInterviewId.safeParse(sessionStorage.getItem(checkoutReportKey(ownerId, mode)))
      .data;
  } catch {
    return undefined;
  }
}

function rememberCheckoutReport(ownerId: string, mode: InterviewCreditMode, sessionId: string) {
  try {
    sessionStorage.setItem(checkoutReportKey(ownerId, mode), sessionId);
  } catch {
    // The workspace also retains the target while it stays open.
  }
}

const checkoutAttemptSchema = z.object({
  key: z.uuid(),
  reportSessionId: savedInterviewId.optional(),
  transactionId: paddleTransactionId.optional(),
});
type CheckoutAttempt = z.infer<typeof checkoutAttemptSchema>;
const checkoutAttemptKey = (ownerId: string, mode: InterviewCreditMode) =>
  `rolefoundry:${mode}-credit-attempt:${ownerId}`;

function readCheckoutAttempt(ownerId: string, mode: InterviewCreditMode) {
  try {
    const value = sessionStorage.getItem(checkoutAttemptKey(ownerId, mode));
    return value ? checkoutAttemptSchema.safeParse(JSON.parse(value)).data : undefined;
  } catch {
    return undefined;
  }
}

function writeCheckoutAttempt(
  ownerId: string,
  mode: InterviewCreditMode,
  attempt: CheckoutAttempt | null,
) {
  try {
    const key = checkoutAttemptKey(ownerId, mode);
    if (attempt) sessionStorage.setItem(key, JSON.stringify(attempt));
    else sessionStorage.removeItem(key);
  } catch {
    // The wallet still retains the key for retries while it is open.
  }
}

export function InterviewCreditWallet({
  ownerId,
  mode,
  sessionId,
  scope,
  busy,
  onCheckoutLinked,
  onUseCredit,
}: {
  ownerId: string;
  mode: InterviewCreditMode;
  sessionId: string;
  scope: Pick<Scope, "request" | "isCurrent">;
  busy: boolean;
  onCheckoutLinked: (sessionId: string) => void;
  onUseCredit: () => void;
}) {
  const { request, isCurrent } = scope;
  const { locale, t } = useI18n();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [opening, setOpening] = useState(false);
  const [checkingReceipt, setCheckingReceipt] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const cleanupCheckout = useRef<(() => void) | undefined>(undefined);
  const checkoutAttempt = useRef<CheckoutAttempt | null>(null);
  const pendingTransaction = useRef<string | null>(null);
  const checkoutInFlight = useRef(false);
  const sequence = useRef(0);
  const confirmationChecks = useRef<{ timer?: number } | undefined>(undefined);

  const stopConfirmationChecks = useCallback(() => {
    window.clearTimeout(confirmationChecks.current?.timer);
    confirmationChecks.current = undefined;
  }, []);

  const releaseCheckout = useCallback(() => {
    checkoutInFlight.current = false;
    const close = cleanupCheckout.current;
    cleanupCheckout.current = undefined;
    close?.();
  }, []);
  const stop = useCallback(() => {
    lifetime.current?.abort();
    stopConfirmationChecks();
    releaseCheckout();
  }, [releaseCheckout, stopConfirmationChecks]);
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
    const transaction = pendingTransaction.current ?? checkoutAttempt.current?.transactionId;
    const path = transaction
      ? `interviews/credit-wallet?transactionId=${transaction}`
      : "interviews/credit-wallet";
    setLoading(true);
    try {
      const result = interviewWalletSchema.parse((await request(path, { signal })).data);
      if (!current()) return;
      if (result.ownerId !== ownerId || result.mode !== mode) {
        denyAccess();
        return;
      }
      setWallet(result);
      if (
        transaction &&
        (pendingTransaction.current === transaction ||
          checkoutAttempt.current?.transactionId === transaction) &&
        (result.confirmation === "confirmed" || result.confirmation === "refunded")
      ) {
        pendingTransaction.current = null;
        writePendingCheckout(ownerId, mode, null);
        checkoutAttempt.current = null;
        writeCheckoutAttempt(ownerId, mode, null);
        stopConfirmationChecks();
        releaseCheckout();
        setOpening(false);
        setNotice(result.confirmation);
      } else if (transaction && pendingTransaction.current === transaction) {
        setNotice("confirming");
      } else {
        setNotice((previous) => (previous === "wallet" ? null : previous));
      }
      return result;
    } catch (error) {
      if (!current() || failed(error)) return;
      setWallet(null);
      setNotice("wallet");
    } finally {
      if (current()) setLoading(false);
    }
  }, [
    denyAccess,
    failed,
    isCurrent,
    mode,
    ownerId,
    releaseCheckout,
    request,
    stopConfirmationChecks,
  ]);

  const scheduleConfirmationChecks = useCallback(
    (transactionId: string) => {
      stopConfirmationChecks();
      const checks: { timer?: number } = {};
      confirmationChecks.current = checks;
      const schedule = (index: number) => {
        if (confirmationChecks.current !== checks) return;
        const delay = confirmationDelays[index];
        if (delay === undefined) {
          stopConfirmationChecks();
          return;
        }
        checks.timer = window.setTimeout(async () => {
          const currentTransaction =
            pendingTransaction.current ?? checkoutAttempt.current?.transactionId;
          if (!isCurrent() || currentTransaction !== transactionId) return;
          if (!document.hidden) await refresh();
          schedule(index + 1);
        }, delay);
      };
      schedule(0);
    },
    [isCurrent, refresh, stopConfirmationChecks],
  );

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    pendingTransaction.current ??= readPendingCheckout(ownerId, mode) ?? null;
    checkoutAttempt.current ??= readCheckoutAttempt(ownerId, mode) ?? null;
    const read = () => void refresh();
    read();
    const transaction = pendingTransaction.current ?? checkoutAttempt.current?.transactionId;
    if (transaction) scheduleConfirmationChecks(transaction);
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("focus", read);
      stop();
    };
  }, [mode, ownerId, refresh, scheduleConfirmationChecks, stop]);

  async function checkout() {
    const signal = lifetime.current?.signal;
    if (
      !wallet ||
      wallet.checkoutPaused ||
      !signal ||
      signal.aborted ||
      !isCurrent() ||
      checkoutInFlight.current ||
      pendingTransaction.current
    )
      return;
    const current = () => !signal.aborted && isCurrent();
    checkoutInFlight.current = true;
    const unlock = () => {
      checkoutInFlight.current = false;
      setOpening(false);
    };
    setOpening(true);
    setNotice(null);
    const attempt = (checkoutAttempt.current ??= {
      key: crypto.randomUUID(),
      reportSessionId: sessionId,
    });
    writeCheckoutAttempt(ownerId, mode, attempt);
    const attemptIsCurrent = () => current() && checkoutAttempt.current?.key === attempt.key;
    try {
      const result = interviewCheckoutSchema.parse(
        (
          await request("interviews/credit-checkout", {
            method: "POST",
            body: {
              expectedOwnerId: ownerId,
              expectedOffer: wallet.offer,
              ...(mode === "live" && { expectedMode: mode }),
            },
            idempotencyKey: attempt.key,
            signal,
          })
        ).data,
      );
      if (!attemptIsCurrent()) return;
      if (result.ownerId !== ownerId || result.mode !== mode) {
        denyAccess();
        return;
      }
      const reportSessionId = attempt.reportSessionId ?? sessionId;
      const boundAttempt = { ...attempt, reportSessionId, transactionId: result.transactionId };
      checkoutAttempt.current = boundAttempt;
      writeCheckoutAttempt(ownerId, mode, boundAttempt);
      rememberCheckoutReport(ownerId, mode, reportSessionId);
      onCheckoutLinked(reportSessionId);
      const close = await openPaddleCheckout(
        mode,
        wallet.clientToken,
        result.transactionId,
        attemptIsCurrent,
        (event) => {
          if (!attemptIsCurrent()) return;
          if (event === "checkout.completed") {
            if (pendingTransaction.current === result.transactionId) return;
            pendingTransaction.current = result.transactionId;
            writePendingCheckout(ownerId, mode, result.transactionId);
            setNotice("confirming");
            void refresh();
            scheduleConfirmationChecks(result.transactionId);
            return;
          }
          unlock();
          if (event === "checkout.error" && !pendingTransaction.current) setNotice("checkout");
          else void refresh();
        },
      );
      if (attemptIsCurrent()) cleanupCheckout.current = close;
      else close?.();
    } catch (error) {
      if (!attemptIsCurrent() || failed(error)) return;
      if (
        mode === "live" &&
        error instanceof ApplicationError &&
        error.code === "RF_NOT_CONFIGURED"
      ) {
        const checked = await refresh();
        if (!current()) return;
        if (checked?.checkoutPaused) {
          unlock();
          return;
        }
      }
      let changedOffer = false;
      if (error instanceof ApplicationError && error.code === "RF_CONFLICT") {
        // Refresh the offer and check any bound receipt before clearing the attempt.
        const checked = await refresh();
        if (!current()) return;
        if (!checked || checked.checkoutPaused || checkoutAttempt.current?.key !== attempt.key) {
          unlock();
          return;
        }
        checkoutAttempt.current = null;
        writeCheckoutAttempt(ownerId, mode, null);
        changedOffer = !sameInterviewCreditOffer(wallet.offer, checked.offer);
      }
      unlock();
      setNotice(changedOffer ? "offer" : "checkout");
    }
  }

  async function checkReceipt() {
    const signal = lifetime.current?.signal;
    const transactionId = pendingTransaction.current ?? checkoutAttempt.current?.transactionId;
    if (!signal || signal.aborted || checkingReceipt || !transactionId || !isCurrent()) return;
    const alive = () => !signal.aborted && isCurrent();
    const currentTransaction = () =>
      pendingTransaction.current ?? checkoutAttempt.current?.transactionId;
    setCheckingReceipt(true);
    setNotice((current) => (current === "receipt" ? null : current));
    try {
      const response = await request("interviews/credit-reconcile", {
        method: "POST",
        body: {
          expectedOwnerId: ownerId,
          transactionId,
          ...(mode === "live" && { expectedMode: mode }),
        },
        signal,
      });
      if (!alive() || currentTransaction() !== transactionId) return;
      const result = interviewReceiptCheckSchema.parse(response.data);
      if (result.ownerId !== ownerId || result.mode !== mode) {
        denyAccess();
        return;
      }
      await refresh();
    } catch (error) {
      if (alive() && currentTransaction() === transactionId && !failed(error)) setNotice("receipt");
    } finally {
      if (alive()) setCheckingReceipt(false);
    }
  }

  if (accessDenied) return null;

  const purchase = wallet && !wallet.checkoutPaused ? wallet : null;
  const amount = purchase
    ? formatCreditSubtotal(locale, purchase.offer.currency, purchase.offer.subtotalMinor)
    : "";

  const sandbox = mode === "sandbox";
  const heading = sandbox ? t("Sandbox report credits") : t("Report credits");

  return (
    <section className="notice interview-credit-wallet" aria-label={heading}>
      <h4>{heading}</h4>
      {wallet && (
        <>
          <p aria-live="polite">{t("Available credits: {count}", { count: wallet.available })}</p>
          {purchase ? (
            <>
              <p>
                {t("{count} credits for {amount} before any added tax", {
                  count: purchase.offer.credits,
                  amount,
                })}
              </p>
              <p className="muted">
                {sandbox
                  ? t("This is a test checkout. Use a Paddle test card.")
                  : t("Paddle shows your total, including applicable tax, before you pay.")}
              </p>
            </>
          ) : (
            <p className="muted">
              {t("You can use your existing credits while purchases are paused.")}
            </p>
          )}
          {wallet.available > 0 && (
            <p className="muted">
              {sandbox
                ? t(
                    "Your free allowance applies first. If it is exhausted, this report uses one test credit.",
                  )
                : t(
                    "Your free allowance applies first. If it is exhausted, this report uses one purchased credit.",
                  )}
            </p>
          )}
        </>
      )}
      {loading && !wallet && <p role="status">{t("Checking report credits…")}</p>}
      {notice && (
        <p role="status">
          {notice === "confirming" &&
            t("Paddle finished checkout. This balance updates when the payment is confirmed.")}
          {notice === "confirmed" &&
            (sandbox ? t("Your test purchase is confirmed.") : t("Your purchase is confirmed."))}
          {notice === "refunded" &&
            (sandbox
              ? t("Your test purchase was fully refunded.")
              : t("Your purchase was fully refunded."))}
          {notice === "receipt" && t("The payment could not be checked with Paddle. Try again.")}
          {notice === "wallet" && t("Credits could not be loaded. Refresh to try again.")}
          {notice === "checkout" &&
            (sandbox
              ? t("Test checkout could not open. Try again.")
              : t("Checkout could not open. Try again."))}
          {notice === "offer" &&
            t("The credit offer changed. Review the updated bundle before opening checkout again.")}
        </p>
      )}
      <div className="interview-actions">
        {purchase && (
          <button
            type="button"
            className="button secondary"
            disabled={
              busy || opening || loading || checkingReceipt || Boolean(pendingTransaction.current)
            }
            onClick={() => void checkout()}
          >
            {sandbox ? t("Open test checkout") : t("Open checkout")}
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
        {wallet?.confirmation === "pending" && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || loading || checkingReceipt}
            onClick={() => void checkReceipt()}
          >
            {checkingReceipt ? t("Checking payment with Paddle…") : t("Check payment with Paddle")}
          </button>
        )}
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
