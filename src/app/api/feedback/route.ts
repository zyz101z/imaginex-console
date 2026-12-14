// Player feedback inbox.
//   POST   { gameId, kind: "bug"|"idea"|"other", message, ctx?: { version, screen, where } }   -> { ok }
//   GET    (owner only: gated by middleware, same cookie as /stats)                           -> { items }
//   DELETE ?id=<id> (owner only: checked here, because middleware only gates reads)            -> { ok }
//
// Abuse limits (see also lib/feedback.ts for what a message may contain):
//  - same-site only: the browser's Origin header must be this site, so another website cannot post through a visitor
//  - per visitor: 3 messages per 10 minutes and 10 per day; whole site: 300 per day
//  - the inbox keeps the newest 500 messages and nothing else, so it cannot grow without bound
//  - the visitor's address is used only for the short-lived rate-limit counters (hashed, expiring within a day) and is
//    never stored with the message; the message keeps only the country
import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { games } from "@/lib/games";
import { parseFeedback, type FeedbackEntry } from "@/lib/feedback";

export const runtime = "edge";

// strings in, strings out: entries are stored as JSON text and parsed here, never auto-converted
const redis = Redis.fromEnv({ automaticDeserialization: false });
const IDS: ReadonlySet<string> = new Set(games.map((g) => g.id));
const LIST = "imaginex:feedback";
const KEEP = 500;
const PER_10_MIN = 3;
const PER_DAY = 10;
const SITE_PER_DAY = 300;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const day = () => new Date().toISOString().slice(0, 10).replace(/-/g, "");

async function sha(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf).slice(0, 12), (x) => x.toString(16).padStart(2, "0")).join("");
}

function sameSite(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.nextUrl.host;
  } catch {
    return false;
  }
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function isOwner(req: NextRequest) {
  const cookie = req.cookies.get("ix_admin")?.value;
  if (!cookie) return false;
  const token = await redis.get<string>("imaginex:admin:token");
  return typeof token === "string" && token.length >= 20 && same(cookie, token);
}

export async function POST(req: NextRequest) {
  if (!sameSite(req)) return json({ error: "forbidden" }, 403);
  if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) return json({ error: "bad type" }, 415);
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > 8000) return json({ error: "too large" }, 413);
  let raw = "";
  try {
    raw = await req.text();
  } catch {
    return json({ error: "bad body" }, 400);
  }
  const parsed = parseFeedback(raw, IDS);
  if (!parsed.ok) return parsed.silent ? json({ ok: true }) : json({ error: parsed.error }, parsed.status);

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const d = day();
  const who = await sha(`${d}|${ip}`);
  const slot = Math.floor(Date.now() / 600_000);
  const kShort = `imaginex:feedback:rl:${who}:${slot}`, kDay = `imaginex:feedback:rl:${who}:${d}`, kSite = `imaginex:feedback:rl:site:${d}`;
  const p = redis.pipeline();
  p.incr(kShort); p.expire(kShort, 660);
  p.incr(kDay); p.expire(kDay, 90_000);
  p.incr(kSite); p.expire(kSite, 90_000);
  const r = (await p.exec()) as unknown[];
  if (Number(r[0]) > PER_10_MIN || Number(r[2]) > PER_DAY) return json({ error: "slow down" }, 429);
  if (Number(r[4]) > SITE_PER_DAY) return json({ error: "inbox full today" }, 429);

  const entry: FeedbackEntry = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    t: Date.now(),
    ...parsed.entry,
    country: (req.headers.get("x-vercel-ip-country") || "??").toUpperCase().replace(/[^A-Z?]/g, "").slice(0, 2),
  };
  const w = redis.pipeline();
  w.lpush(LIST, JSON.stringify(entry));
  w.ltrim(LIST, 0, KEEP - 1);
  await w.exec();
  return json({ ok: true });
}

function readEntry(raw: unknown): FeedbackEntry | null {
  try {
    const e = typeof raw === "string" ? JSON.parse(raw) : raw;
    return e && typeof e.id === "string" && typeof e.message === "string" ? (e as FeedbackEntry) : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const rows = (await redis.lrange(LIST, 0, KEEP - 1)) as unknown[];
  return json({ items: rows.map(readEntry).filter(Boolean) });
}

export async function DELETE(req: NextRequest) {
  if (!sameSite(req) || !(await isOwner(req))) return json({ error: "not found" }, 404);
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[a-z0-9]{6,24}$/.test(id)) return json({ error: "bad id" }, 400);
  const rows = (await redis.lrange(LIST, 0, KEEP - 1)) as unknown[];
  const hit = rows.find((raw) => readEntry(raw)?.id === id);
  if (typeof hit !== "string") return json({ error: "not found" }, 404);
  await redis.lrem(LIST, 1, hit);
  return json({ ok: true });
}
