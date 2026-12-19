// Pure-logic checks: rules of baseball, the economy and the career flow.   node test/sim.test.mjs
import { makeRng } from '../src/engine/rng.js';
import { makeTeam, getPlayer, upgradeCost, canUpgrade, statSum, statsOf, playerValue, MAX_STAT } from '../src/engine/players.js';
import { simulateGame, newGame, autoPitch, aiManage, resolvePitch, throwPitch, batter } from '../src/engine/game.js';
import { simulatePlay, ballPath, ballAt, fielderPosAt, runnerPosAt, fenceDist, BASES } from '../src/engine/play.js';
import { makePitch, resolveSwing, pitchPos, outsideBy, ZONE, ringRadius, timingWindow, fatigueOf, staminaPool } from '../src/engine/atbat.js';
import * as L from '../src/engine/league.js';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, fail < 40 && console.log('FAIL', m)); };
const fin = (x) => Number.isFinite(x);

// ---- pitches ----
{ const r = makeRng(3); const T = makeTeam(r, 5, 0); const p = getPlayer(T, T.rotation[0]);
  for (const type of p.pitches) { const pitch = makePitch(r, p, { type, tx: 0, tz: 30, err: 0 }, 0); ok(fin(pitch.x) && fin(pitch.z) && pitch.mph > 50 && pitch.mph < 110, 'pitch sane ' + type); const a = pitchPos(pitch, 0), b = pitchPos(pitch, 1); ok(Math.abs(b.x - pitch.x) < 0.01 && Math.abs(b.z - pitch.z) < 0.01, 'pitch ends where it says'); ok(a.depth === 55 && b.depth === 0, 'depth'); }
  let near = 0, far = 0; for (let i = 0; i < 400; i++) { near += Math.abs(makePitch(r, p, { type: 'FB', tx: 0, tz: 30, err: 0 }, 0).x); far += Math.abs(makePitch(r, p, { type: 'FB', tx: 0, tz: 30, err: 1 }, 0).x); }
  ok(far > near * 2, 'a bad meter scatters the pitch'); ok(outsideBy(0, 30) === 0 && outsideBy(20, 30) > 0, 'zone test');
  ok(fatigueOf(p, 0, 3) === 0 && fatigueOf(p, 400, 3) === 1, 'fatigue range'); ok(staminaPool({ ...p, sta: 10 }, 9) > staminaPool({ ...p, sta: 1 }, 9), 'stamina stat matters');
  const fb = makePitch(r, p, { type: 'FB', tx: 0, tz: 30, err: 0 }, 0), tired = makePitch(r, p, { type: 'FB', tx: 0, tz: 30, err: 0 }, 1); ok(tired.mph < fb.mph - 3, 'tired arm loses speed'); }
// ---- swings ----
{ const r = makeRng(4); const b = { pow: 5, con: 5, spd: 5, bats: 'R' }, pitch = { mph: 85, x: 0, z: 30 };
  ok(resolveSwing(r, b, pitch, { te: 0, dx: 40, dz: 0 }).kind === 'miss', 'far off = miss'); ok(resolveSwing(r, b, pitch, { te: 500, dx: 0, dz: 0 }).kind === 'miss', 'way late = miss');
  let pull = 0, oppo = 0, fly = 0, gb = 0, n = 0, evWeak = 0, evStrong = 0;
  for (let i = 0; i < 600; i++) { const e = resolveSwing(r, b, pitch, { te: -40, dx: 0, dz: 0 }); if (e.kind === 'inplay') { n++; if (e.sp < 0) pull++; } const l = resolveSwing(r, b, pitch, { te: 40, dx: 0, dz: 0 }); if (l.kind === 'inplay' && l.sp > 0) oppo++; const u = resolveSwing(r, b, pitch, { te: 0, dx: 0, dz: -3 }); if (u.kind === 'inplay' && u.la > 20) fly++; const o = resolveSwing(r, b, pitch, { te: 0, dx: 0, dz: 3 }); if (o.kind === 'inplay' && o.la < 5) gb++;
    const w = resolveSwing(r, { ...b, pow: 1 }, pitch, { te: 0, dx: 0, dz: 0 }), s = resolveSwing(r, { ...b, pow: 10 }, pitch, { te: 0, dx: 0, dz: 0 }); if (w.kind === 'inplay') evWeak += w.ev / 600; if (s.kind === 'inplay') evStrong += s.ev / 600; }
  ok(pull > n * 0.9, 'early swing pulls the ball (righty)'); ok(oppo > 300, 'late swing goes the other way'); ok(fly > 300, 'under the ball lifts it'); ok(gb > 250, 'over the ball = grounder'); ok(evStrong > evWeak + 15, 'power stat adds exit speed');
  ok(ringRadius({ con: 10 }) > ringRadius({ con: 1 }) && timingWindow({ con: 10 }) > timingWindow({ con: 1 }), 'contact stat widens the ring and window'); }
// ---- ball in play ----
{ const r = makeRng(9); const D = makeTeam(r, 5, 1); const def = { P: getPlayer(D, D.rotation[0]) }; for (const id of D.lineup) { const p = getPlayer(D, id); if (p.pos !== 'DH') def[p.pos] = p; }
  const A = makeTeam(r, 5, 2); const pl = (i) => getPlayer(A, A.lineup[i]);
  ok(ballPath(110, 28, 0).hr, '110 mph at 28 degrees leaves the park'); ok(!ballPath(70, 28, 0).hr, '70 mph does not'); ok(ballPath(98, 28, 0, 0.78).hr && !ballPath(98, 28, 0, 1.04).hr, 'small parks give up more homers'); ok(fenceDist(0) > fenceDist(45), 'center is deeper than the lines');
  const kinds = {};
  for (let i = 0; i < 6000; i++) {
    const outs = r.int(0, 2), runners = [r.chance(0.4) ? pl(1) : null, r.chance(0.3) ? pl(2) : null, r.chance(0.2) ? pl(3) : null];
    const ctx = { ev: r.range(55, 112), la: r.range(-20, 55), sp: r.range(-44, 44), batter: pl(0), runners, outs, defense: def, park: r.pick([0.78, 0.9, 1, 1.04]) };
    const p = simulatePlay(r, ctx); kinds[p.kind] = (kinds[p.kind] || 0) + 1;
    const nOn = runners.filter(Boolean).length;
    ok(p.outsAdded >= 0 && p.outsAdded <= 2, 'outs on a play 0..2');
    const left = p.basesAfter.filter(Boolean).length;
    if (outs + p.outsAdded < 3) ok(left + p.runs + p.outsAdded === nOn + 1, `everyone accounted for (${p.kind}: on ${nOn}, left ${left}, runs ${p.runs}, outs ${p.outsAdded})`);
    else ok(p.runs === 0 && left === 0, 'nothing scores on the third out');
    ok(new Set(p.basesAfter.filter(Boolean)).size === left, 'no player on two bases');
    ok(fin(p.tEnd) && p.tEnd > 0 && p.tEnd < 30, 'play has a sane length ' + p.tEnd);
    if (p.kind === 'HR') ok(p.runs === nOn + 1 || outs + p.outsAdded >= 3, 'homer clears the bases');
    if (i % 40 === 0) for (let t = 0; t <= p.tEnd; t += 0.25) { const b = ballAt(p, t); ok(fin(b.x) && fin(b.y) && fin(b.z), 'ball position finite'); for (const f of p.fielders) { const q = fielderPosAt(f, t); ok(fin(q[0]) && fin(q[1]), 'fielder finite'); } for (const rr of p.runnerTracks) { const q = runnerPosAt(rr, t); ok(!q || (fin(q.x) && fin(q.y)), 'runner finite'); } }
  }
  for (const k of ['HR', '1B', '2B', '3B', 'GO', 'FO', 'LO', 'DP', 'FC', 'SF', 'E']) ok(kinds[k] > 0, 'saw a ' + k + ' (' + (kinds[k] || 0) + ')');
  // tag from third on a deep fly
  let sf = 0; for (let i = 0; i < 50; i++) { const p = simulatePlay(r, { ev: 84, la: 38, sp: 0, batter: pl(0), runners: [null, null, pl(3)], outs: 0, defense: def, park: 1.04 }); if (p.kind === 'SF') sf++; } ok(sf > 30, 'deep fly scores the man on third (' + sf + '/50)');
  let dp = 0; for (let i = 0; i < 50; i++) { const p = simulatePlay(r, { ev: 88, la: -5, sp: -12, batter: pl(0), runners: [pl(1), null, null], outs: 0, defense: def, park: 1 }); if (p.kind === 'DP') dp++; } ok(dp > 20, 'grounder to short with a man on first is often two (' + dp + '/50)'); }
// ---- whole games ----
{ const r = makeRng(21);
  for (let i = 0; i < 250; i++) {
    const avg = r.range(2, 9.5), innings = r.pick([3, 5, 9]), noTies = r.chance(0.4);
    const A = makeTeam(r, avg, i), B = makeTeam(r, avg + r.range(-1.5, 1.5), i + 1);
    const g = simulateGame(A, B, { innings, rng: makeRng(i + 5), noTies, park: r.pick([0.78, 1, 1.04]) });
    ok(g.over, 'game ends'); ok(g.line[0].reduce((a, b) => a + b, 0) === g.score[0] - (g.winner === 0 && noTies && g.tieBroken ? 1 : 0) || noTies, 'away line adds up');
    if (!noTies) { ok(g.line[1].reduce((a, b) => a + (b || 0), 0) === g.score[1], 'home line adds up'); ok(g.winner === -1 ? g.score[0] === g.score[1] : g.score[g.winner] > g.score[1 - g.winner], 'winner has more runs'); }
    else ok(g.winner >= 0 && g.score[g.winner] > g.score[1 - g.winner], 'no ties when a winner is required');
    ok(g.inning >= innings || g.mercy, 'played the innings'); ok(g.inning <= innings + 6, 'extra innings are capped');
    let h = 0, k = 0, outs = 0, pk = 0; for (const s of Object.values(g.box)) { h += s.h; k += s.k; ok(s.h <= s.ab && s.hr <= s.h, 'box line sane'); } for (const s of Object.values(g.pbox)) { outs += s.outs; pk += s.k; }
    ok(h === g.hits[0] + g.hits[1], 'hits match'); ok(k === pk, 'strikeouts match'); ok(outs >= innings * 6 - 3 - 3 || g.mercy, 'enough outs recorded ' + outs);
  }
  // a much better team should usually win
  let w = 0; for (let i = 0; i < 60; i++) { const A = makeTeam(r, 8, 1), B = makeTeam(r, 3, 2); if (simulateGame(A, B, { innings: 9, rng: makeRng(900 + i) }).winner === 0) w++; } ok(w >= 54, 'stats decide games (' + w + '/60)');
  // walk forces a run
  const A = makeTeam(r, 5, 3), B = makeTeam(r, 5, 4); const g = newGame(A, B, { innings: 3, seed: 5 }); g.bases = [getPlayer(A, A.lineup[5]), getPlayer(A, A.lineup[6]), getPlayer(A, A.lineup[7])]; g.balls = 3;
  const o = resolvePitch(g, { type: 'FB', mph: 80, x: 30, z: 30, inZone: false, out: 20, bx: 0, bz: 0 }, null); ok(o.result === 'BB' && g.score[0] === 1 && g.bases.every(Boolean), 'bases-loaded walk scores one');
  g.strikes = 2; const k2 = resolvePitch(g, { type: 'FB', mph: 80, x: 0, z: 30, inZone: true, out: 0, bx: 0, bz: 0 }, null); ok(k2.result === 'K' && g.outs === 1, 'called third strike');
  g.strikes = 2; const f = resolvePitch(g, { type: 'FB', mph: 80, x: 0, z: 30, inZone: true, out: 0, bx: 0, bz: 0 }, { te: 0, dx: 5.9, dz: 0 }); ok(f.kind !== 'foul' || g.strikes === 2, 'foul with two strikes stays at two'); }
// ---- money and careers ----
{ ok(upgradeCost(9) > upgradeCost(5) && upgradeCost(5) > upgradeCost(1), 'training costs rise');
  const S = L.newCareer(11, { name: 'Test Nine', abbr: 'TST', color: '#c0392b', trim: '#fff' });
  ok(S.team.lineup.length === 9 && S.team.rotation.length === 4 && S.team.bench.length === 2, 'starting roster'); ok(S.market.length === 6 && S.market.every((p) => p.price > 0), 'market stocked');
  ok(new Set(S.team.lineup.map((id) => getPlayer(S.team, id).pos)).size === 9, 'nine different positions');
  const p = getPlayer(S.team, S.team.lineup[0]); const k = statsOf(p).find((x) => canUpgrade(p, x)); const before = p[k], m0 = S.money, c = L.trainingCost(p, k);
  ok(L.train(S, p.id, k) && p[k] === before + 1 && S.money === m0 - c, 'training works'); S.money = 0; ok(!L.train(S, p.id, k), 'no money, no training'); S.money = 1e7;
  let guard = 0; while (statSum(p) < p.pot && guard++ < 200) for (const x of statsOf(p)) L.train(S, p.id, x); ok(statSum(p) === p.pot || statsOf(p).every((x) => p[x] === MAX_STAT), 'training stops at the ceiling'); ok(statsOf(p).every((x) => !canUpgrade(p, x)), 'capped player cannot train');
  const ids = new Set(); for (const t of [S.team, ...S.season.teams]) for (const q of t.players) { ok(!ids.has(q.id), 'unique player ids'); ids.add(q.id); }
  // sign, sub, release
  const fa = S.market.find((q) => !q.isPitcher); const n0 = S.team.players.length; ok(L.sign(S, fa.id) && S.team.players.length === n0 + 1 && S.team.bench.includes(fa.id), 'signing puts him on the bench');
  const starter = getPlayer(S.team, S.team.lineup[3]), pos = starter.pos; ok(L.swapIn(S, starter.id, fa.id) && fa.pos === pos && S.team.lineup.includes(fa.id) && S.team.bench.includes(starter.id), 'substitution keeps the position filled');
  ok(!L.canRelease(S, fa).ok && L.canRelease(S, starter).ok, 'only bench players can be released'); const m1 = S.money; ok(L.release(S, starter.id) && S.money > m1 && !S.team.players.includes(starter), 'release pays a little');
  const pit = getPlayer(S.team, S.team.rotation[0]); const np = pit.pitches.length; const t = L.learnable(pit)[0]; ok(L.teachPitch(S, pit.id, t) && pit.pitches.length === np + 1, 'teach a pitch');
  ok(JSON.stringify(L.rehydrate(JSON.parse(JSON.stringify(S)))).length > 1000, 'save round-trips');
  // play three full seasons with the bot
  const rr = makeRng(5); let promoted = 0, cups = 0;
  for (let s = 0; s < 3; s++) {
    let games = 0;
    while (S.season.stage !== 'done' && games < 40) {
      if (!S.cup) { const cup = L.CUPS.find((c2) => L.cupStatus(S, c2).ok); if (cup && games === 2) { ok(L.enterCup(S, cup.id) && S.cup, 'entered a cup'); cups++; } }
      const m = L.nextMatch(S); ok(m && m.opp && m.purse > 0, 'there is a next game');
      const g = simulateGame(m.home ? m.opp : S.team, m.home ? S.team : m.opp, { innings: 3, rng: makeRng(rr.int(1, 1e9)), park: m.park, noTies: m.noTies });
      const before2 = S.money, rec = L.recordGame(S, g, m); games++;
      ok(rec.pay.total > 0 && S.money === before2 + rec.pay.total, 'every game pays something'); ok(S.market.length === 6, 'market refreshed');
    }
    ok(S.season.stage === 'done' && games >= 10, 'season finished in ' + games + ' games');
    const tot = S.season.table.reduce((a, r2) => a + r2.w + r2.l + r2.t, 0); ok(tot === 60, 'every team played ten league games (' + tot + ')');
    const tier0 = S.tier; if (S.season.result.promoted) promoted++; L.advanceSeason(S); ok(S.tier === tier0 + (promoted && S.tier > tier0 ? 1 : 0) || S.tier === tier0, 'tier moves at most one'); ok(S.season.round === 0 && S.season.stage === 'league', 'fresh season');
  }
  ok(S.career.games >= 30 && cups >= 1, 'career counted'); ok(L.dynastyScore(S) > 0, 'dynasty score'); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
