"use client";
import { Mic, Square, Download, Trash2 } from "lucide-react";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { useI18n } from "@/lib/i18n";
import { useVoiceRehearsal, type VoiceClip } from "./use-voice-rehearsal";
import { QuestionPlayback, type PlaybackHandle, type SpokenPrompt } from "./question-playback";
function clock(seconds: number) {
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}
export type VoiceRehearsalHandle = { stop: () => void };
export function VoiceRehearsal({
  ref,
  questionId: originalId,
  question: originalQuestion,
  prompt: originalPrompt,
  followUp,
  onDirtyChange,
}: {
  ref?: Ref<VoiceRehearsalHandle>;
  questionId: VoiceClip["questionId"];
  question: string;
  followUp?: string;
  prompt: SpokenPrompt | null;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const playback = useRef<PlaybackHandle>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const { t, locale } = useI18n();
  const [selectedFollowUp, setSelectedFollowUp] = useState<string | null>(null);
  const followUpId =
    originalPrompt && followUp ? JSON.stringify(["course-follow-up", originalId, followUp]) : null;
  const followUpSelected = Boolean(followUpId && selectedFollowUp === followUpId);
  const questionId = followUpSelected && followUpId ? followUpId : originalId;
  const question = followUpSelected && followUp ? followUp : originalQuestion;
  const prompt =
    followUpSelected && followUp
      ? { text: t(followUp), english: followUp, lang: locale }
      : originalPrompt;
  const voice = useVoiceRehearsal(questionId, onDirtyChange);
  useImperativeHandle(
    ref,
    () => ({
      stop: () => {
        playback.current?.stop();
        voice.stop();
      },
    }),
    [voice.stop],
  );
  const active = voice.phase !== "idle";
  const extension = voice.clip?.mime.includes("mp4")
    ? "m4a"
    : voice.clip?.mime.includes("ogg")
      ? "ogg"
      : voice.clip?.mime.includes("webm")
        ? "webm"
        : "audio";
  return (
    <section className="warmup-voice" aria-label={t("Spoken rehearsal")} data-phase={voice.phase}>
      <div className="warmup-voice-heading">
        <span className="warmup-voice-mark" aria-hidden="true">
          <Mic size={22} />
        </span>
        <div>
          <h3>{t("Spoken rehearsal")}</h3>
          <p className="muted">
            {t("Say your answer out loud, then listen back. Up to two minutes.")}
          </p>
        </div>
      </div>
      <p className="muted">
        {t(
          "Microphone access starts only when you choose Record. Audio stays in this open page. Download a copy before leaving; it is not uploaded, transcribed or assessed by AI.",
        )}
      </p>
      {followUpId && followUp && (
        <div className="warmup-follow-up">
          <label>
            <input
              type="checkbox"
              checked={followUpSelected}
              disabled={active}
              onChange={(event) => {
                playback.current?.stop();
                audio.current?.pause();
                setSelectedFollowUp(event.currentTarget.checked ? followUpId : null);
              }}
            />
            {t("Rehearse the course follow-up aloud")}
          </label>
          {followUpSelected && (
            <>
              <p>
                <strong>{t("RoleFoundry interview follow-up")}</strong> {t(followUp)}
              </p>
              <p className="muted">
                {t(
                  "Give one example, how you checked it and what you would change. Your written answer stays with the original question.",
                )}
              </p>
            </>
          )}
        </div>
      )}
      {voice.available === false && (
        <p className="notice" role="status">
          {t("This browser cannot record audio here. You can continue with written practice.")}
        </p>
      )}
      <div className="button-row">
        {!active && prompt && (
          <QuestionPlayback
            key={JSON.stringify([questionId, locale, prompt.text])}
            ref={playback}
            prompt={prompt}
            beforePlay={() => audio.current?.pause()}
          />
        )}
        {voice.phase === "idle" && (
          <button
            className="button secondary"
            disabled={!voice.available}
            onClick={() => {
              if (
                voice.clip &&
                !window.confirm(
                  t("Replace this recording? Download it first if you want to keep it."),
                )
              )
                return;
              playback.current?.stop();
              audio.current?.pause();
              void voice.begin(question);
            }}
          >
            <Mic size={16} aria-hidden="true" />
            {voice.clip
              ? voice.clip.questionId === questionId
                ? t("Record another attempt")
                : t("Record the selected question")
              : t("Record my answer")}
          </button>
        )}
        {voice.phase === "requesting" && (
          <button className="button secondary" onClick={voice.cancelRequest}>
            {t("Cancel microphone request")}
          </button>
        )}
        {voice.phase === "recording" && (
          <button className="button secondary" onClick={() => voice.stop()}>
            <Square size={16} aria-hidden="true" />
            {t("Stop recording")}
          </button>
        )}
        {active && (
          <span role="timer" aria-label={t("Recording duration")} className="warmup-voice-timer">
            {clock(voice.seconds)} / 02:00
          </span>
        )}
      </div>
      <p role="status" className="muted">
        {voice.phase === "requesting"
          ? t("Waiting for microphone access…")
          : voice.phase === "recording"
            ? t("Recording on this page…")
            : voice.phase === "stopping"
              ? t("Finishing your recording…")
              : voice.message
                ? t(voice.message)
                : ""}
      </p>
      {!active && voice.clip && (
        <div className="warmup-voice-clip">
          <p className="mini-label">{t("Recorded for this question")}</p>
          <p>{t(voice.clip.question)}</p>
          <audio
            ref={audio}
            onPlay={() => playback.current?.stop()}
            controls
            preload="metadata"
            src={voice.clip.url}
            aria-label={t("Your local practice recording")}
          />
          <p className="muted">
            {t("Recording length: {duration} · {n} KB", {
              duration: clock(voice.clip.seconds),
              n: Math.ceil(voice.clip.bytes / 1024),
            })}
          </p>
          <div className="button-row">
            <a
              className="button secondary"
              href={voice.clip.url}
              download={`rolefoundry-voice-practice.${extension}`}
            >
              <Download size={16} aria-hidden="true" />
              {t("Download recording")}
            </a>
            <button
              className="button secondary"
              onClick={() => {
                if (
                  window.confirm(
                    t("Clear this recording? This only clears the audio in this page."),
                  )
                )
                  voice.clear();
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              {t("Clear recording")}
            </button>
          </div>
        </div>
      )}
      <p className="muted">
        {t(
          "Changing the question, attempting to leave or switching tabs stops recording. Written answers and recordings have separate clear and download controls.",
        )}
      </p>
    </section>
  );
}
