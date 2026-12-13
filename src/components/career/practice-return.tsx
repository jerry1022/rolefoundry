import { useRef, useState } from "react";
import { CalendarDays, Download, FolderOpen, Upload } from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { reminderCalendar } from "@/modules/applications/calendar";
import { localInputToUtc } from "@/modules/applications/record-state";
import {
  practiceCourseHref,
  practiceSources,
  rolePracticeHref,
  type PracticeCase,
} from "@/modules/learning/role-practice";
import {
  availableEntries,
  maxProgressBytes,
  practiceProgress,
  readProgress,
  type PracticeDrafts,
  type ProgressFile,
} from "@/modules/learning/practice-progress";
import { prompts } from "./practice-prompts";
import { decisions } from "./practice-decisions";
import styles from "./practice-return.module.css";

export function PracticeReturn({
  label,
  locale,
  item,
  drafts,
  origin,
  onImport,
}: {
  label: string;
  locale: Locale;
  item: PracticeCase;
  drafts: PracticeDrafts;
  origin: string;
  onImport: (file: ProgressFile, target: PracticeCase) => void;
}) {
  const { t } = useI18n();
  const { loading } = useLocaleChange();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<ProgressFile | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [restored, setRestored] = useState(0);
  const upload = useRef<HTMLInputElement>(null);
  const sequence = useRef(0);
  const [reading, setReading] = useState(false);
  const [start, setStart] = useState("");
  const [badTime, setBadTime] = useState(false);
  const file = practiceProgress(drafts, locale, item.id);
  const ready = preview ? availableEntries(preview, drafts, locale) : [];
  const missed = file.entries.filter(
    (row) => row.first !== undefined && row.first !== decisions[row.question].supported,
  );
  const reviewIds = missed.length ? missed.map((row) => row.question) : [item.id];
  const review = reviewIds.slice(0, 3).map((id) => practiceSources.find((row) => row.id === id)!);
  const due = localInputToUtc(start);
  function exportFile() {
    downloadFile(
      "rolefoundry-progress-" + locale + ".json",
      JSON.stringify(file),
      "application/json",
    );
  }
  async function inspect(input: HTMLInputElement) {
    const chosen = input.files?.[0];
    if (!chosen) return;
    const id = ++sequence.current;
    input.value = "";
    setReading(true);
    setPreview(null);
    setInvalid(false);
    setRestored(0);
    let result = null;
    try {
      if (chosen.size <= maxProgressBytes) result = readProgress(await chosen.text());
    } catch {
      result = null;
    }
    if (sequence.current !== id) return;
    setReading(false);
    setInvalid(!result);
    setPreview(result);
  }
  function restore() {
    if (!preview || !ready.length) return;
    const first = ready.find((row) => row.question === preview.resume) ?? ready[0];
    setRestored(ready.length);
    setPreview(null);
    onImport(
      preview,
      practiceSources.find((row) => row.id === first.question)!,
    );
  }
  function schedule() {
    const now = new Date();
    if (!due || start > "2100-12-31T23:59" || Date.parse(due) <= now.getTime()) {
      setBadTime(true);
      return;
    }
    const lines = review.flatMap((row) => [
      t(prompts[row.id].label),
      origin + rolePracticeHref(locale, row),
    ]);
    const courses = [...new Set(review.map((row) => practiceCourseHref(row.path)))];
    const content = reminderCalendar([
      {
        uid: crypto.randomUUID() + "@rolefoundry",
        title: t("Practice session"),
        description: [...lines, "", "DeepLearning.AI", ...courses].join("\n"),
        stamp: now.toISOString(),
        dueAt: due,
        durationMinutes: 25,
      },
    ]);
    downloadFile("rolefoundry-review-" + locale + ".ics", content, "text/calendar;charset=utf-8");
  }
  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="return-tools"
        className="text-link"
        onClick={() => setOpen(!open)}
      >
        <FolderOpen size={17} aria-hidden="true" />
        {label}
      </button>
      <div id="return-tools" hidden={!open}>
        {open && (
          <div className={styles.tools}>
            <div>
              <h2>
                <Download aria-hidden="true" size={17} />
                {t("Keep a private progress file")}
              </h2>
              <p>
                {t(
                  "The JSON file contains this language’s answers, choices and pinned job references in plain text. Keep it private. Open it here next time.",
                )}
              </p>
              <button
                className="button secondary"
                type="button"
                disabled={!!loading || !file.entries.length}
                onClick={exportFile}
              >
                {t("Save progress (JSON)")}
              </button>
              <button
                type="button"
                className="text-link"
                disabled={!!loading || reading}
                onClick={() => upload.current?.click()}
              >
                <Upload aria-hidden="true" size={16} />
                {t("Open a progress file on this device")}
              </button>
              <input
                type="file"
                hidden
                ref={upload}
                accept=".json,application/json"
                disabled={!!loading}
                onChange={(e) => void inspect(e.target)}
              />
              <div role="status">
                {reading && t("Reading on this device…")}
                {invalid &&
                  t(
                    "Choose a RoleFoundry interview progress file up to 700 KB. Nothing was imported.",
                  )}
                {preview &&
                  preview.locale !== locale &&
                  t("This file is in {lang}. Switch languages and select the file again.", {
                    lang: preview.locale,
                  })}
                {preview &&
                  preview.locale === locale &&
                  t("{count} to import. {kept} already in progress will stay unchanged.", {
                    count: ready.length,
                    kept: preview.entries.length - ready.length,
                  })}
                {restored > 0 &&
                  t("Resumed {count} questions on this device.", { count: restored })}
              </div>
              {!!ready.length && (
                <>
                  <ul>
                    {ready.map((row) => (
                      <li key={row.question}>{t(prompts[row.question].label)}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="button primary"
                    disabled={!!loading}
                    onClick={restore}
                  >
                    {t("Resume these questions")}
                  </button>
                </>
              )}
              {preview && (
                <button type="button" className="text-link" onClick={() => setPreview(null)}>
                  {t("Discard preview")}
                </button>
              )}
            </div>
            <div>
              <h2>
                <CalendarDays size={17} aria-hidden="true" />
                {t("Plan a return visit")}
              </h2>
              <p>
                {t(
                  "Review up to three missed questions, or the current question if none were missed. Your calendar file includes public question and course links only.",
                )}
              </p>
              <ul>
                {review.map((row) => (
                  <li key={row.id}>{t(prompts[row.id].label)}</li>
                ))}
              </ul>
              <label>
                {t("Schedule {minutes} minutes of practice (local time)", { minutes: 25 })}
                <input
                  type="datetime-local"
                  value={start}
                  max="2100-12-31T23:59"
                  aria-invalid={badTime}
                  onChange={(e) => {
                    setStart(e.target.value);
                    setBadTime(false);
                  }}
                />
              </label>
              {badTime ? (
                <p role="alert">{t("Choose a valid future time for practice.")}</p>
              ) : (
                due && (
                  <p>
                    {new Intl.DateTimeFormat(locale, {
                      dateStyle: "medium",
                      timeStyle: "long",
                    }).format(new Date(due))}
                  </p>
                )
              )}
              <button
                className="button secondary"
                type="button"
                disabled={!start || !!loading}
                onClick={schedule}
              >
                {t("Download practice session (ICS)")}
              </button>
              <p>{t("Import the file into your calendar to add the session.")}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
