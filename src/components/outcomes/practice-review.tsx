"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { GuardedLink, useNavigationCheck } from "../ui/navigation-guard";
import { PageHeading } from "../ui/page-heading";
import {
  parseWarmupDraft,
  warmupDraftMaxBytes,
  warmupFieldLabels,
  warmupCheckLabels,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";
import {
  practiceReviewCommentLimit,
  practiceReviewLabels,
  serializePracticeReview,
  type PortablePracticeReview,
} from "@/modules/outcomes/portable-review";
import "./practice-review.css";
import { PastePracticeJson } from "./paste-practice-json";

const empty = () => ({ clarity: "", evidence: "", next: "" });
export function PracticeReview() {
  const { t, locale } = useI18n();
  const [source, setSource] = useState<PortableWarmup | null>(null),
    [comments, setComments] = useState(empty),
    [reading, setReading] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [downloaded, setDownloaded] = useState(false);
  const live = useRef(true),
    epoch = useRef(0),
    work = useRef(false),
    currentComments = useRef(comments);
  currentComments.current = comments;
  work.current = source !== null || Object.values(comments).some(Boolean);
  const confirmLeave = () =>
    !work.current ||
    window.confirm(
      t(
        "Leave this review? The file and comments in this page will be cleared. Download your review first if you want to keep it.",
      ),
    );
  useNavigationCheck(confirmLeave);
  useLayoutEffect(() => {
    live.current = true;
    setReady(true);
    return () => {
      live.current = false;
      epoch.current++;
    };
  }, []);
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (!work.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  const invalidDraft = msg("Choose a valid RoleFoundry warm-up JSON file of 64 KiB or less.");
  function showDraft(draft: PortableWarmup) {
    setSource(draft);
    const next = empty();
    setComments(next);
    currentComments.current = next;
    work.current = true;
    setDownloaded(false);
    setError("");
  }

  function clear() {
    if (!confirmLeave()) return;
    epoch.current++;
    setReading(false);
    setSource(null);
    setComments(empty());
    work.current = false;
    setDownloaded(false);
    setError("");
  }
  function download(asText: boolean) {
    if (!source || !Object.values(comments).some((v) => v.trim())) return;
    try {
      const review: PortablePracticeReview = {
        format: "rolefoundry-practice-review",
        version: 1,
        locale,
        warmup: source,
        comments,
      };
      // Validate the same bounded contract for both formats; preserve all user text.
      const json = serializePracticeReview(review);
      const text = [
        t("Reader feedback (unverified)"),
        source.question,
        ...(source.role ? [`${source.role.title} · ${source.role.company}`] : []),
        ...Object.entries(warmupFieldLabels).map(
          ([key, label]) => `${t(label)}\n${source.fields[key as keyof typeof warmupFieldLabels]}`,
        ),
        t("Original self-review"),
        ...warmupCheckLabels.map(
          (label, i) => `${source.checked.includes(i) ? "[x]" : "[ ]"} ${t(label)}`,
        ),
        ...Object.entries(practiceReviewLabels).map(
          ([key, label]) => `${t(label)}\n${comments[key as keyof typeof practiceReviewLabels]}`,
        ),
        t(
          "These comments are personal observations, not verified employer feedback or a hiring score.",
        ),
      ].join("\n\n");
      const url = URL.createObjectURL(
        new Blob([asText ? text : json], {
          type: asText ? "text/plain;charset=utf-8" : "application/json;charset=utf-8",
        }),
      );
      const link = document.createElement("a");
      try {
        link.href = url;
        link.download = `rolefoundry-practice-review.${asText ? "txt" : "json"}`;
        document.body.appendChild(link);
        link.click();
        setDownloaded(true);
        setError("");
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setError(
        msg("The review could not be downloaded. Keep this page open and review your entries."),
      );
    }
  }
  return (
    <div className="practice-review">
      <PageHeading
        eyebrow={t("Interview warm-up")}
        title={t("Review a practice answer")}
        description={t(
          "Help someone make their next answer clearer, more specific and better supported.",
        )}
        action={
          <GuardedLink className="button secondary" href="/warmup/">
            {t("Interview warm-up")}
          </GuardedLink>
        }
      />
      <section className="panel">
        <h2>{t("A private file handoff")}</h2>
        <ol>
          <li>
            {t(
              "Ask the person for the reusable JSON draft from interview warm-up. Share only with people you trust; the file contains their answers.",
            )}
          </li>
          <li>
            {t(
              "Open it here and add specific suggestions. Reading and editing stay in this tab, without an account, upload or AI request.",
            )}
          </li>
          <li>
            {t(
              "Download your review and return it yourself. They can preview the JSON in signed-in practice notes and choose whether to save it.",
            )}
          </li>
        </ol>
        <p className="muted">
          {t(
            "These comments are personal observations, not verified employer feedback or a hiring score.",
          )}
        </p>
        <label>
          {t("Practice answer file (JSON)")}
          <input
            type="file"
            accept=".json,application/json"
            disabled={!ready || reading}
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              if (work.current && !confirmLeave()) return;
              const stamp = ++epoch.current;
              setReading(true);
              setError("");
              try {
                if (file.size > warmupDraftMaxBytes) throw Error();
                const parsed = parseWarmupDraft(new Uint8Array(await file.arrayBuffer()));
                if (!live.current || epoch.current !== stamp) return;
                showDraft(parsed);
              } catch {
                if (live.current && epoch.current === stamp) setError(invalidDraft);
              } finally {
                if (live.current && epoch.current === stamp) setReading(false);
              }
            }}
          />
        </label>
        <PastePracticeJson
          disabled={!ready || reading}
          onPreview={(bytes) => {
            try {
              const draft = parseWarmupDraft(bytes);
              if (work.current && !confirmLeave()) return false;
              showDraft(draft);
              return true;
            } catch {
              setError(invalidDraft);
              return false;
            }
          }}
        />
        {reading && <p role="status">{t("Reading your warm-up draft…")}</p>}
        {(source || reading) && (
          <button type="button" className="button secondary" onClick={clear}>
            {t("Clear this review")}
          </button>
        )}
        {error && (
          <p className="notice" role="alert">
            {t(error)}
          </p>
        )}
      </section>
      {source && (
        <>
          <section
            className="panel practice-review-source"
            aria-label={t("Review warm-up contents")}
          >
            <h2>{t("Review warm-up contents")}</h2>
            {source.role && (
              <p>
                {source.role.title} · {source.role.company}
              </p>
            )}
            <blockquote lang={source.locale}>{source.question}</blockquote>
            {Object.entries(warmupFieldLabels).map(([key, label]) => (
              <div key={key}>
                <h3>{t(label)}</h3>
                <p lang={source.locale}>{source.fields[key as keyof typeof warmupFieldLabels]}</p>
              </div>
            ))}
            <h3>{t("Original self-review")}</h3>
            <ul>
              {warmupCheckLabels.map((label, i) => (
                <li key={label}>
                  {source.checked.includes(i) ? "[x]" : "[ ]"} {t(label)}
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>{t("Give one actionable suggestion")}</h2>
            <p className="muted">
              {t(
                "Point to a specific sentence or missing detail. Suggest what to explain or demonstrate, without inventing achievements.",
              )}
            </p>
            {Object.entries(practiceReviewLabels).map(([key, label]) => (
              <label key={key}>
                {t(label)}
                <textarea
                  rows={4}
                  aria-label={t(label)}
                  aria-describedby={`review-${key}-count`}
                  maxLength={practiceReviewCommentLimit}
                  value={comments[key as keyof typeof practiceReviewLabels]}
                  disabled={reading}
                  onChange={(e) => {
                    const next = { ...currentComments.current, [key]: e.target.value };
                    currentComments.current = next;
                    setComments(next);
                    work.current = true;
                    setDownloaded(false);
                    setError("");
                  }}
                />
                <span className="muted" id={`review-${key}-count`}>
                  {t("{count} / {limit} characters", {
                    count: comments[key as keyof typeof practiceReviewLabels].length,
                    limit: practiceReviewCommentLimit,
                  })}
                </span>
              </label>
            ))}
            <div className="button-row">
              <button
                type="button"
                className="button primary"
                disabled={reading || !Object.values(comments).some((v) => v.trim())}
                onClick={() => download(false)}
              >
                {t("Download review (JSON)")}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={reading || !Object.values(comments).some((v) => v.trim())}
                onClick={() => download(true)}
              >
                {t("Download review (text)")}
              </button>
            </div>
            {downloaded && (
              <p role="status">
                {t(
                  "Review downloaded. Return the file yourself; nothing has been sent or saved to an account.",
                )}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
