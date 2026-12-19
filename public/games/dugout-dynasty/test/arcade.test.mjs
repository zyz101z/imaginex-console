// Rules checks for the playable model (classic pitching / batting and real-time fielding), computer on both sides.
// node test/arcade.test.mjs
import { makeRng } from '../src/engine/rng.js';

{ // the version-stamp list in index.html must name every script file, or one of them could be served stale
  const fs = await import('node:fs'), url = await import('node:url'), root = url.fileURLToPath(new URL('..', import.meta.url));
  const html = fs.readFileSync(root + 'index.html', 'utf8'), listed = [...html.match(/DD_FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
  const onDisk = ['src', 'src/engine', 'src/ui'].flatMap((d) => fs.readdirSync(root + d).filter((f) => f.endsWith('.js')).map((f) => d + '/' + f)).sort();
  if (JSON.stringify(listed) !== JSON.stringify(onDisk)) { console.log('FAIL: DD_FILES in index.html does not match the script files on disk', listed.filter((f) => !onDisk.includes(f)), onDisk.filter((f) => !listed.includes(f))); process.exitCode = 1; }
}
import { makeTeam, getPlayer } from '../src/engine/players.js';
import * as DU from '../src/engine/duel.js';
import { createPlay, stepPlay, runnerXY } from '../src/engine/fieldsim.js';
import { simulateArcadeGame } from '../src/engine/arcade.js';
import { newGame, defense } from '../src/engine/game.js';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, fail < 40 && console.log('FAIL', m)); };
const fin = Number.isFinite;
const r = makeRng(12), A = makeTeam(r, 5, 1), B = makeTeam(r, 5, 2), pit = getPlayer(B, B.rotation[0]), pl = (i) => getPlayer(A, A.lineup[i]);
const def = { P: pit }; for (const id of B.lineup) { const p = getPlayer(B, id); if (p.pos !== 'DH') def[p.pos] = p; }
// ---- the duel ----
{ const fly = (sel, steer, p = pit) => { const pitch = DU.newPitch(r, p, sel, 0); while (pitch.t < pitch.T) DU.stepPitch(r, pitch, 1 / 60, steer); return pitch; };
  const calm = { ...pit, ctl: 10 };
  let L = 0, R = 0, S = 0; for (let i = 0; i < 40; i++) { L += fly({ x0: 0, cls: 'mid' }, -1, calm).x; R += fly({ x0: 0, cls: 'mid' }, 1, calm).x; S += fly({ x0: 0, cls: 'mid' }, 0, calm).x; }
  ok(L / 40 < 152 && R / 40 > 168 && Math.abs(S / 40 - 160) < 2, 'steering bends the ball both ways (' + (L / 40).toFixed(0) + ' / ' + (S / 40).toFixed(0) + ' / ' + (R / 40).toFixed(0) + ')');
  ok(fly({ x0: 0, cls: 'fast' }, 0).T < fly({ x0: 0, cls: 'slow' }, 0).T, 'fast pitch gets there sooner');
  ok(DU.newPitch(r, { ...pit, vel: 10 }, { x0: 0, cls: 'fast' }).T < DU.newPitch(r, { ...pit, vel: 1 }, { x0: 0, cls: 'fast' }).T, 'velocity stat matters');
  ok(DU.newPitch(r, { ...pit, brk: 10 }, { x0: 0, cls: 'mid' }).accel > DU.newPitch(r, { ...pit, brk: 1 }, { x0: 0, cls: 'mid' }).accel, 'break stat matters');
  let wild = 0, tame = 0; for (let i = 0; i < 300; i++) { wild += Math.abs(fly({ x0: 0, cls: 'mid' }, 0, { ...pit, ctl: 1 }).x - 160); tame += Math.abs(fly({ x0: 0, cls: 'mid' }, 0, { ...pit, ctl: 10 }).x - 160); } ok(wild > tame * 2.5, 'control stat keeps the ball on line');
  ok(DU.inZone(160) && DU.inZone(168) && !DU.inZone(170), 'strike zone is the plate');
  const b = { pow: 5, con: 5, bats: 'R' }, sx = DU.sweetX(b, 0);
  ok(DU.resolveContact(r, b, sx + 30, 0, 0).kind === 'miss' && DU.resolveContact(r, b, sx, 0.4, 0).kind === 'miss', 'out of reach or badly timed = miss');
  let pull = 0, oppo = 0, n = 0, n2 = 0, loft = 0, gb = 0, eW = 0, eS = 0;
  for (let i = 0; i < 800; i++) { const e = DU.resolveContact(r, b, sx, 0.05, 0); if (e.kind === 'inplay') { n++; if (e.sp < 0) pull++; } const l = DU.resolveContact(r, b, sx, -0.05, 0); if (l.kind === 'inplay') { n2++; if (l.sp > 0) oppo++; }
    const o = DU.resolveContact(r, b, sx + 4, 0, 0), h = DU.resolveContact(r, b, sx - 4, 0, 0); if (o.kind === 'inplay') loft += o.la / 800; if (h.kind === 'inplay') gb += h.la / 800;
    const w = DU.resolveContact(r, { ...b, pow: 1 }, sx, 0, 0), s = DU.resolveContact(r, { ...b, pow: 10 }, sx, 0, 0); if (w.kind === 'inplay') eW += w.ev / 800; if (s.kind === 'inplay') eS += s.ev / 800; }
  ok(pull > n * 0.9 && oppo > n2 * 0.9, 'early pulls it, late goes the other way'); ok(loft > gb + 10, 'end of the bat lifts it, the handle beats it down'); ok(eS > eW + 12, 'power stat adds exit speed');
  { let hit = 0, n = 400; for (let i = 0; i < n; i++) { const c = DU.resolveContact(r, b, sx - 12, 0, 0); if (c.kind !== 'miss') hit++; ok(c.mishit && (c.kind === 'foul' || c.ev < 75), 'a ball on the handle is a foul or a weak one, never a clean hit'); } ok(hit === n, 'a well-timed bat never passes through a ball it is drawn over');
    ok(DU.resolveContact(r, b, sx + DU.BAT_TIP + 1, 0, 0).kind === 'miss' && DU.resolveContact(r, b, sx - DU.BAT_HANDLE - 1, 0, 0).kind === 'miss', 'past the end of the bat or inside the hands is a miss'); }
  { const R = { bats: 'R', con: 5, pow: 5 }, L = { bats: 'L', con: 5, pow: 5 };
    ok(DU.hitsBatter(R, DU.batterHomeX(R) - 3, 0) && DU.hitsBatter(L, DU.batterHomeX(L) + 3, 0), 'a pitch at his body hits him, either box');
    ok(!DU.hitsBatter(R, DU.PLATE_X, 0) && !DU.hitsBatter(R, DU.PLATE_X - 12, 0) && !DU.hitsBatter(R, DU.PLATE_X + 14, 0) && !DU.hitsBatter(L, DU.PLATE_X + 12, 0), 'a pitch over or near the plate does not');
    ok(DU.hitsBatter(R, DU.PLATE_X - 17, DU.BOX) && !DU.hitsBatter(R, DU.PLATE_X - 17, -DU.BOX), 'crowding the plate puts him in the way of an inside pitch');
    let pw = 0, nm = 0, pe = 0, ne = 0, pn = 0, nn = 0; for (let i = 0; i < 3000; i++) { const te = r.gauss(0, 0.06), a = DU.resolveContact(r, R, sx, te, 0, 80, 1, true), c = DU.resolveContact(r, R, sx, te, 0, 80, 1, false); if (a.kind === 'miss') pw++; if (c.kind === 'miss') nm++; if (a.kind === 'inplay') { pe += a.ev; pn++; } if (c.kind === 'inplay') { ne += c.ev; nn++; } }
    ok(pw > nm * 1.15 && pe / pn > ne / nn + 3, 'a power swing misses more and hits harder (' + pw + ' v ' + nm + ' misses, ' + (pe / pn).toFixed(0) + ' v ' + (ne / nn).toFixed(0) + ' mph)'); }
  ok(DU.batReach({ con: 10 }) > DU.batReach({ con: 1 }) && DU.timingWindow({ con: 10 }) > DU.timingWindow({ con: 1 }), 'contact stat widens reach and timing');
  ok(Math.abs(DU.sweetX({ bats: 'R' }, 0) - 160) < 3 && Math.abs(DU.sweetX({ bats: 'L' }, 0) - 160) < 3, 'the bat covers the plate from either box'); }
// ---- plays in the field ----
{ const kinds = {};
  for (let i = 0; i < 2500; i++) {
    const outs = r.int(0, 2), runners = [r.chance(0.4) ? pl(1) : null, r.chance(0.3) ? pl(2) : null, r.chance(0.2) ? pl(3) : null], nOn = runners.filter(Boolean).length;
    const P = createPlay(r, { ev: r.range(55, 112), la: r.range(-20, 55), sp: r.range(-44, 44), batter: pl(0), runners, outs, defense: def, park: r.pick([0.78, 0.9, 1.04]) });
    let n = 0; while (!P.done && n++ < 2500) { stepPlay(P, 1 / 60, {}); if (n % 30 === 0) { ok(fin(P.ball.x) && fin(P.ball.y) && fin(P.ball.z), 'ball finite'); for (const f of P.fielders) ok(fin(f.x) && fin(f.y), 'fielder finite'); for (const q of P.runners) { const xy = runnerXY(q); ok(fin(xy[0]) && fin(xy[1]) && q.prog >= 0 && q.prog <= 1, 'runner sane'); } } }
    ok(P.done, 'play ends (' + P.t.toFixed(1) + 's)'); const res = P.result; if (!res) continue; kinds[res.kind] = (kinds[res.kind] || 0) + 1;
    ok(res.outsAdded >= 0 && res.outsAdded <= 3 - outs, 'outs in range'); const left = res.basesAfter.filter(Boolean).length;
    if (outs + res.outsAdded < 3) ok(left + res.runs + res.outsAdded === nOn + 1, `everyone accounted for (${res.kind}: on ${nOn}, left ${left}, runs ${res.runs}, outs ${res.outsAdded})`); else ok(left === 0, 'bases empty after three outs');
    ok(new Set(res.basesAfter.filter(Boolean)).size === left, 'no player on two bases'); ok(res.runs <= nOn + 1 && res.rbi <= res.runs, 'runs sane'); ok(P.t < 31, 'no stalled plays (' + P.t.toFixed(1) + ')');
    if (res.kind === 'HR') ok(res.runs === nOn + 1 && res.hitBases === 4, 'homer clears the bases');
  }
  for (const k of ['HR', '1B', '2B', 'GO', 'FO', 'LO', 'DP', 'FC', 'SF', 'E']) ok(kinds[k] > 0, 'saw a ' + k + ' (' + (kinds[k] || 0) + ')');
  // a human who throws to the right base gets the out; one who holds the ball does not
  let outs1 = 0, held = 0;
  for (let i = 0; i < 40; i++) for (const smart of [true, false]) {
    const P = createPlay(makeRng(500 + i), { ev: 84, la: -6, sp: -14, batter: pl(0), runners: [null, null, null], outs: 0, defense: def, park: 1, humanDefense: true });
    let n = 0; while (!P.done && n++ < 2500) { const f = P.fielders[P.ctrl], b = P.ball, inp = {}; if (b.mode === 'hit' || b.mode === 'loose') { const dx = b.x - f.x, dy = b.y - f.y, l = Math.hypot(dx, dy) || 1; inp.mx = dx / l; inp.my = dy / l; } else if (b.mode === 'held' && smart) inp.throwTo = 1; stepPlay(P, 1 / 60, inp); }
    if (P.result.outsAdded) smart ? outs1++ : held++;
  }
  ok(outs1 >= 30, 'fielding a grounder by hand and throwing to first gets the out (' + outs1 + '/40)'); ok(held === 0, 'holding the ball lets him reach (' + held + ')');
  { // leaving his feet: a ball just past a standing fielder's reach is his if he dives, and one over his head is his if he jumps
    const mk = () => { const A = makeTeam(r, 5, 0), B = makeTeam(r, 5, 1), g = newGame(A, B, { rng: r }); const P = createPlay(r, { ev: 70, la: 3, sp: 0, batter: getPlayer(A, A.lineup[0]), runners: [null, null, null], outs: 0, defense: defense(g), park: 0.9, humanDefense: true }); for (const f of P.fielders) f.p = { ...f.p, fld: 10 }; return P; };
    let stand = 0, dove = 0, jumped = 0, flat = 0;
    for (let i = 0; i < 60; i++) for (const mode of ['stand', 'dive', 'jump', 'flat']) {
      const P = mk(), f = P.fielders[P.ctrl]; P.ball.mode = 'loose'; P.ball.vx = 0; P.ball.vy = 0; P.landed = true; f.cool = 0; f.react = 0;
      if (mode === 'stand' || mode === 'dive') { P.ball.x = f.x + f.glove + 3 + 1 + 6; P.ball.y = f.y; }
      else { P.ball.mode = 'hit'; P.path.posAt = () => ({ x: f.x + 2, y: f.y, z: 11.5, ground: false }); P.path.hr = false; P.landed = false; P.t = 1; }
      stepPlay(P, 1 / 60, { mx: 0, my: 0, act: mode === 'dive' || mode === 'jump' });
      for (let k = 0; k < 25 && P.ball.mode !== 'held'; k++) stepPlay(P, 1 / 60, { mx: 0, my: 0 });
      const got = P.ball.mode === 'held' && P.ball.holder === f; if (got) { if (mode === 'stand') stand++; else if (mode === 'dive') dove++; else if (mode === 'jump') jumped++; else flat++; }
    }
    ok(stand === 0 && dove >= 50, 'a dive reaches a ball a standing fielder cannot (' + stand + ' standing, ' + dove + '/60 diving)');
    ok(flat === 0 && jumped >= 50, 'a jump pulls down a ball that is over his head (' + flat + ' flat-footed, ' + jumped + '/60 jumping)');
  }
  // sending and holding runners by hand
  const go = (cmd) => { const P = createPlay(makeRng(77), { ev: 90, la: 14, sp: 8, batter: pl(0), runners: [null, pl(2), null], outs: 0, defense: def, park: 1, humanOffense: true }); let n = 0; while (!P.done && n++ < 2500) stepPlay(P, 1 / 60, cmd(P)); return P; };
  const auto = go(() => ({})); ok(auto.done && auto.result, 'runners handle themselves when left alone'); }
// ---- whole games ----
{ for (let i = 0; i < 40; i++) {
    const avg = r.range(2, 9.5), innings = r.pick([3, 5]), noTies = r.chance(0.4);
    const g = simulateArcadeGame(makeTeam(r, avg, i), makeTeam(r, avg + r.range(-1, 1), i + 1), { innings, rng: makeRng(i + 5), noTies, park: r.pick([0.78, 1, 1.04]) });
    ok(g.over, 'game ends'); if (!noTies) { ok(g.line[0].reduce((a, b) => a + b, 0) === g.score[0] && g.line[1].reduce((a, b) => a + (b || 0), 0) === g.score[1], 'line score adds up'); ok(g.winner === -1 ? g.score[0] === g.score[1] : g.score[g.winner] > g.score[1 - g.winner], 'winner has more runs'); } else ok(g.winner >= 0, 'a winner when required');
    let h = 0; for (const s of Object.values(g.box)) { h += s.h; ok(s.h <= s.ab && s.hr <= s.h, 'box line sane'); } ok(h === g.hits[0] + g.hits[1], 'hits match');
  }
  let w = 0; for (let i = 0; i < 30; i++) if (simulateArcadeGame(makeTeam(r, 8, 1), makeTeam(r, 3, 2), { innings: 9, rng: makeRng(900 + i) }).winner === 0) w++; ok(w >= 25, 'stats decide games (' + w + '/30)'); }
{ // stealing: the book-keeping, the odds, and a hit-and-run head start in the field
  const G2 = await import('../src/engine/game.js'), L2 = await import('../src/engine/league.js'), FS2 = await import('../src/engine/fieldsim.js');
  const r = makeRng(31), A = makeTeam(r, 5, 1), H = makeTeam(r, 5, 2), P = (t, k) => getPlayer(t, t.lineup[k]);
  let g = G2.newGame(A, H, { seed: 3 }); g.bases = [P(A, 0), null, null];
  let o = G2.applySteal(g, [{ from: 1, safe: true }]); ok(g.bases[1] === P(A, 0) && !g.bases[0] && o.sb === 1 && g.outs === 0 && g.box[P(A, 0).id].sb === 1, 'a stolen base moves the runner up');
  o = G2.applySteal(g, [{ from: 2, safe: false }]); ok(!g.bases[1] && g.outs === 1 && o.cs === 1 && !o.halfOver, 'caught stealing is an out');
  g.outs = 2; g.bases = [P(A, 1), null, null]; g.balls = 2; o = G2.applySteal(g, [{ from: 1, safe: false }]); ok(o.halfOver && g.half === 1 && g.outs === 0 && g.balls === 0 && G2.batter(g) === P(H, 0), 'caught for the third out ends the half');
  g = G2.newGame(A, H, { seed: 3 }); g.bases = [P(A, 0), P(A, 1), null]; o = G2.applySteal(g, [{ from: 2, safe: true }, { from: 1, safe: true }]); ok(g.bases[2] === P(A, 1) && g.bases[1] === P(A, 0) && !g.bases[0] && o.sb === 2, 'a double steal moves both');
  ok(DU.stealers([1, null, null]).length === 1 && DU.stealers([1, 1, null]).length === 2 && DU.stealers([null, null, 1]).length === 0 && DU.stealers([1, 1, 1]).length === 0 && DU.stealers([1, null, 1])[0].from === 1, 'who may steal');
  const odds = (spd, head) => { let n = 0; for (let i = 0; i < 2000; i++) n += DU.resolveSteal(r, { spd }, { fld: 5, arm: 5 }, 2, head).safe; return n / 2000; };
  ok(odds(8, 1.2) > odds(4, 1.2) + 0.3, 'speed steals bases'); ok(odds(5, 1.45) > odds(5, 1.1) + 0.3, 'a slow pitch (longer head start) helps the runner');
  ok(DU.catcherTime({ fld: 9, arm: 9 }, 2) < DU.catcherTime({ fld: 2, arm: 2 }, 2), 'a better catcher is quicker');
  // hit and run: with a head start the runner from first reaches third on a single far more often
  const third = (lead) => { let n = 0; for (let i = 0; i < 300; i++) { const rr = makeRng(7000 + i), g2 = G2.newGame(A, H, { rng: rr }); g2.bases = [P(A, 2), null, null]; const Pl = FS2.createPlay(rr, { ev: 88, la: 9, sp: 18 + (i % 9), batter: P(A, 3), runners: g2.bases, outs: 0, defense: G2.defense(g2), park: 0.9, leads: lead ? { 1: lead } : undefined }); let k = 0; while (!Pl.done && k++ < 4000) FS2.stepPlay(Pl, 1 / 60, {}); const res = Pl.result; ok(res.basesAfter.filter(Boolean).length + res.runs + res.outsAdded === 2, 'hit and run: both men accounted for'); if (res.basesAfter[2] === P(A, 2) || res.scorers.includes(P(A, 2))) n++; } return n; };
  const t0 = third(0), t1 = third(0.6); ok(t1 > t0, 'a running start takes the extra base (' + t0 + ' -> ' + t1 + ' of 300)');
  // bonus goals
  const S = L2.newCareer(5, { name: 'T', short: 'T', abbr: 'TTT', color: '#d8452f', trim: '#fff' }), m = L2.nextMatch(S);
  ok(m.goals.length === 3 && new Set(m.goals.map((q) => q.id)).size === 3 && m.goals.every((q) => q.amt > 0 && q.text), 'three different bonus goals a game');
  ok(JSON.stringify(L2.nextMatch(S).goals) === JSON.stringify(m.goals), 'the goals do not change until the game is played');
  const g3 = G2.newGame(S.team, m.opp, { seed: 4 }); ok(!L2.goalMet({ id: 'sb', n: 0 }, g3, 0) && !L2.goalMet({ id: 'clean', n: 0 }, g3, 0), 'nothing is met before the first pitch');
  g3.bases = [getPlayer(S.team, S.team.lineup[0]), null, null]; G2.applySteal(g3, [{ from: 1, safe: true }]); ok(L2.goalMet({ id: 'sb', n: 0 }, g3, 0), 'a steal ticks the steal goal');
  for (const id of Object.keys(L2.GOALS)) { const G0 = L2.GOALS[id]; ok(typeof G0.text(G0.n ? G0.n(3) : 0) === 'string' && G0.pay > 0 && G0.pay <= 0.2, 'goal ' + id + ' is well formed'); }
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
