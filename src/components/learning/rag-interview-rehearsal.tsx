import { useEffect, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";

const rehearsalSeconds = 60;

export function RagInterviewRehearsal({
  setup,
  coverage,
  comparison,
  next,
}: {
  setup: string;
  coverage: string;
  comparison: string;
  next: string;
}) {
  const { t, fmt } = useI18n();
  const [remaining, setRemaining] = useState(rehearsalSeconds);
  const [deadline, setDeadline] = useState<number | null>(null);
  const sections = [
    { title: msg("Setup and change"), text: setup, seconds: 15 },
    { title: msg("Results and coverage"), text: coverage + "\n" + comparison, seconds: 25 },
    { title: msg("Limitation and next test"), text: next, seconds: 20 },
  ];

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) setDeadline(null);
    };
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [deadline]);

  const sectionLabel = (title: string, seconds: number) =>
    t("{title} · {seconds} sec", { title: t(title), seconds: fmt.number(seconds) });

  function downloadNotes() {
    downloadFile(
      "rolefoundry-rag-interview-notes.txt",
      [
        t("One-minute RAG interview answer"),
        t("Self-recorded practice ratings for a RAG benchmark."),
        "",
        ...sections.flatMap(({ title, text, seconds }) => [sectionLabel(title, seconds), text, ""]),
      ].join("\n"),
      "text/plain;charset=utf-8",
    );
  }

  return (
    <details className="learning-rag-rehearsal">
      <summary>{t("Practice a one-minute answer")}</summary>
      <ol>
        {sections.map(({ title, text, seconds }) => (
          <li key={title}>
            <strong>{sectionLabel(title, seconds)}</strong>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <div className="learning-actions">
        <button
          className="button secondary"
          type="button"
          onClick={() => {
            if (deadline !== null) {
              setDeadline(null);
              return;
            }
            setRemaining(rehearsalSeconds);
            setDeadline(performance.now() + rehearsalSeconds * 1000);
          }}
        >
          {deadline === null ? t("Start the one-minute timer") : t("Stop rehearsal timer")}
        </button>
        <button className="button secondary" type="button" onClick={downloadNotes}>
          {t("Download speaking notes (TXT)")}
        </button>
      </div>
      <p
        className="learning-rag-rehearsal-timer"
        role="timer"
        aria-label={t("Rehearsal time remaining")}
      >
        {t("{seconds} seconds remaining", { seconds: fmt.number(remaining) })}
      </p>
      <p role="status">
        {remaining === 0 ? t("Time is up. Check that your answer explains one limitation.") : ""}
      </p>
    </details>
  );
}
