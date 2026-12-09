"use client";
import { useEffect, useRef, useState } from "react";
import { useDraftFields } from "../ui/use-draft-fields";
import { msg, useI18n } from "@/lib/i18n";
import type { Application, FollowUpInput, FollowUpEdit } from "@/modules/applications/model";
import {
  followUpAnchor,
  interviewPreparationInput,
  localDateInput,
  localInputToUtc,
} from "@/modules/applications/record-state";
import { followUpCalendar } from "@/modules/applications/calendar";
import "./follow-ups.css";
type FollowUp = Application["followUps"][number];
type Props = {
  record: Application;
  busy: boolean;
  onDirtyChange: (dirty: boolean) => void;
  targetId?: string;
  onAdd: (input: FollowUpInput) => Promise<boolean>;
  onEdit: (id: string, input: FollowUpEdit) => Promise<boolean>;
  onRemove: (id: string, revision: number) => Promise<boolean>;
};
function InterviewPreparationTime({
  disabled,
  onApply,
}: {
  disabled: boolean;
  onApply: (due: string) => void;
}) {
  const { t } = useI18n();
  const [interview, setInterview] = useState("");
  const [lead, setLead] = useState("120");
  const [invalid, setInvalid] = useState(false);
  return (
    <details>
      <summary>{t("Plan a reminder before an interview")}</summary>
      <form
        className="application-follow-up-form"
        onSubmit={(event) => {
          event.preventDefault();
          const due = interviewPreparationInput(interview, Number(lead));
          setInvalid(!due);
          if (due) onApply(due);
        }}
      >
        <fieldset disabled={disabled}>
          <label>
            {t("Interview start in your device timezone")}
            <input
              type="datetime-local"
              required
              value={interview}
              onChange={(event) => {
                setInterview(event.target.value);
                setInvalid(false);
              }}
            />
          </label>
          <label>
            {t("Time before the interview")}
            <select
              aria-label={t("Time before the interview")}
              value={lead}
              onChange={(event) => {
                setLead(event.target.value);
                setInvalid(false);
              }}
            >
              <option value="30">{t("30 minutes before")}</option>
              <option value="120">{t("2 hours before")}</option>
              <option value="1440">{t("24 hours before")}</option>
            </select>
          </label>
          <button className="button secondary" disabled={!interview}>
            {t("Use this reminder time")}
          </button>
        </fieldset>
        {invalid && (
          <p role="alert">
            {t("Choose an interview time and interval that give a valid future reminder.")}
          </p>
        )}
      </form>
    </details>
  );
}

function TaskForm({
  revision,
  item,
  busy,
  planInterviewReminder,
  onSave,
  onCancel,
  onDirtyChange,
}: {
  revision: number;
  item?: FollowUp;
  busy: boolean;
  planInterviewReminder?: boolean;
  onSave: (input: FollowUpEdit) => Promise<boolean>;
  onCancel?: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useI18n();
  const dueField = useRef<HTMLInputElement>(null);
  const [{ title, due, completed }, edit] = useDraftFields(
    {
      title: item?.title ?? "",
      due: item ? localDateInput(item.dueAt) : "",
      completed: item?.completed ?? false,
    },
    onDirtyChange,
  );
  const [baseline, setBaseline] = useState(revision),
    [invalid, setInvalid] = useState("");
  const pristine = !item && !title && !due;
  useEffect(() => {
    if (pristine) setBaseline(revision);
  }, [revision, pristine]);
  const stale = baseline !== revision;
  const followUpForm = (
    <form
      className="application-follow-up-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const dueAt = localInputToUtc(due);
        if (!dueAt) {
          setInvalid(msg("Choose an existing date and time in your device timezone."));
          return;
        }
        if (await onSave({ expectedRevision: baseline, title, dueAt, completed })) {
          if (!item) edit({ title: "", due: "", completed: false });
          setInvalid("");
        }
      }}
    >
      {stale && (
        <div className="notice" role="status">
          {t("The record changed. Review the current tasks before saving this draft.")}{" "}
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => setBaseline(revision)}
          >
            {t("Use latest revision for this draft")}
          </button>
        </div>
      )}
      {invalid && <p role="alert">{t(invalid)}</p>}
      <fieldset disabled={busy || stale}>
        <label>
          {t("Next step")}
          <input
            id={item ? undefined : followUpAnchor("new")}
            aria-label={item ? t("Edit next step") : t("Next step")}
            required
            maxLength={200}
            value={title}
            onChange={(event) => edit({ title: event.target.value })}
          />
        </label>
        <label>
          {t("Due date and time")}
          <input
            ref={dueField}
            type="datetime-local"
            aria-label={item ? t("Edit due date and time") : t("Due date and time")}
            required
            min="2000-01-01T00:00"
            max="2100-12-31T23:59"
            value={due}
            onChange={(event) => edit({ due: event.target.value })}
          />
        </label>
        {item && (
          <label className="check-row">
            <input
              type="checkbox"
              checked={completed}
              onChange={(event) => edit({ completed: event.target.checked })}
            />
            {t("Completed")}
          </label>
        )}
        <button className="button secondary">
          {item ? t("Save follow-up") : t("Add follow-up")}
        </button>
        {onCancel && (
          <button className="button secondary" type="button" onClick={onCancel}>
            {t("Cancel follow-up edit")}
          </button>
        )}
      </fieldset>
    </form>
  );
  return (
    <>
      {planInterviewReminder && (
        <InterviewPreparationTime
          disabled={busy || stale}
          onApply={(due) => {
            edit({ title: title.trim() ? title : t("Prepare for the interview"), due });
            setInvalid("");
            dueField.current?.focus();
          }}
        />
      )}
      {followUpForm}
    </>
  );
}
export function FollowUps({
  record,
  busy,
  targetId,
  onAdd,
  onEdit,
  onRemove,
  onDirtyChange,
}: Props) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<string | null>(null),
    [removing, setRemoving] = useState<string | null>(null);
  const drafts = useRef({ add: false, edit: false });
  function reportDirty(form: "add" | "edit", dirty: boolean) {
    drafts.current[form] = dirty;
    onDirtyChange(drafts.current.add || drafts.current.edit);
  }
  function changeEditing(id: string | null) {
    if (
      drafts.current.edit &&
      !window.confirm(t("Your application changes have not been saved. Leave this draft?"))
    )
      return;
    setEditing(id);
    setRemoving(null);
  }
  const seenTarget = useRef<string | null>(null);
  const section = useRef<HTMLElement>(null);
  const selectedTask = useRef<HTMLLIElement>(null);
  const targetAvailable = record.followUps.some((item) => item.id === targetId);
  useEffect(() => {
    if (!targetId || seenTarget.current === targetId) return;
    seenTarget.current = targetId;
    (selectedTask.current ?? section.current)?.focus();
  }, [targetId]);
  function download(item: FollowUp) {
    const body = followUpCalendar(
      record,
      item.id,
      t("A personal job-search follow-up, not an employer meeting invitation."),
    );
    const url = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `rolefoundry-reminder-${item.id}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section
      className="panel application-follow-up-section"
      aria-label={t("Follow-up tasks")}
      ref={section}
      tabIndex={targetId && !targetAvailable ? -1 : undefined}
    >
      <h3>{t("Next actions")}</h3>
      <p className="muted">
        {t(
          "Dates use your device timezone and are stored in UTC. These are private reminders on this page; no email or calendar messages are sent.",
        )}
      </p>
      <p className="muted">
        {t(
          "Download an open reminder to import into your calendar. The file includes its title, company and due time; later edits do not sync.",
        )}
      </p>
      {targetId && !targetAvailable && (
        <p role="status" className="notice">
          {t("This follow-up is unavailable. Review the current tasks for this application.")}
        </p>
      )}
      {!record.followUps.length && <p>{t("No next action recorded.")}</p>}
      <ul className="application-follow-ups">
        {record.followUps.map((item) => (
          <li
            key={item.id}
            id={followUpAnchor(item.id)}
            ref={item.id === targetId ? selectedTask : undefined}
            tabIndex={-1}
          >
            {editing === item.id ? (
              <TaskForm
                revision={record.revision}
                item={item}
                busy={busy}
                onCancel={() => changeEditing(null)}
                onDirtyChange={(dirty) => reportDirty("edit", dirty)}
                onSave={async (input) => {
                  const ok = await onEdit(item.id, input);
                  if (ok) setEditing(null);
                  return ok;
                }}
              />
            ) : (
              <>
                <strong>{item.title}</strong>
                <p>
                  <time dateTime={item.dueAt}>{new Date(item.dueAt).toLocaleString()}</time> ·{" "}
                  {item.completed ? t("Completed") : t("Open")}
                  {!item.completed && Date.parse(item.dueAt) < Date.now()
                    ? ` · ${t("Overdue")}`
                    : ""}
                </p>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => changeEditing(item.id)}
                >
                  {t("Edit follow-up")}
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setRemoving(item.id)}
                >
                  {t("Remove follow-up")}
                </button>
                {!item.completed && (
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() => download(item)}
                  >
                    {t("Download calendar reminder")}
                  </button>
                )}
                {removing === item.id && (
                  <div role="group" aria-label={t("Confirm follow-up removal")}>
                    <p>{t("Remove this follow-up?")}</p>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={async () => {
                        if (await onRemove(item.id, record.revision)) setRemoving(null);
                      }}
                    >
                      {t("Confirm follow-up removal")}
                    </button>
                    <button className="button secondary" onClick={() => setRemoving(null)}>
                      {t("Keep follow-up")}
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {record.followUps.length < 50 && (
        <TaskForm
          revision={record.revision}
          busy={busy}
          planInterviewReminder={record.stage === "Interview"}
          onDirtyChange={(dirty) => reportDirty("add", dirty)}
          onSave={(input) =>
            onAdd({
              expectedRevision: input.expectedRevision,
              title: input.title,
              dueAt: input.dueAt,
            })
          }
        />
      )}
    </section>
  );
}
