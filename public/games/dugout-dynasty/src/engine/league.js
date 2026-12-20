// Career layer: leagues, schedule, standings, cups, money, market, upgrades. Pure data in, data out.
import { makeRng, clamp } from './rng.js';
import { makeTeam, makeHitter, makePitcher, getPlayer, upgradeCost, canUpgrade, playerValue, setUid, nextUid, PITCH_INFO, statSum } from './players.js';
import { simulateGame, bstat } from './game.js';
import { staminaPool } from './atbat.js';
import { tradeValue, HURT_PENALTY, FIELD_POS, overall } from './players.js';

export const TIERS = [
  { name: 'Sandlot League', short: 'Sandlot', avg: 2.6, park: 0.78, parkName: 'the vacant lot on Maple Street', win: 450, title: 2500 },
  { name: 'Town League', short: 'Town', avg: 3.8, park: 0.84, parkName: 'Founders Park', win: 1000, title: 5000 },
  { name: 'County League', short: 'County', avg: 5.0, park: 0.9, parkName: 'the County Fairgrounds', win: 2000, title: 10000 },
  { name: 'State League', short: 'State', avg: 6.2, park: 0.95, parkName: 'Riverside Stadium', win: 3500, title: 18000 },
  { name: 'Pro League', short: 'Pro', avg: 7.4, park: 1.0, parkName: 'Union Park', win: 5500, title: 30000 },
  { name: 'Legends League', short: 'Legends', avg: 8.7, park: 1.04, parkName: 'the Grand Coliseum', win: 8000, title: 50000 },
];
export const CUPS = [
  { id: 'c0', name: 'Corner Store Cup', tier: 0, avg: 2.9, entry: 300, prize: 3000 },
  { id: 'c1', name: 'Harvest Festival Cup', tier: 1, avg: 4.1, entry: 700, prize: 7000 },
  { id: 'c2', name: 'Tri-County Classic', tier: 2, avg: 5.3, entry: 1500, prize: 14000 },
  { id: 'c3', name: 'Governor\'s Cup', tier: 3, avg: 6.5, entry: 2500, prize: 25000 },
  { id: 'c4', name: 'Golden Glove Invitational', tier: 4, avg: 7.7, entry: 4000, prize: 40000 },
  { id: 'c5', name: 'World Crown', tier: 5, avg: 9.0, entry: 6000, prize: 60000 },
];
export const MAX_HITTERS = 12, MAX_PITCHERS = 5, SEASON_GAMES = 10;
const CUP_ROUNDS = ['Quarter-final', 'Semi-final', 'Final'];

export function newCareer(seed, info) {
  const rng = makeRng(seed);
  const team = makeTeam(rng, 2.2, 0, { name: info.name, short: info.short || info.name, abbr: info.abbr, color: info.color, trim: info.trim });
  // one kid with real upside so there is somebody to dream on
  const kid = getPlayer(team, team.lineup[2]); kid.pot = Math.max(kid.pot, 40); kid.prospect = true;
  const ace = getPlayer(team, team.rotation[0]); ace.pot = Math.max(ace.pot, 32);
  const S = { v: 1, seed, rngState: rng.state(), team, money: 500, tier: 0, seasonNo: 0, cup: null, cupUsed: {}, market: [],
    career: { w: 0, l: 0, t: 0, hr: 0, earned: 0, titles: 0, cups: 0, games: 0, trophies: [] }, settings: { innings: 3, sfx: true, music: true, assist: false, autoField: false }, legendsBoost: 0, seen: {} };
  kid.age = 18; S.career.awards = []; bookOf(S);
  startSeason(S);
  refreshMarket(S);
  return S;
}
function rngOf(S) { const r = makeRng(1); r.setState(S.rngState); return r; }
function keep(S, r) { S.rngState = r.state(); }

export function startSeason(S) {
  const r = rngOf(S); const tier = TIERS[S.tier];
  S.seasonNo++;
  const offs = r.shuffle([-0.5, -0.25, 0, 0.25, 0.5]);
  const base = 1 + S.tier * 6 + ((S.seasonNo * 5) % 6);
  const teams = offs.map((o, i) => makeTeam(r, clamp(tier.avg + o + (S.tier === 5 ? S.legendsBoost : 0), 1.5, 9.7), base + i));
  // double round robin, user is index 0
  const n = 6, idx = [0, 1, 2, 3, 4, 5], rounds = [];
  for (let leg = 0; leg < 2; leg++) {
    const arr = idx.slice();
    for (let rd = 0; rd < n - 1; rd++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; pairs.push((rd + leg) % 2 ? [a, b] : [b, a]); }
      rounds.push(pairs); arr.splice(1, 0, arr.pop());
    }
  }
  S.season = { teams, rounds, round: 0, table: Array.from({ length: 6 }, () => ({ w: 0, l: 0, t: 0, rf: 0, ra: 0 })), stage: 'league', finalOpp: -1, result: null, last: [] };
  keep(S, r);
}
export const seasonTeam = (S, i) => (i === 0 ? S.team : S.season.teams[i - 1]);
export function standings(S) {
  return S.season.table.map((row, i) => ({ i, team: seasonTeam(S, i), ...row, pct: row.w + row.l + row.t ? (row.w + row.t * 0.5) / (row.w + row.l + row.t) : 0 }))
    .sort((a, b) => b.pct - a.pct || (b.rf - b.ra) - (a.rf - a.ra) || b.rf - a.rf);
}

// What is the next game the player will play?
// ---- bonus goals: three small jobs a game, each worth a slice of the purse ----
const byLen = (a, b, c) => (inn) => (inn <= 3 ? a : inn <= 5 ? b : c);
// live: can be ticked off the moment it happens (it can never be undone); the rest are judged at the final out
export const GOALS = {
  hr: { pay: 0.15, live: true, text: () => 'Hit a home run', test: (x) => x.hr >= 1 },
  hits: { pay: 0.12, live: true, n: byLen(4, 7, 11), text: (n) => `Get ${n} hits`, test: (x, n) => x.hits >= n },
  runs: { pay: 0.12, live: true, n: byLen(3, 5, 7), text: (n) => `Score ${n} runs`, test: (x, n) => x.runs >= n },
  k: { pay: 0.12, live: true, n: byLen(2, 4, 7), text: (n) => `Strike out ${n} batters`, test: (x, n) => x.k >= n },
  sb: { pay: 0.12, live: true, text: () => 'Steal a base', test: (x) => x.sb >= 1 },
  first: { pay: 0.1, live: true, text: () => 'Score in the first inning', test: (x) => x.first > 0 },
  win3: { pay: 0.15, text: () => 'Win by 3 runs or more', test: (x) => x.over && x.runs - x.allowed >= 3 },
  hold: { pay: 0.12, n: byLen(1, 2, 3), text: (n) => `Give up no more than ${n} run${n > 1 ? 's' : ''}`, test: (x, n) => x.over && x.allowed <= n },
  eye: { pay: 0.1, n: byLen(2, 3, 5), text: (n) => `Strike out fewer than ${n} times`, test: (x, n) => x.over && x.so < n },
  clean: { pay: 0.08, text: () => 'Make no errors', test: (x) => x.over && x.errs === 0 },
};
// what your side has done so far in game g
export function goalStats(g, side) {
  const t = g.teams[side], x = { hr: 0, hits: g.hits[side], runs: g.score[side], allowed: g.score[1 - side], k: 0, sb: 0, so: 0, errs: g.errors[side], first: g.line[side][0] || 0, over: g.over };
  for (const p of t.players) { const b = g.box[p.id]; if (b) { x.hr += b.hr; x.sb += b.sb || 0; x.so += b.k; } const pb = g.pbox[p.id]; if (pb) x.k += pb.k; }
  return x;
}
export const goalMet = (goal, g, side) => GOALS[goal.id].test(goalStats(g, side), goal.n);
export function gameGoals(S, purse, innings = S.settings?.innings || 3) {
  const r = makeRng(4441 + S.career.games * 7919 + S.seasonNo * 131 + S.tier), ids = Object.keys(GOALS);
  for (let i = ids.length - 1; i > 0; i--) { const j = r.int(0, i); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, 3).map((id) => { const G0 = GOALS[id], n = G0.n ? G0.n(innings) : 0; return { id, n, text: G0.text(n), live: !!G0.live, amt: Math.max(10, Math.round((purse * G0.pay) / 10) * 10) }; });
}
export function nextMatch(S) { const m = baseMatch(S); if (m) { m.goals = gameGoals(S, m.purse); m.wx = gameWeather(S, m.tierIdx); } return m; }

// ---- the weather and the hour ----
// Every game gets a sky (day, evening, night: night only where there are floodlights), a wind and now and then rain.
// The wind matters: blowing out, a high fly ball carries up to 7% farther; blowing in, it dies. Rain makes the ball slick.
export const WIND_K = 0.0045, RAIN_CARRY = 0.02;
const SKIES = [[['day', 65], ['dusk', 35]], [['day', 65], ['dusk', 35]], [['day', 50], ['dusk', 25], ['night', 25]], [['dusk', 50], ['day', 25], ['night', 25]], [['night', 60], ['dusk', 20], ['day', 20]], [['night', 60], ['dusk', 20], ['day', 20]]];
const SKY_NAME = { day: 'Day game', dusk: 'Evening game', night: 'Night game' };
export function gameWeather(S, tier = S.tier) {
  const r = makeRng(9091 + S.career.games * 6007 + S.seasonNo * 211 + tier * 17);
  const roll = (list) => { let x = r.range(0, 100); for (const [k, w] of list) { if ((x -= w) < 0) return k; } return list[0][0]; };
  const sky = roll(SKIES[clamp(tier, 0, 5)]), weather = roll([['clear', 65], ['overcast', 20], ['rain', 15]]);
  const wind = +roll([['0', 40], ['1', 30], ['-1', 30]]), mph = wind ? r.int(6, 16) : r.int(0, 4);
  const carry = 1 + wind * WIND_K * mph - (weather === 'rain' ? RAIN_CARRY : 0);
  const windText = wind > 0 ? `wind blowing out at ${mph} mph: fly balls carry` : wind < 0 ? `wind blowing in at ${mph} mph: fly balls die` : 'hardly any wind';
  const short = (wind > 0 ? 'WIND OUT ' + mph : wind < 0 ? 'WIND IN ' + mph : 'CALM') + (weather === 'rain' ? ' · RAIN' : '');
  return { sky, weather, wind, mph, carry, slick: weather === 'rain', short,
    text: SKY_NAME[sky] + (weather === 'rain' ? ', light rain (slick ball, more fumbles)' : weather === 'overcast' ? ', overcast' : '') + ', ' + windText };
}
function baseMatch(S) {
  const tier = TIERS[S.tier];
  if (S.cup) {
    const cup = CUPS.find((c) => c.id === S.cup.id); const t = TIERS[cup.tier];
    return { kind: 'cup', label: cup.name + ' — ' + CUP_ROUNDS[S.cup.round], opp: S.cup.teams[S.cup.round], home: S.cup.round % 2 === 0, park: t.park, parkName: t.parkName, purse: Math.round(t.win * 0.5), aiSkill: 0.3 + cup.tier * 0.12, noTies: true, tierIdx: cup.tier };
  }
  const se = S.season;
  if (se.stage === 'final') return { kind: 'final', label: tier.name + ' Championship', opp: seasonTeam(S, se.finalOpp), home: standings(S)[0].i === 0, park: tier.park, parkName: tier.parkName, purse: tier.win, aiSkill: 0.3 + S.tier * 0.12, noTies: true, tierIdx: S.tier };
  if (se.stage !== 'league') return null;
  const pair = se.rounds[se.round].find((p) => p.includes(0));
  const oppI = pair[0] === 0 ? pair[1] : pair[0];
  return { kind: 'league', label: tier.name + ' — Game ' + (se.round + 1) + ' of ' + SEASON_GAMES, opp: seasonTeam(S, oppI), oppI, home: pair[1] === 0, park: tier.park, parkName: tier.parkName, purse: tier.win, aiSkill: 0.3 + S.tier * 0.12, noTies: false, tierIdx: S.tier };
}

function rest(team, g, side, innings) {
  for (const id of team.rotation) {
    const p = getPlayer(team, id); const st = g?.pbox[p.id];
    if (st && st.pitches >= 8) p.tired = clamp(st.pitches / (staminaPool({ ...p, tired: 0 }, innings) * 1.1), 0.25, 1);
    else p.tired = Math.max(0, (p.tired || 0) - 0.55);
    if (p.tired < 0.08) p.tired = 0;
  }
}
// freshest starter
export function suggestStarter(team) {
  const ps = team.rotation.map((id) => getPlayer(team, id));
  const sps = ps.filter((p) => p.pos === 'SP'); const pool = sps.length ? sps : ps;
  return pool.slice().sort((a, b) => (a.hurt ? 1 : 0) - (b.hurt ? 1 : 0) || (a.tired || 0) - (b.tired || 0) || statSum(b) - statSum(a))[0];
}

// Record a finished game the player took part in. g.teams order is [away, home].
export function recordGame(S, g, match) {
  const r = rngOf(S);
  const side = match.home ? 1 : 0; const won = g.winner === side, tie = g.winner < 0;
  const mine = g.score[side], theirs = g.score[1 - side];
  let hr = 0; for (const p of S.team.players) hr += g.box[p.id]?.hr || 0;
  const pay = { lines: [], total: 0 };
  const add = (label, amt) => { amt = Math.round(amt / 10) * 10; if (amt) { pay.lines.push({ label, amt }); pay.total += amt; } };
  add(won ? 'Win bonus' : tie ? 'Tie share' : 'Appearance money', match.purse * (won ? 1 : tie ? 0.5 : 0.25));
  if (hr) add(hr + ' home run' + (hr > 1 ? 's' : ''), Math.min(hr, 6) * match.purse * 0.06);
  if (won && theirs === 0) add('Shutout', match.purse * 0.25);
  if (won && g.walkoff) add('Walk-off win', match.purse * 0.2);
  const goals = (match.goals || []).map((q) => ({ ...q, ok: goalMet(q, g, side) })); for (const q of goals) if (q.ok) add('Goal: ' + q.text, q.amt);
  S.career.games++; S.career.hr += hr; if (won) S.career.w++; else if (tie) S.career.t++; else S.career.l++;
  const out = { won, tie, pay, mine, theirs, goals, events: [] };
  injuries(S, g, r, out);            // before the arms are rested: a man who pitched tired is the one who gets hurt
  rest(S.team, g, side, g.innings);
  // season stat lines (the other club's too: the awards are for the whole league), and the club record book
  tally(S.team, g); tally(match.opp, g); bookGame(S, g, side, won, tie, match);

  if (match.kind === 'cup') {
    const cup = CUPS.find((c) => c.id === S.cup.id);
    if (won) {
      S.cup.round++;
      if (S.cup.round >= 3) { add(cup.name + ' champion!', cup.prize); S.career.cups++; S.career.trophies.push({ name: cup.name, season: S.seasonNo, cup: true }); out.events.push({ kind: 'cupwin', cup }); S.cup = null; }
      else out.events.push({ kind: 'cupadvance', cup, round: CUP_ROUNDS[S.cup.round] });
    } else { if (S.cup.round === 2) add('Runner-up prize', cup.prize * 0.2); out.events.push({ kind: 'cupout', cup }); S.cup = null; }
  } else if (match.kind === 'final') {
    const tier = TIERS[S.tier];
    if (won) { add(tier.name + ' title', tier.title); S.career.titles++; S.career.trophies.push({ name: tier.name, season: S.seasonNo }); }
    S.season.stage = 'done'; S.season.result = { champion: won, promoted: S.tier < 5 };
    out.events.push({ kind: 'seasonend', champion: won, promoted: S.tier < 5, place: won ? 1 : 2 });
  } else {
    const se = S.season; const tb = se.table;
    const me = tb[0], op = tb[match.oppI];
    me.rf += mine; me.ra += theirs; op.rf += theirs; op.ra += mine;
    if (won) { me.w++; op.l++; } else if (tie) { me.t++; op.t++; } else { me.l++; op.w++; }
    // everyone else plays
    se.last = [];
    for (const [a, h] of se.rounds[se.round]) {
      if (a === 0 || h === 0) continue;
      const A = seasonTeam(S, a), H = seasonTeam(S, h);
      const sg = simulateGame(A, H, { innings: g.innings, rng: makeRng(r.int(1, 1e9)), park: match.park });
      A.nextStarter++; H.nextStarter++; tally(A, sg); tally(H, sg);
      tb[a].rf += sg.score[0]; tb[a].ra += sg.score[1]; tb[h].rf += sg.score[1]; tb[h].ra += sg.score[0];
      if (sg.winner === 0) { tb[a].w++; tb[h].l++; } else if (sg.winner === 1) { tb[h].w++; tb[a].l++; } else { tb[a].t++; tb[h].t++; }
      se.last.push({ a: A.name, h: H.name, sa: sg.score[0], sh: sg.score[1] });
    }
    match.opp.nextStarter++;
    se.round++;
    if (se.round >= se.rounds.length) {
      const st = standings(S); const place = st.findIndex((x) => x.i === 0) + 1;
      if (place <= 2) { se.stage = 'final'; se.finalOpp = st[place === 1 ? 1 : 0].i; out.events.push({ kind: 'finalset', place }); }
      else { se.stage = 'done'; se.result = { champion: false, promoted: false, place }; out.events.push({ kind: 'seasonend', champion: false, promoted: false, place }); }
    }
  }
  S.money += pay.total; S.career.earned += pay.total;
  keep(S, r);
  refreshMarket(S);
  return out;
}

// Move on after a finished season
// Returns the winter's news: { season, awards, bonus, retired, faded, grew, callups } and leaves the draft waiting in S.draft.
export function advanceSeason(S) {
  const res = S.season.result, place = res?.place || (res?.champion ? 1 : 2), r = rngOf(S);
  const rep = { season: S.seasonNo, tier: S.tier, place, awards: seasonAwards(S), bonus: 0, retired: [], faded: [], grew: [], callups: [] };
  for (const a of rep.awards) { S.career.awards.push({ ...a, season: S.seasonNo, tier: S.tier }); if (a.mine) rep.bonus += Math.round((TIERS[S.tier].win * AWARD_PAY) / 10) * 10; }
  if (S.career.awards.length > 80) S.career.awards.splice(0, S.career.awards.length - 80);
  S.money += rep.bonus; S.career.earned += rep.bonus;
  bookSeason(S);
  if (res?.promoted && S.tier < 5) S.tier++;
  else if (res?.champion && S.tier === 5) S.legendsBoost = Math.min(0.9, S.legendsBoost + 0.25);
  winter(S, r, rep);
  for (const p of S.team.players) { delete p.season; delete p.pseason; delete p.hurt; delete p.hurtWhat; p.tired = 0; }
  keep(S, r);
  startSeason(S); refreshMarket(S); makeDraft(S, place);
  S.offseason = rep;
  return rep;
}

// ---- growing up, growing old ----
// Each winter everybody is a year older. The young (23 and under) may fill out a little for free; from 31 the legs and
// the arm start to go, a point at a time, and the ceiling comes down with them; from 35 a man may call it a career.
export const GROW_AGE = 23, FADE_AGE = 31, RETIRE_AGE = 35;
export const fadeChance = (age) => (age < FADE_AGE ? 0 : clamp(0.25 + 0.12 * (age - FADE_AGE), 0, 0.85));
export const retireChance = (age) => (age < RETIRE_AGE ? 0 : clamp(0.25 * (age - RETIRE_AGE + 1), 0, 1));
function callUp(S, r, pos, pitcher) {
  const avg = TIERS[S.tier].avg - 1.3, age = 20 + r.int(0, 2);
  const p = pitcher ? makePitcher(r, avg, 'SP', { age }) : makeHitter(r, avg, pos, { age });
  if (!pitcher) p.natural = pos; return p;
}
// take a man off the roster and leave it legal: a bench man steps into a starter's shoes, or a kid is called up
function dropPlayer(S, p, r, rep) {
  const t = S.team; gone(S, p);
  t.players = t.players.filter((x) => x !== p);
  if (p.isPitcher) { t.rotation = t.rotation.filter((id) => id !== p.id); return; }
  if (t.bench.includes(p.id)) { t.bench = t.bench.filter((id) => id !== p.id); return; }
  const li = t.lineup.indexOf(p.id); if (li < 0) return;
  let sub = t.bench.map((id) => getPlayer(t, id)).filter(Boolean).sort((a, b) => overall(b) - overall(a))[0];
  if (sub) t.bench = t.bench.filter((id) => id !== sub.id); else { sub = callUp(S, r, p.pos, false); t.players.push(sub); rep?.callups.push(sub.name); }
  sub.pos = p.pos; t.lineup[li] = sub.id;
}
function winter(S, r, rep) {
  for (const p of S.team.players.slice()) {
    p.age = (p.age ?? 26) + 1;
    const ks = p.isPitcher ? PIT_KEYS : HIT_KEYS;
    if (r.chance(retireChance(p.age))) { rep.retired.push({ name: p.name, age: p.age }); dropPlayer(S, p, r, rep); continue; }
    if (p.age <= GROW_AGE) {
      const open = ks.filter((k) => canUpgrade(p, k));
      if (open.length && r.chance(0.6)) { const k = r.pick(open); p[k]++; rep.grew.push({ name: p.name, stat: k }); }
    } else if (r.chance(fadeChance(p.age))) {
      const open = ks.filter((k) => p[k] > 1);
      if (open.length) { const k = r.pick(open); p[k]--; p.pot = Math.max(statSum(p), p.pot - 1); rep.faded.push({ name: p.name, stat: k, age: p.age }); }
    }
  }
  while (S.team.rotation.length < 2) { const p = callUp(S, r, 'SP', true); S.team.players.push(p); S.team.rotation.push(p.id); rep.callups.push(p.name); }
}
const HIT_KEYS = ['pow', 'con', 'spd', 'fld', 'arm'], PIT_KEYS = ['vel', 'brk', 'ctl', 'sta'];

// ---- the draft ----
// After every season you pick one of three youngsters, free. The worse you finished, the better the three.
export function makeDraft(S, place) {
  const r = rngOf(S), avg = TIERS[S.tier].avg - 1.0 + (place - 1) * 0.22;
  const kid = (pit) => {
    const age = 18 + r.int(0, 2);
    const p = pit ? makePitcher(r, avg + 0.2, 'SP', { potBonus: 14 + place * 2 + r.int(0, 5), age }) : makeHitter(r, avg, r.pick(FIELD_POS), { potBonus: 18 + place * 2.5 + r.int(0, 6), age });
    p.prospect = true; p.rookie = S.seasonNo; return p;
  };
  S.draft = { place, pool: [kid(false), kid(false), kid(true)] };
  keep(S, r);
}
// needRelease: the roster has no room for him until somebody goes
export function draftNeedsRoom(S, p) { const c = rosterCounts(S); return p.isPitcher ? c.pitchers >= MAX_PITCHERS : c.hitters >= MAX_HITTERS; }
export function draftPick(S, id, releaseId) {
  if (!S.draft) return false;
  if (id == null) { S.draft = null; return true; }
  const p = S.draft.pool.find((x) => x.id === id); if (!p) return false;
  if (draftNeedsRoom(S, p)) { const out = getPlayer(S.team, releaseId); if (!out || out.isPitcher !== p.isPitcher || !canRelease(S, out).ok) return false; release(S, out.id); }
  S.team.players.push(p);
  if (p.isPitcher) S.team.rotation.push(p.id); else { p.natural = p.pos; S.team.bench.push(p.id); }
  S.draft = null; return true;
}

// ---- injuries ----
// A knock keeps a man out for a few games. He can still play, but hurt: every rating two lower. Arms that are sent
// out worn are the ones that break.
const HIT_HURTS = ['a pulled hamstring', 'a jammed thumb', 'a twisted ankle', 'a sore back', 'a bruised knee'], PIT_HURTS = ['a sore shoulder', 'a stiff elbow', 'a blister on his throwing hand'];
export const HURT_BASE = 0.005, HURT_ARM = 0.008, HURT_WORN = 0.08, HURT_TIRED = 0.03, HURT_AGAIN = 0.15;
function injuries(S, g, r, out) {
  const t = S.team; let fresh = false;
  for (const p of t.players) {
    const b = g.box[p.id], pb = g.pbox[p.id], hit = !!b && b.ab + b.bb > 0, threw = !!pb && pb.pitches > 0;
    if (p.hurt) {
      if ((hit || threw) && r.chance(HURT_AGAIN)) { p.hurt += 2; out.events.push({ kind: 'hurt', id: p.id, name: p.name, what: p.hurtWhat, games: p.hurt, again: true }); continue; }
      if (--p.hurt <= 0) { delete p.hurt; delete p.hurtWhat; out.events.push({ kind: 'healed', id: p.id, name: p.name }); }
      continue;
    }
    if (fresh || !(hit || threw)) continue;
    const chance = threw ? HURT_ARM + ((p.tired || 0) > 0.6 ? HURT_WORN : (p.tired || 0) > 0.3 ? HURT_TIRED : 0) : HURT_BASE + 0.0015 * Math.max(0, (p.age ?? 26) - 28);
    if (!r.chance(chance)) continue;
    const x = r.range(0, 1); p.hurt = x < 0.4 ? 1 : x < 0.75 ? 2 : x < 0.95 ? 3 : 5; p.hurtWhat = r.pick(threw ? PIT_HURTS : HIT_HURTS); fresh = true;
    out.events.push({ kind: 'hurt', id: p.id, name: p.name, what: p.hurtWhat, games: p.hurt });
  }
}
// the club as it takes the field: a copy, with the walking wounded marked down. The real roster is never touched.
export function gameTeam(S) {
  const t = S.team; if (!t.players.some((p) => p.hurt)) return t;
  const c = JSON.parse(JSON.stringify(t));
  for (const p of c.players) if (p.hurt) for (const k of p.isPitcher ? PIT_KEYS : HIT_KEYS) p[k] = Math.max(1, p[k] - HURT_PENALTY);
  return c;
}
export function hurtStarters(S) { return S.team.lineup.map((id) => getPlayer(S.team, id)).filter((p) => p.hurt); }
// rest every hurt starter who has a fit man behind him on the bench. Returns the swaps made.
export function restHurt(S) {
  const done = [];
  for (const p of hurtStarters(S)) {
    const sub = S.team.bench.map((id) => getPlayer(S.team, id)).filter((b) => !b.hurt).sort((a, b) => overall(b) - overall(a))[0];
    if (sub && swapIn(S, p.id, sub.id)) done.push({ out: p.name, in: sub.name });
  }
  return done;
}

// ---- trades ----
// One of yours for one of theirs, hitter for hitter or pitcher for pitcher, with money to square it. Three a season,
// and none after game seven. They want a premium for their best men and they do not pay full price for yours.
export const TRADE_LIMIT = 3, TRADE_DEADLINE = 7, TRADE_PREMIUM = 1.15, STAR_PREMIUM = 1.4, TRADE_BACK = 0.5;
export function tradeOpen(S) {
  const se = S.season;
  if (se.stage !== 'league') return { ok: false, why: 'The trade window is shut once the regular season is over' };
  if (se.round >= TRADE_DEADLINE) return { ok: false, why: `The trade deadline has passed (it falls after game ${TRADE_DEADLINE})` };
  if ((se.trades || 0) >= TRADE_LIMIT) return { ok: false, why: `You have made your ${TRADE_LIMIT} trades for this season` };
  return { ok: true, left: TRADE_LIMIT - (se.trades || 0) };
}
export function isStar(team, p) { return team.players.filter((x) => x.isPitcher === p.isPitcher).sort((a, b) => overall(b) - overall(a)).slice(0, 2).includes(p); }
// cash > 0: you pay it. cash < 0: they pay you.
export function tradeQuote(S, ti, myId, theirId) {
  const open = tradeOpen(S); if (!open.ok) return open;
  const T = S.season.teams[ti], a = getPlayer(S.team, myId), b = T && getPlayer(T, theirId);
  if (!a || !b) return { ok: false, why: 'Pick one player from each club' };
  if (a.isPitcher !== b.isPitcher) return { ok: false, why: 'Swap a hitter for a hitter, or a pitcher for a pitcher' };
  if (a.hurt) return { ok: false, why: `The ${T.short} will not take an injured player` };
  if ((a.age ?? 26) >= RETIRE_AGE) return { ok: false, why: `The ${T.short} think ${a.name} is too close to retiring` };
  const star = isStar(T, b), diff = tradeValue(b) * (star ? STAR_PREMIUM : TRADE_PREMIUM) - tradeValue(a);
  const cash = diff > 0 ? Math.ceil(diff / 10) * 10 : -Math.min(Math.floor((-diff * TRADE_BACK) / 10) * 10, Math.round(TIERS[S.tier].win * 1.5));
  if (cash > S.money) return { ok: false, cash, star, why: `They want ${'$' + cash.toLocaleString('en-US')} on top, and you do not have it` };
  return { ok: true, cash, star };
}
function swapRoster(t, out, inn) { t.players[t.players.indexOf(out)] = inn; for (const k of ['lineup', 'bench', 'rotation']) { const i = t[k].indexOf(out.id); if (i >= 0) t[k][i] = inn.id; } }
export function trade(S, ti, myId, theirId) {
  const q = tradeQuote(S, ti, myId, theirId); if (!q.ok) return null;
  const T = S.season.teams[ti], a = getPlayer(S.team, myId), b = getPlayer(T, theirId);
  if (!a.isPitcher) [a.pos, b.pos] = [b.pos, a.pos];        // each man takes over the other's spot in the field
  swapRoster(S.team, a, b); swapRoster(T, b, a);
  S.money -= q.cash; S.season.trades = (S.season.trades || 0) + 1; gone(S, a);
  if (!b.isPitcher) b.natural = b.pos;
  return { cash: q.cash, gave: a, got: b, team: T };
}

// ---- season awards ----
export const AWARD_PAY = 0.5;      // of a win bonus, for each award one of your men takes
const avgOf = (s) => (s.ab ? s.h / s.ab : 0), fmtAvg = (v) => (v >= 1 ? '1.000' : '.' + String(Math.round(v * 1000)).padStart(3, '0'));
export const mvpScore = (s) => s.h + 2 * s.hr + s.rbi + 0.5 * (s.sb || 0) + 0.5 * (s.r || 0);
export const armScore = (s) => s.outs * 0.5 + s.k - s.r * 1.5;
// everybody in the league with a season line: { p, team, mine }
function leagueLines(S) {
  const hit = [], pit = [];
  [S.team, ...S.season.teams].forEach((t, i) => t.players.forEach((p) => { if (p.season?.ab) hit.push({ p, team: t, mine: i === 0, s: p.season }); if (p.pseason?.outs) pit.push({ p, team: t, mine: i === 0, s: p.pseason }); }));
  return { hit, pit };
}
// the top n in each race, for the standings page
export function leaders(S, n = 5) {
  const { hit, pit } = leagueLines(S), maxAb = Math.max(0, ...hit.map((x) => x.s.ab)), qual = hit.filter((x) => x.s.ab >= Math.max(3, maxAb * 0.6));
  const top = (list, f, show) => list.map((x) => ({ name: x.p.name, team: x.team.abbr, color: x.team.color, mine: x.mine, v: f(x.s), text: show(x.s) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n);
  return {
    avg: top(qual, avgOf, (s) => fmtAvg(avgOf(s))), hr: top(hit, (s) => s.hr, (s) => String(s.hr)), rbi: top(hit, (s) => s.rbi, (s) => String(s.rbi)),
    k: top(pit, (s) => s.k, (s) => String(s.k)),
  };
}
export function seasonAwards(S) {
  const { hit, pit } = leagueLines(S), out = [];
  const best = (list, f) => list.slice().sort((a, b) => f(b.s) - f(a.s))[0];
  const add = (key, title, x, line) => { if (x) out.push({ key, title, name: x.p.name, team: x.team.name, mine: x.mine, line }); };
  const maxAb = Math.max(0, ...hit.map((x) => x.s.ab)), qual = hit.filter((x) => x.s.ab >= Math.max(3, maxAb * 0.6));
  const mvp = best(hit, mvpScore); if (mvp) add('mvp', 'Most Valuable Player', mvp, `${fmtAvg(avgOf(mvp.s))}, ${mvp.s.hr} HR, ${mvp.s.rbi} RBI`);
  const bat = best(qual, avgOf); if (bat) add('bat', 'Batting Champion', bat, `${fmtAvg(avgOf(bat.s))} average`);
  const hr = best(hit, (s) => s.hr); if (hr && hr.s.hr > 0) add('hr', 'Home Run King', hr, `${hr.s.hr} home run${hr.s.hr > 1 ? 's' : ''}`);
  const arm = best(pit, armScore); if (arm) add('arm', 'Pitcher of the Year', arm, `${(arm.s.outs / 3).toFixed(1)} innings, ${arm.s.k} strikeouts, ${arm.s.r} runs allowed`);
  return out;
}
function tally(team, g) {
  for (const p of team.players) {
    const b = g.box[p.id];
    if (b && b.ab + b.bb > 0) { const s = (p.season ||= { ab: 0, h: 0, hr: 0, rbi: 0 }); s.g = (s.g || 0) + 1; s.ab += b.ab; s.h += b.h; s.hr += b.hr; s.rbi += b.rbi; s.sb = (s.sb || 0) + (b.sb || 0); s.r = (s.r || 0) + b.r; }
    const pb = g.pbox[p.id];
    if (pb && pb.pitches > 0) { const s = (p.pseason ||= { outs: 0, k: 0, r: 0 }); s.g = (s.g || 0) + 1; s.outs += pb.outs; s.k += pb.k; s.r += pb.r; }
  }
}

// ---- the record book: what your club has done, kept for good ----
export function bookOf(S) { const B = (S.book ||= {}); B.players ||= {}; B.season ||= {}; B.game ||= {}; B.streak ||= 0; B.bestStreak ||= 0; B.bestSeason ||= null; return B; }
function mark(B, kind, key, v, name, season) { if (v > 0 && (!B[kind][key] || v > B[kind][key].v)) B[kind][key] = { v, name, s: season }; }
function gone(S, p) { const c = bookOf(S).players[p.id]; if (c) c.gone = true; }
function bookGame(S, g, side, won, tie, match) {
  const B = bookOf(S), sn = S.seasonNo;
  for (const p of S.team.players) {
    const b = g.box[p.id], pb = g.pbox[p.id], hit = !!b && b.ab + b.bb > 0, threw = !!pb && pb.pitches > 0;
    if (!hit && !threw) continue;
    const c = (B.players[p.id] ||= { name: p.name, pit: p.isPitcher, g: 0, ab: 0, h: 0, hr: 0, rbi: 0, sb: 0, outs: 0, k: 0 }); c.name = p.name; c.g++; delete c.gone;
    if (hit) { c.ab += b.ab; c.h += b.h; c.hr += b.hr; c.rbi += b.rbi; c.sb += b.sb || 0; mark(B, 'game', 'hr', b.hr, p.name, sn); mark(B, 'game', 'h', b.h, p.name, sn); mark(B, 'game', 'rbi', b.rbi, p.name, sn); }
    if (threw) { c.outs += pb.outs; c.k += pb.k; mark(B, 'game', 'k', pb.k, p.name, sn); }
  }
  mark(B, 'game', 'runs', g.score[side], 'against the ' + match.opp.name, sn);
  B.streak = won ? B.streak + 1 : 0; B.bestStreak = Math.max(B.bestStreak, B.streak);
  const ids = Object.keys(B.players);
  if (ids.length > 70) ids.sort((a, b) => (B.players[a].ab + B.players[a].outs) - (B.players[b].ab + B.players[b].outs)).slice(0, ids.length - 60).forEach((id) => { if (!getPlayer(S.team, +id)) delete B.players[id]; });
}
function bookSeason(S) {
  const B = bookOf(S), sn = S.seasonNo, row = S.season.table[0];
  for (const p of S.team.players) {
    const s = p.season, ps = p.pseason;
    if (s) { mark(B, 'season', 'hr', s.hr, p.name, sn); mark(B, 'season', 'h', s.h, p.name, sn); mark(B, 'season', 'rbi', s.rbi, p.name, sn); mark(B, 'season', 'sb', s.sb || 0, p.name, sn); if (s.ab >= 20) mark(B, 'season', 'avg', Math.round(avgOf(s) * 1000), p.name, sn); }
    if (ps) mark(B, 'season', 'k', ps.k, p.name, sn);
  }
  if (!B.bestSeason || row.w > B.bestSeason.w) B.bestSeason = { w: row.w, l: row.l, t: row.t, s: sn, league: TIERS[S.tier].short };
}
// career leaders for the record page: the top n of your club, past and present, in one stat
export function careerLeaders(S, key, n = 3) { return Object.values(bookOf(S).players).filter((c) => c[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, n); }

export function cupStatus(S, cup) {
  if (cup.tier > S.tier + 1) return { ok: false, why: 'Reach the ' + TIERS[cup.tier - 1].name + ' to unlock' };
  if (S.cup) return { ok: false, why: 'Finish your current cup first' };
  if (S.cupUsed[cup.id] === S.seasonNo) return { ok: false, why: 'Already played this season' };
  if (S.season.stage !== 'league') return { ok: false, why: 'Not during the championship' };
  if (S.money < cup.entry) return { ok: false, why: 'Entry fee is $' + cup.entry.toLocaleString() };
  return { ok: true };
}
export function enterCup(S, cupId) {
  const cup = CUPS.find((c) => c.id === cupId); if (!cupStatus(S, cup).ok) return false;
  const r = rngOf(S);
  S.money -= cup.entry; S.cupUsed[cup.id] = S.seasonNo;
  const base = 40 + cup.tier * 3 + (S.seasonNo % 5);
  S.cup = { id: cup.id, round: 0, teams: [-0.45, 0, 0.45].map((o, i) => makeTeam(r, clamp(cup.avg + o, 1.5, 9.8), base + i)) };
  keep(S, r); return true;
}

// ---- money: upgrades and the market ----
export function trainingCost(p, k) { return upgradeCost(p[k]); }
export function train(S, id, k) {
  const p = getPlayer(S.team, id); if (!p || !canUpgrade(p, k)) return false;
  const c = trainingCost(p, k); if (S.money < c) return false;
  S.money -= c; p[k]++; return true;
}
export function pitchCost(p) { return 400 * Math.pow(2.5, p.pitches.length - 2); }
export function learnable(p) { return p.isPitcher && p.pitches.length < 5 ? Object.keys(PITCH_INFO).filter((t) => !p.pitches.includes(t)) : []; }
export function teachPitch(S, id, type) {
  const p = getPlayer(S.team, id); if (!p || !learnable(p).includes(type)) return false;
  const c = Math.round(pitchCost(p) / 10) * 10; if (S.money < c) return false;
  S.money -= c; p.pitches.push(type); return true;
}
export function refreshMarket(S) {
  const r = rngOf(S); const avg = TIERS[S.tier].avg;
  const m = [];
  const posPool = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
  for (let i = 0; i < 3; i++) m.push(makeHitter(r, avg + r.range(-0.4, 0.9), r.pick(posPool)));
  m.push(makePitcher(r, avg + r.range(-0.3, 0.8), 'SP')); m.push(makePitcher(r, avg + r.range(-0.3, 0.8), r.chance(0.5) ? 'RP' : 'SP'));
  // one blue-chip prospect: raw now, huge ceiling
  const star = r.chance(0.5) ? makeHitter(r, avg + 0.2, r.pick(posPool), { potBonus: 50 }) : makePitcher(r, avg + 0.2, 'SP', { potBonus: 40 });
  star.prospect = true; m.push(star);
  for (const p of m) p.price = Math.round((tradeValue(p) * 1.15 + 60) / 10) * 10;
  S.market = m; keep(S, r);
}
export function rosterCounts(S) { const h = S.team.players.filter((p) => !p.isPitcher).length; return { hitters: h, pitchers: S.team.players.length - h }; }
export function canSign(S, p) {
  const c = rosterCounts(S);
  if (S.money < p.price) return { ok: false, why: 'Not enough money' };
  if (p.isPitcher ? c.pitchers >= MAX_PITCHERS : c.hitters >= MAX_HITTERS) return { ok: false, why: 'Roster full: release a ' + (p.isPitcher ? 'pitcher' : 'bench hitter') + ' first' };
  return { ok: true };
}
export function sign(S, id) {
  const i = S.market.findIndex((p) => p.id === id); if (i < 0) return false;
  const p = S.market[i]; if (!canSign(S, p).ok) return false;
  S.money -= p.price; S.market.splice(i, 1); delete p.price;
  S.team.players.push(p);
  if (p.isPitcher) S.team.rotation.push(p.id); else { p.natural = p.pos; S.team.bench.push(p.id); }
  return true;
}
export function releaseValue(p) { return Math.round((playerValue(p) * 0.3) / 10) * 10; }
export function canRelease(S, p) {
  if (p.isPitcher) return S.team.rotation.length > 2 ? { ok: true } : { ok: false, why: 'You need at least two pitchers' };
  return S.team.bench.includes(p.id) ? { ok: true } : { ok: false, why: 'Move him to the bench first' };
}
export function release(S, id) {
  const p = getPlayer(S.team, id); if (!p || !canRelease(S, p).ok) return false;
  S.money += releaseValue(p); gone(S, p);
  S.team.players = S.team.players.filter((x) => x.id !== id);
  S.team.bench = S.team.bench.filter((x) => x !== id); S.team.rotation = S.team.rotation.filter((x) => x !== id);
  return true;
}
// swap a bench hitter into the lineup: he takes over that fielding position
export function swapIn(S, lineupId, benchId) {
  const t = S.team; const li = t.lineup.indexOf(lineupId), bi = t.bench.indexOf(benchId); if (li < 0 || bi < 0) return false;
  const a = getPlayer(t, lineupId), b = getPlayer(t, benchId);
  b.pos = a.pos; a.pos = 'BN'; t.lineup[li] = benchId; t.bench[bi] = lineupId; return true;
}
export function moveInOrder(S, id, dir) {
  const l = S.team.lineup; const i = l.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return false;
  [l[i], l[j]] = [l[j], l[i]]; return true;
}
export function swapPositions(S, idA, idB) {
  const a = getPlayer(S.team, idA), b = getPlayer(S.team, idB); if (!a || !b || a.isPitcher || b.isPitcher) return false;
  [a.pos, b.pos] = [b.pos, a.pos]; return true;
}
export function dynastyScore(S) { const c = S.career; return c.w * 10 + c.titles * 300 + c.cups * 150 + S.tier * 200; }

// uid bookkeeping after loading a save
export function rehydrate(S) {
  let max = 1; const scan = (t) => { for (const p of t.players) max = Math.max(max, p.id + 1); };
  scan(S.team); for (const t of S.season.teams) scan(t); if (S.cup) for (const t of S.cup.teams) scan(t); for (const p of S.market) max = Math.max(max, p.id + 1);
  if (S.draft) for (const p of S.draft.pool) max = Math.max(max, p.id + 1);
  // saves from before ages, awards and the record book
  const age = (p) => { if (p.age == null) p.age = 20 + ((p.id * 7 + (p.num || 0)) % 11); };
  for (const p of S.team.players) age(p); for (const t of S.season.teams) t.players.forEach(age); if (S.cup) for (const t of S.cup.teams) t.players.forEach(age); S.market.forEach(age);
  S.career.awards ||= []; bookOf(S);
  setUid(max + 50); return S;
}
export { nextUid };
