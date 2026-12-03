"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { InterviewLocale } from "@/modules/interview/model";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

/** Audio goes to the browser's recognition service, never to our API. Insertion is explicit. */
export function InterviewVoiceInput({
  locale,
  onInsert,
  disabled = false,
  remainingChars,
}: {
  locale: InterviewLocale;
  onInsert: (text: string) => void;
  disabled?: boolean;
  remainingChars: number;
}) {
  const { t } = useI18n();
  const [supported, setSupported] = useState(false);
  const [consent, setConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState("");
  const [failed, setFailed] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => {
    const browser = window as SpeechWindow;
    setSupported(Boolean(browser.SpeechRecognition ?? browser.webkitSpeechRecognition));
    return () => {
      const current = recognition.current;
      if (current) {
        current.onresult = null;
        current.onerror = null;
        current.onend = null;
        current.abort();
      }
    };
  }, []);
  const start = () => {
    const browser = window as SpeechWindow;
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Constructor || !consent || disabled || listening) return;
    const current = new Constructor();
    recognition.current = current;
    current.lang = locale === "en" ? "en-US" : locale === "ja" ? "ja-JP" : "zh-TW";
    current.continuous = true;
    current.interimResults = false;
    const prefix = draft;
    current.onresult = (event) => {
      const text = Array.from(event.results)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript)
        .join(" ");
      setDraft([prefix, text].filter(Boolean).join(" ").slice(0, 4000));
    };
    current.onerror = () => {
      setFailed(true);
      setListening(false);
    };
    current.onend = () => setListening(false);
    setFailed(false);
    setListening(true);
    try {
      current.start();
    } catch {
      setListening(false);
      setFailed(true);
    }
  };
  return (
    <section className="interview-voice" aria-label={t("Voice draft")}>
      <h3>
        <Mic size={16} aria-hidden="true" /> {t("Voice draft")}
      </h3>
      {!supported ? (
        <p className="muted">
          {t("Voice input is unavailable in this browser. You can still type your answer.")}
        </p>
      ) : (
        <>
          <label>
            <input
              type="checkbox"
              checked={consent}
              disabled={listening}
              onChange={(event) => setConsent(event.target.checked)}
            />{" "}
            {t(
              "I agree to use my browser's speech service. Audio may be processed by its provider; RoleFoundry does not store the recording.",
            )}
          </label>
          <div className="interview-actions">
            <button
              type="button"
              className="button secondary"
              disabled={disabled || !consent || listening}
              onClick={start}
            >
              <Mic size={16} />
              {t("Start voice draft")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={!listening}
              onClick={() => recognition.current?.stop()}
            >
              <Square size={16} />
              {t("Stop recording")}
            </button>
          </div>
          {listening && (
            <p role="status">{t("Listening… Stop recording before editing the transcript.")}</p>
          )}
          {failed && (
            <p role="alert">
              {t(
                "Voice input stopped. Check microphone access or continue typing; your draft is preserved.",
              )}
            </p>
          )}
          <label>
            {t("Review voice transcript")}
            <textarea
              rows={4}
              maxLength={4000}
              value={draft}
              disabled={listening}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <p className="muted">
            {t(
              "Review and correct the transcript before adding it to your answer. It will then be saved with your interview.",
            )}
          </p>
          <p className="muted">
            {t("Answer space remaining: {count} characters", { count: remainingChars })}
          </p>
          <button
            type="button"
            className="button secondary"
            disabled={
              disabled || listening || !draft.trim() || draft.trim().length > remainingChars
            }
            onClick={() => {
              onInsert(draft.trim());
              setDraft("");
            }}
          >
            {t("Add transcript to answer")}
          </button>
        </>
      )}
    </section>
  );
}
