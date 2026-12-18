"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { applicationStages } from "@/modules/applications/model";
import {
  browserDay,
  browserProgressSchema,
  dueBrowserRoles,
  setBrowserProgress,
  weekAfter,
  type BrowserRole,
  type BrowserProgress,
} from "./browser-roles";
import styles from "./browser-role-list.module.css";

export function useBrowserDay() {
  const [today, setToday] = useState(() => browserDay());
  useEffect(() => {
    const update = () => setToday(browserDay());
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return today;
}

export function BrowserAgenda({ roles, today }: { roles: BrowserRole[]; today: string }) {
  const { t } = useI18n();
  const tracked = roles.filter((role) => role.progress);
  if (!tracked.length) return null;
  const due = dueBrowserRoles(roles, today);
  const interviews = tracked.filter((role) => role.progress?.stage === "Interview");
  return (
    <div className={styles.agenda}>
      <strong>{t("Tracking {count} applications", { count: tracked.length })}</strong>
      <span>{t("Interview stage · {count}", { count: interviews.length })}</span>
      {due.length ? (
        <button
          type="button"
          className="text-link"
          onClick={() => {
            const panel = document.getElementById("progress-" + due[0].id);
            if (panel instanceof HTMLDetailsElement) {
              panel.open = true;
              panel.querySelector("summary")?.focus();
              panel.scrollIntoView({ block: "center" });
            }
          }}
        >
          {t("Follow-ups due · {count} · Review oldest", { count: due.length })}
        </button>
      ) : (
        <span>{t("No follow-ups due today")}</span>
      )}
    </div>
  );
}

export function BrowserProgressEditor({ role, today }: { role: BrowserRole; today: string }) {
  const { t } = useI18n();
  const panel = useRef<HTMLDetailsElement>(null);
  const progress = role.progress;
  const [editing, setEditing] = useState<BrowserRole | null>(null);
  const due = progress?.followUp;
  return (
    <details
      onToggle={(event) => setEditing(event.currentTarget.open ? role : null)}
      ref={panel}
      className={styles.progress}
      id={"progress-" + role.id}
    >
      <summary>
        {progress ? t(progress.stage) : t("Track application")}
        <span className="sr-only"> · {role.title}</span>
        {due && (
          <span className={due <= today ? styles.due : styles.later}>
            {due < today
              ? t("Overdue")
              : due === today
                ? t("Follow up today")
                : t("Follow up on {date}", { date: due })}
            {due < today && " · " + due}
          </span>
        )}
      </summary>
      {progress && (progress.stage === "Applied" || progress.stage === "Interview") && (
        <Link className="text-link" prefetch={false} href={"/follow-up/#role=" + role.id}>
          {t("Write a follow-up email")}
        </Link>
      )}
      {editing && (
        <ProgressForm
          role={editing}
          today={today}
          onSaved={() => {
            if (panel.current) {
              panel.current.open = false;
              panel.current.querySelector("summary")?.focus();
            }
          }}
        />
      )}
    </details>
  );
}

function ProgressForm({
  role,
  today,
  onSaved,
}: {
  role: BrowserRole;
  today: string;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const progress = role.progress;
  const [stage, setStage] = useState<BrowserProgress["stage"]>(progress?.stage ?? "Applied");
  const [applied, setApplied] = useState(progress?.applied ?? (progress ? "" : today));
  const [followUp, setFollowUp] = useState(progress?.followUp ?? "");
  const [failure, setFailure] = useState(false);
  const reviewing = stage !== "Closed";
  const dateApplied = stage !== "Saved" && applied ? applied : undefined;
  const invalid = !!(
    dateApplied &&
    (dateApplied > today || (reviewing && followUp && followUp < dateApplied))
  );
  function save(next?: BrowserProgress) {
    const changed = setBrowserProgress(role, next);
    setFailure(!changed);
    if (changed) onSaved();
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const next = browserProgressSchema.safeParse({
          stage,
          applied: dateApplied,
          followUp: reviewing && followUp ? followUp : undefined,
        });
        if (!invalid && next.success) save(next.data);
        else setFailure(true);
      }}
    >
      <p>
        {t(
          "Anyone using this browser can see these dates and stages. No account sync or automatic messages.",
        )}
      </p>
      <label>
        {t("Application stage")}
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value as BrowserProgress["stage"])}
        >
          {applicationStages.map((s) => (
            <option key={s} value={s}>
              {t(s)}
            </option>
          ))}
        </select>
      </label>
      {stage !== "Saved" && (
        <label>
          {t("Date applied")}
          <input
            type="date"
            value={applied}
            max={today}
            onChange={(e) => setApplied(e.target.value)}
          />
        </label>
      )}
      {reviewing && (
        <>
          <label>
            {t("Next follow-up date")}
            <input
              type="date"
              value={followUp}
              min={dateApplied}
              max="9999-12-31"
              onChange={(e) => setFollowUp(e.target.value)}
            />
          </label>
          <div className="button-row">
            <button
              type="button"
              className="text-link"
              onClick={() => setFollowUp(weekAfter(today))}
            >
              {t("One week from today")}
            </button>
            {followUp && (
              <button type="button" className="text-link" onClick={() => setFollowUp("")}>
                {t("Clear follow-up date")}
              </button>
            )}
          </div>
        </>
      )}
      {invalid && (
        <p role="alert">
          {t("The application date cannot be in the future or after the follow-up date.")}
        </p>
      )}
      {failure && (
        <p role="alert">
          {t("Could not save progress. Check browser storage and reopen the saved role.")}
        </p>
      )}
      <div className="button-row">
        <button type="submit" disabled={invalid} className="button primary">
          {t("Save progress")}
        </button>
        {progress && (
          <button
            type="button"
            className="text-link"
            onClick={() => {
              if (window.confirm(t("Delete dates and stage but keep the saved role?"))) save();
            }}
          >
            {t("Clear progress")}
          </button>
        )}
      </div>
      {stage !== "Closed" && (
        <Link
          prefetch={false}
          className="text-link"
          href={stage === "Saved" ? "/prepare/?job=" + role.id : "/warmup/?job=" + role.id}
        >
          {stage === "Saved" ? t("Prepare for this role") : t("Practice for this role")}
        </Link>
      )}
    </form>
  );
}
