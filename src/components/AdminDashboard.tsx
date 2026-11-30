"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatBytes } from "@/lib/format";
import type { AdminMessage } from "@/lib/messages";

type Status = AdminMessage["status"];
type Filter = Status | "all";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "pending", label: "To review" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "all", label: "All" },
];

const STATUS_STYLE: Record<Status, string> = {
  pending: "bg-gold-soft text-gold-deep",
  approved: "bg-success/10 text-success",
  rejected: "bg-danger/10 text-danger",
};

async function api(id: string, method: "PATCH" | "DELETE", body?: object) {
  const res = await fetch(`/api/admin/messages/${id}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Request failed");
}

function MessageCard({
  m,
  onUpdate,
  onDelete,
}: {
  m: AdminMessage;
  onUpdate: (patch: Partial<AdminMessage>) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [order, setOrder] = useState(String(m.sortOrder));
  const [note, setNote] = useState(m.adminNote ?? "");

  return (
    <article className="card overflow-hidden">
      <div className="grid gap-0 md:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="bg-ink/5">
          {m.mediaUrl && m.mediaKind === "video" && (
            <video src={m.mediaUrl} controls playsInline preload="metadata" className="h-full max-h-80 w-full bg-black" />
          )}
          {m.mediaUrl && m.mediaKind === "audio" && (
            <div className="p-5">
              <p className="mb-2 text-sm font-semibold">🎙️ Voice message</p>
              <audio src={m.mediaUrl} controls preload="metadata" className="w-full" />
            </div>
          )}
          {m.mediaKind !== "none" && !m.uploadComplete && (
            <p className="p-5 text-sm font-medium text-danger">⚠ Upload never finished. Nothing to play.</p>
          )}
          {m.mediaKind === "none" && <p className="p-5 text-sm text-muted">Text only</p>}
        </div>

        <div className="space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{m.name}</h2>
            {m.relationship && <span className="text-muted">· {m.relationship}</span>}
            <span className={`rounded-full px-3 py-0.5 text-xs font-semibold uppercase ${STATUS_STYLE[m.status]}`}>
              {m.status}
            </span>
            {!m.showOnTribute && (
              <span className="rounded-full bg-ink/10 px-3 py-0.5 text-xs font-semibold">Not on tribute page</span>
            )}
          </div>
          <p className="text-sm text-muted">
            {new Date(m.createdAt).toLocaleString()}
            {m.email && (
              <>
                {" · "}
                <a className="underline" href={`mailto:${m.email}`}>{m.email}</a>
              </>
            )}
            {m.mediaSource && ` · ${m.mediaSource} ${m.mediaKind}`}
            {m.mediaBytes ? ` · ${formatBytes(m.mediaBytes)}` : ""}
          </p>
          {m.body && <p className="whitespace-pre-line rounded-xl bg-paper p-4 leading-relaxed">{m.body}</p>}

          <div className="flex flex-wrap items-end gap-3 pt-2">
            {m.status !== "approved" && (
              <button className="btn-primary min-h-10 px-5 py-2" onClick={() => onUpdate({ status: "approved" })}>
                ✓ Approve
              </button>
            )}
            {m.status !== "rejected" && (
              <button className="btn-secondary min-h-10 px-5 py-2" onClick={() => onUpdate({ status: "rejected" })}>
                Reject
              </button>
            )}
            {m.status !== "pending" && (
              <button className="btn-secondary min-h-10 px-5 py-2" onClick={() => onUpdate({ status: "pending" })}>
                Back to review
              </button>
            )}
            <label className="text-sm">
              <span className="block text-muted">Order</span>
              <input
                type="number"
                value={order}
                onChange={(e) => setOrder(e.target.value)}
                onBlur={() => Number(order) !== m.sortOrder && onUpdate({ sortOrder: Number(order) || 0 })}
                className="input w-24 px-3 py-1.5 text-base"
              />
            </label>
            <button
              className="btn-danger ml-auto min-h-10 px-5 py-2"
              onClick={() => confirm(`Permanently delete the message from ${m.name}?`) && onDelete()}
            >
              Delete
            </button>
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (m.adminNote ?? "") && onUpdate({ adminNote: note || null })}
            placeholder="Private note (e.g. trim the first 5 seconds)"
            className="input px-3 py-2 text-sm"
          />
        </div>
      </div>
    </article>
  );
}

export function AdminDashboard({ initialItems, tributeKey }: { initialItems: AdminMessage[]; tributeKey: string | null }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [filter, setFilter] = useState<Filter>("pending");
  const [error, setError] = useState<string | null>(null);

  const counts = Object.fromEntries(
    FILTERS.map((f) => [f.id, f.id === "all" ? items.length : items.filter((m) => m.status === f.id).length]),
  ) as Record<Filter, number>;
  const visible = (filter === "all" ? items : items.filter((m) => m.status === filter)).toSorted((a, b) =>
    filter === "approved" ? a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt) : 0,
  );
  const clips = items.filter((m) => m.status === "approved" && m.mediaUrl).length;

  async function update(id: string, patch: Partial<AdminMessage>) {
    setError(null);
    try {
      await api(id, "PATCH", patch);
      setItems((all) => all.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api(id, "DELETE");
      setItems((all) => all.filter((m) => m.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10">
      <header className="mb-8 flex flex-wrap items-center gap-4">
        <h1 className="mr-auto font-serif text-3xl">Messages</h1>
        <a className="btn-secondary min-h-10 px-4 py-2 text-sm" href={`/tribute${tributeKey ? `?key=${encodeURIComponent(tributeKey)}` : ""}`} target="_blank">
          View tribute page ↗
        </a>
        <a className="btn-secondary min-h-10 px-4 py-2 text-sm" href="/api/admin/export?format=csv">Emails CSV</a>
        <a className="btn-secondary min-h-10 px-4 py-2 text-sm" href="/api/admin/export" target="_blank">Export JSON</a>
        <button className="btn-secondary min-h-10 px-4 py-2 text-sm" onClick={logout}>Log out</button>
      </header>

      <dl className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Total", items.length],
          ["To review", counts.pending],
          ["Approved", counts.approved],
          ["Approved clips", clips],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-serif text-3xl">{value}</dd>
          </div>
        ))}
      </dl>

      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Filter messages">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === f.id ? "bg-ink text-paper" : "bg-card text-ink"}`}
          >
            {f.label} ({counts[f.id]})
          </button>
        ))}
      </nav>

      {error && <p role="alert" className="mb-4 rounded-xl bg-danger/10 p-3 text-danger">{error}</p>}
      {filter === "approved" && (
        <p className="mb-4 text-sm text-muted">Lower numbers come first on the tribute page and in the compiled video.</p>
      )}

      <div className="space-y-5">
        {visible.length === 0 && <p className="card p-8 text-center text-muted">Nothing here yet.</p>}
        {visible.map((m) => (
          <MessageCard key={m.id} m={m} onUpdate={(p) => update(m.id, p)} onDelete={() => remove(m.id)} />
        ))}
      </div>
    </main>
  );
}
