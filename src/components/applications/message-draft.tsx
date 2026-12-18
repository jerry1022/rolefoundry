"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { useI18n, msg } from "@/lib/i18n";
import type { Application } from "@/modules/applications/model";
import {
  recruiterMessage,
  hasMessageNamePlaceholder,
  interviewTimingLimit,
  type RecruiterMessage,
  type MessageLanguage,
  type MessagePurpose,
} from "@/modules/applications/message-draft";

/** Mounted inside the selected record's key; record/owner removal discards this local draft. */
export function RecruiterMessageDraft({
  record,
  busy,
  onDirtyChange,
  targetFields,
}: {
  record: Pick<Application, "title" | "company" | "stage" | "workSampleUrl">;
  targetFields?: ReactNode;
  busy: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t, locale } = useI18n(),
    placeholderId = useId(),
    bodyField = useRef<HTMLTextAreaElement>(null),
    generated = useRef<RecruiterMessage | null>(null);
  const [language, setLanguage] = useState<MessageLanguage | null>(null),
    [draft, setDraft] = useState<RecruiterMessage | null>(null),
    [purpose, setPurpose] = useState<MessagePurpose>("status"),
    [timings, setTimings] = useState({ confirm: "", reschedule: "" }),
    [selectedSampleUrl, setSelectedSampleUrl] = useState<string | null>(null),
    [notice, setNotice] = useState("");
  const chosen = language ?? locale,
    eligible = ["Saved", "Applied", "Interview"].includes(record.stage),
    hasName = !!draft && hasMessageNamePlaceholder(draft.body),
    stale = !!draft && draft.stage !== record.stage,
    staleSample =
      draft?.workSampleUrl &&
      draft.workSampleUrl !== record.workSampleUrl &&
      draft.body.includes(draft.workSampleUrl);
  const timingPurpose =
    record.stage === "Interview" && (purpose === "confirm" || purpose === "reschedule")
      ? purpose
      : null;
  function matchesGenerated(message: RecruiterMessage) {
    const original = generated.current;
    return original?.subject === message.subject && original.body === message.body;
  }
  function confirmDiscard() {
    return (
      !draft ||
      matchesGenerated(draft) ||
      window.confirm(t("Discard your edits to this recruiter message?"))
    );
  }
  function generate() {
    const value = recruiterMessage(record, chosen, {
      purpose,
      interviewTiming: timingPurpose ? timings[timingPurpose] : undefined,
      workSampleUrl:
        selectedSampleUrl === record.workSampleUrl ? (selectedSampleUrl ?? undefined) : undefined,
    });
    if (!value || !confirmDiscard()) return;
    generated.current = value;
    onDirtyChange(false);
    setLanguage(chosen);
    setDraft(value);
    setNotice("");
  }
  function change(fields: Partial<Pick<RecruiterMessage, "subject" | "body">>) {
    if (!draft) return;
    const next = { ...draft, ...fields };
    setDraft(next);
    onDirtyChange(!matchesGenerated(next));
    setNotice("");
  }
  async function copy() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.body);
      setNotice(msg("Message copied. Review the recipient and text before sending it yourself."));
    } catch {
      setNotice(msg("Could not copy. Select the message text and copy it manually."));
      bodyField.current?.focus();
      bodyField.current?.select();
    }
  }
  function download() {
    if (!draft) return;
    const url = URL.createObjectURL(
        new Blob([draft.subject + "\n\n" + draft.body], { type: "text/plain;charset=utf-8" }),
      ),
      link = document.createElement("a");
    link.href = url;
    link.download = "recruiter-message.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const editor = (
    <>
      {targetFields ? (
        <>
          <fieldset disabled={!!draft}>{targetFields}</fieldset>
          {draft && (
            <p className="muted">{t("Clear the draft to change the job or application stage.")}</p>
          )}
        </>
      ) : (
        <>
          <summary>
            <strong>{t("Recruiter message draft")}</strong>
          </summary>
          <p className="muted">
            {t(
              "Create an editable inquiry or follow-up from the saved role and your reported stage. Notes and resume content are excluded. Copy or download before reloading or switching records; drafts are not saved automatically.",
            )}
          </p>
        </>
      )}
      {eligible ? (
        <>
          <label>
            {t("Message language")}
            <select
              aria-label={t("Message language")}
              value={chosen}
              disabled={busy}
              onChange={(e) => setLanguage(e.target.value as MessageLanguage)}
            >
              <option value="en">English</option>
              <option value="zh-TW">繁體中文</option>
              <option value="ja">日本語</option>
            </select>
          </label>
          {record.stage === "Interview" && (
            <label>
              {t("Message purpose")}
              <select
                value={purpose}
                disabled={busy}
                onChange={(event) => setPurpose(event.target.value as MessagePurpose)}
              >
                <option value="status">{t("Ask about next steps")}</option>
                <option value="confirm">{t("Confirm the interview time")}</option>
                <option value="reschedule">{t("Ask to reschedule the interview")}</option>
                <option value="thanks">{t("Thank them after the interview")}</option>
              </select>
            </label>
          )}
          {timingPurpose && (
            <label>
              {timingPurpose === "confirm"
                ? t("Interview time and time zone")
                : t("Available times and time zone")}
              <input
                value={timings[timingPurpose]}
                maxLength={interviewTimingLimit}
                disabled={busy}
                onChange={(event) =>
                  setTimings({ ...timings, [timingPurpose]: event.target.value })
                }
              />
            </label>
          )}
          {record.workSampleUrl && (
            <label>
              <input
                type="checkbox"
                checked={selectedSampleUrl === record.workSampleUrl}
                disabled={busy}
                onChange={(event) =>
                  setSelectedSampleUrl(event.target.checked ? record.workSampleUrl : null)
                }
              />{" "}
              {t("Include the saved work sample link")}
            </label>
          )}
          {draft && (
            <p className="muted">
              {t("Creating a new draft replaces the edited subject and message below.")}
            </p>
          )}
          <button
            className={targetFields ? "button primary" : "button secondary"}
            disabled={
              busy ||
              !record.title.trim() ||
              !record.company.trim() ||
              Boolean(timingPurpose && !timings[timingPurpose].trim())
            }
            onClick={generate}
          >
            {draft ? t("Replace message draft") : t("Create message draft")}
          </button>
        </>
      ) : (
        <p>
          {t("New message drafts are available for preparation, applied and interview stages.")}
        </p>
      )}
      {draft && (
        <>
          {stale && (
            <p className="notice" role="status">
              {t(
                "The reported application stage changed. Review this message before using it; your edits were retained.",
              )}
            </p>
          )}
          {staleSample && (
            <p className="notice" role="status">
              {t(
                "The saved work sample link changed. Review the link in your draft before sending.",
              )}
            </p>
          )}
          <p className="muted">
            {t("Verify the names, facts and recipient before using this draft.")}
          </p>
          <label>
            {t("Message subject")}
            <input
              aria-label={t("Message subject")}
              value={draft.subject}
              maxLength={600}
              disabled={busy}
              onChange={(e) => change({ subject: e.target.value })}
            />
          </label>
          <label>
            {t("Recruiter message")}
            <textarea
              aria-label={t("Recruiter message")}
              ref={bodyField}
              rows={10}
              value={draft.body}
              maxLength={8000}
              disabled={busy}
              aria-describedby={hasName ? placeholderId : undefined}
              onChange={(e) => change({ body: e.target.value })}
            />
          </label>
          {hasName && (
            <p className="notice" role="status" id={placeholderId}>
              {t("Replace the name placeholder in the message before using it.")}
            </p>
          )}
          <div className="button-row">
            <button
              className="button secondary"
              disabled={busy || !draft.body.trim()}
              onClick={() => void copy()}
            >
              {t("Copy message")}
            </button>
            <button
              className="button secondary"
              disabled={busy || !draft.body.trim()}
              onClick={download}
            >
              {t("Download message draft")}
            </button>
            <button
              className="button secondary"
              disabled={busy}
              onClick={() => {
                if (!confirmDiscard()) return;
                generated.current = null;
                onDirtyChange(false);
                setDraft(null);
                setLanguage(null);
                setPurpose("status");
                setTimings({ confirm: "", reschedule: "" });
                setSelectedSampleUrl(null);
                setNotice("");
              }}
            >
              {t("Clear message draft")}
            </button>
          </div>
        </>
      )}
      {notice && (
        <p role="status" className="notice">
          {t(notice)}
        </p>
      )}
    </>
  );
  return targetFields ? (
    editor
  ) : (
    <details className="panel application-message-draft">{editor}</details>
  );
}
