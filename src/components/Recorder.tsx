"use client";

import { useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";

export type RecordedClip = { blob: Blob; contentType: string };

// Safari records MP4, Chrome/Firefox/Edge record WebM. Take the first one the browser supports.
const MIME_TYPES = {
  video: ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"],
  audio: ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"],
};

function pickMimeType(kind: "video" | "audio") {
  return MIME_TYPES[kind].find((t) => MediaRecorder.isTypeSupported(t));
}

type State = "idle" | "starting" | "ready" | "countdown" | "recording" | "done";

type Props = {
  kind: "video" | "audio";
  maxSeconds: number;
  onChange: (clip: RecordedClip | null) => void;
};

export function Recorder({ kind, maxSeconds, onChange }: Props) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);

  const liveRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  const noun = kind === "video" ? "camera and microphone" : "microphone";

  function clearTimer() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  // Release the camera/mic if the guest switches option or leaves the page.
  useEffect(
    () => () => {
      clearTimer();
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      stopStream();
    },
    [],
  );

  useEffect(() => () => void (playbackUrl && URL.revokeObjectURL(playbackUrl)), [playbackUrl]);

  // Show the live camera once the <video> element is on screen.
  useEffect(() => {
    if (liveRef.current && streamRef.current && liveRef.current.srcObject !== streamRef.current) {
      liveRef.current.srcObject = streamRef.current;
    }
  }, [state]);

  async function enable() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(
        "This browser can't record. Please use the “Upload a file” option, or open this link in Chrome or Safari.",
      );
      return;
    }
    setState("starting");
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video:
          kind === "video"
            ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
            : false,
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      setState("ready");
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setError(
        name === "NotAllowedError"
          ? `Please allow access to your ${noun}. Look for a permission prompt, or check your browser settings, then try again.`
          : name === "NotFoundError"
            ? `We couldn't find a ${noun} on this device. You can upload a file instead.`
            : `Something went wrong starting your ${noun}. Please try again.`,
      );
      setState("idle");
    }
  }

  function startCountdown() {
    let n = 3;
    setCountdown(n);
    setState("countdown");
    timerRef.current = window.setInterval(() => {
      n -= 1;
      if (n > 0) return setCountdown(n);
      clearTimer();
      beginRecording();
    }, 1000);
  }

  function beginRecording() {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickMimeType(kind);
    const recorder = new MediaRecorder(stream, {
      ...(mimeType && { mimeType }),
      videoBitsPerSecond: 2_500_000, // ~19MB per minute at 720p
      audioBitsPerSecond: 128_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const contentType = (recorder.mimeType || mimeType || `${kind}/webm`).split(";")[0];
      const blob = new Blob(chunks, { type: contentType });
      stopStream();
      setPlaybackUrl(URL.createObjectURL(blob));
      setState("done");
      onChange({ blob, contentType });
    };
    recorder.start(1000);
    recorderRef.current = recorder;

    const startedAt = Date.now();
    setElapsed(0);
    setState("recording");
    timerRef.current = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      setElapsed(seconds);
      if (seconds >= maxSeconds) stop();
    }, 250);
  }

  function stop() {
    clearTimer();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function redo() {
    onChange(null);
    setPlaybackUrl(null);
    setElapsed(0);
    void enable();
  }

  const live = state === "ready" || state === "countdown" || state === "recording";

  return (
    <div className="rounded-2xl border-2 border-dashed border-line bg-paper p-4 sm:p-6">
      {kind === "video" && live && (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video
            ref={liveRef}
            autoPlay
            muted
            playsInline
            className="aspect-video w-full -scale-x-100 object-cover"
            aria-label="Camera preview"
          />
          {state === "countdown" && (
            <div className="absolute inset-0 grid place-items-center bg-black/40 font-serif text-8xl text-white">
              {countdown}
            </div>
          )}
        </div>
      )}

      {kind === "audio" && live && (
        <div className="grid place-items-center py-6">
          <div
            className={`grid size-24 place-items-center rounded-full text-4xl ${
              state === "recording" ? "animate-pulse bg-danger/15" : "bg-gold-soft"
            }`}
            aria-hidden
          >
            🎙️
          </div>
          {state === "countdown" && <p className="mt-4 font-serif text-5xl">{countdown}</p>}
        </div>
      )}

      {state === "done" && playbackUrl && (
        <div>
          <p className="mb-3 font-semibold text-success">✓ Recorded {formatDuration(elapsed)}. Have a look before sending:</p>
          {kind === "video" ? (
            <video src={playbackUrl} controls playsInline className="w-full rounded-xl bg-black" />
          ) : (
            <audio src={playbackUrl} controls className="w-full" />
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3" aria-live="polite">
        {state === "idle" && (
          <button type="button" className="btn-primary" onClick={enable}>
            Turn on {noun}
          </button>
        )}
        {state === "starting" && <p className="text-muted">Waiting for permission…</p>}
        {state === "ready" && (
          <button type="button" className="btn-primary" onClick={startCountdown}>
            <span className="size-3 rounded-full bg-danger" aria-hidden /> Start recording
          </button>
        )}
        {state === "recording" && (
          <>
            <button type="button" className="btn-primary" onClick={stop}>
              <span className="size-3 rounded-sm bg-paper" aria-hidden /> Stop
            </button>
            <p className="font-mono text-lg tabular-nums">
              <span className="mr-2 inline-block size-3 animate-pulse rounded-full bg-danger" aria-hidden />
              {formatDuration(elapsed)} / {formatDuration(maxSeconds)}
            </p>
          </>
        )}
        {state === "done" && (
          <button type="button" className="btn-secondary" onClick={redo}>
            Record again
          </button>
        )}
      </div>

      {state === "idle" && !error && (
        <p className="field-hint mt-3">
          Up to {Math.round(maxSeconds / 60)} minutes. You&apos;ll get a 3-second countdown and can watch it back before sending.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
