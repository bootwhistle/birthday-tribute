"use client";

import { useState } from "react";
import type { AdminHelpRequest } from "@/lib/help";

async function api(id: string, method: "PATCH" | "DELETE", body?: object) {
  const res = await fetch(`/api/admin/help/${id}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Request failed");
}

export function HelpRequestsPanel({
  items,
  setItems,
}: {
  items: AdminHelpRequest[];
  setItems: React.Dispatch<React.SetStateAction<AdminHelpRequest[]>>;
}) {
  const [showResolved, setShowResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = items.filter((r) => !r.resolved);
  const visible = showResolved ? items : open;

  async function setResolved(id: string, resolved: boolean) {
    setError(null);
    try {
      await api(id, "PATCH", { resolved });
      const resolvedAt = resolved ? new Date().toISOString() : null;
      setItems((all) => all.map((r) => (r.id === id ? { ...r, resolved, resolvedAt } : r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api(id, "DELETE");
      setItems((all) => all.filter((r) => r.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <p className="mr-auto text-muted">
          Problems guests reported from the &ldquo;Having trouble?&rdquo; page. No emails are sent, so check here.
        </p>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="size-4"
          />
          Show resolved ({items.length - open.length})
        </label>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-danger/10 p-3 text-danger">{error}</p>}

      <div className="space-y-4">
        {visible.length === 0 && (
          <p className="card p-8 text-center text-muted">{open.length === 0 ? "No open problems. 🎉" : "Nothing here."}</p>
        )}
        {visible.map((r) => (
          <article key={r.id} className={`card space-y-3 p-5 ${r.resolved ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{r.name}</h2>
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-semibold uppercase ${
                  r.resolved ? "bg-success/10 text-success" : "bg-gold-soft text-gold-deep"
                }`}
              >
                {r.resolved ? "Resolved" : "Open"}
              </span>
            </div>
            <p className="text-sm text-muted">
              {new Date(r.createdAt).toLocaleString()}
              {r.email ? (
                <>
                  {" · "}
                  <a className="underline" href={`mailto:${r.email}`}>{r.email}</a>
                </>
              ) : (
                " · no email left"
              )}
            </p>
            <p className="whitespace-pre-line rounded-xl bg-paper p-4 leading-relaxed">{r.body}</p>
            {r.userAgent && <p className="break-all text-xs text-muted">Device: {r.userAgent}</p>}
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                className={`${r.resolved ? "btn-secondary" : "btn-primary"} min-h-10 px-5 py-2`}
                onClick={() => setResolved(r.id, !r.resolved)}
              >
                {r.resolved ? "Reopen" : "✓ Mark resolved"}
              </button>
              <button
                className="btn-danger ml-auto min-h-10 px-5 py-2"
                onClick={() => confirm(`Delete the report from ${r.name}?`) && remove(r.id)}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
