"use client";
import { useRef, useState } from "react";
import type { ImportAdminClient } from "@/modules/ingestion/ports";
import type { ImportReview } from "@/modules/ingestion/model";
import { importReviewHref } from "@/modules/ingestion/review-link";
import { jobDraftSchema } from "@/modules/jobs/model";
import { courseDraftSchema } from "@/modules/learning/model";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { RequirementTagReview } from "./requirement-tag-review";
import { ImportDraftEditor } from "./draft-editor";
import { EditorialDraftFile } from "./editorial-draft-file";
import { TableScroll } from "../ui/table-scroll";
function display(value: unknown, absent: string) {
  if (value === null || value === undefined) return absent;
  return typeof value === "string" ? value : JSON.stringify(value);
}
export function ImportReviewPanel({
  initial,
  client,
  onChanged,
  onDenied,
  onNext,
  onDefer,
  nextBusy = false,
}: {
  initial: ImportReview;
  client: ImportAdminClient;
  onChanged: () => Promise<void>;
  onDenied: () => void;
  onNext?: () => void;
  onDefer?: () => void;
  nextBusy?: boolean;
}) {
  const { t } = useI18n();
  const [review, setReview] = useState(initial),
    [draft, setDraft] = useState(initial.normalized.candidate),
    [targetId, setTargetId] = useState(initial.normalized.targetId || ""),
    [reason, setReason] = useState(""),
    [allowNew, setAllowNew] = useState(false),
    [busy, setBusy] = useState(false),
    [decisionSaved, setDecisionSaved] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const lock = useRef(false),
    pending = useRef<{ payload: string; key: string } | null>(null);
  const editable = !decisionSaved && ["pending", "unchanged"].includes(review.state),
    row = review.normalized,
    current =
      review.sourceCurrent &&
      review.dictionaryCurrent &&
      review.targetCurrent &&
      review.sourceLatest;
  function accept(next: ImportReview) {
    setReview(next);
    setDraft(next.normalized.candidate);
    setTargetId(next.normalized.targetId || "");
    setAllowNew(false);
  }
  async function perform(work: () => Promise<void>) {
    if (lock.current || nextBusy) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (error) {
      setError(
        error instanceof ApplicationError
          ? error.message
          : msg("The review could not be saved. Your edits are still here."),
      );
      if (error instanceof ApplicationError && [401, 403].includes(error.status)) onDenied();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function decide(decision: "publish" | "reject" | "close" | "confirm") {
    if (!reason.trim()) {
      setError(msg("Explain this review decision before saving."));
      return;
    }
    let metadata: Record<string, unknown> | null = null;
    if (decision === "publish") {
      const parsed =
        review.kind === "jobs"
          ? jobDraftSchema.safeParse(draft)
          : courseDraftSchema.safeParse(draft);
      if (!parsed.success) {
        const issues = parsed.error.issues
          .slice(0, 5)
          .map((issue) => `${issue.path.join(" / ")}: ${issue.message}`)
          .join("; ");
        setError(t("Check the reviewed metadata: {issues}", { issues }));
        return;
      }
      metadata = parsed.data;
    }
    const input = {
        expectedRevision: review.revision,
        decision,
        draft: metadata,
        reason: reason.trim(),
        allowNewDuplicate: allowNew,
      },
      payload = JSON.stringify(input);
    if (pending.current?.payload !== payload)
      pending.current = { payload, key: crypto.randomUUID() };
    const receipt = await client.decide(review.id, input, pending.current.key);
    pending.current = null;
    setDecisionSaved(true);
    // A saved decision is acknowledged before refreshing; a refresh failure never suggests retrying publication blindly.
    setMessage(
      t("Saved {decision}. Publication reference: {id}", {
        decision: receipt.decision,
        id: receipt.id,
      }),
    );
    try {
      await Promise.all([client.review(review.id).then(accept), onChanged()]);
    } catch (error) {
      setError(msg("Decision saved. The review could not be refreshed."));
      if (error instanceof ApplicationError && [401, 403].includes(error.status)) onDenied();
    }
  }
  return (
    <section className="panel section-block" aria-label={t("Import record review")}>
      <h3>{t("Review source record {id}", { id: row.externalId })}</h3>
      <p>
        {t("Preview {version}", { version: review.previewVersion })} · {review.state} ·{" "}
        {review.kind}
      </p>
      <p className="muted">
        {t("Source ID: {id}.", { id: review.sourceId })}{" "}
        {review.sourceUrl ? (
          <a href={review.sourceUrl} target="_blank" rel="noopener noreferrer">
            {t("Open original source")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        ) : (
          t("The original source link is unavailable under the current source settings.")
        )}
      </p>
      <p>
        <a
          className="text-link"
          href={(process.env.NEXT_PUBLIC_BASE_PATH || "") + importReviewHref(review.id)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Open direct review link")}
        </a>
      </p>
      {review.linkedPublishedJobId && (
        <p className="notice">
          {t("This source record is linked to a published role.")}{" "}
          <a
            className="text-link"
            href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/roles/${review.linkedPublishedJobId}/`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("View published role details")}
          </a>
        </p>
      )}
      {editable && !current && (
        <div className="notice" role="status">
          {t(
            "This preview needs attention: {reasons}. Rebuild a current preview before publishing. Superseded rows can only be rejected.",
            {
              reasons: [
                !review.sourceCurrent && t("source permissions or settings changed"),
                !review.dictionaryCurrent && t("skill dictionary changed"),
                !review.targetCurrent && t("catalog target changed"),
                !review.sourceLatest && t("a newer source batch supersedes this row"),
              ]
                .filter(Boolean)
                .join("; "),
            },
          )}
        </div>
      )}
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      {message && <p role="status">{t(message)}</p>}
      {review.publication && (
        <p>
          {t("Recorded decision: {decision} · reference {id}", {
            decision: review.publication.decision,
            id: review.publication.id,
          })}{" "}
          · {review.publication.createdAt}
        </p>
      )}
      <details open>
        <summary>{t("Source changes ({count})", { count: row.changes.length })}</summary>
        <TableScroll label={t("Source changes")}>
          <table>
            <thead>
              <tr>
                <th>{t("Field")}</th>
                <th>{t("Previous value")}</th>
                <th>{t("Source proposal")}</th>
              </tr>
            </thead>
            <tbody>
              {row.changes.map((change, index) => (
                <tr key={index}>
                  <th>
                    {change.field} · {change.operation}
                  </th>
                  <td style={{ overflowWrap: "anywhere" }}>
                    {display(change.before, t("Unknown / absent"))}
                  </td>
                  <td style={{ overflowWrap: "anywhere" }}>
                    {display(change.after, t("Unknown / absent"))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </details>
      {!!row.issues.length && (
        <ul>
          {row.issues.map((issue, index) => (
            <li key={index}>
              {issue.code} · {issue.field}
              {issue.blocking ? ` · ${t("needs correction")}` : ""}
            </li>
          ))}
        </ul>
      )}
      {!!row.unmappedSkills.length && (
        <p>
          {t("Unmapped source skills: {skills}. Review canonical mappings before publishing.", {
            skills: row.unmappedSkills.join(", "),
          })}
        </p>
      )}
      {editable && (
        <fieldset disabled={busy || nextBusy} className="profile-form-fields">
          <label>
            {t("Catalog target")}
            <select
              className="text-input"
              aria-label={t("Import catalog target")}
              value={targetId}
              onChange={(event) => setTargetId(event.target.value)}
            >
              <option value="">{t("Create a separate catalog record")}</option>
              {[...new Set([...(row.targetId ? [row.targetId] : []), ...row.candidateIds])].map(
                (id) => (
                  <option key={id} value={id}>
                    {id === row.targetId ? t("Current linked record") : t("Potential duplicate")} ·{" "}
                    {id}
                  </option>
                ),
              )}
            </select>
          </label>
          <p className="muted">
            {t(
              "Choosing a target takes effect only after rebuilding the preview. Rebuilding or reloading replaces unsaved editorial edits with the new source proposal.",
            )}
          </p>
          <button
            type="button"
            className="button secondary"
            disabled={!review.sourceLatest}
            onClick={() =>
              void perform(async () => {
                accept(
                  await client.rebase(review.id, {
                    expectedRevision: review.revision,
                    targetId: targetId || null,
                  }),
                );
                setMessage(msg("Rebuilt preview. Review the new differences before deciding."));
              })
            }
          >
            {t("Rebuild preview and discard unsaved edits")}
          </button>
          {row.state === "active" && (
            <details open>
              <summary>{t("Reviewed publication metadata")}</summary>
              {current &&
                review.kind === "jobs" &&
                typeof row.candidate?.canonicalKey === "string" &&
                review.sourceUrl && (
                  <EditorialDraftFile
                    key={review.previewId}
                    review={{
                      id: review.id,
                      previewVersion: review.previewVersion,
                      sourceUrl: review.sourceUrl,
                      canonicalKey: row.candidate.canonicalKey,
                    }}
                    onApply={setDraft}
                  />
                )}
              {current && review.kind === "jobs" && (
                <RequirementTagReview
                  key={review.previewId}
                  requirements={draft.requirements}
                  onChange={(requirements) => setDraft({ ...draft, requirements })}
                />
              )}
              <ImportDraftEditor
                kind={review.kind}
                draft={draft}
                proposal={row.candidate}
                onChange={setDraft}
              />
            </details>
          )}
          {row.candidateIds.length > 0 && row.targetId === null && (
            <label>
              <input
                type="checkbox"
                checked={allowNew}
                onChange={(event) => setAllowNew(event.target.checked)}
              />
              {t("I reviewed the possible duplicates and intend to create a separate record.")}
            </label>
          )}
          <label>
            {t("Review decision reason")}
            <textarea
              className="text-input"
              aria-label={t("Import decision reason")}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="button-row">
            {row.state === "active" && (
              <button
                type="button"
                className="button"
                disabled={!current || targetId !== (row.targetId || "")}
                onClick={() => void perform(() => decide("publish"))}
              >
                {t("Publish reviewed metadata")}
              </button>
            )}
            {row.state === "active" && row.disposition === "unchanged" && (
              <button
                type="button"
                className="button secondary"
                disabled={!current}
                onClick={() => void perform(() => decide("confirm"))}
              >
                {t("Confirm unchanged record")}
              </button>
            )}
            {row.state === "closed" && (
              <button
                type="button"
                className="button"
                disabled={!current}
                onClick={() => void perform(() => decide("close"))}
              >
                {t("Confirm explicit source closure")}
              </button>
            )}
            <button
              type="button"
              className="button secondary"
              onClick={() => void perform(() => decide("reject"))}
            >
              {t("Reject source proposal")}
            </button>
          </div>
        </fieldset>
      )}
      <div className="button-row">
        {decisionSaved && onNext && (
          <button
            className="button primary"
            type="button"
            disabled={busy || nextBusy}
            onClick={onNext}
          >
            {t("Review next opening")}
          </button>
        )}
        {editable && onDefer && (
          <button
            className="button secondary"
            type="button"
            disabled={busy || nextBusy}
            onClick={() => {
              const edited =
                draft !== row.candidate || targetId !== (row.targetId || "") || reason.trim() || allowNew;
              if (
                edited &&
                !window.confirm(t("Review this opening later and discard its unsaved edits?"))
              ) return;
              onDefer();
            }}
          >
            {t("Review this opening later")}
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={busy || nextBusy}
          onClick={() =>
            void perform(async () => {
              accept(await client.review(review.id));
              setMessage(msg("Reloaded saved preview; unsaved edits were discarded."));
            })
          }
        >
          {t("Reload review and discard unsaved edits")}
        </button>
      </div>
    </section>
  );
}
