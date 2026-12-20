// One baseball game: count, outs, bases, innings, box score. Works the same for played and simulated games.
import { makeRng } from './rng.js';
import { getPlayer } from './players.js';
import { makePitch, aiPickPitch, aiSwing, resolveSwing, fatigueOf, staminaLeft } from './atbat.js';
import { simulatePlay } from './play.js';

export function newGame(away, home, opts = {}) {
  const g = {
    teams: [away, home], innings: opts.innings || 3, noTies: !!opts.noTies, rng: opts.rng || makeRng(opts.seed || 1),
    inning: 1, half: 0, outs: 0, balls: 0, strikes: 0, bases: [null, null, null], score: [0, 0], line: [[0], []], hits: [0, 0], errors: [0, 0],
    batIdx: [0, 0], pitcher: [null, null], pitchCount: [0, 0], used: [[], []], box: {}, pbox: {}, over: false, winner: -1, lastMph: null, paPitches: 0, plays: 0,
    aiSkill: opts.aiSkill ?? 0.5, park: opts.park || 1, carry: opts.carry || 1, slick: !!opts.slick,
  };
  for (const s of [0, 1]) {
    const t = g.teams[s];
    const start = opts.starters?.[s] ?? t.rotation[t.nextStarter % t.rotation.length];
    setPitcher(g, s, getPlayer(t, start));
  }
  return g;
}
export const batSide = (g) => g.half;
export const fieldSide = (g) => 1 - g.half;
export function batter(g) { const t = g.teams[g.half]; return getPlayer(t, t.lineup[g.batIdx[g.half] % t.lineup.length]); }
export function onDeck(g) { const t = g.teams[g.half]; return getPlayer(t, t.lineup[(g.batIdx[g.half] + 1) % t.lineup.length]); }
export function pitcher(g) { return g.pitcher[1 - g.half]; }
export function defense(g) {
  const t = g.teams[1 - g.half]; const d = { P: g.pitcher[1 - g.half] };
  for (const id of t.lineup) { const p = getPlayer(t, id); if (p.pos !== 'DH') d[p.pos] = p; }
  return d;
}
export function bstat(g, p) { return (g.box[p.id] ||= { ab: 0, h: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0 }); }
export function pstat(g, p) { return (g.pbox[p.id] ||= { outs: 0, k: 0, bb: 0, h: 0, r: 0, pitches: 0 }); }
export function setPitcher(g, side, p) { g.pitcher[side] = p; g.pitchCount[side] = 0; if (!g.used[side].includes(p.id)) g.used[side].push(p.id); pstat(g, p); }
export function pitcherFatigue(g, side = 1 - g.half) { return fatigueOf(g.pitcher[side], g.pitchCount[side], g.innings); }
export function pitcherStamina(g, side = 1 - g.half) { return staminaLeft(g.pitcher[side], g.pitchCount[side], g.innings); }
export function bullpen(g, side) { const t = g.teams[side]; return t.rotation.map((id) => getPlayer(t, id)).filter((p) => !g.used[side].includes(p.id)); }

// AI manager: pull a tired pitcher
export function aiManage(g, side) {
  if (pitcherFatigue(g, side) < 0.7) return null;
  const pen = bullpen(g, side); if (!pen.length) return null;
  const pick = pen.find((p) => p.pos === 'RP') || pen.slice().sort((a, b) => (a.tired || 0) - (b.tired || 0))[0];
  setPitcher(g, side, pick); return pick;
}

export function throwPitch(g, sel) {
  const side = 1 - g.half, p = g.pitcher[side];
  const pitch = makePitch(g.rng, p, sel, pitcherFatigue(g, side));
  g.pitchCount[side]++; pstat(g, p).pitches++; g.paPitches++;
  return pitch;
}

function score(g, n, scorers) {
  if (!n) return;
  g.score[g.half] += n; g.line[g.half][g.inning - 1] = (g.line[g.half][g.inning - 1] || 0) + n;
  pstat(g, pitcher(g)).r += n;
  for (const p of scorers || []) bstat(g, p).r++;
}
function nextBatter(g) { g.batIdx[g.half]++; g.balls = 0; g.strikes = 0; g.paPitches = 0; g.lastMph = null; }
function endCheck(g) {
  // walk-off
  if (g.half === 1 && g.inning >= g.innings && g.score[1] > g.score[0]) { finish(g); return true; }
  return false;
}
function finish(g) {
  g.over = true;
  if (g.score[0] === g.score[1]) g.winner = g.noTies ? (g.rng.chance(0.5) ? 0 : 1) : -1;
  else g.winner = g.score[0] > g.score[1] ? 0 : 1;
  if (g.winner >= 0 && g.score[0] === g.score[1]) g.score[g.winner]++;
}
function endHalf(g) {
  g.outs = 0; g.bases = [null, null, null]; g.balls = 0; g.strikes = 0; g.lastMph = null;
  if (g.half === 0) {
    if (g.inning >= g.innings && g.score[1] > g.score[0]) return finish(g);
    g.half = 1; g.line[1][g.inning - 1] = g.line[1][g.inning - 1] || 0;
  } else {
    const lead = Math.abs(g.score[0] - g.score[1]);
    if (g.inning >= g.innings && lead > 0) return finish(g);
    if (lead >= 10 && g.inning >= Math.ceil(g.innings / 2)) { g.mercy = true; return finish(g); }
    if (g.inning >= g.innings + (g.noTies ? 6 : 3)) return finish(g);
    g.inning++; g.half = 0; g.line[0][g.inning - 1] = 0;
  }
}

// Apply the batter's decision to a thrown pitch (statistical model: used for simulated games).
export function resolvePitch(g, pitch, swing) {
  const b = batter(g);
  let kind, contact = null, play = null;
  if (!swing) kind = pitch.inZone ? 'called' : 'ball';
  else { contact = resolveSwing(g.rng, b, pitch, swing); kind = contact.kind === 'miss' ? 'whiff' : contact.kind; }
  if (kind === 'inplay') play = simulatePlay(g.rng, { ev: contact.ev, la: contact.la, sp: contact.sp, batter: b, runners: g.bases, outs: g.outs, defense: defense(g), park: g.park, carry: g.carry, slick: g.slick });
  const out = applyEvent(g, kind, play, pitch.mph); out.contact = contact;
  return out;
}

// Book-keeping for one pitch. kind: ball | called | whiff | foul | hbp | inplay (with a finished `play`).
// play needs: kind, desc, hitBases, error, rbi, outsAdded, runs, scorers, basesAfter.
// Returns { kind, play?, result?, desc, runs, halfOver, gameOver, paOver }
export function applyEvent(g, kind, play, mph) {
  const b = batter(g), p = pitcher(g), bs = bstat(g, b), ps = pstat(g, p);
  const out = { kind, desc: '', runs: 0, paOver: false, halfOver: false, gameOver: false, batter: b, pitcher: p, half: g.half };
  g.lastMph = mph ?? g.lastMph;
  const addOut = (n) => { g.outs += n; ps.outs += n; };
  const takeFirst = () => {                                          // a walk or a hit batter: forced runners move up
    const nb = g.bases.slice(); let scorer = null;
    if (nb[0]) { if (nb[1]) { if (nb[2]) scorer = nb[2]; nb[2] = nb[1]; } nb[1] = nb[0]; }
    nb[0] = b; g.bases = nb; out.paOver = true;
    if (scorer) { score(g, 1, [scorer]); bs.rbi++; out.runs = 1; }
    nextBatter(g); return scorer;
  };
  if (kind === 'ball') {
    g.balls++;
    if (g.balls >= 4) { bs.bb++; ps.bb++; out.result = 'BB'; out.desc = takeFirst() ? 'Walk forces in a run!' : 'Walk'; }
  } else if (kind === 'hbp') {
    bs.hbp = (bs.hbp || 0) + 1; ps.hb = (ps.hb || 0) + 1; out.result = 'HBP'; out.desc = takeFirst() ? 'Hit batter forces in a run!' : 'Hit by the pitch';
  } else if (kind === 'called' || kind === 'whiff') {
    g.strikes++;
    if (g.strikes >= 3) { bs.ab++; bs.k++; ps.k++; addOut(1); out.result = 'K'; out.desc = kind === 'called' ? 'Struck out looking' : 'Struck out swinging'; out.paOver = true; nextBatter(g); }
  } else if (kind === 'foul') {
    if (g.strikes < 2) g.strikes++;
  } else if (kind === 'inplay') {
    out.play = play; out.result = play.kind; out.desc = play.desc; out.paOver = true; g.plays++;
    if (play.kind !== 'SF' && !play.sac) bs.ab++;   // a sacrifice fly or bunt is not an at-bat
    if (play.hitBases) { bs.h++; ps.h++; g.hits[g.half]++; if (play.hitBases === 4) bs.hr++; }
    if (play.error) g.errors[1 - g.half]++;
    bs.rbi += play.rbi;
    addOut(play.outsAdded);
    if (g.outs < 3) g.bases = play.basesAfter;
    score(g, play.runs, play.scorers); out.runs = play.runs;
    nextBatter(g);
  }
  else throw new Error('applyEvent: unknown pitch result "' + kind + '"');   // never swallow a pitch silently
  if (out.runs && endCheck(g)) { out.gameOver = true; out.walkoff = true; g.walkoff = true; return out; }
  if (g.outs >= 3) { out.halfOver = true; endHalf(g); out.gameOver = g.over; }
  return out;
}

// Stolen bases. steals: [{ from: 1|2, safe }], lead runner first. Call it after the pitch itself has been applied.
export function applySteal(g, steals) {
  const out = { kind: 'steal', runs: 0, paOver: false, halfOver: false, gameOver: false, half: g.half, sb: 0, cs: 0 };
  const ps = pstat(g, pitcher(g)); g.bases = g.bases.slice();
  for (const s of steals) {
    const r = g.bases[s.from - 1]; if (!r || s.from > 2) continue;
    if (s.safe) { if (g.bases[s.from]) continue; g.bases[s.from - 1] = null; g.bases[s.from] = r; const bs = bstat(g, r); bs.sb = (bs.sb || 0) + 1; out.sb++; }
    else { g.bases[s.from - 1] = null; const bs = bstat(g, r); bs.cs = (bs.cs || 0) + 1; out.cs++; g.outs++; ps.outs++; if (g.outs >= 3) break; }
  }
  if (g.outs >= 3) { out.halfOver = true; endHalf(g); out.gameOver = g.over; }
  return out;
}

// One pitch with the computer on both sides
export function autoPitch(g) {
  const b = batter(g), p = pitcher(g);
  const sel = aiPickPitch(g.rng, p, { balls: g.balls, strikes: g.strikes }, b, g.aiSkill);
  const pitch = throwPitch(g, sel);
  const swing = aiSwing(g.rng, b, pitch, { balls: g.balls, strikes: g.strikes }, { lastMph: g.lastMph });
  return { pitch, swing, out: resolvePitch(g, pitch, swing) };
}
export function simulateGame(away, home, opts = {}) {
  const g = newGame(away, home, opts);
  let guard = 0;
  while (!g.over && guard++ < 5000) { if (g.balls === 0 && g.strikes === 0) aiManage(g, 1 - g.half); autoPitch(g); }
  if (!g.over) finish(g);
  return g;
}
