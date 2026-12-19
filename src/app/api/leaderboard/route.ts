import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { containsProfanity } from "@/lib/profanity";

export const runtime = "edge";

const redis = Redis.fromEnv();

const KNOWN_GAMES = new Set(["tennis-world", "bloot", "froggo-adventure", "divided-states", "tank-wars", "creature-cove", "wilson", "pig-merge-tycoon", "the-grump", "crazy-golf-kingdom", "gridiron-gm", "last-bastion", "dugout-dynasty"]);
const MAX_SCORE = 1_000_000;
// Creature Cove's metric is LIFETIME gold — it legitimately grows past 1M (the Mythic
// Cove Tree alone requires 2.5M earned).
const MAX_SCORE_BY_GAME: Record<string, number> = { "creature-cove": 100_000_000 };
const KEEP_TOP = 100;

type Entry = {
  nickname: string;
  gameId: string;
  score: number;
  date: number;
};

function key(gameId: string) {
  return `imaginex:leaderboard:${gameId}`;
}

// Rotating per-day boards: tank-wars-daily-YYYYMMDD (Tank Wars DAILY STORM) and
// crazy-golf-ace-daily-YYYYMMDD (Crazy Golf Kingdom SHOT OF THE DAY), crazy-golf-daily-YYYYMMDD (its DAILY COURSE),
// last-bastion-daily-YYYYMMDD (Last Bastion DAILY CHALLENGE).
// Excluded from the all-games aggregate; keys expire on the write side.
const DAILY_ID = /^(tank-wars|crazy-golf-ace|crazy-golf|last-bastion)-daily-\d{8}$/;
// Lifetime co-op duo board (Tank Wars CO-OP STORM): excluded from the aggregate,
// never expires. Nicknames are "HOST + GUEST" duo strings.
const COOP_ID = "tank-wars-coop";
// Last Bastion campaign board (total stars, max 80): excluded from the aggregate, never expires.
const STARS_ID = "last-bastion-stars";
function validGame(gameId: string) {
  return KNOWN_GAMES.has(gameId) || DAILY_ID.test(gameId) || gameId === COOP_ID || gameId === STARS_ID;
}

export async function GET(req: NextRequest) {
  const gameId = req.nextUrl.searchParams.get("gameId");

  async function readGame(id: string): Promise<Entry[]> {
    const rows = await redis.zrange<string[]>(key(id), 0, KEEP_TOP - 1, {
      rev: true,
      withScores: false,
    });
    if (!rows || rows.length === 0) return [];
    const entries: Entry[] = [];
    // Concurrent POSTs can race the write-side dedupe and leave a second
    // entry for the same nickname; rows arrive highest-first, so keeping
    // only the first occurrence per nickname keeps the best score.
    const seen = new Set<string>();
    for (const raw of rows) {
      try {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (parsed && typeof parsed.score === "number" && !seen.has(parsed.nickname)) {
          seen.add(parsed.nickname);
          entries.push(parsed);
        }
      } catch {}
    }
    return entries;
  }

  if (gameId) {
    if (!validGame(gameId)) return NextResponse.json([]);
    return NextResponse.json(await readGame(gameId));
  }

  const all: Entry[] = [];
  for (const id of KNOWN_GAMES) all.push(...(await readGame(id)));
  all.sort((a, b) => b.score - a.score);
  return NextResponse.json(all.slice(0, KEEP_TOP));
}

export async function POST(req: NextRequest) {
  let body: Partial<Entry>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  const nickname = String(body.nickname ?? "").trim().slice(0, 20);
  const gameId = String(body.gameId ?? "");
  const score = Number(body.score);

  if (!nickname) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  // Defence in depth: several game UIs render boards via innerHTML — never store markup characters.
  if (/[<>"`\\]|[\u0000-\u001f\u007f]/.test(nickname))
    return NextResponse.json({ error: "nickname rejected" }, { status: 400 });
  if (containsProfanity(nickname))
    return NextResponse.json({ error: "nickname rejected" }, { status: 400 });
  if (!validGame(gameId))
    return NextResponse.json({ error: "unknown gameId" }, { status: 400 });
  const maxScore = MAX_SCORE_BY_GAME[gameId] ?? MAX_SCORE;
  if (!Number.isFinite(score) || score < 0 || score > maxScore)
    return NextResponse.json({ error: "invalid score" }, { status: 400 });

  const k = key(gameId);

  // Dedupe by nickname: keep only the highest score per player per game.
  // Fetch all current members, find this player's existing entry, keep higher.
  const existing = await redis.zrange<string[]>(k, 0, -1, { withScores: false });
  let keepExistingHigher = false;
  if (existing) {
    for (const raw of existing) {
      try {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (parsed?.nickname === nickname) {
          if (parsed.score >= score) {
            keepExistingHigher = true;
          } else {
            await redis.zrem(k, raw as string);
          }
          break;
        }
      } catch {}
    }
  }

  if (!keepExistingHigher) {
    const entry: Entry = { nickname, gameId, score, date: Date.now() };
    await redis.zadd(k, { score, member: JSON.stringify(entry) });
    // Trim to top KEEP_TOP by removing the lowest-ranked extras.
    await redis.zremrangebyrank(k, 0, -KEEP_TOP - 1);
  }
  if (DAILY_ID.test(gameId)) await redis.expire(k, 3 * 86400);   // daily boards rotate out

  return NextResponse.json({ ok: true });
}
