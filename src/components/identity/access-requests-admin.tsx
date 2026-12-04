"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import type {
  AccessRequestClient,
  AccessRequestPage,
  AccessRequestRow,
} from "@/modules/identity/access-requests";
import "./access-requests.css";
const statusLabels = {
  pending: msg("Awaiting access review"),
  approved: msg("Workspace access approved"),
  rejected: msg("Access request rejected"),
};
const confirmations = {
  approve: {
    question: msg("Approve this address for a seven-day invitation and queue one email?"),
    label: msg("Approve and queue invitation"),
  },
  reject: {
    question: msg("Reject this request and remove its contact address?"),
    label: msg("Reject access request"),
  },
  retry: {
    question: msg("Delivery may already have reached the recipient. Queue another attempt?"),
    label: msg("Queue another invitation email"),
  },
};
const mailLabels: Record<AccessRequestRow["mailState"], string> = {
  none: msg("No invitation email queued"),
  queued: msg("Invitation email queued"),
  leased: msg("Preparing invitation email"),
  sending: msg("Sending invitation email"),
  retry: msg("Waiting for a safe email retry"),
  sent: msg("Invitation accepted by the mail server"),
  unknown: msg("Invitation delivery is uncertain"),
  failed: msg("Invitation email retry limit reached"),
  canceled: msg("Invitation email canceled"),
};
type Confirmation = { id: string; revision: number; kind: "approve" | "reject" | "retry" };
class ObsoleteAccessRequest extends Error {}
export function AccessRequestAdministration({
  client,
  onUnavailable,
}: {
  client: AccessRequestClient;
  onUnavailable?: () => void;
}) {
  const { t, fmt } = useI18n();
  const [page, setPage] = useState<AccessRequestPage | null>(null),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState<Confirmation | null>(null),
    [scope, setScope] = useState(0);
  const live = useRef(false),
    epoch = useRef(0),
    controllers = useRef(new Set<AbortController>()),
    lock = useRef<symbol | null>(null),
    unavailable = useRef(onUnavailable);
  unavailable.current = onUnavailable;
  const current = useCallback((stamp: number) => live.current && epoch.current === stamp, []);
  const reset = useCallback(() => {
    epoch.current++;
    setScope(epoch.current);
    for (const c of controllers.current) c.abort();
    controllers.current.clear();
    lock.current = null;
    setPage(null);
    setConfirm(null);
    setBusy(false);
    setLoading(false);
    setError("");
    return epoch.current;
  }, []);
  const run = useCallback(
    async <T,>(work: (signal: AbortSignal) => Promise<T>, stamp: number) => {
      if (!current(stamp)) throw new ObsoleteAccessRequest();
      const c = new AbortController();
      controllers.current.add(c);
      try {
        const result = await work(c.signal);
        if (!current(stamp) || c.signal.aborted) throw new ObsoleteAccessRequest();
        return result;
      } catch (e) {
        if (!current(stamp) || c.signal.aborted) throw new ObsoleteAccessRequest();
        throw e;
      } finally {
        controllers.current.delete(c);
      }
    },
    [current],
  );
  const failed = useCallback(
    (problem: unknown, stamp: number) => {
      if (!current(stamp)) return;
      reset();
      setError(
        problem instanceof ApplicationError
          ? problem.message
          : msg("Access request administration is temporarily unavailable."),
      );
      if (problem instanceof ApplicationError && [401, 403].includes(problem.status))
        unavailable.current?.();
    },
    [current, reset],
  );
  const reload = useCallback(async () => {
    if (!live.current) return;
    const stamp = reset();
    setLoading(true);
    try {
      const next = await run((signal) => client.list(undefined, signal), stamp);
      setPage(next);
    } catch (e) {
      failed(e, stamp);
    } finally {
      if (current(stamp)) setLoading(false);
    }
  }, [client, current, failed, reset, run]);
  useEffect(() => {
    live.current = true;
    void reload();
    const focus = () => void reload(),
      visible = () => {
        if (document.visibilityState === "visible") void reload();
      };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", visible);
    return () => {
      live.current = false;
      epoch.current++;
      for (const c of controllers.current) c.abort();
      controllers.current.clear();
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [reload]);
  async function perform(work: (stamp: number) => Promise<void>) {
    if (lock.current || !current(scope)) return;
    const operation = Symbol();
    lock.current = operation;
    setBusy(true);
    setError("");
    try {
      await work(scope);
    } catch (e) {
      failed(e, scope);
    } finally {
      if (lock.current === operation) {
        lock.current = null;
        if (current(scope)) setBusy(false);
      }
    }
  }
  return (
    <section
      className="section-block access-request-administration"
      aria-label={t("Visitor access requests")}
    >
      <h2>{t("Visitor access requests")}</h2>
      <p>
        {t(
          "Addresses are submitted by visitors and are verified only when they sign in. Approval creates a seven-day invitation and queues one email.",
        )}
      </p>
      <p className="muted">
        {t(
          "Rejected contact addresses are removed immediately. Other contact records are scheduled for deletion after 14 days.",
        )}
      </p>
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      <button className="button secondary" disabled={loading || busy} onClick={() => void reload()}>
        {t("Refresh access requests")}
      </button>
      {loading && <p role="status">{t("Loading access requests…")}</p>}
      {page && (
        <div key={scope} className="access-request-cards">
          {page.data.length === 0 && <p>{t("No visitor access requests.")}</p>}
          {page.data.map((row) => (
            <article className="panel access-request-card" key={row.id}>
              <h3 dir="ltr">{row.email ?? t("Contact address removed")}</h3>
              <p className="tag">{t(statusLabels[row.status])}</p>
              <p>
                {t("Requested {date}", { date: fmt.date(row.createdAt) })}
                {" · "}
                {t("Request expires {date}", { date: fmt.date(row.expiresAt) })}
              </p>
              {row.status === "approved" && (
                <>
                  <p>{t(mailLabels[row.mailState])}</p>
                  <p className="muted">
                    {t("Invitation email attempts: {n}/3", { n: row.mailAttempts })}
                  </p>
                  {row.invitationExpiresAt && (
                    <p>
                      {t("Invitation expires {date}", { date: fmt.date(row.invitationExpiresAt) })}
                    </p>
                  )}
                </>
              )}
              <div className="button-row">
                {row.status === "pending" && (
                  <>
                    <button
                      className="button secondary"
                      disabled={busy || loading}
                      onClick={() => {
                        if (current(scope))
                          setConfirm({ id: row.id, revision: row.revision, kind: "approve" });
                      }}
                    >
                      {t("Review approval")}
                    </button>
                    <button
                      className="button secondary"
                      disabled={busy || loading}
                      onClick={() => {
                        if (current(scope))
                          setConfirm({ id: row.id, revision: row.revision, kind: "reject" });
                      }}
                    >
                      {t("Review rejection")}
                    </button>
                  </>
                )}
                {row.status === "approved" &&
                  ["unknown", "failed"].includes(row.mailState) &&
                  row.mailAttempts < 3 && (
                    <button
                      className="button secondary"
                      disabled={busy || loading}
                      onClick={() => {
                        if (current(scope))
                          setConfirm({ id: row.id, revision: row.revision, kind: "retry" });
                      }}
                    >
                      {t("Review invitation email retry")}
                    </button>
                  )}
              </div>
              {confirm?.id === row.id && (
                <div
                  className="notice access-request-confirm"
                  role="group"
                  aria-label={t("Confirm access request action")}
                >
                  <p>{t(confirmations[confirm.kind].question)}</p>
                  <div className="button-row">
                    <button
                      className="button primary"
                      disabled={busy || loading}
                      onClick={() =>
                        void perform(async (stamp) => {
                          const input = {
                            expectedOwnerId: page.ownerId,
                            expectedRevision: confirm.revision,
                          };
                          await run(
                            (signal) =>
                              confirm.kind === "retry"
                                ? client.retryMail(row.id, input, signal)
                                : client.review(
                                    row.id,
                                    { ...input, decision: confirm.kind },
                                    signal,
                                  ),
                            stamp,
                          );
                          await reload();
                        })
                      }
                    >
                      {t(confirmations[confirm.kind].label)}
                    </button>
                    <button
                      className="button secondary"
                      disabled={busy || loading}
                      onClick={() => {
                        if (current(scope)) setConfirm(null);
                      }}
                    >
                      {t("Cancel")}
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
          {page.nextCursor && (
            <button
              className="button secondary"
              disabled={busy || loading}
              onClick={() =>
                void perform(async (stamp) => {
                  const next = await run((signal) => client.list(page.nextCursor!, signal), stamp);
                  if (next.ownerId !== page.ownerId) {
                    await reload();
                    return;
                  }
                  setPage({ ...next, data: [...page.data, ...next.data] });
                })
              }
            >
              {t("Load older access requests")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
