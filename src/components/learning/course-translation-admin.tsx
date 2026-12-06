"use client";
import { useEffect, useId, useRef, useState } from "react";
import {
  courseTranslationLanguage,
  type CourseTranslationLocale,
  type LearningCourse,
} from "@/modules/learning/model";
import type { CourseClient, LearningAdminClient } from "@/modules/learning/ports";
import {
  preparedJapaneseCourseDraft,
  preparedJapaneseCourses,
  type PreparedJapaneseCourse,
} from "@/modules/learning/japanese-course-drafts";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { TranslationField } from "../ui/translation-field";

type Draft = {
  summary: string;
  practicePrompt: string;
  completionCriteria: string;
  reviewNote: string;
};
const draftFor = (course: LearningCourse, locale: CourseTranslationLocale): Draft => {
  const current = course.translations?.[locale];
  return {
    summary: current?.summary ?? "",
    practicePrompt: current?.practicePrompt ?? "",
    completionCriteria: current?.completionCriteria ?? "",
    reviewNote: "",
  };
};
const failure = (error: unknown, fallback: string) =>
  error instanceof ApplicationError ? error.message : fallback;

/**
 * Reviewed editorial text for the published version of a course. Official titles stay in
 * the provider's language because they name the linked page.
 */
export function CourseTranslationAdministration({
  courses,
  admin,
}: {
  courses: CourseClient;
  admin: LearningAdminClient;
}) {
  const { t, fmt } = useI18n();
  const languageId = useId();
  const [list, setList] = useState<LearningCourse[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [course, setCourse] = useState<LearningCourse>();
  const [locale, setLocale] = useState<CourseTranslationLocale>("zh-TW");
  const [drafts, setDrafts] = useState<Partial<Record<CourseTranslationLocale, Draft>>>({});
  const draft = course && (drafts[locale] ?? draftFor(course, locale));
  const translation = course?.translations?.[locale];
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loading = useRef(false);
  async function load(next?: string) {
    if (loading.current) return;
    loading.current = true;
    try {
      const page = await courses.list(next ? { cursor: next } : {});
      setList((current) => (next ? [...current, ...page.data] : page.data));
      setCursor(page.nextCursor);
    } catch (reason) {
      setError(failure(reason, msg("Published courses are temporarily unavailable.")));
    } finally {
      loading.current = false;
    }
  }
  useEffect(() => {
    void load();
    // Load the first page once per client.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses]);

  // Only the most recent selection may populate the form (a slow earlier load is ignored).
  const latest = useRef(0);
  async function open(id: string, updatedLocale?: CourseTranslationLocale) {
    const request = ++latest.current;
    setError("");
    setStatus("");
    try {
      const value = await courses.find(id);
      if (latest.current !== request) return null;
      setCourse(value);
      setDrafts((current) => {
        if (value.id !== course?.id || value.versionId !== course.versionId) return {};
        return updatedLocale ? { ...current, [updatedLocale]: undefined } : current;
      });
      return value;
    } catch (reason) {
      if (latest.current === request)
        setError(failure(reason, msg("The course could not be loaded.")));
      return null;
    }
  }

  async function openPrepared(prepared: PreparedJapaneseCourse) {
    const current = await open(prepared.courseId);
    if (!current) return;
    setLocale("ja");
    const preparedFields = preparedJapaneseCourseDraft(prepared, current);
    if (!preparedFields) {
      setError(msg("The prepared draft targets a different published course version."));
      return;
    }
    if (current.translations?.ja) {
      setStatus(msg("This version already has reviewed Japanese text."));
      return;
    }
    setDrafts((drafts) => ({
      ...drafts,
      ja: drafts.ja ?? { ...preparedFields, reviewNote: "" },
    }));
    setStatus(msg("Review the Japanese draft and enter a review note before saving."));
  }

  async function run(action: "save" | "remove") {
    if (!course || !draft || busy || !draft.reviewNote.trim()) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (action === "save")
        await admin.translate(course.id, {
          versionId: course.versionId,
          locale,
          ...draft,
        });
      else
        await admin.removeTranslation(course.id, {
          versionId: course.versionId,
          locale,
          reason: draft.reviewNote,
        });
      const refreshed = await open(course.id, locale);
      if (!refreshed) return;
      // Keep the list's "Translated" badge in step with the saved state.
      setList((current) => current.map((item) => (item.id === refreshed.id ? refreshed : item)));
      setStatus(action === "save" ? msg("Translation saved.") : msg("Translation removed."));
    } catch (reason) {
      setError(failure(reason, msg("The change could not be confirmed. Refresh before retrying.")));
    } finally {
      setBusy(false);
    }
  }

  const complete =
    draft &&
    draft.summary.trim() &&
    draft.practicePrompt.trim() &&
    draft.completionCriteria.trim() &&
    draft.reviewNote.trim();
  const update = (field: keyof Draft) => (value: string) => {
    if (!course) return;
    setDrafts((current) => ({
      ...current,
      [locale]: { ...(current[locale] ?? draftFor(course, locale)), [field]: value },
    }));
  };

  return (
    <div className="job-translations">
      <p className="muted">
        {t(
          "Translate RoleFoundry's editorial notes for the published version. Official course titles stay in the provider's language.",
        )}
      </p>
      <details>
        <summary>{t("Prepared Japanese course drafts")}</summary>
        <ul className="job-translation-results">
          {preparedJapaneseCourses.map((prepared) => (
            <li key={prepared.courseId}>
              <button type="button" disabled={busy} onClick={() => void openPrepared(prepared)}>
                {prepared.title}
              </button>
            </li>
          ))}
        </ul>
      </details>
      <div className="profile-field">
        <label htmlFor={languageId}>{t("Translation language")}</label>
        <select
          id={languageId}
          className="text-input"
          value={locale}
          disabled={busy}
          onChange={(event) => {
            setLocale(event.target.value === "ja" ? "ja" : "zh-TW");
            setError("");
            setStatus("");
          }}
        >
          <option value="zh-TW">{t("Traditional Chinese")}</option>
          <option value="ja">{t("Japanese")}</option>
        </select>
      </div>
      <ul className="job-translation-results">
        {list.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={item.id === course?.id ? "selected" : ""}
              aria-pressed={item.id === course?.id}
              disabled={busy}
              onClick={() => void open(item.id)}
            >
              <strong>{item.title}</strong>
              <small>
                {item.providerName} · {t("Version {version}", { version: item.version })}
                {item.translations?.[locale] ? ` · ${t("Translated")}` : ""}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {cursor && (
        <button className="button secondary" type="button" onClick={() => void load(cursor)}>
          {t("Load more courses")}
        </button>
      )}
      {error && (
        <p className="notice warning" role="alert">
          {t(error)}
        </p>
      )}
      {status && <p role="status">{t(status)}</p>}
      {course && draft && (
        <form
          className="job-translation-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run("save");
          }}
        >
          <h3>
            {course.title} · {t("Version {version}", { version: course.version })}
          </h3>
          {translation && (
            <p className="muted">
              {t("Last reviewed {date}", {
                date: fmt.date(translation.reviewedAt),
              })}
            </p>
          )}
          <TranslationField
            source={course.summary}
            lang={courseTranslationLanguage[locale]}
            label={locale === "ja" ? t("Summary (Japanese)") : t("Summary (Traditional Chinese)")}
            maxLength={2000}
            multiline
            value={draft.summary}
            onChange={update("summary")}
          />
          <TranslationField
            source={course.practice.prompt}
            lang={courseTranslationLanguage[locale]}
            label={
              locale === "ja"
                ? t("Practice prompt (Japanese)")
                : t("Practice prompt (Traditional Chinese)")
            }
            maxLength={1000}
            multiline
            value={draft.practicePrompt}
            onChange={update("practicePrompt")}
          />
          <TranslationField
            source={course.practice.completionCriteria}
            lang={courseTranslationLanguage[locale]}
            label={
              locale === "ja"
                ? t("Completion criteria (Japanese)")
                : t("Completion criteria (Traditional Chinese)")
            }
            maxLength={1000}
            value={draft.completionCriteria}
            onChange={update("completionCriteria")}
          />
          <label className="profile-field">
            <span>{t("Review note")}</span>
            <input
              className="text-input"
              maxLength={1000}
              value={draft.reviewNote}
              placeholder={t("Who reviewed it and against which source")}
              onChange={(event) => update("reviewNote")(event.target.value)}
            />
          </label>
          <div className="actions">
            <button className="button" type="submit" disabled={busy || !complete}>
              {t("Save reviewed translation")}
            </button>
            {translation && (
              <button
                className="button secondary"
                type="button"
                disabled={busy || !draft.reviewNote.trim()}
                onClick={() => void run("remove")}
              >
                {t("Remove translation")}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
