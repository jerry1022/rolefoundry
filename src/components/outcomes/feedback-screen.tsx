"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { InterviewWarmupLink } from "../interview/warmup-link";
import type { FeedbackClient } from "@/modules/outcomes/ports";
import { ApplicationError } from "@/modules/platform/errors";
import {
  interviewFeedbackInput,
  type InterviewFeedbackInput,
  type InterviewFeedbackRecord,
  type InterviewFeedbackEdit,
  type FeedbackPracticeInput,
} from "@/modules/outcomes/feedback";
import { questionIds } from "@/modules/interview/model";
import "./preparation.css";
import { WarmupDraftImport } from "./warmup-draft-import";
import { practiceFileFeedbackDraft } from "@/modules/outcomes/portable-review";
const categories = {
  project: msg("Project and impact"),
  retrieval: msg("Retrieval and grounding"),
  evaluation: msg("Evaluation and testing"),
  safety: msg("Safety and tool use"),
  collaboration: msg("Collaboration and decisions"),
};
const initial: InterviewFeedbackInput = {
  company: "",
  title: "",
  question: "",
  originalAnswer: "",
  feedback: "",
  interviewDate: null,
  origin: "practice",
};
export function FeedbackScreen({ client }: { client: FeedbackClient }) {
  const { t } = useI18n();
  const [records, setRecords] = useState<InterviewFeedbackRecord[]>([]),
    [draftOwner, setDraftOwner] = useState<string | null>(null),
    [importedWarmup, setImportedWarmup] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [input, setInput] = useState(initial),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const owner = useRef<string | null>(null),
    live = useRef(true),
    locked = useRef(false),
    generation = useRef(0),
    keys = useRef(new Map<string, string>()),
    opened = useRef(false);
  const clear = useCallback(() => {
    setDraftOwner(null);
    setImportedWarmup(false);
    setRecords([]);
    setSelected(null);
    setInput(initial);
    keys.current.clear();
  }, []);
  const fail = useCallback(
    (e: unknown) => {
      if (!live.current) return;
      if (e instanceof ApplicationError && [401, 403].includes(e.status)) {
        clear();
        owner.current = null;
      }
      setError(
        e instanceof ApplicationError
          ? e.message
          : msg("Preparation is unavailable. Your draft has not been submitted."),
      );
    },
    [clear],
  );
  const load = useCallback(async () => {
    if (locked.current) return;
    const stamp = ++generation.current;
    try {
      const page = await client.list();
      if (!live.current || stamp !== generation.current) return;
      if (owner.current && owner.current !== page.ownerId) clear();
      owner.current = page.ownerId;
      setDraftOwner(page.ownerId);
      setRecords(page.data);
      setError("");
      if (!opened.current) {
        opened.current = true;
        const id = new URLSearchParams(location.search).get("record");
        if (page.data.some((r) => r.id === id)) setSelected(id);
      }
    } catch (e) {
      if (stamp === generation.current) fail(e);
    }
  }, [client, clear, fail]);
  useEffect(() => {
    live.current = true;
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      generation.current++;
      window.removeEventListener("focus", focus);
    };
  }, [load]);
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  function select(record: InterviewFeedbackRecord) {
    setSelected(record.id);
    const url = new URL(location.href);
    url.searchParams.set("record", record.id);
    history.replaceState(null, "", url);
  }
  function accept(record: InterviewFeedbackRecord) {
    if (record.ownerId !== owner.current) {
      clear();
      throw new ApplicationError(
        "RF_UNAUTHORIZED",
        401,
        msg("Your account changed. Refresh the private tracker."),
      );
    }
    setRecords((current) => [record, ...current.filter((r) => r.id !== record.id)]);
    select(record);
  }
  const change = (value: Partial<InterviewFeedbackInput>) =>
    setInput((current) => ({ ...current, ...value }));
  const record = records.find((r) => r.id === selected);
  return (
    <div className="preparation-workspace">
      <PageHeading
        eyebrow={t("Mock interview")}
        title={t("Interview feedback loop")}
        description={t(
          "Record a question you encountered, compare your answers and turn the next attempt into focused practice.",
        )}
        action={
          <Link className="button secondary" href="/applications/">
            {t("Applications")}
          </Link>
        }
      />
      <p className="notice">
        {t(
          "These are your own notes, not verified employer feedback. Saving notes or creating practice sends nothing to an employer or AI provider.",
        )}
      </p>
      {error && !owner.current && <InterviewWarmupLink />}
      {error && (
        <p role="alert" className="notice">
          {t(error)} {!owner.current && <Link href="/account/">{t("Account & privacy")}</Link>}
        </p>
      )}
      {owner.current && (
        <WarmupDraftImport
          key={owner.current}
          ownerId={owner.current}
          busy={busy}
          onApply={(draft, expectedOwner) => {
            if (busy || locked.current || owner.current !== expectedOwner) return false;
            if (
              Object.entries(input).some(
                ([key, value]) => key !== "origin" && value !== null && value !== "",
              ) &&
              !window.confirm(t("Replace the current unsaved note with this warm-up draft?"))
            )
              return false;
            setInput(practiceFileFeedbackDraft(draft, t));
            setDraftOwner(expectedOwner);
            setImportedWarmup(true);
            return true;
          }}
        />
      )}
      <div className="preparation-columns">
        <section className="panel">
          <h2>{t("Record an interview question")}</h2>
          {importedWarmup && (
            <div className="notice">
              <p>
                {t(
                  "Imported warm-ups are practice notes. Review the form and save only when you choose.",
                )}
              </p>
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setInput(initial);
                  setImportedWarmup(false);
                }}
              >
                {t("Discard imported draft")}
              </button>
            </div>
          )}
          <label>
            {t("Role title")}
            <input
              maxLength={200}
              value={input.title}
              disabled={busy}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label>
            {t("Company")}
            <input
              maxLength={200}
              value={input.company}
              disabled={busy}
              onChange={(e) => change({ company: e.target.value })}
            />
          </label>
          <label>
            {t("Record source")}
            <select
              aria-label={t("Record source")}
              value={input.origin}
              disabled={busy || importedWarmup}
              onChange={(e) =>
                change({ origin: e.target.value as InterviewFeedbackInput["origin"] })
              }
            >
              <option value="practice">{t("Practice or self-reflection")}</option>
              <option value="real">{t("Actual interview (my notes)")}</option>
            </select>
          </label>
          <label>
            {t("Interview date (optional)")}
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={input.interviewDate ?? ""}
              disabled={busy}
              onChange={(e) => change({ interviewDate: e.target.value || null })}
            />
          </label>
          <label>
            {t("Question as you recorded it")}
            <textarea
              aria-label={t("Question as you recorded it")}
              rows={4}
              maxLength={2000}
              value={input.question}
              disabled={busy}
              onChange={(e) => change({ question: e.target.value })}
            />
          </label>
          <label>
            {t("Your original answer (optional)")}
            <textarea
              aria-label={t("Your original answer (optional)")}
              rows={4}
              maxLength={4000}
              value={input.originalAnswer}
              disabled={busy}
              onChange={(e) => change({ originalAnswer: e.target.value })}
            />
          </label>
          <label>
            {t("Feedback you recorded (optional)")}
            <textarea
              aria-label={t("Feedback you recorded (optional)")}
              rows={4}
              maxLength={4000}
              value={input.feedback}
              disabled={busy}
              onChange={(e) => change({ feedback: e.target.value })}
            />
          </label>
          <p className="muted">
            {t(
              "The source question and notes stay fixed. Add later reflection separately, or create a corrected record.",
            )}
          </p>
          {input.originalAnswer.length > 4000 && (
            <p role="status" className="notice">
              {t(
                "Shorten the imported answer to 4,000 characters before saving. The full text remains in your file.",
              )}
            </p>
          )}
          {input.feedback.length > 4000 && (
            <p role="status" className="notice">
              {t(
                "Shorten the imported reflection to 4,000 characters before saving. The full text remains in your file.",
              )}
            </p>
          )}
          <button
            className="button primary"
            disabled={
              busy ||
              !owner.current ||
              !draftOwner ||
              draftOwner !== owner.current ||
              input.originalAnswer.length > 4000 ||
              input.feedback.length > 4000
            }
            onClick={() =>
              void run(async () => {
                if (!draftOwner || owner.current !== draftOwner)
                  throw new ApplicationError(
                    "RF_UNAUTHORIZED",
                    401,
                    msg("Your account changed. Refresh the private tracker."),
                  );
                const parsed = interviewFeedbackInput.safeParse(input);
                if (!parsed.success)
                  throw new ApplicationError(
                    "RF_INVALID_INPUT",
                    400,
                    msg("Enter a role title and the question you recorded."),
                  );
                const encoded = JSON.stringify(parsed.data),
                  key = keys.current.get(encoded) ?? crypto.randomUUID();
                keys.current.set(encoded, key);
                accept(await client.create(parsed.data, key, draftOwner));
                setInput(initial);
                setImportedWarmup(false);
              })
            }
          >
            {t("Save recorded question")}
          </button>
        </section>
        <aside className="panel">
          <h2>{t("Your recorded questions")}</h2>
          <button className="button secondary" disabled={busy} onClick={() => void load()}>
            {t("Refresh")}
          </button>
          <ul className="preparation-saved">
            {records.map((r) => (
              <li key={r.id}>
                <button className="button secondary" disabled={busy} onClick={() => select(r)}>
                  {r.title}
                  <span className="muted">{r.question}</span>
                  <small>
                    {r.origin === "real"
                      ? t("Actual interview (my notes)")
                      : t("Practice or self-reflection")}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {record && (
        <FeedbackEditor
          key={record.id}
          record={record}
          busy={busy}
          save={async (value) => {
            let ok = false;
            await run(async () => {
              accept(await client.edit(record.id, value));
              ok = true;
            });
            return ok;
          }}
          practice={async (value) => {
            await run(async () => {
              const encoded = JSON.stringify({ id: record.id, value }),
                key = keys.current.get(encoded) ?? crypto.randomUUID();
              keys.current.set(encoded, key);
              const result = await client.practice(record.id, value, key);
              accept(result.record);
              keys.current.delete(encoded);
            });
          }}
          remove={() =>
            void run(async () => {
              await client.remove(record.id, record.revision);
              setRecords((current) => current.filter((r) => r.id !== record.id));
              setSelected(null);
              const url = new URL(location.href);
              url.searchParams.delete("record");
              history.replaceState(null, "", url);
            })
          }
        />
      )}
    </div>
  );
}
function FeedbackEditor({
  record,
  busy,
  save,
  practice,
  remove,
}: {
  record: InterviewFeedbackRecord;
  busy: boolean;
  save: (value: InterviewFeedbackEdit) => Promise<boolean>;
  practice: (value: FeedbackPracticeInput) => Promise<void>;
  remove: () => void;
}) {
  const { t, locale } = useI18n();
  const initial = () => ({
    expectedRevision: record.revision,
    reflection: record.reflection,
    nextAnswer: record.nextAnswer,
    reviewed: record.reviewed,
  });
  const [draft, setDraft] = useState<InterviewFeedbackEdit>(initial),
    [dirty, setDirty] = useState(false),
    [confirm, setConfirm] = useState(false),
    [category, setCategory] = useState<FeedbackPracticeInput["questionId"]>("evaluation"),
    [level, setLevel] = useState<FeedbackPracticeInput["level"]>("mid"),
    [hours, setHours] = useState(1);
  useEffect(() => {
    if (!dirty) setDraft(initial());
  }, [record.revision, dirty]);
  const change = (p: Partial<InterviewFeedbackEdit>) => {
    setDirty(true);
    setDraft((current) => ({ ...current, ...p }));
  };
  return (
    <section className="panel preparation-result">
      <h2>
        {record.title} · {record.company}
      </h2>
      <p className="tag">
        {record.origin === "real"
          ? t("Actual interview (my notes)")
          : t("Practice or self-reflection")}
        {record.interviewDate ? ` · ${record.interviewDate}` : ""}
      </p>
      <blockquote style={{ whiteSpace: "pre-wrap" }}>{record.question}</blockquote>
      <div className="preparation-evidence">
        <article>
          <h3>{t("Original recorded answer")}</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>
            {record.originalAnswer || t("Original answer not recorded.")}
          </p>
        </article>
        <article>
          <h3>{t("Recorded feedback")}</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{record.feedback || t("No feedback recorded.")}</p>
        </article>
      </div>
      {draft.expectedRevision !== record.revision && (
        <p className="notice">
          {t("This record changed. Your unsaved draft is retained.")}{" "}
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => {
              setDraft(initial());
              setDirty(false);
            }}
          >
            {t("Load latest saved fields")}
          </button>
        </p>
      )}
      <label>
        {t("Reflection and next action")}
        <textarea
          aria-label={t("Reflection and next action")}
          rows={4}
          maxLength={3000}
          value={draft.reflection}
          disabled={busy}
          onChange={(e) => change({ reflection: e.target.value })}
        />
      </label>
      <label>
        {t("Next answer draft")}
        <textarea
          aria-label={t("Next answer draft")}
          rows={6}
          maxLength={4000}
          value={draft.nextAnswer}
          disabled={busy}
          onChange={(e) => change({ nextAnswer: e.target.value })}
        />
      </label>
      <label className="preparation-check">
        <input
          type="checkbox"
          checked={draft.reviewed}
          disabled={busy}
          onChange={(e) => change({ reviewed: e.target.checked })}
        />
        {t("I reviewed these notes and my next answer.")}
      </label>
      <button
        className="button primary"
        disabled={busy || draft.expectedRevision !== record.revision}
        onClick={async () => {
          if (await save(draft)) setDirty(false);
        }}
      >
        {t("Save reflection")}
      </button>
      <h3>{t("Practice this recorded question")}</h3>
      <p>
        {t(
          "The selected question stays verbatim in the mock interview. Other questions are practice prompts. Original recorded answers and feedback notes are not copied into the AI request.",
        )}
      </p>
      <label>
        {t("Practice category")}
        <select
          aria-label={t("Practice category")}
          value={category}
          disabled={busy}
          onChange={(e) => setCategory(e.target.value as FeedbackPracticeInput["questionId"])}
        >
          {questionIds.map((id) => (
            <option key={id} value={id}>
              {t(categories[id])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Practice level")}
        <select
          aria-label={t("Practice level")}
          value={level}
          disabled={busy}
          onChange={(e) => setLevel(e.target.value as FeedbackPracticeInput["level"])}
        >
          <option value="junior">{t("Junior")}</option>
          <option value="mid">{t("Mid-level")}</option>
          <option value="senior">{t("Senior")}</option>
        </select>
      </label>
      <label>
        {t("Weekly practice hours")}
        <input
          type="number"
          min={1}
          max={10}
          step={1}
          value={hours}
          disabled={busy}
          onChange={(e) => setHours(Number(e.target.value))}
        />
      </label>
      <p className="muted">
        {t(
          "Request AI feedback inside the linked mock interview under your existing interview consent and allowance. Its report includes practice and course recommendations.",
        )}
      </p>
      <button
        className="button primary"
        disabled={busy || hours < 1 || hours > 10}
        onClick={() =>
          void practice({
            expectedRevision: record.revision,
            questionId: category,
            locale,
            level,
            weeklyHours: hours,
          })
        }
      >
        {t("Create linked practice")}
      </button>
      <h3>{t("Compare linked practice answers")}</h3>
      {record.practices.map((p) => (
        <article className="panel" key={p.id}>
          <Link className="button secondary" href={`/interviews/?session=${p.id}`}>
            {t("Open linked mock interview")}
          </Link>
          <p style={{ whiteSpace: "pre-wrap" }}>{p.answer || t("No practice answer saved yet.")}</p>
          {p.reviews.length ? (
            p.reviews.map((review, i) => (
              <div key={i}>
                <h4>{t("AI review of this practice answer")}</h4>
                <blockquote>{review.quote}</blockquote>
                {review.strength && <p>{review.strength}</p>}
                {review.improvement && <p>{review.improvement}</p>}
                {review.practice && <p>{review.practice}</p>}
              </div>
            ))
          ) : (
            <p className="muted">{t("No AI review saved for this practice yet.")}</p>
          )}
        </article>
      ))}
      <div className="button-row">
        <button className="button secondary" disabled={busy} onClick={() => setConfirm(true)}>
          {t("Delete feedback record")}
        </button>
      </div>
      {confirm && (
        <div className="notice">
          <p>{t("Delete these notes and all linked practice sessions, answers and reports?")}</p>
          <button className="button primary" disabled={busy} onClick={remove}>
            {t("Confirm deletion")}
          </button>
          <button className="button secondary" onClick={() => setConfirm(false)}>
            {t("Cancel")}
          </button>
        </div>
      )}
    </section>
  );
}
