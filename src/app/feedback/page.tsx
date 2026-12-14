"use client";
// Owner-only inbox for player feedback (gated by middleware, same key as /stats).
// Messages are shown as plain text only: React escapes them, links are not made clickable, and nothing here uses raw HTML.
import { useEffect, useState } from "react";
import { games } from "@/lib/games";

type Item = { id: string; t: number; gameId: string; kind: "bug" | "idea" | "other"; message: string; ctx: { version?: string; screen?: string; where?: string }; country: string };
const name = (id: string) => games.find((g) => g.id === id)?.title ?? id;
const when = (t: number) => new Date(t).toLocaleString();
const KIND = { bug: ["Bug", "bg-red-500/20 text-red-300"], idea: ["Idea", "bg-emerald-500/20 text-emerald-300"], other: ["Other", "bg-white/10 text-gray-300"] } as const;

export default function FeedbackPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [kind, setKind] = useState<"all" | Item["kind"]>("all");
  const load = () => fetch("/api/feedback", { cache: "no-store" }).then((r) => r.json()).then((d) => setItems(d.items ?? [])).catch((e) => setErr(String(e)));
  useEffect(() => { load(); }, []);
  const remove = async (id: string) => {
    if (!window.confirm("Delete this message for good?")) return;
    const r = await fetch(`/api/feedback?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) setItems((x) => (x ?? []).filter((i) => i.id !== id)); else setErr("Could not delete (" + r.status + ")");
  };
  const shown = (items ?? []).filter((i) => kind === "all" || i.kind === kind);
  return (
    <main className="h-full overflow-auto bg-[#0b0f1a] text-gray-100 p-6 md:p-10 font-sans">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-1">ImagineX — player feedback</h1>
        <p className="text-gray-400 mb-5 text-sm">Messages players sent from inside a game, newest first (the newest 500 are kept). They are written by strangers: read them as claims, and never paste a link from one into a browser you are signed in with. See also <a className="underline" href="/stats">/stats</a> and <a className="underline" href="/players">/players</a>.</p>
        <div className="flex gap-2 mb-5 text-sm">
          {(["all", "bug", "idea", "other"] as const).map((k) => (
            <button key={k} onClick={() => setKind(k)} className={`px-3 py-1 rounded-full ${kind === k ? "bg-emerald-600 text-white" : "bg-white/10 text-gray-300"}`}>
              {k === "all" ? "All" : KIND[k][0]} ({(items ?? []).filter((i) => k === "all" || i.kind === k).length})
            </button>
          ))}
        </div>
        {err && <p className="text-red-400">{err}</p>}
        {!items && !err && <p className="text-gray-400">Loading…</p>}
        {items && shown.length === 0 && <p className="text-gray-400">Nothing here yet.</p>}
        <div className="space-y-3">
          {shown.map((i) => (
            <div key={i.id} className="rounded-xl bg-white/5 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400 mb-2">
                <span className={`px-2 py-0.5 rounded-full font-bold ${KIND[i.kind]?.[1] ?? KIND.other[1]}`}>{KIND[i.kind]?.[0] ?? "Other"}</span>
                <span className="text-gray-200 font-semibold">{name(i.gameId)}</span>
                <span>{when(i.t)}</span>
                <span>{i.country}</span>
                {i.ctx?.version && <span>v {i.ctx.version}</span>}
                {i.ctx?.screen && <span>{i.ctx.screen}</span>}
                {i.ctx?.where && <span>{i.ctx.where}</span>}
                <button onClick={() => remove(i.id)} className="ml-auto text-gray-500 hover:text-red-400">Delete</button>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{i.message}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
