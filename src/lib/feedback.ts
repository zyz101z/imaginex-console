// Player feedback (bugs / ideas) sent from inside a game. Everything a visitor sends is untrusted:
// this file turns a raw request body into a small, fixed-shape, plain-text record or rejects it.
// It is pure (no network, no storage) so it can be tested on its own: see scripts/feedback.test.mjs.
//
// Rules that keep the feature from being abused:
//  - body capped at 4 KB before it is parsed; message 5-1000 characters after cleaning
//  - only three kinds, only known game ids, only three context fields, each matched against a strict pattern
//  - control characters, invisible "direction" characters and runs of blank lines are removed
//  - nothing from the visitor is ever used as a storage key, a URL, or HTML
//  - a hidden form field ("website") that only bots fill in drops the message silently
export const FEEDBACK_KINDS = ["bug", "idea", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export type FeedbackEntry = {
  id: string;
  t: number;
  gameId: string;
  kind: FeedbackKind;
  message: string;
  ctx: { version?: string; screen?: string; where?: string };
  country: string;
};
export const MAX_BODY = 4000;
export const MAX_MESSAGE = 1000;
export const MIN_MESSAGE = 5;

export type ParseResult =
  | { ok: true; entry: Omit<FeedbackEntry, "id" | "t" | "country"> }
  | { ok: false; status: number; error: string; silent?: boolean };

// C0/C1 control characters except newline and tab; zero-width and bidirectional-override characters
// (used to disguise text); the Unicode "tag" block.
const BAD_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]|\udb40[\udc00-\udc7f]/g;

export function cleanMessage(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .slice(0, MAX_BODY)
    .replace(/\r\n?/g, "\n")
    .replace(BAD_CHARS, "")
    .replace(/\t/g, " ")
    .replace(/[ ]{3,}/g, "  ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const VERSION_RE = /^[\w.\-]{1,24}$/;
const SCREEN_RE = /^\d{2,5}x\d{2,5}$/;
const WHERE_RE = /^[\w .:\-\/#]{1,60}$/;

export function parseFeedback(raw: string, knownGames: ReadonlySet<string>): ParseResult {
  if (typeof raw !== "string" || raw.length === 0) return { ok: false, status: 400, error: "empty" };
  if (raw.length > MAX_BODY) return { ok: false, status: 413, error: "too large" };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { ok: false, status: 400, error: "bad json" };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, status: 400, error: "bad body" };
  const b = body as Record<string, unknown>;
  // honeypot: real players never see or fill this field
  if (typeof b.website === "string" && b.website.length > 0) return { ok: false, status: 200, error: "dropped", silent: true };
  const gameId = typeof b.gameId === "string" ? b.gameId : "";
  if (!knownGames.has(gameId)) return { ok: false, status: 400, error: "unknown game" };
  const kind = FEEDBACK_KINDS.find((k) => k === b.kind);
  if (!kind) return { ok: false, status: 400, error: "bad kind" };
  const message = cleanMessage(b.message);
  if (message.length < MIN_MESSAGE) return { ok: false, status: 400, error: "message too short" };
  if (message.length > MAX_MESSAGE) return { ok: false, status: 400, error: "message too long" };
  const ctx: FeedbackEntry["ctx"] = {};
  const c = b.ctx && typeof b.ctx === "object" && !Array.isArray(b.ctx) ? (b.ctx as Record<string, unknown>) : {};
  if (typeof c.version === "string" && VERSION_RE.test(c.version)) ctx.version = c.version;
  if (typeof c.screen === "string" && SCREEN_RE.test(c.screen)) ctx.screen = c.screen;
  if (typeof c.where === "string" && WHERE_RE.test(c.where)) ctx.where = c.where;
  return { ok: true, entry: { gameId, kind, message, ctx } };
}
