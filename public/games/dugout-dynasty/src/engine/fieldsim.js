// Real-time ball in play: you (or the computer) run a fielder to the ball and throw to a base while the
// runners go. Stepped with dt; field units are feet (home at 0,0, second base straight up +y).
import { clamp } from './rng.js';
import { ballPath, BASES, FIELD_SPOTS, runSpeed, fieldSpeed, reactTime, throwSpeed, transferTime, findFielder, fieldName, baseName, covered, SLICK } from './play.js';

const D = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const throwT = (d, v) => (d / v) * (1 + Math.max(0, d - 120) / 450);
const OF = ['LF', 'CF', 'RF'];
// Good gloves cover extra ground (beyond Fielding 4), so harder-hit balls in the top leagues do not all fall in.
// how far short of the ball (feet, running flat out from the crack of the bat) an infielder may be and still be handed to the
// person at the controls: about a dive and a glove
export const TRY_GAP = 16;
export const RANGE_SPD = 0.9, RANGE_GLOVE = 0.4;

// ctx: { ev, la, sp, batter, runners:[p1,p2,p3], outs, defense:{P,C,1B..}, park, humanDefense, humanOffense,
//        leads: { 1: 0..0.8, 2: .. } how far a runner who was stealing has already got (hit and run) }
export function createPlay(rng, ctx) {
  const park = ctx.park || 1, path = ballPath(ctx.ev, ctx.la, ctx.sp, park, ctx.carry || 1);
  const fielders = Object.keys(FIELD_SPOTS).map((pos, i) => {
    const p = ctx.defense[pos] || {}; const of = OF.includes(pos);
    const depth = of ? Math.min(clamp(0.78 + 0.035 * (ctx.batter.pow ?? 5), 0.8, 1.06), park * 1.02) : 1;
    const x = FIELD_SPOTS[pos][0] * depth, y = FIELD_SPOTS[pos][1] * depth;
    return { i, pos, p, x, y, at: [x, y], speed: pos === 'P' ? 22 : fieldSpeed(p) + RANGE_SPD * Math.max(0, (p.fld ?? 4) - 4), react: pos === 'P' ? 0.55 : pos === 'C' ? 0.6 : reactTime(p), glove: 1.5 + 0.4 * (p.fld ?? 4) + RANGE_GLOVE * Math.max(0, (p.fld ?? 4) - 4),
      arm: throwSpeed(p), xfer: transferTime(p), cool: 0, ready: 0, goal: null, cover: 0, moving: false, face: 1, v: 0 };
  });
  const P = { rng, ctx, park, path, fielders, t: 0, outs: ctx.outs, outs0: ctx.outs, outsAdded: 0, runs: 0, scorers: [], events: [], done: false, error: false,
    ball: { mode: 'hit', x: 0, y: 0, z: 3, vx: 0, vy: 0, holder: null, th: null, ground: false }, landed: false, flyCaught: false, quiet: 0, endT: 0, idleThrows: 0,
    humanDefense: !!ctx.humanDefense, humanOffense: !!ctx.humanOffense, ctrl: -1, throwAsk: null, sw: 0, la: ctx.la, sp: ctx.sp, ev: ctx.ev };
  // who should get there (assuming a competent fielder)
  const ex = findFielder(path, fielders.map((f) => ({ ...f, ref: f })));
  P.expect = ex ? { f: ex.f.ref, t: ex.t, pos: ex.pos, inAir: ex.inAir } : null;
  P.active = P.expect ? P.expect.f.i : 7; P.ctrl = P.active;
  // A person can do what the computer's fielder cannot: start at the crack of the bat and leave his feet. So on a ball
  // through the infield that an infielder could cut off with a quick first step or a dive, the person gets that infielder
  // (the outfielder behind him still comes in for it by himself). Once the ball is by him, control moves on (stepPlay).
  if (P.humanDefense && !(P.expect && P.expect.inAir) && !path.hr && (!P.expect || OF.includes(P.expect.f.pos))) {
    let pick = null, bg = ctx.tryGap ?? TRY_GAP;
    for (const f of fielders) {
      if (OF.includes(f.pos) || f.pos === 'C') continue;
      let gap = 1e9; for (let t = 0.1; t < 3; t += 0.05) { const q = path.posAt(t); if (!q.ground && q.z > 7) continue; gap = Math.min(gap, D(f.x, f.y, q.x, q.y) - f.speed * t - f.glove); }
      if (gap < bg) { bg = gap; pick = f; }
    }
    if (pick) { P.ctrl = pick.i; P.ctrlTry = true; }
  }
  P.flyPending = !!(P.expect && P.expect.inAir && ctx.la > 14 && ctx.outs < 2);
  // base coverage
  const by = Object.fromEntries(fielders.map((f) => [f.pos, f])), A = fielders[P.active], fx = P.expect ? P.expect.pos[0] : 0;
  const cov = {};
  cov[1] = A.pos === '1B' ? by.P : by['1B'];
  cov[2] = A.pos === 'SS' ? by['2B'] : A.pos === '2B' ? by.SS : fx > 0 ? by.SS : by['2B'];
  cov[3] = A.pos === '3B' ? by.SS : by['3B'];
  if (cov[3] === cov[2]) cov[2] = by['2B'] === A ? by['1B'] : by['2B'];
  if (cov[2] === cov[1]) cov[1] = by.P;
  cov[4] = A.pos === 'C' ? by.P : by.C;
  for (const b of [1, 2, 3, 4]) if (cov[b] && cov[b] !== A) cov[b].cover = b;
  // runners, lead runner first
  const two = ctx.outs === 2;
  P.runners = [];
  for (let b = 3; b >= 1; b--) if (ctx.runners[b - 1]) P.runners.push({ p: ctx.runners[b - 1], origin: b, seg: b, prog: clamp(ctx.leads?.[b] || 0, 0, 0.8), dir: ctx.leads?.[b] ? 1 : 0, speed: runSpeed(ctx.runners[b - 1]), t0: ctx.leads?.[b] ? 0 : 0.2, out: null, scored: false, manual: false, mustReturn: false });
  P.bat = { p: ctx.batter, origin: 0, seg: 0, prog: 0, dir: 0, speed: runSpeed(ctx.batter), t0: ctx.batter.bats === 'L' ? 0.34 : 0.44, out: null, scored: false, manual: false, isBatter: true };
  P.runners.push(P.bat);
  const on = (b) => P.runners.find((r) => r.origin === b && !r.isBatter);
  P.bat.wasForced = true;
  if (on(1)) { on(1).wasForced = true; if (on(2)) { on(2).wasForced = true; if (on(3)) on(3).wasForced = true; } }
  P.margin = two ? 0.1 : 0.25;
  if (path.hr) { P.kindHint = 'HR'; P.events.push({ kind: 'hrcall', t: path.T * 0.5 }); }
  return P;
}

export function runnerXY(r) { const a = BASES[r.seg], b = BASES[Math.min(4, r.seg + 1)]; return [a[0] + (b[0] - a[0]) * r.prog, a[1] + (b[1] - a[1]) * r.prog]; }
const alive = (r) => !r.out && !r.scored;
function forcedNow(P, r) {
  if (!r.wasForced || P.flyCaught || r.seg !== r.origin) return false;
  for (const o of P.runners) if (o.origin < r.origin && o.out) return false;
  return true;
}
function ballEta(P, B) {
  const b = P.ball, bp = BASES[B];
  if (b.mode === 'hit') { const e = P.expect; if (!e) return 99; return Math.max(0, e.t - P.t) + 0.85 + throwT(D(e.pos[0], e.pos[1], bp[0], bp[1]), e.f.arm); }
  if (b.mode === 'loose') { let best = 99; for (const f of P.fielders) best = Math.min(best, D(f.x, f.y, b.x, b.y) / f.speed); return best + 0.8 + throwT(D(b.x, b.y, bp[0], bp[1]), 118); }
  if (b.mode === 'held') { const h = b.holder, d = D(h.x, h.y, bp[0], bp[1]); return d < 4 ? 0 : Math.max(0, h.ready - P.t) + 0.2 + throwT(d, h.arm); }
  const th = b.th; return th.base === B ? th.t1 - P.t : th.t1 - P.t + 0.55 + throwT(D(th.to[0], th.to[1], bp[0], bp[1]), 118);
}
const etaNext = (r) => ((1 - r.prog) * 90) / r.speed;
function blocked(P, r) {
  const next = r.seg + 1; if (next >= 4) return false;
  for (const o of P.runners) { if (o === r || !alive(o)) continue; if (o.seg === next && o.dir <= 0 && o.prog < 0.35) return true; if (o.seg === r.seg && o.prog > r.prog && o.dir <= 0) return true; }
  return false;
}
function putOut(P, r, base, force, why) {
  if (!alive(r) || P.outs >= 3) return;
  r.out = { t: P.t, base, force }; r.dir = 0; P.outs++; P.outsAdded++;
  const xy = force ? BASES[base] : runnerXY(r);
  P.events.push({ kind: 'out', t: P.t, x: xy[0], y: xy[1], base, why });
  if (P.outs >= 3 && (force || why === 'fly')) { P.runs = 0; P.scorers = []; }
}
function interceptFor(P, f) {
  const path = P.path, lag = f.v < f.speed ? Math.pow(f.speed - (f.moving ? f.v : 0), 2) / 40 : 0;
  for (let t = P.t; t < P.t + 9; t += 0.05) {
    const b = path.posAt(t); if (!b.ground && b.z > 8.5) continue;
    if (D(f.x, f.y, b.x, b.y) <= f.speed * Math.max(0, t - Math.max(P.t, f.react)) - lag + f.glove) return [b.x, b.y, t];
  }
  const e = path.posAt(path.stopT); return [e.x, e.y, P.t + 9];
}
// the man who was covering a base has gone after the ball: the nearest free infielder (or the pitcher) takes the bag
function recover(P, B) {
  let pick = null, bd = 1e9;
  for (const f of P.fielders) { if (f.i === P.active || f.cover || OF.includes(f.pos) || (f.pos === 'C' && B !== 4)) continue; const d = D(f.x, f.y, BASES[B][0], BASES[B][1]); if (d < bd) { bd = d; pick = f; } }
  if (pick) pick.cover = B;
}
// how long until somebody other than the thrower is standing on base B to take a throw
function coverTime(P, h, B) { let best = 99; for (const f of P.fielders) { if (f === h) continue; const d = D(f.x, f.y, BASES[B][0], BASES[B][1]); best = Math.min(best, d <= 3 ? 0 : (d - 3) / f.speed + 0.15); } return best; }
function startThrow(P, h, B) {
  const to = BASES[B], d = D(h.x, h.y, to[0], to[1]);
  P.ball.mode = 'throw'; P.ball.holder = null; P.ball.th = { from: [h.x, h.y], to: to.slice(), t0: P.t, t1: P.t + throwT(d, h.arm), base: B, d };
  h.cool = 0.5; h.goal = null; h.threwAt = P.t; h.threwDx = to[0] - h.x; h.threwDy = to[1] - h.y; P.events.push({ kind: 'throw', t: P.t }); P.throwAsk = null;
}
// What would a sensible fielder do with the ball right now?  -> { base, run } or null (hold it)
export function chooseAction(P, h) {
  const cands = [];
  const eta = (B) => { const d = D(h.x, h.y, BASES[B][0], BASES[B][1]); return d < 4 ? 0 : Math.max(0.05 + throwT(d, h.arm), coverTime(P, h, B)); };   // a throw is only as quick as the man covering
  for (const r of P.runners) {
    if (!alive(r)) continue;
    if (forcedNow(P, r)) { const B = r.seg + 1, m = (r.t0 > P.t ? r.t0 - P.t : 0) + etaNext(r) - eta(B); if (m > 0) cands.push({ r, B, m, force: true }); }
    else if (r.mustReturn) { const back = ((r.seg - r.origin + r.prog) * 90) / r.speed, m = back - eta(r.origin); if (m > 0.05) cands.push({ r, B: r.origin, m, force: true }); }
    else if (r.dir > 0 && r.prog > 0.02) { const B = r.seg + 1, m = etaNext(r) - eta(B) - 0.15; if (m > 0) cands.push({ r, B, m }); }
    else if (r.dir < 0) { const m = (r.prog * 90) / r.speed - eta(r.seg) - 0.2; if (m > 0 && r.seg >= 1) cands.push({ r, B: r.seg, m }); }
  }
  let pick = null;
  if (cands.length) {
    if (P.outs === 2) pick = cands.sort((a, b) => b.m - a.m)[0];
    else { const dp = cands.find((c) => c.B === 2 && c.force) && alive(P.bat) && P.bat.seg === 0 ? cands.find((c) => c.B === 2 && c.force) : null; const safe = cands.filter((c) => c.m > 0.3).sort((a, b) => b.B - a.B)[0];   // go for the lead runner only with time to spare, else take the surest out
      pick = (cands.find((c) => c.B === 4 && c.m > 0.2)) || (dp && dp.m > 0.3 ? dp : null) || safe || cands.sort((a, b) => b.m - a.m)[0]; }
    const bp = BASES[pick.B], d = D(h.x, h.y, bp[0], bp[1]);
    const run = d < 26 && d / h.speed < pick.m + (d < 4 ? 1 : 0.02 + throwT(d, h.arm)) - 0.1;
    if (!run && d >= 4 && coverTime(P, h, pick.B) > throwT(d, h.arm) + 0.05) return null;   // nobody there yet: hold it a beat
    return { base: pick.B, run };
  }
  // nobody to get: keep the ball in front of the lead runner
  const moving = P.runners.filter((r) => alive(r) && (r.dir > 0 || r.prog > 0.02)).sort((a, b) => b.seg + b.prog - (a.seg + a.prog))[0];
  if (P.idleThrows >= 2) return null;
  if (moving) { const B = Math.min(4, moving.seg + 1), bp = BASES[B]; return D(h.x, h.y, bp[0], bp[1]) > 30 ? { base: B, idle: true } : null; }
  return D(h.x, h.y, 0, 127) > 110 ? { base: 2, idle: true } : null;
}

// A fielder under your control can leave his feet: press the button with the ball still loose and he DIVES the way you are
// pushing (or at the ball), covering DIVE_FT in a blink with a longer reach, then spends a moment getting up. If the ball is in
// the air above him he JUMPS for it instead. Miss and it is by you.
export const DIVE_FT = 11, DIVE_T = 0.26, DIVE_DOWN = 0.6, DIVE_REACH = 3.5, JUMP_T = 0.42, JUMP_Z = 13.5;
// input: { switch (hand control to the next-nearest fielder), mx, my (fielder move -1..1), throwTo (1..4 | 'smart' | null), act (button pressed: dive / jump when the ball is loose), auto (computer fields for the human), advance, retreat }
export function stepPlay(P, dt, input = {}) {
  if (P.done) return;
  const b = P.ball, rng = P.rng; P.t += dt;
  // ----- ball -----
  if (b.mode === 'hit') {
    const q = P.path.posAt(P.t), q0 = P.path.posAt(Math.max(0, P.t - 0.04));
    b.vx = (q.x - q0.x) / 0.04; b.vy = (q.y - q0.y) / 0.04; b.x = q.x; b.y = q.y; b.z = q.z; b.ground = q.ground;
    if (q.ground && !P.landed) { P.landed = true; P.flyPending = false; if (P.path.air) P.events.push({ kind: P.path.wall ? 'wall' : 'land', t: P.t, x: b.x, y: b.y }); }
    if (P.path.hr && P.t >= P.path.T) return finishHR(P);
  } else if (b.mode === 'loose') {
    b.x += b.vx * dt; b.y += b.vy * dt; const sp = Math.hypot(b.vx, b.vy), dec = Math.max(0, sp - 16 * dt); if (sp > 0) { b.vx *= dec / sp; b.vy *= dec / sp; } b.z = 0; b.ground = true;
  } else if (b.mode === 'throw') {
    const th = b.th, k = clamp((P.t - th.t0) / (th.t1 - th.t0), 0, 1);
    b.x = th.from[0] + (th.to[0] - th.from[0]) * k; b.y = th.from[1] + (th.to[1] - th.from[1]) * k; b.z = 5 + Math.sin(Math.PI * k) * th.d * 0.045; b.ground = false;
    if (k >= 1) {
      let rec = null, best = 9; for (const f of P.fielders) { const d = D(f.x, f.y, th.to[0], th.to[1]); if (d < best) { best = d; rec = f; } }
      if (rec) { b.mode = 'held'; b.holder = rec; rec.ready = P.t + 0.3; P.events.push({ kind: 'catchthrow', t: P.t, x: rec.x, y: rec.y }); if (P.humanDefense) P.ctrl = rec.i; }
      else { b.mode = 'loose'; const dx = th.to[0] - th.from[0], dy = th.to[1] - th.from[1], l = Math.hypot(dx, dy) || 1; b.vx = (dx / l) * 28; b.vy = (dy / l) * 28; P.events.push({ kind: 'land', t: P.t, x: b.x, y: b.y }); }
    }
  } else if (b.mode === 'held') { b.x = b.holder.x; b.y = b.holder.y; b.z = 4.5; }

  // ----- who is chasing -----
  const free = b.mode === 'hit' || b.mode === 'loose';
  P.sw -= dt;
  if (free && P.sw <= 0) {
    P.sw = 0.25; let best = null, bt = 99;
    for (const f of P.fielders) { const tt = b.mode === 'hit' ? interceptFor(P, f)[2] - P.t : D(f.x, f.y, b.x, b.y) / f.speed; if (tt < bt) { bt = tt; best = f; } }
    const cur = P.fielders[P.active], ct = b.mode === 'hit' ? interceptFor(P, cur)[2] - P.t : D(cur.x, cur.y, b.x, b.y) / cur.speed;
    if (best && best !== cur && ct - bt > 0.55) { P.active = best.i; if (P.humanDefense && !(P.ctrlLock > P.t)) P.ctrl = best.i; if (best.cover) { const B0 = best.cover; best.cover = 0; recover(P, B0); } }
  }
  const humanMoves = P.humanDefense && !input.auto;
  // the infielder you were given a try with: once the ball is past him (or somebody has it), control goes to the man chasing it
  if (P.ctrlTry) {
    const c = P.fielders[P.ctrl];
    if (!free || P.ctrl === P.active) P.ctrlTry = false;
    else if (!c.dive && !(c.down > P.t) && Math.hypot(b.x, b.y) > Math.hypot(c.x, c.y) + 5 && D(c.x, c.y, b.x, b.y) > c.glove + 5) { P.ctrlTry = false; if (!(P.ctrlLock > P.t)) P.ctrl = P.active; }
  }
  // "give me somebody else": hand the stick to the next-nearest man to the ball (the one you left carries on by himself)
  if (humanMoves && input.switch && free) {
    const tgt = b.mode === 'hit' && P.path.air && !P.landed ? P.path.posAt(P.path.landT) : b;
    const near = P.fielders.filter((f) => !f.dive && !(f.down > P.t)).sort((p, q) => D(p.x, p.y, tgt.x, tgt.y) - D(q.x, q.y, tgt.x, tgt.y)).slice(0, 3), at = near.findIndex((f) => f.i === P.ctrl);
    if (near.length) { P.ctrl = near[(at + 1) % near.length].i; P.ctrlLock = P.t + 2; P.ctrlTry = false; P.events.push({ kind: 'switch', t: P.t }); }
  }
  // ----- fielders -----
  for (const f of P.fielders) {
    f.cool -= dt; let tx = null, ty = null, sp = f.speed;
    const mine = humanMoves && f.i === P.ctrl;
    if (f.dive) {                                                        // in mid-air: nothing changes his mind now
      const k = (DIVE_FT / DIVE_T) * dt; f.x = clamp(f.x + f.dive.dx * k, -330, 330); f.y = clamp(f.y + f.dive.dy * k, -40, 440); f.moving = true;
      if (P.t >= f.dive.t1) { f.down = P.t + DIVE_DOWN; f.downDx = f.dive.dx; f.dive = null; f.v = 0; }
      continue;
    }
    if (f.down > P.t) { f.moving = false; continue; }                    // picking himself up
    if (mine && free && input.act && !(f.jump > P.t)) {
      const d = D(f.x, f.y, b.x, b.y);
      if (!b.ground && b.z > 7.5 && d < 13) { f.jump = P.t + JUMP_T; f.jumpT0 = P.t; P.events.push({ kind: 'jump', t: P.t }); }
      else {
        let dx = input.mx || 0, dy = input.my || 0, l = Math.hypot(dx, dy);
        if (l < 0.3) { const ip = b.mode === 'hit' ? interceptFor(P, f) : [b.x, b.y]; dx = ip[0] - f.x; dy = ip[1] - f.y; l = Math.hypot(dx, dy) || 1; }
        f.dive = { dx: dx / l, dy: dy / l, t1: P.t + DIVE_T }; if (Math.abs(dx) > 0.1) f.face = dx > 0 ? 1 : -1; P.events.push({ kind: 'dive', t: P.t }); continue;
      }
    }
    if (mine) {
      const mx = input.mx || 0, my = input.my || 0, l = Math.hypot(mx, my);
      if (l > 0.1) { f.x = clamp(f.x + (mx / l) * f.speed * dt, -330, 330); f.y = clamp(f.y + (my / l) * f.speed * dt, -40, 440); f.moving = true; f.v = f.speed; if (Math.abs(mx) > 0.1) f.face = mx > 0 ? 1 : -1; f.up = my > 0.3; continue; }
      if (!free) { f.moving = false; continue; }
      sp *= 0.6;   // hands off the stick: he drifts toward the ball on his own, but slowly
    }
    if (b.holder === f) { if (f.goal) { tx = BASES[f.goal][0]; ty = BASES[f.goal][1]; } }
    else if ((f.i === P.active || mine) && free) { if (P.t < f.react && b.mode === 'hit') { f.moving = false; continue; } if (b.mode === 'hit') { const ip = interceptFor(P, f); tx = ip[0]; ty = ip[1]; } else { tx = b.x; ty = b.y; } }
    else if (f.cover) { tx = BASES[f.cover][0]; ty = BASES[f.cover][1]; if (P.t < 0.3) { f.moving = false; continue; } }
    else if (OF.includes(f.pos) && free && P.t > 0.5) { const e = P.path.posAt(P.path.stopT); tx = f.at[0] + (e.x - f.at[0]) * 0.5; ty = f.at[1] + (e.y - f.at[1]) * 0.5; sp *= 0.7; }
    if (tx == null) { f.moving = false; continue; }
    const dx = tx - f.x, dy = ty - f.y, l = Math.hypot(dx, dy);
    if (l < 0.6) { f.moving = false; continue; }
    f.v = Math.min(sp, (f.moving ? f.v : 0) + 20 * dt); const stp = Math.min(l, f.v * dt); f.x += (dx / l) * stp; f.y += (dy / l) * stp; f.moving = true; if (Math.abs(dx) > 1) f.face = dx > 0 ? 1 : -1; f.up = dy > 2;
  }
  // ----- picking the ball up -----
  if (free && b.z <= JUMP_Z && !(P.path.hr && b.mode === 'hit')) {
    for (const f of P.fielders) {
      if (f.cool > 0 || (b.mode === 'hit' && P.t < f.react)) continue;   // nobody gloves a ball before he has even reacted to it
      if (b.z > (f.jump > P.t ? JUMP_Z : f.dive ? 7 : 8.5) || f.down > P.t) continue;
      const leapt = !!f.dive || f.jump > P.t;
      const reach = f.glove + (P.humanDefense && f.i === P.ctrl ? 3 : 0) + (b.ground ? 1 : 0.5) + (f.dive ? DIVE_REACH : 0);
      if (D(f.x, f.y, b.x, b.y) > reach) continue;
      const inAir = b.mode === 'hit' && !b.ground && !P.landed;
      const hard = Math.hypot(b.vx, b.vy) > 105;
      if (rng.chance(clamp(0.05 - 0.0045 * (f.p.fld ?? 4), 0.006, 0.06) * (hard ? 1.5 : 1) * (P.ctx.slick ? SLICK : 1))) {
        P.error = true; P.errorBy = f.pos; f.cool = 0.9; P.events.push({ kind: 'error', t: P.t, x: f.x, y: f.y });
        const a = rng.range(0, 6.28); b.mode = 'loose'; b.vx = b.vx * 0.15 + Math.cos(a) * 14; b.vy = b.vy * 0.15 + Math.sin(a) * 14; P.landed = true; P.flyPending = false;
        break;
      }
      b.mode = 'held'; b.holder = f; f.ready = P.t + f.xfer * 0.6 + (f.dive ? DIVE_DOWN * 0.7 : 0); f.gotAt = P.t; f.gotLow = !inAir && !leapt; if (leapt) P.events.push({ kind: 'greatplay', t: P.t, x: f.x, y: f.y, air: inAir }); P.fielder = P.fielder || f.pos; P.fieldPos = P.fieldPos || [f.x, f.y]; P.active = f.i; if (P.humanDefense) P.ctrl = f.i;
      if (inAir) { P.flyCaught = true; P.flyPending = false; P.events.push({ kind: 'catch', t: P.t, x: f.x, y: f.y }); putOut(P, P.bat, 1, false, 'fly'); for (const r of P.runners) if (alive(r) && !r.isBatter) { r.manual = false; if (r.seg !== r.origin || r.prog > 0.02) r.mustReturn = true; } }
      else P.events.push({ kind: 'field', t: P.t, x: f.x, y: f.y });
      break;
    }
  }
  // ----- outs with the ball in hand -----
  if (b.mode === 'held' && P.outs < 3) {
    const h = b.holder;
    for (let B = 1; B <= 4; B++) {
      if (D(h.x, h.y, BASES[B][0], BASES[B][1]) > 4.2) continue;
      for (const r of P.runners) {
        if (!alive(r)) continue;
        if (forcedNow(P, r) && r.seg === B - 1) putOut(P, r, B, true, 'force');
        else if (r.mustReturn && r.origin === B && (r.seg !== r.origin || r.prog > 0.02)) putOut(P, r, B, true, 'doubled');
      }
    }
    for (const r of P.runners) { if (!alive(r) || r.prog < 0.03 || (r.isBatter && r.seg === 0 && P.t < r.t0)) continue; const xy = runnerXY(r); if (D(h.x, h.y, xy[0], xy[1]) < 4.5) putOut(P, r, r.seg + 1, false, 'tag'); }
  }
  // ----- the computer decides what to do with the ball -----
  if (b.mode === 'held' && P.outs < 3) {
    const h = b.holder, human = humanMoves && h.i === P.ctrl;
    if (human) {
      if (input.throwTo) P.throwAsk = { to: input.throwTo, t: P.t };
      if (P.throwAsk && (P.t - P.throwAsk.t < 0.5 || P.throwAsk.waiting) && P.t >= h.ready) {
        let B = P.throwAsk.to; if (B === 'smart') { const a = chooseAction(P, h); B = a ? a.base : 0; if (!B) { const lead = P.runners.filter(alive).sort((x, y) => y.seg + y.prog - (x.seg + x.prog))[0]; B = lead ? Math.min(4, lead.seg + 1) : 2; } }
        const dB = D(h.x, h.y, BASES[B][0], BASES[B][1]);
        if (dB <= 6) P.throwAsk = null;
        else if (coverTime(P, h, B) > throwT(dB, h.arm) + 0.05 && P.t - P.throwAsk.t < 2.5) P.throwAsk.waiting = true;   // nobody covering yet: he double-clutches
        else startThrow(P, h, B);
      }
    } else if (P.t >= h.ready && !h.goal) {
      const a = chooseAction(P, h);
      if (a) { if (a.idle) P.idleThrows++; if (a.run) h.goal = a.base; else startThrow(P, h, a.base); }
    } else if (h.goal && P.t >= h.ready) { const a = chooseAction(P, h); if (!a || a.base !== h.goal || !a.run) { h.goal = null; } }
  }
  // ----- runners -----
  for (const r of P.runners) {
    if (!alive(r) || P.t < r.t0) continue;
    const onBase = r.prog <= 0 && r.dir === 0;
    const forced = forcedNow(P, r);
    if (P.outs >= 3) r.dir = 0;
    else if (r.isBatter && r.seg === 0) r.dir = 1;
    else if (r.mustReturn) { if (r.seg === r.origin && r.prog <= 0) { r.mustReturn = false; r.dir = 0; } else r.dir = -1; }
    else if (forced) r.dir = 1;
    else if (P.flyPending) { const lead = r.origin === 3 ? 0 : r.origin === 2 ? 0.16 : 0.2; r.dir = r.seg === r.origin && r.prog < lead ? 1 : r.seg === r.origin ? 0 : r.dir; }
    else if (!r.manual) {
      const next = r.seg + 1;
      if (r.dir === 0) {
        if (!blocked(P, r) && etaNext(r) + P.margin < ballEta(P, next)) r.dir = 1;
        else if (r.prog > 0 && (b.mode === 'held' || b.mode === 'throw')) r.dir = -1;
      } else if (r.dir > 0) { if ((blocked(P, r) || ballEta(P, next) < etaNext(r) - 0.15) && r.prog < 0.5) r.dir = -1; }
    }
    if (P.humanOffense && P.outs < 3 && !r.mustReturn && !(r.isBatter && r.seg === 0)) {
      if (input.advance && r.dir <= 0 && !blocked(P, r) && !P.flyPending) { r.dir = 1; r.manual = true; }
      if (input.retreat && !forced && r.prog > 0 && r.dir >= 0) { r.dir = -1; r.manual = true; }
    }
    if (r.dir !== 0) {
      r.prog += (r.dir * r.speed * dt) / 90;
      const taken = r.prog >= 1 && r.seg + 1 <= 3 && P.runners.some((o) => o !== r && alive(o) && o.seg === r.seg + 1 && o.prog <= 0.02 && o.dir <= 0);
      if (taken) { r.prog = 0.97; r.dir = -1; r.manual = false; }   // somebody is standing on that base: he has to go back
      else if (r.prog >= 1) { r.seg++; r.prog = 0; r.dir = 0; r.manual = false; if (r.seg >= 4) { r.scored = true; if (P.outs < 3) { P.runs++; P.scorers.push(r.p); P.events.push({ kind: 'score', t: P.t }); } } else if (!r.isBatter || r.seg > 1) P.events.push({ kind: 'reach', t: P.t, base: r.seg }); }
      else if (r.prog <= 0) {
        if (r.mustReturn && r.seg > r.origin) { r.seg--; r.prog = 0.999; }   // still a base short of where he has to get back to: keep going
        else { r.prog = 0; r.dir = 0; r.manual = false; }
      }
    }
  }
  // ----- is it over? -----
  if (P.outs >= 3) { P.endT += dt; if (P.endT > 0.7) finish(P); return; }
  const still = P.runners.every((r) => !alive(r) || (r.dir === 0 && r.prog <= 0 && P.t >= r.t0));
  if (b.mode === 'held' && still && !b.holder.goal) { P.quiet += dt; if (P.quiet > 0.75) finish(P); } else P.quiet = 0;
  if (P.t > 32) finish(P);
}

function finishHR(P) {
  for (const r of P.runners) { r.scored = true; r.seg = 4; }
  P.runs = P.runners.length; P.scorers = P.runners.map((r) => r.p); P.events.push({ kind: 'hr', t: P.t });
  finish(P);
}
function finish(P) {
  if (P.done) return; P.done = true;
  const bat = P.bat, res = { runs: P.runs, scorers: P.scorers, outsAdded: P.outsAdded, error: P.error, hitBases: 0, rbi: 0, kind: '', desc: '' };
  const bases = [null, null, null];
  if (P.outs < 3) {
    // one runner to a base: a man caught between bases goes to the nearer one, and nobody shares (the trailing man backs up)
    const on = P.runners.filter((r) => alive(r) && (r.seg >= 1 || r.prog >= 0.5)).sort((a, b) => b.seg + b.prog - (a.seg + a.prog));
    let top = 3; for (const r of on) { const want = clamp(r.seg + (r.prog >= 0.5 ? 1 : 0), 1, 3), at = Math.min(want, top); if (at >= 1) { bases[at - 1] = r.p; top = at - 1; } }
  }
  res.basesAfter = bases;
  const who = P.fielder ? fieldName(P.fielder) : 'the outfield';
  const forceOnOther = P.runners.some((r) => !r.isBatter && r.out && r.out.force && r.out.base !== r.origin);
  if (P.path.hr) { res.kind = 'HR'; res.hitBases = 4; res.dist = Math.round(P.path.D); res.desc = res.runs === 4 ? 'GRAND SLAM!' : res.runs > 1 ? res.runs + '-run HOME RUN!' : 'HOME RUN!'; }
  else if (P.flyCaught) { res.kind = P.outsAdded >= 2 ? 'DP' : res.runs ? 'SF' : P.la < 20 ? 'LO' : 'FO'; res.desc = P.outsAdded >= 2 ? 'Caught, and the runner is doubled off!' : res.runs ? 'Sacrifice fly to ' + who : (P.la < 20 ? 'Lined out to ' : 'Flied out to ') + who; }
  else if (bat.out) {
    if (bat.out.base > 1) { res.hitBases = bat.out.base - 1; res.kind = ['', '1B', '2B', '3B'][res.hitBases]; res.desc = ['', 'Single', 'Double', 'Triple'][res.hitBases] + ', but thrown out at ' + baseName(bat.out.base); }
    else { res.kind = P.outsAdded >= 2 ? 'DP' : 'GO'; res.desc = P.outsAdded >= 2 ? 'Double play!' : 'Out at first'; }
  } else if (forceOnOther) { res.kind = 'FC'; res.desc = "Fielder's choice"; }
  else if (P.error) { res.kind = 'E'; res.desc = 'Error by the ' + fieldName(P.errorBy) + '!'; }
  else { res.hitBases = bat.scored ? 4 : clamp(bat.seg, 1, 3); res.kind = ['', '1B', '2B', '3B', 'HR'][res.hitBases]; res.desc = ['', 'Single', 'Double', 'Triple', 'Inside-the-park HOME RUN!'][res.hitBases]; }
  res.rbi = res.kind === 'E' || (res.kind === 'DP' && !P.flyCaught) ? 0 : res.runs;
  P.result = res;
}
