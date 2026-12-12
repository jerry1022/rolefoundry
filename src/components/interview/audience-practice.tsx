"use client";

import { useEffect, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n, useLocaleChange } from "@/lib/i18n";
import { additionalFigures, type AudienceNotes } from "@/modules/interview/audience-practice";
import styles from "./audience-practice.module.css";

const audiences = [
  {
    key: "manager",
    seconds: 30,
    label: msg("Hiring manager · 30 seconds"),
    prompt: msg(
      "Lead with the outcome. Explain who benefited, what you decided and what remains uncertain.",
    ),
    followUp: msg("What decision would you recommend based on that result?"),
  },
  {
    key: "peer",
    seconds: 90,
    label: msg("Technical teammate · 90 seconds"),
    prompt: msg("Compare two approaches. Explain your constraint, the test and a failure case."),
    followUp: msg("Which test would change your mind about the approach?"),
  },
] as const;

type Audience = (typeof audiences)[number];

export function AudiencePractice({
  source,
  notes,
  onChange,
  simulated,
}: {
  source: string;
  notes?: AudienceNotes;
  onChange: (notes: AudienceNotes | undefined) => void;
  simulated: boolean;
}) {
  const { t } = useI18n();
  const { loading } = useLocaleChange();
  const [active, setActive] = useState<Audience>();
  const versions = notes ?? { manager: "", peer: "" };
  function save() {
    const text = [
      t("One example, two audiences"),
      ...(simulated ? [t("Practice example. Keep this separate from employment history.")] : []),
      ...audiences.flatMap(({ key, label, followUp }) =>
        versions[key].trim()
          ? ["", t(label), versions[key].trim(), "", t("Follow-up question"), t(followUp)]
          : [],
      ),
    ].join("\n");
    downloadFile("interview-rehearsal.txt", text, "text/plain;charset=utf-8");
  }
  return (
    <details
      className="warmup-draft-scope"
      onToggle={(event) => {
        if (!event.currentTarget.open) setActive(undefined);
      }}
    >
      <summary>{t("One example, two audiences")}</summary>
      <div className={styles.practice}>
        <p>
          {t(
            "Keep the facts the same. Rehearse each version aloud without recording. These notes stay on this page and have a separate download.",
          )}
        </p>
        {simulated && (
          <strong>{t("Practice example. Keep this separate from employment history.")}</strong>
        )}
        <details>
          <summary>{t("Review my actions and evidence")}</summary>
          <blockquote>{source}</blockquote>
        </details>
        <div className={styles.cards}>
          {audiences.map((audience) => {
            const { key, label, prompt, seconds, followUp } = audience;
            const figures = additionalFigures(source, versions[key]);
            return (
              <div className={styles.card} key={key}>
                <label htmlFor={`rehearsal-${key}`}>{t(label)}</label>
                <p id={`prompt-${key}`}>{t(prompt)}</p>
                <textarea
                  id={`rehearsal-${key}`}
                  aria-describedby={`prompt-${key}`}
                  autoComplete="off"
                  maxLength={2000}
                  rows={5}
                  value={versions[key]}
                  onChange={(event) => {
                    const next = { ...versions, [key]: event.target.value };
                    onChange(next.manager || next.peer ? next : undefined);
                  }}
                />
                {figures.length > 0 && (
                  <p className="notice">
                    {t(
                      "Check these figures against your actions and evidence. The written forms differ or are missing there.",
                    )}{" "}
                    <strong>{figures.join(" · ")}</strong>
                  </p>
                )}
                {active === audience ? (
                  <RehearsalClock
                    seconds={seconds}
                    followUp={followUp}
                    stop={() => setActive(undefined)}
                  />
                ) : (
                  <button
                    type="button"
                    className="button secondary"
                    disabled={!!active}
                    onClick={() => setActive(audience)}
                  >
                    {t("Start {seconds}-second rehearsal", { seconds })}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="button secondary"
          disabled={!!loading || !(versions.manager.trim() || versions.peer.trim())}
          onClick={save}
        >
          {t("Download audience notes (TXT)")}
        </button>
      </div>
    </details>
  );
}

function RehearsalClock({
  seconds,
  followUp,
  stop,
}: {
  seconds: number;
  followUp: string;
  stop: () => void;
}) {
  const { t } = useI18n();
  const [left, setLeft] = useState(seconds);
  const finished = left === 0;
  useEffect(() => {
    if (finished) return;
    const end = Date.now() + seconds * 1000;
    const id = window.setInterval(
      () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      250,
    );
    return () => window.clearInterval(id);
  }, [seconds, finished]);
  return (
    <>
      <div className={styles.clock}>
        <span role="timer" aria-label={t("Rehearsal time remaining")}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
        <button
          type="button"
          className="button secondary"
          onClick={() => (finished ? stop() : setLeft(0))}
        >
          {finished ? t("Reset timer") : t("Finish early")}
        </button>
      </div>
      <div aria-live="polite">
        {finished && (
          <p>
            <strong>{t("Follow-up question")}</strong> · {t(followUp)}
          </p>
        )}
      </div>
    </>
  );
}
