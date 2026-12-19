// Career layer: leagues, schedule, standings, cups, money, market, upgrades. Pure data in, data out.
import { makeRng, clamp } from './rng.js';
import { makeTeam, makeHitter, makePitcher, getPlayer, upgradeCost, canUpgrade, playerValue, setUid, nextUid, PITCH_INFO, statSum } from './players.js';
import { simulateGame, bstat } from './game.js';
import { staminaPool } from './atbat.js';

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
export function nextMatch(S) { const m = baseMatch(S); if (m) m.goals = gameGoals(S, m.purse); return m; }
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
  return pool.slice().sort((a, b) => (a.tired || 0) - (b.tired || 0) || statSum(b) - statSum(a))[0];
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
  rest(S.team, g, side, g.innings);
  // season stat lines
  for (const p of S.team.players) { const b = g.box[p.id]; if (b) { const s = (p.season ||= { ab: 0, h: 0, hr: 0, rbi: 0 }); s.ab += b.ab; s.h += b.h; s.hr += b.hr; s.rbi += b.rbi; } const pb = g.pbox[p.id]; if (pb) { const s = (p.pseason ||= { outs: 0, k: 0, r: 0 }); s.outs += pb.outs; s.k += pb.k; s.r += pb.r; } }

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
      A.nextStarter++; H.nextStarter++;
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
export function advanceSeason(S) {
  const res = S.season.result;
  if (res?.promoted && S.tier < 5) S.tier++;
  else if (res?.champion && S.tier === 5) S.legendsBoost = Math.min(0.9, S.legendsBoost + 0.25);
  for (const p of S.team.players) { delete p.season; delete p.pseason; p.tired = 0; }
  startSeason(S); refreshMarket(S);
}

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
  for (const p of m) p.price = Math.round((playerValue(p) * 1.15 + 60) / 10) * 10;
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
  S.money += releaseValue(p);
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
  setUid(max + 50); return S;
}
export { nextUid };
