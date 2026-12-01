"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SENDER_KEY } from "./MessageForm";

export function HelpForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reuse the name/email they typed on the message form, if any.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(SENDER_KEY) ?? "{}") as Record<string, string>;
      for (const field of ["name", "email"]) {
        const input = form.elements.namedItem(field) as HTMLInputElement | null;
        if (input && !input.value && saved[field]) input.value = saved[field];
      }
    } catch {
      // Storage unavailable: leave the fields empty.
    }
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const form = new FormData(e.currentTarget);
    const body = String(form.get("body") ?? "").trim();
    if (!String(form.get("name") ?? "").trim()) return setError("Please enter your name.");
    if (!body) return setError("Please tell us what went wrong.");

    setBusy(true);
    try {
      const res = await fetch("/api/help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          body,
          website: form.get("website"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="card p-10 text-center">
        <p className="text-5xl" aria-hidden>👍</p>
        <h2 className="mt-4 font-serif text-3xl font-semibold">Thanks, we got it</h2>
        <p className="mt-4 text-lg text-muted">The family will take a look and get back to you if you left an email.</p>
        <Link href="/" className="btn-secondary mt-8">Back to the message page</Link>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="card space-y-6 p-6 sm:p-10" noValidate>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="field-label">
            Your name <span className="text-danger">*</span>
          </label>
          <input id="name" name="name" required maxLength={80} autoComplete="name" className="input" />
        </div>
        <div>
          <label htmlFor="email" className="field-label">
            Email <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="email" name="email" type="email" maxLength={200} autoComplete="email" className="input" placeholder="you@example.com" />
        </div>
      </div>
      <p className="field-hint -mt-3">Leave your email if you&apos;d like us to get back to you.</p>

      <div>
        <label htmlFor="body" className="field-label">
          What went wrong? <span className="text-danger">*</span>
        </label>
        <textarea
          id="body"
          name="body"
          rows={6}
          maxLength={3000}
          className="input resize-y leading-relaxed"
          placeholder="e.g. My video wouldn't upload from my phone. It got to 40% and stopped."
        />
      </div>

      {/* Honeypot */}
      <div className="hidden" aria-hidden>
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 font-medium text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-primary text-xl" disabled={busy}>
          {busy ? "Sending…" : "Send"}
        </button>
        <Link href="/" className="text-muted underline">Back to the message page</Link>
      </div>
    </form>
  );
}
