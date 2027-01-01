// Biggest-fish records for Stillwater: top 5 of each kind, all time and this week.
import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { containsProfanity } from "@/lib/profanity";
import { FISH, pack, unpack, weekOf, type Board } from "@/lib/stillwaterRecords";

export const dynamic = "force-dynamic";

// Raw strings: a nickname such as "007" must not come back as the number 7.
const redis = Redis.fromEnv({ automaticDeserialization: false });
const byId = new Map(FISH.map((f) => [f.id, f]));
const TOP = 5, KEEP = 100;
const allKey = (sp: string) => `imaginex:stillwater:all:${sp}`;
const weekKey = (sp: string, week: number) => `imaginex:stillwater:w${week}:${sp}`;

export async function GET() {
  const week = weekOf(Date.now());
  const p = redis.pipeline();
  for (const f of FISH) p.zrange(allKey(f.id), 0, TOP - 1, { rev: true, withScores: true });
  for (const f of FISH) p.zrange(weekKey(f.id, week), 0, TOP - 1, { rev: true, withScores: true });
  const rows = (await p.exec()) as unknown[][];
  const board = (from: number): Board =>
    Object.fromEntries(
      FISH.map((f, i) => {
        const flat = rows[from + i] ?? [], out = [];
        for (let k = 0; k + 1 < flat.length; k += 2) out.push({ nickname: String(flat[k]), ...unpack(Number(flat[k + 1])) });
        return [f.id, out];
      }),
    );
  return NextResponse.json(
    { all: board(0), week: board(FISH.length) },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=10" } },
  );
}

export async function POST(req: NextRequest) {
  let body: { nickname?: unknown; fish?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  // same nickname rules as /api/leaderboard
  const nickname = String(body?.nickname ?? "").trim().slice(0, 20);
  if (!nickname || /[<>"`\\]|[\u0000-\u001f\u007f]/.test(nickname) || containsProfanity(nickname))
    return NextResponse.json({ error: "nickname rejected" }, { status: 400 });
  if (!Array.isArray(body.fish)) return NextResponse.json({ error: "fish required" }, { status: 400 });

  const now = Date.now(), week = weekOf(now), p = redis.pipeline();
  let saved = 0;
  for (const f of body.fish.slice(0, FISH.length)) {
    const sp = byId.get(String(f?.sp)), kg = Number(f?.kg), t = Number(f?.t);
    if (!sp || !Number.isFinite(kg) || kg < 0.01 || kg > sp.max) continue; // heavier than the game can make
    const entry = { score: pack(kg, now), member: nickname };
    p.zadd(allKey(sp.id), { gt: true }, entry);
    p.zremrangebyrank(allKey(sp.id), 0, -KEEP - 1);
    if (t <= now + 300_000 && weekOf(t) === week) {
      const k = weekKey(sp.id, week);
      p.zadd(k, { gt: true }, entry);
      p.zremrangebyrank(k, 0, -KEEP - 1);
      p.expire(k, 14 * 86400);
    }
    saved++;
  }
  if (saved) await p.exec();
  return NextResponse.json({ ok: true, saved });
}
