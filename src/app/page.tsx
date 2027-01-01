"use client";

import { createPortal } from "react-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import { games, Game } from "@/lib/games";
import { gameSeoById } from "@/lib/gameSeo";
import {
  getProfile,
  saveProfile,
  PlayerProfile,
  updatePlayTime,
  syncProfile,
  markGuest,
  queuePendingScore,
  flushPendingScores,
  getStats,
  getLeaderboard,
  addLeaderboardEntry,
} from "@/lib/storage";
import { containsProfanity } from "@/lib/profanity";
import { getArrival } from "@/lib/arrival";
import HomeAbout, { homeJsonLd } from "./HomeAbout";
import StillwaterRecords from "./StillwaterRecords";

// --- Icons (inline SVGs) ---
function IconHome({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}
function IconGames({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <line x1="6" y1="12" x2="6" y2="12.01" />
      <line x1="10" y1="12" x2="10" y2="12.01" />
      <path d="M15 9.4V14" />
      <path d="M17.5 11.5H12.5" />
    </svg>
  );
}
function IconProfile({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}
function IconTrophy({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}
function IconBack({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}
function IconPlay({ className }: { className?: string }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}
function IconClock({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

// --- Helpers ---
function formatPlayTime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

// --- Boot Screen ---
// Launched games with a /play landing page (gameSeo is the public-games source of truth).
const publicGames = games.filter((g) => g.status === "available" && gameSeoById(g.id));

function BootScreen({ onDone }: { onDone: () => void }) {
  // the splash moves on by itself after three seconds, unless the visitor has scrolled down to read
  const reading = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => { if (!reading.current) onDone(); }, 3000);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="fixed inset-0 bg-[#050510] z-50 overflow-y-auto" onScroll={(e) => { if (e.currentTarget.scrollTop > 40) reading.current = true; }}>
    <div
      className="relative min-h-screen flex flex-col items-center justify-center cursor-pointer"
      onClick={onDone}
    >
      <div className="boot-logo flex flex-col items-center gap-6">
        <img
          src="/Imaginex.png"
          alt="ImagineX"
          className="w-64 h-auto opacity-90"
        />
        <h1 className="text-4xl font-bold tracking-wider glow-text text-[var(--accent)]">
          imagineX
        </h1>
      </div>
      <div className="mt-12 boot-line h-[2px] bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent max-w-xs mx-auto" />
      <p className="mt-8 text-sm text-gray-500 animate-pulse">
        Press anywhere to continue
      </p>

      {/* Crawlable catalog. This is the only markup in the home page's server HTML, so it is what
          search engines and AI assistants see when they read the site as text: every launched game,
          one sentence each, linking to its server-rendered /play page. Visible, small, and honest. */}
      <nav aria-label="All games" className="absolute bottom-6 left-0 right-0 px-6 text-center" onClick={(e) => e.stopPropagation()}>
        <p className="text-xs text-gray-500">
          Free browser games — no download:{" "}
          {publicGames.map((g, i) => (
            <span key={g.id}>
              {i > 0 && <span className="text-gray-700"> · </span>}
              <a href={`/play/${g.id}`} className="text-gray-400 hover:text-white" title={g.description}>{g.title}</a>
            </span>
          ))}
          <span className="text-gray-700"> · </span>
          <a href="/games" className="text-gray-400 hover:text-white">Browse all games →</a>
          <span className="text-gray-700"> · </span>
          <a href="/history" className="text-gray-400 hover:text-white">History of ImagineX</a>
        </p>
      </nav>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Free browser games on ImagineX",
            itemListElement: publicGames.map((g, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `https://www.imaginex.games/play/${g.id}`,
              item: { "@type": "VideoGame", name: g.title, description: g.description, genre: g.genre, gamePlatform: "Web browser" },
            })),
          }),
        }}
      />
    </div>
      {/* Under the splash: what ImagineX is, in words. See HomeAbout.tsx. */}
      <HomeAbout />
      <button onClick={onDone} className="block mx-auto mb-12 px-8 py-3 rounded-xl font-bold text-black bg-[var(--accent)] hover:brightness-110">
        ▶ Open the console
      </button>
      {homeJsonLd.map((j, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(j) }} />
      ))}
    </div>
  );
}

// --- Profile Setup Modal ---
function ProfileSetup({ onSave, subtitle = "Create your player profile", onCancel, about = false }: { onSave: (profile: PlayerProfile) => void; subtitle?: string; onCancel?: () => void; about?: boolean }) {
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const colors = ["#4fc3f7", "#f44336", "#66bb6a", "#ffa726", "#ab47bc", "#26c6da", "#ef5350", "#8d6e63"];
  const [selectedColor, setSelectedColor] = useState(colors[0]);

  const handleSubmit = () => {
    const name = nickname.trim();
    if (!name) return;
    if (containsProfanity(name)) {
      setError("That name isn't allowed. Please choose another.");
      return;
    }
    onSave({ nickname: name, avatarColor: selectedColor, createdAt: Date.now() });
  };

  return (
    <div className={`fixed inset-0 z-40 fade-in ${about ? "bg-[#050510] overflow-y-auto" : "bg-black/80 flex items-center justify-center"}`}>
      <div className={about ? "min-h-screen flex items-center justify-center" : "contents"}>
      <div className="bg-[var(--card-bg)] border border-[var(--accent)]/30 rounded-2xl p-8 max-w-md w-full mx-4 slide-up">
        <h2 className="text-2xl font-bold mb-2 glow-text text-[var(--accent)]">
          Welcome to ImagineX
        </h2>
        <p className="text-gray-400 mb-6 text-sm">{subtitle}</p>

        <label className="block text-sm text-gray-300 mb-2">Nickname</label>
        <input
          type="text"
          value={nickname}
          onChange={(e) => { setNickname(e.target.value.slice(0, 20)); setError(""); }}
          placeholder="Enter your name..."
          className={`w-full bg-[var(--background)] border rounded-lg px-4 py-3 text-white focus:outline-none transition ${error ? "border-red-500" : "border-gray-700 focus:border-[var(--accent)]"} mb-1`}
          autoFocus
          onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); }}
        />
        {error && <p className="text-red-400 text-xs mb-4">{error}</p>}
        {!error && <div className="mb-5" />}

        <label className="block text-sm text-gray-300 mb-3">Avatar Color</label>
        <div className="flex gap-3 mb-8">
          {colors.map((c) => (
            <button
              key={c}
              onClick={() => setSelectedColor(c)}
              className={`w-10 h-10 rounded-full transition-transform ${selectedColor === c ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-[var(--card-bg)]" : "hover:scale-110"}`}
              style={{ background: c }}
            />
          ))}
        </div>

        <button
          onClick={handleSubmit}
          disabled={!nickname.trim()}
          className="w-full py-3 rounded-xl font-bold text-black bg-[var(--accent)] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          Start Playing
        </button>
        {onCancel && (
          <button onClick={onCancel} className="w-full mt-3 py-2 text-sm text-gray-400 hover:text-gray-200 transition">
            Not now
          </button>
        )}
      </div>
      </div>
      {about && <p className="-mt-14 mb-6 text-center text-xs text-gray-500">New here? Scroll down to see what ImagineX is ↓</p>}
      {about && <HomeAbout />}
    </div>
  );
}

// --- Cartridge with Cover Art ---
function Cartridge({ game, onClick }: { game: Game; onClick: () => void }) {
  return (
    <div
      className="cartridge shrink-0"
      style={{
        background: `linear-gradient(180deg, ${game.cartridgeColor}, ${game.cartridgeColor}dd)`,
        ["--cart-glow" as string]: `${game.color}60`,
      } as React.CSSProperties}
      onClick={game.status === "available" ? onClick : undefined}
    >
      {/* Label with cover art */}
      <div className="cartridge-label overflow-hidden" style={{ background: game.cartridgeLabelColor }}>
        <img
          src={game.cover}
          alt={game.title}
          className="w-full h-full object-cover"
          draggable={false}
        />
        {game.status === "coming_soon" && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
            <span className="text-[8px] font-bold bg-black/60 text-white/80 px-2 py-1 rounded-full">
              Coming Soon
            </span>
          </div>
        )}
      </div>
      {/* Connector pins */}
      <div className="cartridge-pins">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="cartridge-pin" />
        ))}
      </div>
    </div>
  );
}

// --- Game Detail with Cartridge Insert ---
// Cross-promo order: the most polished games first, everything else after.
const PROMO_ORDER = ["crazy-golf-kingdom", "tank-wars", "divided-states", "gridiron-gm", "pig-merge-tycoon", "freight-nation", "creature-cove", "x-bros"];
function promoGames(excludeId: string, n = 6): Game[] {
  const rank = (id: string) => { const i = PROMO_ORDER.indexOf(id); return i < 0 ? 99 : i; };
  return games.filter((g) => g.status === "available" && g.id !== excludeId).sort((a, b) => rank(a.id) - rank(b.id)).slice(0, n);
}

function GameDetail({
  game,
  onPlay,
  onBack,
  onPick,
}: {
  game: Game;
  onPlay: () => void;
  onBack: () => void;
  onPick: (g: Game) => void;
}) {
  const [save, setSave] = useState<{ totalPlayTime: number } | null>(null);
  // Phases: idle -> lifting -> dropping (tilts + slides INTO the slot) -> seated (thunk, dust) -> reading (LED chase) -> launching (push-in + colour wash)
  type Phase = "idle" | "lifting" | "dropping" | "seated" | "reading" | "launching";
  const [phase, setPhase] = useState<Phase>("idle");
  const inserting = phase !== "idle";
  const seatedOrLater = phase === "seated" || phase === "reading" || phase === "launching";

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`imaginex_save_${game.id}`);
      if (raw) setSave(JSON.parse(raw));
    } catch { /* ignore */ }
  }, [game.id]);

  const playInsertSound = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const now = ctx.currentTime;

      // Mechanical slide sound (filtered noise burst)
      const noiseLen = 0.45;
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * noiseLen, ctx.sampleRate);
      const noiseData = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseData.length; i++) noiseData[i] = (Math.random() * 2 - 1) * 0.3;
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.setValueAtTime(800, now);
      noiseFilter.frequency.linearRampToValueAtTime(200, now + noiseLen);
      noiseFilter.Q.value = 2;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.4, now);
      noiseGain.gain.linearRampToValueAtTime(0, now + noiseLen);
      noiseSrc.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
      noiseSrc.start(now + 0.5);

      // Thunk + latch click when the cartridge seats (0.9 s)
      const thunk = ctx.createOscillator();
      thunk.type = "sine";
      thunk.frequency.setValueAtTime(110, now + 1.15);
      thunk.frequency.exponentialRampToValueAtTime(35, now + 1.25);
      const thunkGain = ctx.createGain();
      thunkGain.gain.setValueAtTime(0.7, now + 1.15);
      thunkGain.gain.exponentialRampToValueAtTime(0.01, now + 1.3);
      thunk.connect(thunkGain).connect(ctx.destination);
      thunk.start(now + 1.15);
      thunk.stop(now + 1.3);
      const clickOsc = ctx.createOscillator();
      clickOsc.type = "square";
      clickOsc.frequency.setValueAtTime(900, now + 1.18);
      clickOsc.frequency.exponentialRampToValueAtTime(200, now + 1.22);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.25, now + 1.18);
      clickGain.gain.exponentialRampToValueAtTime(0.01, now + 1.24);
      clickOsc.connect(clickGain).connect(ctx.destination);
      clickOsc.start(now + 1.18);
      clickOsc.stop(now + 1.24);

      // "Reading" ticks while the LEDs chase (1.05 → 1.6 s)
      [0, 1, 2, 3, 4].forEach((i) => {
        const t = now + 1.3 + i * 0.13;
        const o = ctx.createOscillator();
        o.type = "square";
        o.frequency.setValueAtTime(1800 + i * 120, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.06, t);
        g.gain.exponentialRampToValueAtTime(0.005, t + 0.05);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.06);
      });

      // Power-on chime (ascending tones) as the console pushes in
      [440, 554, 659, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        const t = now + 2.0 + i * 0.11;
        osc.frequency.setValueAtTime(freq, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.2, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
        osc.connect(g).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });

      // Cleanup
      setTimeout(() => ctx.close(), 3000);
    } catch { /* audio not available */ }
  }, []);

  const insertTimersRef = useRef<number[]>([]);

  const handleInsert = () => {
    if (phase !== "idle") return;
    playInsertSound();
    setPhase("lifting");
    insertTimersRef.current = [
      window.setTimeout(() => setPhase("dropping"), 350),
      window.setTimeout(() => setPhase("seated"), 1150),
      window.setTimeout(() => setPhase("reading"), 1250),
      window.setTimeout(() => setPhase("launching"), 2000),
      window.setTimeout(() => onPlay(), 2600),
    ];
  };

  // click anywhere during the sequence to skip straight to the game
  const handleSkip = () => {
    if (!inserting) return;
    insertTimersRef.current.forEach((t) => window.clearTimeout(t));
    onPlay();
  };

  useEffect(() => {
    return () => {
      insertTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    setPhase("idle");
  }, [game.id]);

  return (
    <div className="fade-in h-full overflow-y-auto p-6">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-gray-400 hover:text-white transition mb-6"
      >
        <IconBack /> Back to Library
      </button>

      <div className="max-w-3xl mx-auto">
        {/* Console + Cartridge area */}
        <div className="flex flex-col items-center mb-10" onClick={handleSkip}>
          {/* Scene: console art with the cartridge in a 3D layer above it. Fixed 420px art width; the slot quad below is in % of that art. */}
          <div
            className={`cart-scene relative inline-block ${phase === "launching" ? "cart-scene-launch" : ""}`}
            style={{ paddingTop: "160px", ["--game-color" as string]: game.color } as React.CSSProperties}
          >
            {/* Cartridge layer — clipped at the slot's near edge so it visibly goes INTO the console */}
            <div className={`cart-layer ${phase === "dropping" || seatedOrLater ? "cart-layer-clip" : ""}`}>
              <div
                className={`cart-phase-${phase}`}
                style={{ position: "absolute", left: "61.5%", top: "10px", transformOrigin: "50% 100%" }}
              >
                <div
                  className={`cartridge cart-body w-[100px] h-[140px] ${phase === "idle" ? "cursor-pointer" : ""}`}
                  style={{
                    background: `linear-gradient(180deg, ${game.cartridgeColor}, ${game.cartridgeColor}dd)`,
                    ["--cart-glow" as string]: `${game.color}60`,
                    marginLeft: "-50px",
                  } as React.CSSProperties}
                  onClick={(e) => { e.stopPropagation(); handleInsert(); }}
                >
                  <div className="cartridge-label overflow-hidden" style={{ background: game.cartridgeLabelColor }}>
                    <img
                      src={game.cover}
                      alt={game.title}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                    <div className={`cart-gloss ${phase === "lifting" ? "cart-gloss-sweep" : ""}`} />
                  </div>
                  <div className="cartridge-pins">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="cartridge-pin" />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Console art + reactive overlays (all positioned in % of the art) */}
            <div className={`relative z-10 cart-console ${phase === "seated" ? "console-bump" : ""}`}>
              <img
                src="/Imaginex.png"
                alt="ImagineX Console"
                className="w-[420px] h-auto drop-shadow-2xl"
                draggable={false}
              />

              {/* Slot glow: wakes as the cart approaches, flashes on seat, breathes while reading */}
              <div className={`slot-glow ${phase === "dropping" ? "slot-glow-approach" : ""} ${phase === "seated" ? "slot-glow-flash" : ""} ${phase === "reading" || phase === "launching" ? "slot-glow-on" : ""} ${phase === "idle" ? "slot-glow-idle" : ""}`} />

              {/* Dust puff on seat */}
              {phase === "seated" && (
                <div className="dust-puff">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <span key={i} className="dust" style={{ ["--a" as string]: `${(i / 10) * 360}deg`, ["--d" as string]: `${18 + (i % 3) * 8}px` } as React.CSSProperties} />
                  ))}
                </div>
              )}

              {/* Accent strip takes the game's colour once the cart is read */}
              <div className={`accent-strip ${phase === "reading" || phase === "launching" ? "accent-strip-on" : ""}`} />

              {/* Front indicator LEDs chase while reading, then hold */}
              <div className="led-row">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span key={i} className={`led ${phase === "reading" ? "led-chase" : ""} ${phase === "launching" ? "led-on" : ""}`} style={{ ["--i" as string]: i } as React.CSSProperties} />
                ))}
              </div>
            </div>

          </div>

          {/* Power-on wash: floods the whole screen with the game colour then flashes white. Lives OUTSIDE the
              animated scene: position:fixed inside a transformed ancestor would be clipped to that box. */}
          {phase === "launching" && typeof document !== "undefined" && createPortal(
            <div className="boot-wash" style={{ background: `radial-gradient(ellipse at 50% 40%, ${game.color}, ${game.color}cc 45%, #000 100%)` }} />,
            document.body
          )}

          {/* Status text */}
          <div className="mt-6 h-6">
            {phase === "idle" && (
              <p className="text-sm text-gray-400 animate-pulse">
                Click the cartridge to insert
              </p>
            )}
            {(phase === "lifting" || phase === "dropping") && (
              <p className="text-sm text-[var(--accent)]">
                Inserting…
              </p>
            )}
            {(phase === "seated" || phase === "reading") && (
              <p className="text-sm text-[var(--accent)] font-bold cart-text-pulse">
                Reading cartridge…
              </p>
            )}
            {phase === "launching" && (
              <p className="text-sm text-green-400 font-bold cart-text-pulse">
                Launching {game.title}…
              </p>
            )}
          </div>
        </div>

        {/* Game info */}
        <div className="flex items-center gap-6 mb-4">
          <h2 className="text-2xl font-bold" style={{ color: game.color }}>{game.title}</h2>
          <span className="text-sm text-gray-400 bg-gray-800 px-3 py-1 rounded-full">
            {game.genre}
          </span>
          {save && save.totalPlayTime > 0 && (
            <span className="text-sm text-gray-400 flex items-center gap-1">
              <IconClock /> {formatPlayTime(save.totalPlayTime)} played
            </span>
          )}
        </div>

        <p className="text-gray-400 mb-6">{game.description}</p>

        {/* Manual play button as fallback */}
        {phase === "idle" && (
          <button
            onClick={handleInsert}
            className="flex items-center gap-3 px-6 py-3 rounded-xl font-bold text-black transition hover:brightness-110"
            style={{ background: game.color }}
          >
            <IconPlay />
            Insert & Play
          </button>
        )}

        {/* Quiet cross-promo: a static row under the game info. No pop-ups, no timers. */}
        {phase === "idle" && (
          <div className="mt-10 pt-6 border-t border-gray-800">
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">More free games</p>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {promoGames(game.id).map((g) => (
                <button key={g.id} onClick={() => onPick(g)} className="shrink-0 w-24 text-left group" title={g.title}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.cover} alt="" className="w-24 h-36 object-cover rounded-lg opacity-80 group-hover:opacity-100 transition" loading="lazy" />
                  <span className="block mt-1 text-xs text-gray-400 group-hover:text-white truncate">{g.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Game Player (iframe) ---
function GamePlayer({
  game,
  onExit,
  onMoreGames,
  onProfileSave,
}: {
  game: Game;
  onExit: () => void;
  onMoreGames: () => void;
  onProfileSave: (p: PlayerProfile) => void;
}) {
  const startTimeRef = useRef(Date.now());
  const [showExit, setShowExit] = useState(false);
  // guest (deep-link) players: a score waits until they pick a nickname; offered once per score, never mid-play
  const [scoreWaiting, setScoreWaiting] = useState(false);
  const [askName, setAskName] = useState(false);

  useEffect(() => {
    startTimeRef.current = Date.now();

    const flush = () => {
      const seconds = Math.floor((Date.now() - startTimeRef.current) / 1000);
      if (seconds > 0) {
        updatePlayTime(game.id, seconds);
        startTimeRef.current = Date.now();
        syncProfile(true); // keep /players current while a game is open
      }
    };

    const interval = window.setInterval(flush, 30_000);
    const onPageHide = () => flush();
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
      flush();
    };
  }, [game.id]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowExit((prev) => !prev);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    // Play counter (see /api/play and /stats): one ping per game launch, fire-and-forget.
    try {
      void fetch("/api/play", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameId: game.id, src: getArrival()?.src }), keepalive: true }).catch(() => {});
    } catch {}
    const handler = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      // a game's own quiet "More free games" link (e.g. Gridiron GM's menu) asks for the shelf
      if (e.data && e.data.type === "imaginex-nav" && e.data.to === "games") { onMoreGames(); return; }
      // a game that keeps its own boards (Stillwater's fish records) has something waiting for a nickname
      if (e.data && e.data.type === "imaginex-need-name" && e.data.gameId === game.id) { if (!getProfile()) setScoreWaiting(true); return; }
      if (e.data && e.data.type === "imaginex-score" && e.data.gameId === game.id) {
        const profile = getProfile();
        if (!profile) {
          queuePendingScore({ gameId: e.data.gameId, score: e.data.score, date: Date.now() });
          setScoreWaiting(true);
          return;
        }
        void addLeaderboardEntry({
          nickname: profile?.nickname || e.data.nickname || "Player",
          gameId: e.data.gameId,
          score: e.data.score,
          date: Date.now(),
        });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [game.id, onMoreGames]);

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Reveal the exit bar only from the top-LEFT corner, so the hover zone never
          covers a game's own top-right buttons (e.g. Sound / How to Play). Only present
          while the bar is hidden — otherwise it would sit on top of the Exit button and
          swallow its clicks. */}
      {!showExit && (
        <div
          className="absolute top-0 left-0 w-72 h-14 z-20"
          onMouseEnter={() => setShowExit(true)}
        />
      )}
      <div
        className={`absolute top-0 left-0 right-0 z-10 bg-gradient-to-b from-black/90 to-transparent transition-opacity duration-300 ${showExit ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onMouseLeave={() => setShowExit(false)}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onExit}
              className="flex items-center gap-2 bg-gray-800/80 hover:bg-gray-700 px-4 py-2 rounded-lg text-sm transition"
            >
              <IconBack /> Exit Game
            </button>
            <button
              onClick={onMoreGames}
              className="flex items-center gap-2 bg-gray-800/60 hover:bg-gray-700 px-3 py-2 rounded-lg text-sm text-gray-300 transition"
            >
              <IconGames /> More games
            </button>
            <span className="text-gray-400 text-sm">{game.title}</span>
          </div>
          <span className="text-gray-500 text-xs">Press ESC to toggle menu</span>
        </div>
        <div className="glow-line" />
      </div>
      {scoreWaiting && !askName && (
        <div className="absolute bottom-4 right-4 z-30 flex items-center gap-3 bg-gray-900/95 border border-[var(--accent)]/40 rounded-xl px-4 py-3 text-sm shadow-lg slide-up">
          <span>{game.id === "stillwater" ? "🏆 Nice catch! Add a nickname to put your biggest fish on the leaderboard." : "🏆 Score saved. Add a nickname to put it on the leaderboard."}</span>
          <button onClick={() => setAskName(true)} className="px-3 py-1.5 rounded-lg font-bold text-black bg-[var(--accent)] hover:brightness-110">Pick nickname</button>
          <button onClick={() => setScoreWaiting(false)} className="text-gray-400 hover:text-white px-1" aria-label="Dismiss">✕</button>
        </div>
      )}
      {askName && (
        <div className="absolute inset-0 z-[60]">
          <ProfileSetup
            subtitle="Pick a nickname for the leaderboard. Your game keeps going."
            onSave={(p) => { onProfileSave(p); setAskName(false); setScoreWaiting(false); }}
            onCancel={() => setAskName(false)}
          />
        </div>
      )}
      <iframe
        ref={(el) => { if (el) setTimeout(() => el.focus(), 100); }}
        src={game.url}
        className="w-full h-full border-0"
        sandbox="allow-scripts allow-same-origin allow-popups allow-modals allow-forms allow-downloads"
        allow="autoplay; fullscreen"
        title={game.title}
        tabIndex={0}
        onLoad={(e) => {
          const iframe = e.target as HTMLIFrameElement;
          iframe.focus();
          try { iframe.contentWindow?.focus(); } catch(_) {}
          // Keydowns inside the iframe never reach the parent window, so the
          // ESC menu toggle must be attached to the (same-origin) game document.
          try {
            iframe.contentWindow?.addEventListener("keydown", (ev) => {
              if ((ev as KeyboardEvent).key === "Escape") setShowExit((prev) => !prev);
            });
          } catch { /* cross-origin game: ESC menu via mouse hover only */ }
        }}
      />
    </div>
  );
}

// --- Leaderboard View ---
const GAME_SCORE_LABELS: Record<string, string> = {
  bloot: "Wins",
  "tennis-world": "REP",
  "divided-states": "Wins",
  "tank-wars": "Wins",
  "creature-cove": "Lifetime Gold",
  wilson: "Best Tag",
  "pig-merge-tycoon": "Farm Score",
  "crazy-golf-kingdom": "Daily Pts",
  "gridiron-gm": "Dynasty Pts",
};

function LeaderboardView() {
  const [activeTab, setActiveTab] = useState<string>("bloot");
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof getLeaderboard>>>([]);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setProfile(getProfile());
    if (activeTab === "stillwater") { setLoading(false); return; } // has its own boards
    getLeaderboard(activeTab).then((rows) => {
      if (!cancelled) {
        setEntries(rows);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const scoreLabel = GAME_SCORE_LABELS[activeTab] || "Score";
  const gameTitle = games.find((g) => g.id === activeTab)?.title || activeTab;

  return (
    <div className="fade-in h-full overflow-y-auto p-6">
      <h2 className="text-2xl font-bold mb-6 glow-text text-[var(--accent)]">
        Leaderboard
      </h2>

      {/* Game tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {games.filter((g) => g.status === "available").map((g) => (
          <button
            key={g.id}
            onClick={() => setActiveTab(g.id)}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition ${activeTab === g.id ? "bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/30" : "bg-gray-800/40 text-gray-400 hover:text-gray-200"}`}
          >
            {g.title}
          </button>
        ))}
      </div>

      {activeTab === "stillwater" ? (
        <StillwaterRecords me={profile?.nickname} />
      ) : loading ? (
        <div className="text-center py-20">
          <p className="text-gray-500 text-lg">Loading scores…</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-gray-500 text-lg">No {gameTitle} scores yet!</p>
          <p className="text-gray-600 text-sm mt-2">Play {gameTitle} to see {scoreLabel.toLowerCase()} here.</p>
        </div>
      ) : (
        <div className="max-w-2xl">
          <div className="grid grid-cols-[40px_1fr_100px] gap-2 text-sm text-gray-500 mb-3 px-4">
            <span>#</span>
            <span>Player</span>
            <span className="text-right">{scoreLabel}</span>
          </div>
          {entries.slice(0, 50).map((entry, i) => (
            <div
              key={i}
              className={`grid grid-cols-[40px_1fr_100px] gap-2 items-center px-4 py-3 rounded-lg mb-1 ${entry.nickname === profile?.nickname ? "bg-[var(--accent)]/10 border border-[var(--accent)]/20" : "bg-gray-800/30"}`}
            >
              <span className={`font-bold ${i < 3 ? "text-[var(--accent)]" : "text-gray-500"}`}>
                {i + 1}
              </span>
              <span className="font-medium">{entry.nickname}</span>
              <span className="text-right font-mono font-bold">{entry.score.toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Profile View ---
function ProfileView({ profile }: { profile: PlayerProfile }) {
  const [stats, setStats] = useState({ totalPlayTime: 0, gamesPlayed: 0, leaderboardEntries: 0, lastPlayed: 0 });

  useEffect(() => {
    let cancelled = false;
    getStats().then((s) => {
      if (!cancelled) setStats(s);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="fade-in h-full overflow-y-auto p-6">
      <h2 className="text-2xl font-bold mb-8 glow-text text-[var(--accent)]">Profile</h2>

      <div className="flex items-center gap-6 mb-10">
        <div
          className="w-20 h-20 rounded-full avatar-ring flex items-center justify-center text-3xl font-black text-black"
          style={{ background: profile.avatarColor }}
        >
          {profile.nickname.charAt(0).toUpperCase()}
        </div>
        <div>
          <h3 className="text-2xl font-bold">{profile.nickname}</h3>
          <p className="text-gray-400 text-sm">
            Member since {new Date(profile.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
        <div className="stat-card">
          <p className="text-gray-400 text-xs mb-1">Total Play Time</p>
          <p className="text-xl font-bold text-[var(--accent)]">
            {formatPlayTime(stats.totalPlayTime)}
          </p>
        </div>
        <div className="stat-card">
          <p className="text-gray-400 text-xs mb-1">Games Played</p>
          <p className="text-xl font-bold text-[var(--accent)]">
            {stats.gamesPlayed}
          </p>
        </div>
        <div className="stat-card">
          <p className="text-gray-400 text-xs mb-1">Leaderboard Entries</p>
          <p className="text-xl font-bold text-[var(--accent)]">
            {stats.leaderboardEntries}
          </p>
        </div>
        <div className="stat-card">
          <p className="text-gray-400 text-xs mb-1">Last Played</p>
          <p className="text-xl font-bold text-[var(--accent)]">
            {stats.lastPlayed ? new Date(stats.lastPlayed).toLocaleDateString() : "Never"}
          </p>
        </div>
      </div>
    </div>
  );
}

// --- Home View ---
function HomeView({
  profile,
  onSelectGame,
}: {
  profile: PlayerProfile;
  onSelectGame: (game: Game) => void;
}) {
  const availableGames = games.filter((g) => g.status === "available");
  const comingSoon = games.filter((g) => g.status === "coming_soon");

  return (
    <div className="fade-in h-full overflow-y-auto p-6">
      <div className="mb-8">
        <h2 className="text-2xl font-bold mb-1">
          Welcome back, <span className="glow-text text-[var(--accent)]">{profile.nickname}</span>
        </h2>
        <p className="text-gray-400">Pick a cartridge to play</p>
      </div>

      {/* Cartridge shelf */}
      {availableGames.length > 0 && (
        <div className="mb-10">
          <h3 className="text-lg font-bold mb-6 text-gray-300">Your Games</h3>
          <div className="flex gap-8 flex-wrap">
            {availableGames.map((game) => (
              <div key={game.id} className="flex flex-col items-center gap-3">
                <Cartridge game={game} onClick={() => onSelectGame(game)} />
                <span className="text-xs text-gray-400">{game.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {comingSoon.length > 0 && (
        <div>
          <h3 className="text-lg font-bold mb-6 text-gray-300">Coming Soon</h3>
          <div className="flex gap-8 flex-wrap">
            {comingSoon.map((game) => (
              <div key={game.id} className="flex flex-col items-center gap-3 opacity-50">
                <Cartridge game={game} onClick={() => {}} />
                <span className="text-xs text-gray-500">{game.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-14 border-t border-gray-800/60 -mx-6">
        <HomeAbout showGames={false} />
      </div>
    </div>
  );
}

// --- Main Console App ---
type View = "home" | "games" | "profile" | "leaderboard" | "game-detail" | "playing";

export default function Console() {
  const [booted, setBooted] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [view, setView] = useState<View>("home");
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    setProfile(getProfile());
    syncProfile(true);
    setProfileLoaded(true);
    // deep link from the /play/<id> SEO landing pages: /?play=<id> boots the
    // console straight into that game (after the usual boot/profile gates)
    try {
      const id = new URLSearchParams(window.location.search).get("play");
      const g = id ? games.find((x) => x.id === id && x.status === "available") : null;
      if (g) {
        setSelectedGame(g);
        setView("playing");
        // straight into the game: no boot animation, and the nickname can wait until after they've played
        setBooted(true);
        if (!getProfile()) { markGuest(); setGuest(true); syncProfile(true); }
      }
    } catch {}
  }, []);

  const handleBootDone = useCallback(() => setBooted(true), []);

  const handleProfileSave = useCallback((p: PlayerProfile) => {
    saveProfile(p);
    setProfile(p);
    setGuest(false);
    flushPendingScores(p.nickname);
    syncProfile(true);
  }, []);

  const handleSelectGame = useCallback((game: Game) => {
    setSelectedGame(game);
    setView("game-detail");
  }, []);

  const handlePlayGame = useCallback(() => setView("playing"), []);
  const handleExitGame = useCallback(() => setView("game-detail"), []);
  const handleNavBack = useCallback(() => {
    setSelectedGame(null);
    setView("games");
  }, []);

  if (!booted) return <BootScreen onDone={handleBootDone} />;
  if (view === "playing" && selectedGame && (profile || guest))
    return <GamePlayer game={selectedGame} onExit={handleExitGame} onMoreGames={handleNavBack} onProfileSave={handleProfileSave} />;
  if (profileLoaded && !profile) return <ProfileSetup about onSave={handleProfileSave} subtitle={guest ? "Pick a nickname to keep your stats and scores" : undefined} />;
  if (!profileLoaded || !profile) return null;

  const navItems: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: "Home", icon: <IconHome /> },
    { id: "games", label: "Games", icon: <IconGames /> },
    { id: "leaderboard", label: "Leaderboard", icon: <IconTrophy /> },
    { id: "profile", label: "Profile", icon: <IconProfile /> },
  ];

  return (
    <div className="h-screen flex">
      {/* Sidebar */}
      <aside className="w-56 bg-[var(--sidebar-bg)] border-r border-gray-800/50 flex flex-col shrink-0">
        <div className="p-5 pb-2">
          <h1 className="text-xl font-bold glow-text text-[var(--accent)] tracking-wider">
            imagineX
          </h1>
          <div className="glow-line mt-3" />
        </div>

        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          {navItems.map((item) => (
            <div
              key={item.id}
              className={`nav-item ${(view === item.id || (view === "game-detail" && item.id === "games")) ? "active" : ""}`}
              onClick={() => {
                setView(item.id);
                setSelectedGame(null);
              }}
            >
              {item.icon}
              {item.label}
            </div>
          ))}
        </nav>

        <a href="/history" className="mx-3 mb-3 px-3 py-2 rounded-lg text-xs text-gray-500 hover:text-gray-200 hover:bg-white/5 transition">
          The history of ImagineX →
        </a>
        <div className="p-4 border-t border-gray-800/50">
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-black shrink-0"
              style={{ background: profile.avatarColor }}
            >
              {profile.nickname.charAt(0).toUpperCase()}
            </div>
            <span className="text-sm text-gray-300 truncate">{profile.nickname}</span>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-hidden">
        <div className="glow-line" />
        <div className="h-[calc(100%-2px)]">
          {view === "home" && <HomeView profile={profile} onSelectGame={handleSelectGame} />}
          {view === "games" && !selectedGame && <HomeView profile={profile} onSelectGame={handleSelectGame} />}
          {view === "game-detail" && selectedGame && (
            <GameDetail game={selectedGame} onPlay={handlePlayGame} onBack={handleNavBack} onPick={handleSelectGame} />
          )}
          {view === "leaderboard" && <LeaderboardView />}
          {view === "profile" && <ProfileView profile={profile} />}
        </div>
      </main>
    </div>
  );
}
