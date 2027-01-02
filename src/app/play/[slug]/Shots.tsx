"use client";
// The row of game pictures under the Play button. Click one to see it bigger.
import { useRef, useState } from "react";
import type { GameShot } from "@/lib/gameShots";

export default function Shots({ shots, title, color }: { shots: GameShot[]; title: string; color: string }) {
  const box = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const open = (i: number) => { setAt(i); box.current?.showModal(); };
  const step = (d: number) => setAt((i) => (i + d + shots.length) % shots.length);
  const big = shots[at];
  const btn = "min-h-11 px-4 rounded-lg bg-white/10 hover:bg-white/20 font-semibold text-white";

  return (
    <section className="mt-10" aria-label={`Pictures from ${title}`}>
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        {shots.map((s, i) => (
          <button key={s.src} type="button" onClick={() => open(i)} aria-label={`See bigger: ${s.caption}`}
            className={`group text-left cursor-pointer ${i === 0 ? "col-span-2" : ""} ${i < 2 ? "sm:col-span-3" : "sm:col-span-2"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.src} alt={s.alt} width={1600} height={900}
              className="w-full h-auto aspect-video object-cover rounded-lg transition group-hover:brightness-110" />
            <span className="block mt-1.5 text-sm text-gray-400 group-hover:text-white">{s.caption}</span>
          </button>
        ))}
      </div>

      <dialog ref={box} aria-label={big.caption}
        onClick={(e) => { if (e.target === box.current) box.current?.close(); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
        className="m-auto p-0 w-[min(94vw,1400px,140vh)] max-w-none max-h-none rounded-xl overflow-hidden bg-[#0b0e14] text-gray-200 backdrop:bg-black/80">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={big.src} alt={big.alt} width={1600} height={900} className="block w-full h-auto" />
        <div className="flex flex-wrap items-center gap-2 p-3">
          <p className="grow font-semibold" style={{ color }}>{big.caption}</p>
          <button type="button" className={btn} onClick={() => step(-1)}>Back</button>
          <button type="button" className={btn} onClick={() => step(1)}>Next</button>
          <button type="button" className={btn} onClick={() => box.current?.close()}>Close</button>
        </div>
      </dialog>
    </section>
  );
}
