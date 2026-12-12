"use client";
import { Square, Volume2 } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { msg, useI18n, type Locale } from "@/lib/i18n";

export type SpokenPrompt = { text: string; lang: Locale; english: string };
export type PlaybackHandle = { stop: () => void };

function deviceVoice(synthesis: SpeechSynthesis, language: Locale) {
  const candidates = synthesis.getVoices().filter((voice) => voice.localService === true);
  const languages =
    language === "zh-TW"
      ? [/^(?:zh|cmn)-(?:Hant-)?TW$/i, /^(?:zh|cmn)(?:-(?:Hans|Hant))?(?:-CN)?$/i]
      : language === "ja"
        ? [/^ja(?:-|$)/i]
        : [/^en-US$/i, /^en(?:-|$)/i];
  for (const match of languages) {
    const voice = candidates.find((item) => match.test(item.lang.replaceAll("_", "-")));
    if (voice) return voice;
  }
}

export function QuestionPlayback({
  ref,
  prompt,
  beforePlay,
}: {
  ref: Ref<PlaybackHandle>;
  prompt: SpokenPrompt;
  beforePlay: () => void;
}) {
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState("");
  const primary = useRef<HTMLButtonElement>(null);
  const [missing, setMissing] = useState<Locale | null>(null);
  // Some browsers populate getVoices after the first request. Never auto-play a late voice.
  useEffect(() => {
    if (!missing || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const synthesis = window.speechSynthesis;
    function refresh() {
      if (missing && deviceVoice(synthesis, missing)) {
        setMessage(msg("A device voice is ready. Press play again to listen."));
        setMissing(null);
      }
    }
    synthesis.addEventListener("voiceschanged", refresh);
    refresh();
    return () => synthesis.removeEventListener("voiceschanged", refresh);
  }, [missing]);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const stop = useCallback(() => {
    if (!current.current) return;
    current.current = null;
    setPlaying(false);
    window.speechSynthesis.cancel();
  }, []);
  useImperativeHandle(ref, () => ({ stop }), [stop]);
  useEffect(() => {
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [stop]);
  function play(text: string, language: Locale) {
    if (current.current) return;
    setMessage("");
    setMissing(null);
    const unavailable = msg(
      "No device voice is available for this language. Check your installed voices or read the question on screen.",
    );
    const failed = msg("Playback stopped. You can retry or continue with the written question.");
    try {
      const synthesis = window.speechSynthesis;
      const voice = synthesis && deviceVoice(synthesis, language);
      if (!voice || !window.SpeechSynthesisUtterance) {
        setMissing(language);
        setMessage(unavailable);
        return;
      }
      if (synthesis.speaking || synthesis.pending) {
        setMessage(msg("Finish the current audio before playing the question."));
        return;
      }
      // Only the question or published exercise is eligible. Never pass the answer or private context.
      const request = new SpeechSynthesisUtterance(text);
      request.lang = voice.lang;
      request.voice = voice;
      function finish(error: boolean) {
        if (current.current !== request) return;
        current.current = null;
        setPlaying(false);
        if (error) setMessage(failed);
      }
      request.onend = () => finish(false);
      request.onerror = () => finish(true);
      primary.current?.focus({ preventScroll: true });
      beforePlay();
      current.current = request;
      setPlaying(true);
      synthesis.speak(request);
    } catch {
      current.current = null;
      setPlaying(false);
      setMessage(failed);
    }
  }
  return (
    <>
      <button
        ref={primary}
        type="button"
        className="button secondary"
        onClick={() => (playing ? stop() : play(prompt.text, prompt.lang))}
      >
        {playing ? (
          <Square size={16} aria-hidden="true" />
        ) : (
          <Volume2 size={16} aria-hidden="true" />
        )}
        {playing ? t("Stop reading") : t("Listen to the question")}
      </button>
      {!playing && prompt.lang !== "en" && prompt.english !== prompt.text && (
        <button type="button" className="text-link" onClick={() => play(prompt.english, "en")}>
          {t("Listen in English")}
        </button>
      )}
      {message && (
        <span role="status" className="muted">
          {t(message)}
        </span>
      )}
    </>
  );
}
