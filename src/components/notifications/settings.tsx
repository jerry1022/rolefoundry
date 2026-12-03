"use client";
import { useEffect, useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { notificationState, type NotificationState } from "@/modules/notifications/model";
const request = createBrowserTransport();
export function NotificationSettings() {
  const { t, locale, fmt } = useI18n();
  const [state, setState] = useState<NotificationState | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    request("notifications/")
      .then((r) => {
        if (active) setState(notificationState.parse(r.data));
      })
      .catch(() => {
        if (active)
          setStatus(msg("Email reminder settings could not be loaded. Sign in and try again."));
      });
    return () => {
      active = false;
    };
  }, []);
  const save = async () => {
    if (!state) return;
    setBusy(true);
    setStatus("");
    try {
      const { revision, history: _history, ...input } = state;
      const result = await request("notifications/", {
        method: "PATCH",
        body: { ...input, locale, expectedRevision: revision },
      });
      setState(notificationState.parse(result.data));
      setStatus(msg("Email reminder preferences saved."));
    } catch {
      setStatus(msg("Email reminder settings could not be saved. Refresh activity and try again."));
    } finally {
      setBusy(false);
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
      {state && (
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
                    onChange={(e) => setState({ ...state, [key]: e.target.checked })}
                  />{" "}
                  {t(label)}
                </label>
              </p>
            ))}
          </fieldset>
          <button className="button secondary" disabled={busy} onClick={() => void save()}>
            {busy ? t("Loading…") : t("Save email preferences")}
          </button>
          <p>
            {t(
              "Dates use your saved follow-ups. Job expiry dates are not treated as application deadlines. New roles cover the published catalog, without personalized matching.",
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
