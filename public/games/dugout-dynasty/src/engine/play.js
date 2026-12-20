// Ball-in-play simulation. Field units are feet: home plate at (0,0), second base straight up +y,
// first base on +x. Produces both the baseball result and a timeline the renderer can animate.
import { clamp } from './rng.js';

const B = 63.64;
export const BASES = [[0, 0], [B, B], [0, 2 * B], [-B, B], [0, 0]];
export const FIELD_SPOTS = { P: [0, 59], C: [0, -4], '1B': [56, 80], '2B': [34, 132], SS: [-34, 132], '3B': [-56, 80], LF: [-140, 250], CF: [0, 300], RF: [140, 250] };
export const fenceDist = (spDeg, park = 1) => (325 + 75 * Math.cos((2 * spDeg * Math.PI) / 180)) * park;
export const WALL_H = 10;
export const SLICK = 1.6;      // a wet ball: this many times the fumbles
const G = 32.2;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const runSpeed = (p) => 23 + 0.75 * (p.spd ?? 4);
export const fieldSpeed = (p) => 18.5 + 1.05 * (p.spd ?? 4);
export const reactTime = (p) => 0.54 - 0.03 * (p.fld ?? 4);
export const throwSpeed = (p) => 95 + 4.5 * (p.arm ?? p.vel ?? 5);
export const transferTime = (p) => 0.9 - 0.03 * (p.fld ?? 4);

// ---- ball flight ----
// carry: the wind. 1 is still air; a ball hit high rides it all the way, a low liner hardly feels it.
export function ballPath(ev, la, sp, park = 1, carry = 1) {
  const v = ev * 1.467, laR = (la * Math.PI) / 180, spR = (sp * Math.PI) / 180;
  const dir = [Math.sin(spR), Math.cos(spR)];
  const fence = fenceDist(sp, park);
  const path = { dir, fence, hr: false, air: la >= 7, wall: false };
  if (path.air) {
    const T = Math.max(0.3, (2 * v * Math.sin(laR)) / G);
    const D = ((0.72 * v * v * Math.sin(2 * laR)) / G) * (1 + (carry - 1) * clamp((la - 7) / 13, 0, 1));
    const H = (Math.pow(v * Math.sin(laR), 2) / (2 * G)) * 0.9;
    const hAt = (s) => 3 * (1 - s) + 4 * H * s * (1 - s);
    path.T = T; path.D = D; path.H = H;
    if (D >= fence && hAt(fence / D) > WALL_H) { path.hr = true; path.landT = T; path.landD = D; path.stopT = T; }
    else if (D >= fence) { path.wall = true; path.landT = T * (fence / D); path.landD = fence - 1; path.rollV = -9; path.rollA = 9; }
    else { path.landT = T; path.landD = D; path.rollV = (D / T) * (la > 25 ? 0.4 : 0.62); path.rollA = 11; }
    path.hAt = hAt;
  } else {
    path.landT = 0; path.landD = 0; path.rollV = v * Math.cos(laR) * 0.8; path.rollA = 17;
  }
  if (!path.hr) path.stopT = path.landT + Math.abs(path.rollV) / path.rollA;
  path.posAt = (t) => {
    let d, z = 0, ground = true;
    if (path.air && t < path.landT) {
      const s = t / path.T; d = path.D * s; z = path.hAt(s); ground = false;
    } else {
      const tr = Math.min(t, path.stopT) - path.landT;
      const sign = path.rollV < 0 ? -1 : 1;
      d = path.landD + sign * (Math.abs(path.rollV) * tr - 0.5 * path.rollA * tr * tr);
      if (d > fence - 1) d = fence - 1;
      if (path.hr) { d = path.D; }
      z = path.air ? Math.abs(Math.sin(tr * 7)) * 2.2 * Math.exp(-tr * 2.2) : Math.abs(Math.sin(t * 9)) * 1.3 * Math.exp(-t * 1.2);
    }
    return { x: dir[0] * d, y: dir[1] * d, z, ground };
  };
  return path;
}

// distance a fielder covers in `tau` seconds: a first step, then full speed
const ACC = 20;
export function covered(v, tau) { if (tau <= 0) return 0; const ta = v / ACC; return tau < ta ? 0.5 * ACC * tau * tau : (v * v) / (2 * ACC) + v * (tau - ta); }
export function findFielder(path, fielders) {
  if (path.hr) return null;
  for (let t = 0.1; t < 16; t += 0.05) {
    const b = path.posAt(t);
    if (!b.ground && b.z > 8.5) continue;
    let best = null, bestD = 1e9;
    for (const f of fielders) {
      const d = Math.hypot(f.at[0] - b.x, f.at[1] - b.y);
      const reach = covered(f.speed, t - f.react) + (b.ground ? f.glove : 2);
      if (d <= reach && d < bestD) { best = f; bestD = d; }
    }
    if (best) return { f: best, t, pos: [b.x, b.y], inAir: !b.ground };
  }
  // nobody ever got there (should not happen): nearest fielder walks to it
  const b = path.posAt(16);
  const f = fielders.slice().sort((a, c) => Math.hypot(a.at[0] - b.x, a.at[1] - b.y) - Math.hypot(c.at[0] - b.x, c.at[1] - b.y))[0];
  return { f, t: 16, pos: [b.x, b.y], inAir: false };
}

// ctx: { ev, la, sp, batter, runners:[p1,p2,p3] (player or null), outs, defense:{P,C,1B,...} }
export function simulatePlay(rng, ctx) {
  const { ev, la, sp, batter, outs } = ctx;
  const park = ctx.park || 1;
  const path = ballPath(ev, la, sp, park, ctx.carry || 1);
  const fielders = Object.keys(FIELD_SPOTS).map((pos) => {
    const p = ctx.defense[pos] || {};
    const of = pos === 'LF' || pos === 'CF' || pos === 'RF';
    const depth = of ? Math.min(clamp(0.78 + 0.035 * (batter.pow ?? 5), 0.8, 1.06), park * 1.02) : 1;
    return { pos, p, at: [FIELD_SPOTS[pos][0] * depth, FIELD_SPOTS[pos][1] * depth], speed: pos === 'P' ? 22 : fieldSpeed(p), react: pos === 'P' ? 0.55 : pos === 'C' ? 0.6 : reactTime(p), moves: [], glove: 1.5 + 0.4 * (p.fld ?? 4) };
  });
  const byPos = Object.fromEntries(fielders.map((f) => [f.pos, f]));
  const events = [], throws = [];
  const res = { park, path, events, throws, fielders, runs: 0, outsAdded: 0, scorers: [], rbi: 0, hitBases: 0, error: false, kind: '', desc: '', ev, la, sp };

  // runners: base 0 = batter
  const twoOut = outs === 2;
  const fly = path.air && la > 18;
  const runners = [];
  for (let b = 3; b >= 1; b--) if (ctx.runners[b - 1]) runners.push({ p: ctx.runners[b - 1], from: b, speed: runSpeed(ctx.runners[b - 1]), start: 0.25 + (fly && !twoOut ? path.landT * 0.4 : 0), lead: 9, legs: [], final: b, out: null });
  const bat = { p: batter, from: 0, speed: runSpeed(batter), start: batter.bats === 'L' ? 0.36 : 0.46, lead: 0, legs: [], final: 0, out: null, isBatter: true };
  runners.push(bat);
  res.runnerTracks = runners;

  // ---- home run ----
  if (path.hr) {
    res.kind = 'HR'; res.hitBases = 4;
    events.push({ t: path.T * 0.55, kind: 'hrcall' }, { t: path.T, kind: 'hr' });
    for (const r of runners) { r.final = 4; res.scorers.push(r.p); let t = r.start; for (let b = r.from; b < 4; b++) { r.legs.push({ t0: t, t1: t + 90 / (r.speed * 0.9), from: b, to: b + 1 }); t += 90 / (r.speed * 0.9); } }
    res.runs = runners.length; res.rbi = res.runs;
    for (const f of fielders) if (['LF', 'CF', 'RF'].includes(f.pos)) { const tx = path.dir[0] * (path.fence - 6), ty = path.dir[1] * (path.fence - 6); const d = Math.hypot(tx - f.at[0], ty - f.at[1]); const frac = Math.min(1, (f.speed * path.T) / (d + 1)); f.moves.push({ t0: 0.4, t1: path.T, from: f.at.slice(), to: [f.at[0] + (tx - f.at[0]) * frac, f.at[1] + (ty - f.at[1]) * frac] }); }
    res.tf = path.T; res.tEnd = path.T + 1.6; res.basesAfter = [null, null, null];
    res.desc = res.runs === 4 ? 'GRAND SLAM!' : res.runs > 1 ? res.runs + '-run HOME RUN!' : 'HOME RUN!';
    res.dist = Math.round(path.D);
    return res;
  }

  // ---- who gets to the ball ----
  const got = findFielder(path, fielders);
  const F = got.f; let tf = got.t; const fp = got.pos;
  let caught = got.inAir;
  const hard = ev > 95 || (caught && tf - F.react > 0 && Math.hypot(F.at[0] - fp[0], F.at[1] - fp[1]) > F.speed * (tf - F.react) * 0.85);
  const pErr = clamp(0.05 - 0.0045 * (F.p.fld ?? 4), 0.006, 0.06) * (hard ? 1.5 : 1) * (ctx.slick ? SLICK : 1);
  if (rng.chance(pErr)) { res.error = true; res.errorBy = F.pos; if (caught) { caught = false; events.push({ t: tf, kind: 'drop' }); } else events.push({ t: tf, kind: 'bobble' }); res.tErr = tf; tf += 1.35; }
  F.moves.push({ t0: Math.min(F.react, got.t), t1: got.t, from: F.at.slice(), to: fp.slice() });
  res.fielder = F.pos; res.tf = tf; res.fieldPos = fp; res.tCatch = got.t; res.caught = caught;
  if (path.air) events.push({ t: Math.min(path.landT, got.t), kind: caught ? 'catch' : path.wall ? 'wall' : 'land' });
  if (!caught) events.push({ t: tf, kind: 'field' });

  // base coverage (cosmetic, but throws need someone standing there)
  const cover = {};
  cover[1] = F.pos === '1B' ? (byPos.P === F ? byPos['2B'] : byPos.P) : byPos['1B'];
  cover[2] = F.pos === 'SS' ? byPos['2B'] : F.pos === '2B' ? byPos.SS : fp[0] > 0 ? byPos.SS : byPos['2B'];
  cover[3] = F.pos === '3B' ? byPos.SS : byPos['3B'];
  if (cover[3] === cover[2]) cover[2] = byPos['2B'] === F ? byPos['1B'] : byPos['2B'];
  cover[4] = F.pos === 'C' ? byPos.P : byPos.C;
  for (const b of [1, 2, 3, 4]) { const c = cover[b]; if (c && c !== F && !c.moves.length) { const to = BASES[b].slice(); const d = dist(c.at, to); c.moves.push({ t0: 0.3, t1: 0.3 + d / c.speed, from: c.at.slice(), to }); } }
  for (const f of fielders) if (!f.moves.length && f.pos !== 'C') { const end = path.posAt(path.stopT); const d = Math.hypot(end.x - f.at[0], end.y - f.at[1]); const frac = Math.min(0.45, (f.speed * tf) / (d + 1)); f.moves.push({ t0: 0.5, t1: Math.max(1, tf), from: f.at.slice(), to: [f.at[0] + (end.x - f.at[0]) * frac, f.at[1] + (end.y - f.at[1]) * frac] }); }

  const tSpd = throwSpeed(F.p), xfer = transferTime(F.p) + (!caught && ['LF', 'CF', 'RF'].includes(F.pos) ? 0.45 : 0);
  let ballAt = fp, ballFree = tf + xfer, armSpd = tSpd;   // where the next throw comes from, and when
  // long throws lose steam (or need a relay man)
  const throwTo = (b) => { const d = dist(ballAt, BASES[b]); return ballFree + (d / armSpd) * (1 + Math.max(0, d - 120) / 450); };
  const doThrow = (b) => { const t1 = throwTo(b); throws.push({ t0: ballFree, t1, from: ballAt.slice(), to: BASES[b].slice(), base: b }); events.push({ t: ballFree, kind: 'throw' }); ballAt = BASES[b]; ballFree = t1 + 0.55; armSpd = 118; return t1; };
  const legTime = (r, first) => (90 - (first ? r.lead : 0)) / r.speed;
  let outsNow = outs;

  if (caught) {
    // ---- fly out / line out ----
    outsNow++; res.outsAdded = 1; bat.out = { t: tf, base: 1 };
    bat.legs.push({ t0: bat.start, t1: bat.start + 90 / bat.speed, from: 0, to: 1 });
    res.kind = la < 20 ? 'LO' : 'FO';
    res.desc = (la < 20 ? 'Lined out' : fieldName(F.pos) === 'catcher' ? 'Popped out' : 'Flied out') + ' to ' + fieldName(F.pos);
    if (outsNow < 3) {
      // tag ups, lead runner first
      const margins = { 3: 0.15, 2: 0.55, 1: 0.7 };
      let blocked = 5;
      for (const r of runners) {
        if (r.isBatter) continue;
        const target = r.from + 1;
        if (target >= blocked) { blocked = r.from; continue; }
        const arrive = tf + 0.15 + 90 / r.speed;
        if (arrive + margins[r.from] < throwTo(target)) {
          r.legs.push({ t0: tf + 0.15, t1: arrive, from: r.from, to: target }); r.final = target;
          if (target === 4) { res.runs++; res.scorers.push(r.p); res.kind = 'SF'; res.desc = 'Sacrifice fly to ' + fieldName(F.pos); events.push({ t: arrive, kind: 'score' }); }
        } else blocked = r.from;
      }
      const lead = runners.find((r) => !r.isBatter && r.final !== r.from && r.final < 4) || runners.find((r) => !r.isBatter && r.final < 4);
      if (lead && dist(fp, BASES[Math.min(4, lead.final)]) > 40) doThrow(lead.final);
      else if (dist(fp, BASES[2]) > 60) doThrow(2);
    }
    res.rbi = res.runs;
  } else {
    // ---- ball is down: forces first ----
    const forced = new Map(); // runner -> target
    forced.set(bat, 1);
    const on = (b) => runners.find((r) => r.from === b);
    if (on(1)) { forced.set(on(1), 2); if (on(2)) { forced.set(on(2), 3); if (on(3)) forced.set(on(3), 4); } }
    const arrive = new Map();
    for (const [r, target] of forced) arrive.set(r, r.start + legTime(r, true));
    const cands = [...forced].filter(([r, target]) => throwTo(target) < arrive.get(r)).map(([r, target]) => ({ r, target, margin: arrive.get(r) - throwTo(target) }));
    let outPlay = [];
    if (cands.length) {
      let first;
      const at = (b) => cands.find((c) => c.target === b);
      if (outsNow === 2) first = cands.slice().sort((a, b) => b.margin - a.margin)[0];
      else first = (at(4) && at(4).margin > 0.25 ? at(4) : null) || at(2) || at(3) || at(4) || at(1);
      const t1 = doThrow(first.target);
      first.r.out = { t: t1, base: first.target }; outsNow++; outPlay.push(first);
      events.push({ t: t1, kind: 'out', base: first.target });
      if (outsNow < 3 && first.target !== 1 && bat !== first.r) {
        if (throwTo(1) < arrive.get(bat)) { const t2 = doThrow(1); bat.out = { t: t2, base: 1 }; outsNow++; outPlay.push({ r: bat, target: 1 }); events.push({ t: t2, kind: 'out', base: 1 }); }
        else doThrow(1);
      }
    }
    res.outsAdded = outPlay.length;
    // ---- everybody else runs ----
    const contactPlay = outPlay.length > 0 && !path.air && outsNow < 3;
    const margin = twoOut ? 0.05 : 0.15;
    let blocked = 5; // lowest base index a trailing runner may not reach
    for (const r of runners) {
      let cur = r.from, t = r.start, firstLeg = true;
      const isOut = !!r.out;
      while (cur < 4) {
        const next = cur + 1;
        const isForcedLeg = firstLeg && forced.has(r);
        if (next >= blocked && blocked < 4) break;
        const tArr = t + legTime(r, firstLeg && !r.isBatter);
        let go = isForcedLeg;
        if (!go && !isOut) {
          if (firstLeg && contactPlay && ((r.from === 3 && fp[1] > 85) || (r.from === 2 && fp[0] > -10))) go = true;
          else if (tArr + margin < throwTo(next)) go = true;
        }
        if (!go) break;
        r.legs.push({ t0: t, t1: tArr, from: cur, to: next });
        cur = next; t = tArr; firstLeg = false;
        if (isOut) break;
      }
      r.final = cur;
      if (!isOut) blocked = cur;
      if (!isOut && cur === 4 && outsNow < 3) { res.runs++; res.scorers.push(r.p); events.push({ t, kind: 'score' }); }
      if (!isOut && cur !== 4 && !r.isBatter && r.legs.length) events.push({ t, kind: 'safe', base: cur });
    }
    // cosmetic throw toward the lead runner when nothing else happened
    if (!throws.length) { const lead = runners.filter((r) => !r.out && r.final < 4).sort((a, b) => b.final - a.final)[0]; const tb = lead ? Math.min(4, lead.final + (lead.final < 3 ? 1 : 0)) : 2; if (dist(fp, BASES[tb]) > 35) doThrow(tb); }
    // ---- what do we call it ----
    const batterOut = !!bat.out;
    if (res.outsAdded === 2) { res.kind = 'DP'; res.desc = 'Double play!'; }
    else if (batterOut) { res.kind = 'GO'; res.desc = 'Grounded out, ' + fieldName(F.pos) + ' to first'; if (F.pos === '1B') res.desc = 'Grounded out to first'; }
    else if (res.outsAdded === 1) { res.kind = 'FC'; res.desc = "Fielder's choice, out at " + baseName(outPlay[0].target); }
    else if (res.error) { res.kind = 'E'; res.desc = 'Error by the ' + fieldName(F.pos) + '!'; }
    else { res.hitBases = bat.final; res.kind = ['', '1B', '2B', '3B', 'HR'][bat.final]; res.desc = ['', 'Single', 'Double', 'Triple', 'Inside-the-park HOME RUN'][bat.final] + (bat.final < 4 ? ' to ' + whereName(sp, path, fp) : '!'); }
    res.rbi = res.kind === 'DP' || res.kind === 'E' ? 0 : res.runs;
  }
  if (outs + res.outsAdded >= 3) { res.runs = 0; res.rbi = 0; res.scorers = []; }
  const basesAfter = [null, null, null];
  if (outs + res.outsAdded < 3) for (const r of runners) if (!r.out && r.final >= 1 && r.final <= 3) basesAfter[r.final - 1] = r.p;
  res.basesAfter = basesAfter;
  let tEnd = tf + 0.4;
  for (const r of runners) for (const l of r.legs) if (!r.out || l.t1 <= r.out.t + 0.01) tEnd = Math.max(tEnd, Math.min(l.t1, r.out ? r.out.t : 99));
  for (const th of throws) tEnd = Math.max(tEnd, th.t1);
  res.tEnd = tEnd + 0.9;
  return res;
}

// Ball position during the whole play (flight, held by a fielder, throws)
export function ballAt(play, t) {
  if (play.path.hr || t < play.tCatch) return play.path.posAt(t);
  if (play.error && t < play.tf) { const k = clamp((t - play.tErr) / (play.tf - play.tErr), 0, 1); return { x: play.fieldPos[0] + Math.sin(k * 3) * 5 * (1 - k), y: play.fieldPos[1] - 6 * k * (1 - k) * 4 * 0.3, z: Math.abs(Math.sin(k * 6)) * 2 * (1 - k), ground: true }; }
  let held = play.fieldPos;
  for (const th of play.throws) {
    if (t < th.t0) break;
    if (t <= th.t1) { const k = (t - th.t0) / (th.t1 - th.t0); const d = Math.hypot(th.to[0] - th.from[0], th.to[1] - th.from[1]); return { x: th.from[0] + (th.to[0] - th.from[0]) * k, y: th.from[1] + (th.to[1] - th.from[1]) * k, z: 5 + Math.sin(Math.PI * k) * d * 0.045, ground: false, thrown: true }; }
    held = th.to;
  }
  return { x: held[0], y: held[1], z: 4.5, ground: false, held: true };
}
export function fielderPosAt(f, t) {
  let pos = f.at;
  for (const m of f.moves) { if (t <= m.t0) return pos === f.at ? m.from : pos; if (t < m.t1) { const k = (t - m.t0) / (m.t1 - m.t0); return [m.from[0] + (m.to[0] - m.from[0]) * k, m.from[1] + (m.to[1] - m.from[1]) * k, true]; } pos = m.to; }
  return pos;
}
// Runner position; returns null once they are out or have scored and left the field
export function runnerPosAt(r, t) {
  if (r.out && t > Math.max(r.out.t, 0) + 0.5) return null;
  let base = r.from;
  for (const l of r.legs) {
    if (t < l.t0) break;
    if (t < l.t1) { const k = (t - l.t0) / (l.t1 - l.t0); const a = BASES[l.from], b = BASES[l.to]; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, moving: true, dir: [b[0] - a[0], b[1] - a[1]] }; }
    base = l.to;
  }
  if (base === 4 && t > (r.legs.length ? r.legs[r.legs.length - 1].t1 : 0) + 0.4) return null;
  const b = BASES[base];
  return { x: b[0], y: b[1], moving: false, atBase: base };
}

export function fieldName(pos) { return { P: 'pitcher', C: 'catcher', '1B': 'first base', '2B': 'second base', SS: 'shortstop', '3B': 'third base', LF: 'left field', CF: 'center field', RF: 'right field' }[pos]; }
export function baseName(b) { return ['home', 'first', 'second', 'third', 'home'][b]; }
function whereName(sp, path, fp) {
  const d = Math.hypot(fp[0], fp[1]);
  if (d < 150) return sp < -20 ? 'the left side' : sp > 20 ? 'the right side' : 'the middle';
  return sp < -15 ? 'left field' : sp > 15 ? 'right field' : 'center field';
}
