"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { msg } from "@/lib/i18n";

const maximumSeconds = 120,
  maximumBytes = 8 * 1024 * 1024;
type Phase = "idle" | "requesting" | "recording" | "stopping";
export type VoiceClip = {
  url: string;
  mime: string;
  seconds: number;
  bytes: number;
  questionId: number | string;
  question: string;
};
type Recording = VoiceClip & { first?: VoiceClip };
type Capture = {
  token: number;
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  bytes: number;
  startedAt: number;
  questionId: VoiceClip["questionId"];
  question: string;
  tick: ReturnType<typeof setInterval> | null;
  deadline: ReturnType<typeof setTimeout> | null;
};
type StopReason = "user" | "hidden" | "question" | "limit" | "error";
function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}
function detach(capture: Capture) {
  if (capture.tick) clearInterval(capture.tick);
  if (capture.deadline) clearTimeout(capture.deadline);
  capture.recorder.ondataavailable = null;
  capture.recorder.onstop = null;
  capture.recorder.onerror = null;
  if (capture.recorder.state !== "inactive") {
    try {
      capture.recorder.stop();
    } catch {}
  }
  stopTracks(capture.stream);
}
/** Local recording only: no transport, persistence, transcription or model call. */
export function useVoiceRehearsal(
  questionId: VoiceClip["questionId"],
  onDirtyChange: (dirty: boolean) => void,
) {
  const [available, setAvailable] = useState<boolean | null>(null),
    [phase, setPhase] = useState<Phase>("idle"),
    [clip, setClip] = useState<Recording | null>(null),
    [seconds, setSeconds] = useState(0),
    [message, setMessage] = useState("");
  const live = useRef(false),
    epoch = useRef(0),
    current = useRef<Capture | null>(null),
    saved = useRef<Recording | null>(null),
    state = useRef<Phase>("idle"),
    report = useRef(onDirtyChange),
    activeQuestion = useRef(questionId),
    requestedQuestion = useRef<VoiceClip["questionId"] | null>(null);
  report.current = onDirtyChange;
  activeQuestion.current = questionId;
  function publish(next: Phase) {
    state.current = next;
    report.current(next !== "idle" || saved.current !== null);
    if (live.current) setPhase(next);
  }
  const phaseNow = () => state.current;
  function replaceClip(next: Recording | null) {
    // Transfer ownership only after encoding succeeds. Retain at most two object URLs.
    for (const clip of [saved.current, saved.current?.first]) {
      if (clip && clip.url !== next?.url && clip.url !== next?.first?.url)
        URL.revokeObjectURL(clip.url);
    }
    saved.current = next;
    if (live.current) setClip(next);
  }
  function cancelRequest() {
    if (state.current !== "requesting") return;
    epoch.current++;
    requestedQuestion.current = null;
    setMessage(msg("Microphone request cancelled. Dismiss any remaining browser prompt."));
    publish("idle");
  }
  function stop(reason: StopReason = "user") {
    if (state.current === "requesting") {
      cancelRequest();
      return;
    }
    const capture = current.current;
    if (!capture || state.current !== "recording") return;
    if (capture.tick) clearInterval(capture.tick);
    if (capture.deadline) clearTimeout(capture.deadline);
    if (reason === "hidden") setMessage(msg("Recording stopped when you left this tab."));
    if (reason === "question")
      setMessage(msg("Recording stopped because you changed the question."));
    if (reason === "limit")
      setMessage(msg("Recording stopped at the two-minute or file-size limit."));
    publish("stopping");
    // The final dataavailable/stop events complete the clip after input is released.
    if (capture.recorder.state !== "inactive") {
      try {
        capture.recorder.stop();
      } catch {
        detach(capture);
        current.current = null;
        setMessage(msg("Recording could not finish. Your written answers are kept."));
        publish("idle");
      }
    }
    stopTracks(capture.stream);
  }
  async function begin(question: string, keepFirst = false) {
    if (state.current !== "idle" || !available || !live.current) return;
    const token = ++epoch.current,
      forQuestion = activeQuestion.current,
      requestPath = window.location.pathname;
    const previous = saved.current;
    if (keepFirst && (previous?.questionId !== forQuestion || previous.question !== question))
      return;
    const first = keepFirst ? (previous?.first ?? previous ?? undefined) : undefined;
    requestedQuestion.current = forQuestion;
    setMessage("");
    publish("requesting");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (
        !live.current ||
        epoch.current !== token ||
        phaseNow() !== "requesting" ||
        activeQuestion.current !== forQuestion ||
        window.location.pathname !== requestPath
      ) {
        stopTracks(stream);
        if (live.current && epoch.current === token) publish("idle");
        return;
      }
      const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(
        (value) =>
          typeof MediaRecorder.isTypeSupported === "function" &&
          MediaRecorder.isTypeSupported(value),
      );
      const recorder = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: 64000,
      });
      const capture: Capture = {
        token,
        recorder,
        stream,
        chunks: [],
        bytes: 0,
        startedAt: performance.now(),
        questionId: forQuestion,
        question,
        tick: null,
        deadline: null,
      };
      current.current = capture;
      recorder.ondataavailable = (event) => {
        if (
          !live.current ||
          current.current !== capture ||
          epoch.current !== token ||
          !event.data.size
        )
          return;
        if (capture.bytes + event.data.size > maximumBytes) {
          stop("limit");
          return;
        }
        capture.chunks.push(event.data);
        capture.bytes += event.data.size;
      };
      recorder.onerror = () => {
        if (!live.current || current.current !== capture || epoch.current !== token) return;
        setMessage(msg("Recording was interrupted. Keep any available audio and try again."));
        stop("error");
      };
      recorder.onstop = () => {
        if (!live.current || current.current !== capture || epoch.current !== token) return;
        const duration = Math.min(
          maximumSeconds,
          Math.max(0, Math.floor((performance.now() - capture.startedAt) / 1000)),
        );
        detach(capture);
        current.current = null;
        try {
          const body = new Blob(capture.chunks, {
            type: recorder.mimeType || mime || "audio/webm",
          });
          // Chromium can emit a one-byte placeholder before it encodes any audio.
          if (body.size > 1) {
            const next = {
              url: URL.createObjectURL(body),
              mime: body.type,
              bytes: body.size,
              seconds: duration,
              questionId: forQuestion,
              question,
            };
            replaceClip({ ...next, first });
            setSeconds(duration);
          } else setMessage(msg("No audio was recorded. Your written answers are kept."));
        } catch {
          setMessage(msg("Recording could not finish. Your written answers are kept."));
        } finally {
          publish("idle");
        }
      };
      recorder.start(1000);
      // Keep the prior take until the replacement produces audio at finalization.
      setSeconds(0);
      requestedQuestion.current = null;
      publish("recording");
      capture.tick = setInterval(() => {
        if (live.current && current.current === capture)
          setSeconds(
            Math.min(maximumSeconds, Math.floor((performance.now() - capture.startedAt) / 1000)),
          );
      }, 250);
      capture.deadline = setTimeout(() => stop("limit"), maximumSeconds * 1000);
    } catch {
      if (stream) stopTracks(stream);
      if (!live.current || epoch.current !== token) return;
      if (current.current) {
        detach(current.current);
        current.current = null;
      }
      requestedQuestion.current = null;
      setMessage(
        msg(
          "Microphone access or recording is unavailable. Your written answers and previous recording are kept.",
        ),
      );
      publish("idle");
    }
  }
  function forgetQuestion(id: VoiceClip["questionId"]) {
    if (state.current !== "idle") return false;
    if (saved.current?.questionId === id) {
      replaceClip(null);
      setSeconds(0);
      setMessage("");
      publish("idle");
    }
    return true;
  }
  function clear(url: string) {
    const pair = saved.current;
    if (state.current !== "idle" || !pair) return;
    if (url === pair.url) replaceClip(pair.first ?? null);
    else if (url === pair.first?.url) replaceClip({ ...pair, first: undefined });
    else return;
    setSeconds(saved.current?.seconds ?? 0);
    setMessage("");
    publish("idle");
  }
  useLayoutEffect(() => {
    live.current = true;
    setAvailable(
      window.isSecureContext &&
        typeof navigator.mediaDevices?.getUserMedia === "function" &&
        typeof MediaRecorder !== "undefined",
    );
    const hidden = () => {
      if (document.visibilityState === "hidden") stop("hidden");
    };
    const unloading = () => stop();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", unloading);
    report.current(state.current !== "idle" || saved.current !== null);
    return () => {
      live.current = false;
      epoch.current++;
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", unloading);
      if (current.current) detach(current.current);
      current.current = null;
      state.current = "idle";
      replaceClip(null);
      report.current(false);
    };
  }, []);
  useLayoutEffect(() => {
    if (state.current === "requesting" && requestedQuestion.current !== questionId) cancelRequest();
    else if (current.current && current.current.questionId !== questionId) stop("question");
  }, [questionId]);
  return { available, phase, clip, seconds, message, begin, stop, cancelRequest, clear, forgetQuestion };
}
