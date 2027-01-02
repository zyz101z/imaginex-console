"use client";

// Stillwater's tab on the Leaderboard: the biggest fish of each kind and who caught it.
import { useEffect, useState } from "react";
import { FISH, type FishRow, type Records } from "@/lib/stillwaterRecords";

const weight = (kg: number) => {
  const lb = kg * 2.2046;
  return lb < 1 ? `${(lb * 16).toFixed(1)} oz` : `${lb.toFixed(2)} lb`;
};
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const PLACES: [FishRow["at"], string][] = [["lake", "Stillwater"], ["river", "Cutbank River"], ["quarry", "Bluestone Quarry"], ["ice", "Lantern Lake"], ["big", "Farwater"]];

export default function StillwaterRecords({ me }: { me?: string }) {
  const [data, setData] = useState<Records | null>(null);
  const [failed, setFailed] = useState(false);
  const [span, setSpan] = useState<"all" | "week">("all");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    fetch("/api/stillwater", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Records) => { if (!off) setData(d); })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
  }, []);

  if (failed) return <p className="text-center py-20 text-gray-400">The records could not be loaded. Please try again in a moment.</p>;
  if (!data) return <p className="text-center py-20 text-gray-500 text-lg">Loading records…</p>;

  const board = data[span];
  // most records held; a tie goes to whoever has more places in the top fives
  const held = new Map<string, { first: number; places: number }>();
  for (const f of FISH) (board[f.id] ?? []).forEach((r, i) => {
    const h = held.get(r.nickname) ?? { first: 0, places: 0 };
    h.places++; if (i === 0) h.first++;
    held.set(r.nickname, h);
  });
  const top = [...held].sort((a, b) => b[1].first - a[1].first || b[1].places - a[1].places)[0];

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h3 className="text-xl font-bold">Biggest fish</h3>
          <p className="text-sm text-gray-400 mt-1">
            {top ? <>Top angler: <b className="text-[var(--accent)]">{top[0]}</b>, holding {top[1].first} {top[1].first === 1 ? "record" : "records"}</> : span === "week" ? "Nobody has landed a fish this week yet. Every record is open." : "No records yet. The first fish of each kind takes it."}
          </p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-gray-800/40">
          {(["all", "week"] as const).map((s) => (
            <button key={s} onClick={() => setSpan(s)} aria-pressed={span === s}
              className={`px-4 py-2 rounded-md text-sm font-bold transition ${span === s ? "bg-[var(--accent)]/20 text-[var(--accent)]" : "text-gray-400 hover:text-gray-200"}`}>
              {s === "all" ? "All time" : "This week"}
            </button>
          ))}
        </div>
      </div>

      {PLACES.map(([at, place]) => (
        <section key={at} className="mb-8">
          <h4 className="text-sm font-bold text-gray-400 mb-3">{place}</h4>
          <div className="grid gap-3 items-start grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
            {FISH.filter((f) => f.at === at).map((f) => {
              const rows = board[f.id] ?? [], best = rows[0], shown = open === f.id;
              // a legend keeps its name to itself until somebody lands it
              const secret = f.legend && !data.all[f.id]?.length;
              return (
                <div key={f.id} className={`rounded-xl border transition ${best?.nickname === me && best ? "bg-[var(--accent)]/10 border-[var(--accent)]/30" : "bg-gray-800/30 border-transparent"}`}>
                  <button onClick={() => setOpen(shown ? null : f.id)} disabled={!best} aria-expanded={shown}
                    className="w-full text-left flex items-center gap-4 p-4 rounded-xl enabled:hover:bg-white/5 transition">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/games/stillwater/fish/${f.id}.webp`} alt="" loading="lazy" className="w-24 h-10 object-contain shrink-0"
                      style={best ? undefined : { filter: "brightness(0) invert(1) opacity(.22)" }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-gray-400">{secret ? "Something old" : f.name}</span>
                      {best ? (
                        <>
                          <span className="block font-bold text-lg leading-tight tabular-nums">{weight(best.kg)}</span>
                          <span className="block text-sm truncate text-[var(--accent)]">{best.nickname}</span>
                        </>
                      ) : <span className="block text-sm text-gray-500">Record open</span>}
                    </span>
                    {best && <span aria-hidden className={`text-gray-500 transition-transform ${shown ? "rotate-180" : ""}`}>▾</span>}
                  </button>
                  {shown && best && (
                    <ol className="px-4 pb-4 text-sm">
                      {rows.map((r, i) => (
                        <li key={r.nickname} className={`grid grid-cols-[20px_1fr_auto] gap-2 py-1.5 border-t border-gray-700/40 ${r.nickname === me ? "text-[var(--accent)]" : ""}`} title={`Recorded ${day(r.date)}`}>
                          <span className="text-gray-500">{i + 1}</span>
                          <span className="truncate">{r.nickname}</span>
                          <span className="font-mono font-bold">{weight(r.kg)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <p className="text-sm text-gray-500">One place each per kind of fish. Only the weight when you landed it counts, and the weekly board starts again every Monday.</p>
    </div>
  );
}
