"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { notificationView, type NotificationView } from "@/modules/notifications/model";
import { GuardedLink as Link } from "../ui/navigation-guard";
const request = createBrowserTransport();
export function NotificationSettings({ ownerId }: { ownerId: string }) {
  const { t, locale, fmt } = useI18n();
  const [state, setState] = useState<NotificationView | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const epoch = useRef(0),
    live = useRef(false),
    lock = useRef<symbol | null>(null),
    controllers = useRef(new Set<AbortController>());
  const current = (stamp: number) => live.current && epoch.current === stamp;
  const readView = (data: unknown) => {
    const result = notificationView.parse(data);
    if (result.ownerId !== ownerId) throw Error("Notification owner changed");
    return result;
  };
  useEffect(() => {
    live.current = true;
    const stamp = ++epoch.current,
      controller = new AbortController();
    controllers.current.add(controller);
    setState(null);
    setStatus("");
    setBusy(false);
    lock.current = null;
    request("notifications/", { signal: controller.signal })
      .then((r) => {
        if (current(stamp)) setState(readView(r.data));
      })
      .catch(() => {
        if (current(stamp) && !controller.signal.aborted) {
          setState(null);
          setStatus(msg("Email reminder settings could not be loaded. Sign in and try again."));
        }
      })
      .finally(() => controllers.current.delete(controller));
    return () => {
      live.current = false;
      epoch.current++;
      for (const pending of controllers.current) pending.abort();
      controllers.current.clear();
      lock.current = null;
    };
  }, [ownerId]);
  const save = async () => {
    if (!state || state.ownerId !== ownerId || lock.current || !live.current) return;
    const stamp = epoch.current,
      operation = Symbol(),
      controller = new AbortController();
    lock.current = operation;
    controllers.current.add(controller);
    setBusy(true);
    setStatus("");
    try {
      const {
        revision,
        ownerId: _owner,
        history: _history,
        radarSearchOptions: _options,
        ...input
      } = state;
      const result = await request("notifications/", {
        method: "PATCH",
        signal: controller.signal,
        body: { ...input, locale, expectedRevision: revision, expectedOwnerId: ownerId },
      });
      if (current(stamp) && !controller.signal.aborted) {
        setState(readView(result.data));
        setStatus(msg("Email reminder preferences saved."));
      }
    } catch {
      if (current(stamp) && !controller.signal.aborted) {
        setState(null);
        setStatus(
          msg("Email reminder settings could not be saved. Refresh activity and try again."),
        );
      }
    } finally {
      controllers.current.delete(controller);
      if (lock.current === operation) {
        lock.current = null;
        if (current(stamp)) setBusy(false);
      }
    }
  };
  return (
    <section id="email-reminders" className="panel">
      <h2>{t("Background email reminders")}</h2>
      <p>
        {t(
          "Receive a daily summary at your verified email, even when this site is closed. Messages contain counts and a workspace link. Turn it off here at any time.",
        )}
      </p>
      {!state && !status && <p role="status">{t("Loading…")}</p>}
      {state?.ownerId === ownerId && (
        <>
          <fieldset disabled={busy}>
            <legend>{t("Email reminder preferences")}</legend>
            {(
              [
                ["enabled", msg("Enable daily email summary")],
                ["followups", msg("Due and overdue follow-ups")],
                ["jobChanges", msg("Changes to tracked jobs")],
                ["newJobs", msg("New published roles since enabling")],
              ] as const
            ).map(([key, label]) => (
              <p key={key}>
                <label>
                  <input
                    type="checkbox"
                    checked={state[key]}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setState({
                        ...state,
                        [key]: checked,
                        ...(key === "newJobs" && checked && state.radarSearchIds
                          ? { radarSearchIds: [] }
                          : {}),
                      });
                    }}
                  />{" "}
                  {t(label)}
                </label>
              </p>
            ))}
          </fieldset>
          {state.radarSearchOptions && (
            <fieldset disabled={busy}>
              <legend>{t("Match my saved job searches")}</legend>
              <p>
                {t(
                  "Subscribe to saved searches for new matching roles. Choosing a search switches off the all-roles option.",
                )}
              </p>
              {state.radarSearchOptions.map(({ id, name }) => (
                <p key={id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={state.radarSearchIds?.includes(id) ?? false}
                      onChange={(e) => {
                        const ids = state.radarSearchIds ?? [];
                        setState({
                          ...state,
                          newJobs: false,
                          radarSearchIds: e.target.checked
                            ? [...ids, id]
                            : ids.filter((item) => item !== id),
                        });
                      }}
                    />{" "}
                    {name}
                  </label>
                </p>
              ))}
              {!state.radarSearchOptions.length && (
                <Link href="/radar/#saved-radar-searches">{t("Save a search in job radar")}</Link>
              )}
            </fieldset>
          )}
          <button className="button secondary" disabled={busy} onClick={() => void save()}>
            {busy ? t("Loading…") : t("Save email preferences")}
          </button>
          <p>
            {t(
              "Dates use your saved follow-ups. The all-roles option covers the published catalog. Saved-search alerts reuse your radar filters.",
            )}
          </p>
          {!!state.history.length && (
            <>
              <h3>{t("Recent email activity")}</h3>
              <ul>
                {state.history.map((d) => (
                  <li key={d.id}>
                    {fmt.date(d.createdAt)} ·{" "}
                    {t(
                      {
                        queued: msg("Email queued"),
                        claimed: msg("Email queued"),
                        sending: msg("Email sending"),
                        accepted: msg("Accepted by mail server"),
                        unknown: msg("Delivery uncertain; not resent"),
                        canceled: msg("Email canceled"),
                        failed: msg("Email failed"),
                      }[d.state],
                    )}
                  </li>
                ))}
              </ul>
              <p>{t("Mail server acceptance does not confirm inbox delivery.")}</p>
            </>
          )}
        </>
      )}
      {status && <p role="status">{t(status)}</p>}
    </section>
  );
}
