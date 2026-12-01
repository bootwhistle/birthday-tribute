"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SiteConfig } from "@/lib/config";
import { formatBytes } from "@/lib/format";
import { Recorder, type RecordedClip } from "./Recorder";

type Mode = "none" | "video" | "audio" | "upload";
type Clip = RecordedClip & { kind: "video" | "audio"; source: "recorded" | "uploaded"; fileName?: string };
type PendingUpload = { id: string; url: string; contentType: string };
type Phase = "idle" | "saving" | "uploading";

// "Who you are" fields carried over when someone sends another message (this tab only).
export const SENDER_KEY = "tribute:sender";
const SENDER_FIELDS = ["name", "relationship", "email"] as const;

const MODES: { id: Mode; icon: string; label: string }[] = [
  { id: "none", icon: "✍️", label: "Write a message" },
  { id: "video", icon: "🎥", label: "Record a video" },
  { id: "audio", icon: "🎙️", label: "Record a voice message" },
  { id: "upload", icon: "📁", label: "Upload a video or audio file" },
];

// Some devices give files an empty MIME type; fall back to the extension.
const TYPE_BY_EXTENSION: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  "3gp": "video/3gpp",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  aac: "audio/aac",
};

function fileContentType(file: File) {
  const fromBrowser = file.type.split(";")[0];
  if (fromBrowser) return fromBrowser;
  return TYPE_BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? "";
}

/** PUT straight to object storage, reporting progress (fetch can't report upload progress). */
function uploadFile(url: string, blob: Blob, contentType: string, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(blob);
  });
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data as T;
}

function ClipPreview({ clip }: { clip: Clip }) {
  const url = useMemo(() => URL.createObjectURL(clip.blob), [clip.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return clip.kind === "video" ? (
    <video src={url} controls playsInline className="mt-3 max-h-96 w-full rounded-xl bg-black" />
  ) : (
    <audio src={url} controls className="mt-3 w-full" />
  );
}

type Props = { config: Pick<SiteConfig, "honoreeName" | "maxUploadMb" | "maxRecordSeconds"> };

export function MessageForm({ config }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("none");
  const [clip, setClip] = useState<Clip | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef(false);

  const busy = phase !== "idle";

  // Runs on first load and again each time the page is shown after "Send another message"
  // (cacheComponents keeps this form's old state alive while it's hidden).
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    if (sentRef.current) {
      // Clear the message and clip from the last send; keep name/relationship/email.
      sentRef.current = false;
      setMode("none");
      setClip(null);
      setPending(null);
      setError(null);
      setProgress(0);
      setPhase("idle");
      const body = form.elements.namedItem("body") as HTMLTextAreaElement | null;
      if (body) body.value = "";
    }

    // Fill in the sender's details if the form came back empty (e.g. after a reload).
    try {
      const saved = JSON.parse(sessionStorage.getItem(SENDER_KEY) ?? "{}") as Record<string, string>;
      for (const field of SENDER_FIELDS) {
        const input = form.elements.namedItem(field) as HTMLInputElement | null;
        if (input && !input.value && saved[field]) input.value = saved[field];
      }
    } catch {
      // Storage blocked or bad JSON: just leave the fields as they are.
    }
  }, []);

  function chooseMode(next: Mode) {
    if (busy || next === mode) return;
    setMode(next);
    setClip(null);
    setError(null);
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return setClip(null);
    const contentType = fileContentType(file);
    const kind = contentType.startsWith("video/") ? "video" : contentType.startsWith("audio/") ? "audio" : null;
    if (!kind) {
      e.target.value = "";
      setClip(null);
      return setError("Please choose a video or audio file.");
    }
    if (file.size > config.maxUploadMb * 1024 * 1024) {
      e.target.value = "";
      setClip(null);
      return setError(`That file is ${formatBytes(file.size)}. Please choose one under ${config.maxUploadMb} MB.`);
    }
    setClip({ blob: file, contentType, kind, source: "uploaded", fileName: file.name });
  }

  async function sendClip(upload: PendingUpload, blob: Blob) {
    setPhase("uploading");
    setProgress(0);
    await uploadFile(upload.url, blob, upload.contentType, setProgress);
    await postJson(`/api/messages/${upload.id}/complete`);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const body = String(form.get("body") ?? "").trim();

    if ((mode === "video" || mode === "audio" || mode === "upload") && !clip) {
      return setError(mode === "upload" ? "Please choose a file to upload." : "Please record your clip first, or switch to “Write a message”.");
    }
    if (!clip && !body) return setError("Please write a message.");

    // Tracked locally: state values captured by this handler would be stale in the catch block.
    let saved = Boolean(pending);
    try {
      // A previous attempt saved the message but the upload failed: just retry the upload.
      if (pending && clip) {
        await sendClip(pending, clip.blob);
      } else {
        setPhase("saving");
        const created = await postJson<{ id: string; upload?: { url: string; contentType: string } }>(
          "/api/messages",
          {
            name,
            relationship: form.get("relationship"),
            email: form.get("email"),
            body,
            showOnTribute: form.get("showOnTribute") === "on",
            website: form.get("website"),
            media: clip ? {
              kind: clip.kind,
              source: clip.source,
              contentType: clip.contentType,
              bytes: clip.blob.size,
            } : undefined,
          },
        );
        saved = true;
        if (created.upload && clip) {
          const upload = { id: created.id, ...created.upload };
          setPending(upload);
          await sendClip(upload, clip.blob);
        }
      }
      try {
        sessionStorage.setItem(
          SENDER_KEY,
          JSON.stringify(Object.fromEntries(SENDER_FIELDS.map((f) => [f, String(form.get(f) ?? "").trim()]))),
        );
      } catch {
        // Storage unavailable: they'll just retype their name.
      }
      sentRef.current = true;
      router.push(`/thanks?name=${encodeURIComponent(name.split(" ")[0])}`);
    } catch (err) {
      setPhase("idle");
      setError(
        saved && clip
          ? `Your message is saved, but the ${clip?.kind ?? "file"} didn't finish uploading. Check your connection and press “Send” to try again.`
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
      );
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="card space-y-8 p-6 sm:p-10" noValidate>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="field-label">
            Your name <span className="text-danger">*</span>
          </label>
          <input id="name" name="name" required maxLength={80} autoComplete="name" className="input" placeholder="e.g. Aunt Mary" />
        </div>
        <div>
          <label htmlFor="relationship" className="field-label">
            How you know {config.honoreeName} <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="relationship" name="relationship" maxLength={80} className="input" placeholder="e.g. Niece, golf buddy" />
        </div>
      </div>

      <div>
        <label htmlFor="email" className="field-label">
          Email <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="email" name="email" type="email" maxLength={200} autoComplete="email" className="input" placeholder="you@example.com" />
        <p className="field-hint">Only so the family can say thank you. It&apos;s never shown on the site.</p>
      </div>

      <fieldset>
        <legend className="field-label">How would you like to send your wishes?</legend>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
          {MODES.map((m) => (
            <label
              key={m.id}
              className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 text-lg transition ${
                mode === m.id ? "border-gold bg-gold-soft font-semibold" : "border-line bg-card hover:border-gold/50"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => chooseMode(m.id)}
                disabled={busy}
                className="size-5 accent-gold-deep"
              />
              <span aria-hidden className="text-2xl">{m.icon}</span>
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>

      {(mode === "video" || mode === "audio") && (
        <Recorder
          key={mode}
          kind={mode}
          maxSeconds={config.maxRecordSeconds}
          onChange={(rec) => setClip(rec && { ...rec, kind: mode, source: "recorded" })}
        />
      )}

      {mode === "upload" && (
        <div className="rounded-2xl border-2 border-dashed border-line bg-paper p-4 sm:p-6">
          <label htmlFor="file" className="field-label">Choose a video or audio file</label>
          <input
            id="file"
            type="file"
            accept="video/*,audio/*"
            onChange={onFile}
            disabled={busy}
            className="block w-full text-lg file:mr-4 file:min-h-12 file:cursor-pointer file:rounded-full file:border-0 file:bg-ink file:px-6 file:font-semibold file:text-paper"
          />
          <p className="field-hint">Up to {config.maxUploadMb} MB. Phone videos work great.</p>
          {clip && (
            <>
              <p className="mt-3 text-sm text-muted">
                {clip.fileName} · {formatBytes(clip.blob.size)}
              </p>
              <ClipPreview clip={clip} />
            </>
          )}
        </div>
      )}

      <div>
        <label htmlFor="body" className="field-label">
          Your message{" "}
          {mode !== "none" && <span className="font-normal text-muted">(optional with a clip)</span>}
        </label>
        <textarea
          id="body"
          name="body"
          rows={6}
          maxLength={5000}
          className="input resize-y leading-relaxed"
          placeholder={`Happy 80th, ${config.honoreeName}! I'll always remember…`}
        />
      </div>

      {/* Honeypot: hidden from people, irresistible to bots. */}
      <div className="hidden" aria-hidden>
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="showOnTribute" defaultChecked className="mt-1 size-5 accent-gold-deep" />
        <span>
          It&apos;s OK to show my message on the tribute page for family and friends.
          <span className="field-hint block">Either way, {config.honoreeName} will see it.</span>
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 font-medium text-danger">
          {error}{" "}
          <Link href="/help" className="whitespace-nowrap underline">Still stuck? Let us know</Link>
        </p>
      )}

      {phase === "uploading" && (
        <div aria-live="polite">
          <div className="mb-2 flex justify-between text-sm font-medium">
            <span>Uploading your {clip?.kind}… please keep this page open</span>
            <span className="tabular-nums">{progress}%</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      <button type="submit" className="btn-primary w-full text-xl sm:w-auto" disabled={busy}>
        {phase === "saving" ? "Saving…" : phase === "uploading" ? "Uploading…" : pending ? "Try sending again" : "Send my wishes 🎉"}
      </button>
    </form>
  );
}
