// Pitcher against batter, classic style. Screen units: the plate is at x = 160, about one pixel per inch.
// The pitcher sets up on the rubber, picks a speed and steers the ball in flight. The batter slides in the
// box and times the swing. Pure logic: stepped with dt so it runs the same in the browser and in tests.
import { clamp } from './rng.js';
import { TUNE } from './atbat.js';

export const PLATE_X = 160, PLATE_HALF = 8.5, MOUND_Y = 62, PLATE_Y = 150, RUBBER = 9;
export const BOX = 7;             // how far the batter can slide either way
export const SWING_T = 0.24, CONTACT_T = 0.12;
export const SPEEDS = { fast: { t: 1, mph: 1, name: 'Fastball' }, mid: { t: 1.2, mph: 0.9, name: 'Breaking ball' }, slow: { t: 1.5, mph: 0.78, name: 'Slow ball' } };

// The batter stands so that the bat he swings (as drawn) lies across the plate: the sweet spot is on the barrel,
// the end of the bat is BAT_TIP beyond it and his hands are BAT_HANDLE inside it. Contact is judged on that bat.
export const batterHomeX = (b) => PLATE_X + (b.bats === 'L' ? 27 : -27);
export const sweetX = (b, ox) => PLATE_X + ox + (b.bats === 'L' ? 1 : -1);
export const BAT_TIP = 11, BAT_HANDLE = 21.5;   // measured off the baked swing by test/browser.contact.mjs: re-run it if the art changes
// Where his body is, measured the same way (how far the ball is inside the sweet spot). A pitch he does not swing at
// that crosses there has hit him, and he takes first base.
export const BODY_NEAR = 22.5, BODY_FAR = 41.5;   // measured off the baked stance (the motion-captured crouch sits wider than the old hand pose): re-run the contact test if the art changes
export function hitsBatter(batter, ballX, ox) { const off = (ballX - sweetX(batter, ox)) * (batter.bats === 'L' ? -1 : 1); return off <= -BODY_NEAR && off >= -BODY_FAR; }
// Swinging for the fences: a narrower window and less of the barrel, for a harder, higher-hit ball.
export const POWER = { window: 0.72, reach: 0.82, ev: 1.07, la: 4 };
// A person at the controls gets a wider timing window and a fatter barrel than the computer's batters do.
export const HUMAN_EASE = 1.3;
// ...and less of it as the leagues get tougher: 1.3 at the sandlot down to 1.05 in the Legends League
export const humanEase = (tier = 0) => HUMAN_EASE - 0.05 * clamp(tier, 0, 5);
export const timingWindow = (b) => 0.07 + 0.006 * b.con;   // seconds either side of perfect
export const batReach = (b) => 5 + 0.4 * b.con;           // pixels either side of the sweet spot

export function newPitch(rng, pitcher, sel, fatigue = 0) {
  const sp = SPEEDS[sel.cls] || SPEEDS.mid;
  const T = (0.8 - 0.03 * pitcher.vel) * sp.t * (1 + 0.14 * fatigue);
  const x0 = clamp(sel.x0, -RUBBER, RUBBER);
  return { x: PLATE_X + x0, x0: sel.x0, vx: sel.wild ? (sel.tx - x0) / T : 0, t: 0, T, cls: sel.cls, name: sp.name,
    stuff: (pitcher.vel + pitcher.brk) / 2 * (1 - 0.4 * fatigue), accel: (24 + 10 * pitcher.brk) * (1 - 0.3 * fatigue), wob: 1.15 * (10.5 - pitcher.ctl) * (1 + 0.8 * fatigue),
    mph: Math.round((76 + 2.4 * pitcher.vel - 6 * fatigue) * sp.mph + rng.gauss(0, 0.7)) };
}
// steer: -1 .. 1 (left / right as seen on screen)
export function stepPitch(rng, pitch, dt, steer) {
  pitch.vx += clamp(steer, -1, 1) * pitch.accel * dt + rng.gauss(0, pitch.wob) * Math.sqrt(dt);
  pitch.x += pitch.vx * dt; pitch.t += dt;
}
export const pitchProg = (pitch) => pitch.t / pitch.T;
export const pitchY = (pitch) => MOUND_Y + (PLATE_Y - MOUND_Y) * pitchProg(pitch);
export const inZone = (x) => Math.abs(x - PLATE_X) <= PLATE_HALF;

// te: seconds, positive = swung early, negative = late. ballX at the moment it crosses the plate.
export function resolveContact(rng, batter, ballX, te, ox, mph = 80, ease = 1, power = false) {
  const W = timingWindow(batter) * ease * (power ? POWER.window : 1), R = Math.min(BAT_TIP - 1, batReach(batter) * ease * (power ? POWER.reach : 1)), hand = batter.bats === 'L' ? -1 : 1;
  const off = (ballX - sweetX(batter, ox)) * hand;   // + = toward the end of the bat, - = in on the hands
  const dn = Math.abs(off) / R, tn = Math.abs(te) / W;
  if (tn > 1 || off > BAT_TIP || off < -BAT_HANDLE) return { kind: 'miss', dn, tn, off, timing: tn > 1 };
  if (dn > 1) {
    // on the bat but nowhere near the barrel: jammed on the handle or caught off the very end
    const sp = -(te / W) * 62 * hand + rng.gauss(0, 9);
    if (Math.abs(sp) > 45 || rng.chance(0.65)) return { kind: 'foul', q: 0.1, sp, off, mishit: true };
    const ev = (TUNE.evBase + TUNE.evPow * batter.pow) * 0.5 + rng.gauss(0, 2);
    return { kind: 'inplay', q: 0.1, ev, la: clamp((off < 0 ? -12 : 38) + rng.gauss(0, 8), -25, 58), sp, off, mishit: true };
  }
  const q = (1 - dn * dn) * (1 - 0.6 * tn * tn);
  const sp = -(te / W) * 62 * hand + rng.gauss(0, 5);
  if (q < 0.22 || Math.abs(sp) > 45 || rng.chance(0.3 * (1 - q))) return { kind: 'foul', q, sp };
  const ev = (TUNE.evBase + TUNE.evPow * batter.pow) * (0.56 + 0.44 * Math.pow(q, 0.7)) * (power ? POWER.ev : 1) + (mph - 85) * 0.18 + rng.gauss(0, 1.5);
  // out on the end of the bat it gets lifted, in on the hands it gets beaten into the ground
  const la = clamp(7 + 20 * (off / R) + batter.pow * 0.3 + (power ? POWER.la : 0) + rng.gauss(0, 11), -25, 58);
  return { kind: 'inplay', q, ev, la, sp };
}

// A bunt: he squares round and holds the bat out over the plate, so timing hardly matters, only whether the bat covers the
// ball. It comes off soft and stays on the ground. dir: -1 toward third, 1 toward first, 0 wherever it goes.
export function resolveBunt(rng, batter, ballX, ox, dir = 0) {
  const hand = batter.bats === 'L' ? -1 : 1, off = (ballX - sweetX(batter, ox)) * hand, R = batReach(batter) * 1.25;
  if (off > BAT_TIP || off < -BAT_HANDLE) return { kind: 'miss', bunt: true, off, dn: Math.abs(off) / R, tn: 0 };
  const dn = Math.abs(off) / R, sp = (dir || (rng.chance(0.5) ? 1 : -1)) * rng.range(dir ? 22 : 10, 36) + rng.gauss(0, 7);
  if (Math.abs(sp) > 44 || rng.chance(0.14 + 0.4 * Math.max(0, dn - 0.8))) return { kind: 'foul', bunt: true, q: 0.2, sp, off };
  if (rng.chance(0.07 + 0.1 * Math.max(0, dn - 0.8))) return { kind: 'inplay', bunt: true, q: 0.2, ev: rng.range(36, 44), la: rng.range(28, 44), sp, off };   // popped up
  return { kind: 'inplay', bunt: true, q: 0.3, ev: rng.range(24, 34) - 0.5 * (batter.con - 5), la: clamp(-12 + rng.gauss(0, 4), -25, 2), sp, off };
}

// ---------- computer pitcher ----------
export function aiPitchPlan(rng, pitcher, count, skill = 0.5, batter = null) {
  // now and then one gets away from him and sails in at the batter, more often with poor Control. Stand clear or wear it.
  if (batter && rng.chance(clamp(0.012 - 0.001 * pitcher.ctl, 0.002, 0.012))) { const side = batter.bats === 'L' ? 1 : -1; return { x0: side * rng.range(2, RUBBER), cls: rng.chance(0.6) ? 'fast' : 'mid', tx: side * rng.range(22, 32), late: 1, wild: true }; }
  const reach = 0.5 * (24 + 10 * pitcher.brk) * 0.3;                // roughly how far he can bend it
  const waste = count.strikes === 2 && count.balls < 2 && rng.chance(0.45);
  const need = count.balls === 3 || (count.balls === 2 && count.strikes === 0);
  const nibble = !need && !waste && rng.chance(0.3 + 0.02 * pitcher.ctl);
  let tx = need ? rng.range(-5, 5) : waste ? (rng.chance(0.5) ? 1 : -1) * rng.range(11, 15) : nibble ? (rng.chance(0.5) ? 1 : -1) * rng.range(9, 11.5) : rng.pick([-7, 7, -6.5, 6.5, rng.range(-6, 6)]);
  const cls = count.strikes === 2 && rng.chance(0.4) ? 'slow' : rng.chance(0.5) ? 'fast' : rng.chance(0.55) ? 'mid' : 'slow';
  // start away from the target and bend it back, or start on it and bend it off: the better the break, the bigger the lie
  const bend = clamp(reach, 2, 16) * rng.range(0.3, 1) * (rng.chance(0.5) ? 1 : -1);
  const x0 = clamp(tx - bend * 0.6, -RUBBER, RUBBER);
  return { x0, cls, tx: tx + rng.gauss(0, Math.max(0.6, 4.4 - 0.3 * pitcher.ctl - skill)), late: rng.range(0.2, 0.45 + 0.02 * pitcher.brk) };
}
export function aiSteer(pitch, plan) {
  const prog = pitchProg(pitch); if (plan.wild || prog < plan.late || prog >= 1) return 0;
  const rem = pitch.T - pitch.t; if (rem < 0.02) return 0;
  const need = (2 * (PLATE_X + plan.tx - pitch.x - pitch.vx * rem)) / (rem * rem);
  return clamp(need / pitch.accel, -1, 1);
}

// ---------- computer batter ----------
// A pitcher with real stuff (Velocity + Break) fools computer batters more often: it is what training your arms buys you,
// and what keeps the top leagues from turning into batting practice.
export const STUFF_K = 0.035;
export function aiBatPlan(rng, batter, count, pitch, lastCls) {
  const fast = Math.max(0, 0.8 - pitch.T) * 0.1;
  return {
    readAt: rng.range(0.5, 0.68) - 0.012 * batter.con,          // when he commits
    noise: rng.gauss(0, clamp(5 - 0.32 * batter.con, 1.2, 8)),  // misjudging where it ends up
    // mostly he is on time; now and then he is fooled outright, more often by a change of speed and when his Contact is low
    tErr: rng.chance(clamp(0.34 - 0.018 * batter.con + STUFF_K * Math.max(0, (pitch.stuff ?? 3) - 3) + (lastCls && lastCls !== pitch.cls ? 0.14 : 0), 0.05, 0.6)) ? rng.gauss(0, 0.2) : rng.gauss(0, clamp(0.05 - 0.0028 * batter.con + fast, 0.015, 0.09)),
    chase: clamp(0.8 - 0.2 * batter.con, -1.5, 1) + (count.strikes === 2 ? 2.4 : 0) - (count.balls === 3 ? 1.5 : 0),
    takeFirst: count.balls === 0 && count.strikes === 0 && rng.chance(0.22), decided: false, swingAt: null, ox: 0,
  };
}
// Call every step. Returns true on the step he starts his swing.
export function aiBatStep(plan, batter, pitch, dt) {
  const prog = pitchProg(pitch), rem = pitch.T - pitch.t;
  if (prog > 0.3 && prog < 1) {
    const pred = pitch.x + pitch.vx * rem + plan.noise * Math.min(1, (1 - prog) * 2.2);
    // he slides to cover the pitch, but one coming in on his hands or at his body freezes him: that is how he gets hit
    if (!plan.decided && (pred - sweetX(batter, 0)) * (batter.bats === 'L' ? -1 : 1) > -20) { const want = clamp(pred - sweetX(batter, 0), -BOX, BOX); plan.ox += clamp(want - plan.ox, -26 * dt, 26 * dt); }
    if (!plan.decided && prog >= plan.readAt) {
      plan.decided = true;
      if (!plan.takeFirst && Math.abs(pitch.x + pitch.vx * rem + plan.noise * 0.3 - PLATE_X) <= PLATE_HALF + plan.chase) plan.swingAt = pitch.T - CONTACT_T + plan.tErr;
    }
  }
  if (plan.swingAt != null && !plan.swung && pitch.t >= plan.swingAt) { plan.swung = true; return true; }
  return false;
}

// ---------- stealing ----------
// The runner breaks as the pitcher winds up; the catcher throws once the pitch reaches him. A slow ball gives the runner
// longer, a fastball gives the catcher a chance: so the runner is guessing the pitch, and the pitcher can answer with heat.
export const stealRun = (r) => 3.2 - 0.1 * (r.spd ?? 4);                 // seconds from his break to the next base
export const catcherTime = (c, to) => 0.55 - 0.02 * (c?.fld ?? 4) + (1.25 - 0.045 * (c?.arm ?? 5)) * (to === 3 ? 0.85 : 1);   // glove to tag, from the pitch arriving
// who can go: a runner on second with third open, a runner on first with second open (or being vacated). Lead runner first.
export function stealers(bases) { const l = []; if (bases[1] && !bases[2]) l.push({ from: 2, p: bases[1] }); if (bases[0] && (!bases[1] || l.length)) l.push({ from: 1, p: bases[0] }); return l; }
// headStart: seconds he had been running when the pitch reached the plate
export function resolveSteal(rng, runner, catcher, to, headStart) {
  const left = stealRun(runner) - headStart, tc = Math.max(0.5, catcherTime(catcher, to) + rng.gauss(0, 0.11));
  return { safe: left <= tc, left, tc };
}
// would a computer runner fancy it against this pitcher and catcher? (he assumes a breaking ball and a decent jump)
export function stealMargin(runner, pitcher, catcher, to, wind = 0.55) { const T = (0.8 - 0.03 * pitcher.vel) * SPEEDS.mid.t; return catcherTime(catcher, to) - (stealRun(runner) - (T + wind - 0.2)); }
