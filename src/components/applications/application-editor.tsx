"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { applicationWorkSampleId } from "@/modules/applications/record-state";
import { applicationStages } from "@/modules/applications/model";
import type { Application, EditInput, ResumeChoicePage } from "@/modules/applications/model";
type Props = {
  record: Application;
  choices: ResumeChoicePage;
  busy: boolean;
  onMoreResumes: () => void;
  onSave: (input: EditInput) => Promise<boolean>;
  onDirtyChange: (id: string, ownerId: string, dirty: boolean) => void;
};
export function ApplicationEditor({
  record,
  choices,
  busy,
  onMoreResumes,
  onSave,
  onDirtyChange,
}: Props) {
  const { t } = useI18n();
  const workSample = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const url = new URL(location.href);
    const target = url.searchParams.getAll("application");
    if (
      url.hash === `#${applicationWorkSampleId}` &&
      target.length === 1 &&
      target[0] === record.id
    ) {
      workSample.current?.focus({ preventScroll: true });
      workSample.current?.scrollIntoView({ block: "start" });
    }
  }, [record.id]);
  const initial = () => ({
    expectedRevision: record.revision,
    stage: record.stage,
    note: record.note,
    resumeVersionId: record.resume?.id ?? null,
    confirmationReference: record.confirmationReference,
  });
  const [draft, setDraft] = useState<EditInput>(initial),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(initial());
  }, [record.revision, dirty]); // A dirty draft keeps its original optimistic baseline.
  useEffect(
    () => () => onDirtyChange(record.id, record.ownerId, false),
    [record.id, record.ownerId, onDirtyChange],
  );
  const stale = draft.expectedRevision !== record.revision;
  const reset = () => {
    setDraft(initial());
    setDirty(false);
    onDirtyChange(record.id, record.ownerId, false);
  };
  function change(value: Partial<EditInput>) {
    setDirty(true);
    onDirtyChange(record.id, record.ownerId, true);
    setDraft((current) => ({ ...current, ...value }));
  }
  const options = [...choices.data];
  if (record.resume && !options.some((item) => item.id === record.resume!.id))
    options.unshift(record.resume);
  return (
    <section className="panel application-editor" aria-label={t("Edit tracked role")}>
      <h3>{t("Record your progress")}</h3>
      <p className="muted">
        {t(
          "Stages are your own report. Saving here sends no application or message. No response does not mean rejection.",
        )}
      </p>
      {stale && (
        <div className="notice" role="status">
          {t("This record changed. Your unsaved draft is retained.")}{" "}
          <button type="button" className="button secondary" disabled={busy} onClick={reset}>
            {t("Load latest saved fields")}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() =>
              setDraft((current) => ({
                ...current,
                expectedRevision: record.revision,
                resumeVersionId: record.resume?.id ?? null,
              }))
            }
          >
            {t("Keep draft for review on latest revision")}
          </button>
        </div>
      )}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await onSave(draft)) {
            setDirty(false);
            onDirtyChange(record.id, record.ownerId, false);
          }
        }}
      >
        <fieldset disabled={busy || stale}>
          <label>
            {t("Stage")}
            <select
              aria-label={t("Application stage")}
              value={draft.stage}
              onChange={(event) => change({ stage: event.target.value as EditInput["stage"] })}
            >
              {applicationStages
                .filter((stage) => record.stage !== "Closed" || stage === "Closed")
                .map((stage) => (
                  <option key={stage} value={stage}>
                    {t(stage)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t("Private note")}
            <textarea
              aria-label={t("Application note")}
              rows={5}
              maxLength={4000}
              value={draft.note}
              onChange={(event) => change({ note: event.target.value })}
            />
          </label>
          <label>
            {t("Submission reference (optional)")}
            <input
              aria-label={t("Submission reference")}
              maxLength={300}
              value={draft.confirmationReference ?? ""}
              onChange={(event) => change({ confirmationReference: event.target.value || null })}
            />
          </label>
          <p className="muted">
            {t("This is a private reference you supply; it is not independent confirmation.")}
          </p>
          <label>
            {t("Private work sample link (optional)")}
            <input
              type="url"
              id={applicationWorkSampleId}
              ref={workSample}
              maxLength={2048}
              value={
                (draft.workSampleUrl === undefined ? record.workSampleUrl : draft.workSampleUrl) ??
                ""
              }
              onChange={(event) => change({ workSampleUrl: event.target.value.trim() || null })}
            />
          </label>
          <p className="muted">
            {t(
              "Save the HTTPS link to a project or practice result you want to revisit for this application.",
            )}
          </p>
          {record.workSampleUrl && (
            <a
              className="text-link"
              href={record.workSampleUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Open saved work sample")}
            </a>
          )}
          <label>
            {t("Confirmed resume version")}
            <select
              aria-label={t("Confirmed resume version")}
              value={draft.resumeVersionId ?? ""}
              onChange={(event) => change({ resumeVersionId: event.target.value || null })}
            >
              <option value="">{t("No version selected")}</option>
              {options.map((item) => (
                <option value={item.id} key={item.id}>
                  {t("{filename} · version {version}", {
                    filename: item.filename,
                    version: item.version,
                  })}
                </option>
              ))}
            </select>
          </label>
          {choices.nextCursor && (
            <button type="button" className="button secondary" onClick={onMoreResumes}>
              {t("Show more resume versions")}
            </button>
          )}
          <button className="button primary" disabled={!dirty}>
            {t("Save application record")}
          </button>
        </fieldset>
      </form>
      <p className="muted">
        {t("Deleting that source removes this link. Tracking keeps no copy of its statements.")}
      </p>
    </section>
  );
}
