"use client";

import { useRef, useState } from "react";

const MAX_SIDE = 1600;

/** Shrink big phone photos before upload so the home page loads fast for everyone. */
async function shrink(file: File): Promise<{ blob: Blob; contentType: string }> {
  const bitmap = await createImageBitmap(file); // also applies the photo's rotation
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Couldn't process that photo.");
  return { blob, contentType: "image/jpeg" };
}

async function jsonFetch<T>(url: string, method: string, body?: object): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export function SitePhotoPanel({ initialUrl, honoreeName }: { initialUrl: string | null; honoreeName: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);

    try {
      setBusy("Preparing photo…");
      let photo: { blob: Blob; contentType: string };
      try {
        photo = await shrink(file);
      } catch {
        throw new Error("This browser can't read that photo (iPhone HEIC photos often do this). Please choose a JPG or PNG.");
      }

      setBusy("Uploading…");
      const { key, url: uploadUrl } = await jsonFetch<{ key: string; url: string }>("/api/admin/photo", "POST", {
        contentType: photo.contentType,
        bytes: photo.blob.size,
      });
      const put = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": photo.contentType },
        body: photo.blob,
      });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);

      setBusy("Saving…");
      const saved = await jsonFetch<{ url: string }>("/api/admin/photo", "PUT", { key });
      setUrl(saved.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm("Remove the photo from the home page?")) return;
    setError(null);
    setBusy("Removing…");
    try {
      await jsonFetch("/api/admin/photo", "DELETE");
      setUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card max-w-2xl space-y-6 p-6 sm:p-8">
      <div>
        <h2 className="text-xl font-semibold">Home page photo</h2>
        <p className="mt-1 text-muted">
          Shown in a circle under the big &ldquo;80&rdquo;. A photo with {honoreeName}&apos;s face near the middle works best.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- served from our own redirect to storage
          <img
            src={url}
            alt={`Current photo of ${honoreeName}`}
            className="size-40 rounded-full border-4 border-gold object-cover shadow-md"
          />
        ) : (
          <div className="grid size-40 place-items-center rounded-full border-4 border-dashed border-line text-center text-sm text-muted">
            No photo yet
          </div>
        )}

        <div className="flex flex-col gap-3">
          <input ref={inputRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
          <button className="btn-primary min-h-10 px-5 py-2" disabled={!!busy} onClick={() => inputRef.current?.click()}>
            {busy ?? (url ? "Replace photo" : "Upload photo")}
          </button>
          {url && !busy && (
            <button className="btn-danger min-h-10 px-5 py-2" onClick={remove}>
              Remove photo
            </button>
          )}
          {url && (
            <a href="/" target="_blank" className="text-sm underline">
              See it on the home page ↗
            </a>
          )}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-danger">{error}</p>}
    </section>
  );
}
