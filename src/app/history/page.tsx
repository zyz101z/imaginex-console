// /history. The story of ImagineX: when each game launched and the big updates since.
// Linked from the home page and in the sitemap (it was hidden until 2026-12-19). The data lives in src/lib/history.ts.
import type { Metadata } from "next";
import Link from "next/link";
import { games } from "@/lib/games";
import { history, models, type HistoryEntry } from "@/lib/history";

export const metadata: Metadata = {
  title: "The History of ImagineX — Every Game Launch and Major Update",
  description: "The full timeline of the ImagineX web gaming console: when each free browser game launched, every major update since, and the AI models each game was built with.",
  alternates: { canonical: "https://www.imaginex.games/history" },
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const parse = (d: string) => { const [y, m, day] = d.split("-").map(Number); return { y, m, day }; };
const longDate = (d: string) => { const { y, m, day } = parse(d); return `${MONTHS[m - 1]} ${day}, ${y}`; };
const shortDate = (d: string) => { const { y, m, day } = parse(d); return `${MONTHS[m - 1].slice(0, 3)} ${day}, ${y}`; };
const dayNumber = (d: string) => { const { y, m, day } = parse(d); return Math.round(Date.UTC(y, m - 1, day) / 86400000); };
const gameOf = (id?: string) => games.find((g) => g.id === id);

const KIND: Record<HistoryEntry["kind"], { label: string; color: string }> = {
  launch: { label: "New game", color: "#ffd54a" },
  update: { label: "Update", color: "#7dd3fc" },
  platform: { label: "Console", color: "#c4b5fd" },
};

export default function HistoryPage() {
  const sorted = history.map((e, i) => ({ e, i })).sort((a, b) => a.e.date.localeCompare(b.e.date) || a.i - b.i).map((x) => x.e);
  const launches = sorted.filter((e) => e.kind === "launch");
  const first = sorted[0], last = sorted[sorted.length - 1], born = sorted.find((e) => !e.when) ?? first;
  const months: { key: string; label: string; entries: HistoryEntry[] }[] = [];
  for (const e of sorted) {
    const { y, m } = parse(e.date), key = e.when ?? `${y}-${m}`;
    if (!months.length || months[months.length - 1].key !== key) months.push({ key, label: e.when ?? `${MONTHS[m - 1]} ${y}`, entries: [] });
    months[months.length - 1].entries.push(e);
  }
  const stats = [
    { n: launches.length, label: "games launched" },
    { n: sorted.filter((e) => e.kind === "update").length, label: "major updates" },
    { n: dayNumber(last.date) - dayNumber(born.date), label: "days since launch" },
  ];

  return (
    <main className="h-full overflow-auto bg-[#0b0e14] text-gray-200">
      <div className="max-w-3xl mx-auto px-5 py-10">
        <Link href="/" className="text-sm text-gray-400 hover:text-white">← Back to the console</Link>
        <h1 className="mt-6 text-4xl font-bold text-white">The History of ImagineX</h1>
        <p className="mt-3 text-lg text-gray-400">
          Every game that has landed on the shelf and the big updates along the way, from the first designs in {first.when ?? longDate(first.date)} to today. The console went live on {longDate(born.date)}.
        </p>

        <div className="mt-8 grid grid-cols-3 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl border border-gray-800 bg-[#121724] px-4 py-3 text-center">
              <div className="text-3xl font-bold text-white">{s.n}</div>
              <div className="text-xs uppercase tracking-wider text-gray-500">{s.label}</div>
            </div>
          ))}
        </div>

        <h2 className="mt-12 text-2xl font-bold text-white">The shelf, in order of arrival</h2>
        <ol className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6">
          {launches.map((e, i) => {
            const g = gameOf(e.game);
            return (
              <li key={e.title} className="flex items-center gap-3 border-t border-gray-800 py-2.5">
                <span className="w-6 text-right text-sm text-gray-600">{i + 1}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {g && <img src={g.cover} alt="" loading="lazy" className="h-10 w-10 rounded object-cover" />}
                <span className="min-w-0 flex-1 font-bold leading-tight" style={{ color: g?.color ?? "#fff" }}>{e.title}</span>
                <span className="shrink-0 text-sm text-gray-500">{shortDate(e.date)}</span>
              </li>
            );
          })}
        </ol>

        <h2 className="mt-12 text-2xl font-bold text-white">Timeline</h2>
        {months.map((mo) => (
          <section key={mo.key} className="mt-8">
            <h3 className="text-sm font-bold uppercase tracking-widest text-gray-500">{mo.label}</h3>
            <ul className="mt-3 border-l-2 border-gray-800">
              {mo.entries.map((e, i) => {
                const g = gameOf(e.game), k = KIND[e.kind], color = g?.color ?? k.color;
                return (
                  <li key={e.date + e.title + i} className="relative pl-6 pb-5">
                    <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full" style={{ background: color, boxShadow: e.kind === "launch" ? `0 0 10px ${color}` : undefined }} />
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                      <span>{e.when ?? longDate(e.date)}</span>
                      <span className="rounded px-1.5 py-0.5 font-bold uppercase tracking-wider" style={{ color: k.color, border: `1px solid ${k.color}55` }}>{k.label}</span>
                      {g && e.kind === "update" && <span style={{ color: g.color }}>{g.title}</span>}
                    </div>
                    <div className="mt-1 flex items-start gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {g && e.kind === "launch" && <img src={g.cover} alt="" loading="lazy" className="mt-0.5 h-14 w-14 shrink-0 rounded-lg object-cover" />}
                      <div className="min-w-0">
                        <div className={e.kind === "launch" ? "text-xl font-bold" : "font-bold text-gray-100"} style={e.kind === "launch" ? { color } : undefined}>{e.title}</div>
                        {e.note && <p className="mt-0.5 leading-relaxed text-gray-400">{e.note}</p>}
                        {e.builtWith && <p className="mt-1 text-sm text-gray-500">Built with {e.builtWith}</p>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <h2 className="mt-12 text-2xl font-bold text-white">The AI models behind the games</h2>
        <p className="mt-2 text-gray-400">Every game here was built with AI models. These are the ones that have worked on ImagineX, in order of arrival.</p>
        <ul className="mt-4">
          {models.map((m) => (
            <li key={m.name} className="flex flex-col gap-x-4 border-t border-gray-800 py-3 sm:flex-row">
              <div className="shrink-0 sm:w-52">
                <div className="font-bold text-white">{m.name}</div>
                <div className="text-sm text-gray-500">{m.from}</div>
              </div>
              <p className="leading-relaxed text-gray-400">{m.note}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-gray-600">Art, music and voices came from other tools: Meshy for 3D models and sprites, Suno for music, and Voicebox for voices.</p>

        <p className="mt-10 border-t border-gray-800 pt-6 text-sm text-gray-600">To be continued.</p>
      </div>
    </main>
  );
}
