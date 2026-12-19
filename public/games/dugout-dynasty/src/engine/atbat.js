// Pitch and contact model. Plate-plane units are inches, seen from behind the plate:
// x > 0 is the first-base side, z is height above the ground.
import { clamp } from './rng.js';
import { PITCH_INFO } from './players.js';

export const ZONE = { x0: -8.5, x1: 8.5, z0: 18, z1: 42, cx: 0, cz: 30 };
export const TUNE = {
  slow: 1.9,          // pitches travel this much slower than real life so humans can react
  evBase: 84, evPow: 2.4,
  ringBase: 5.0, ringCon: 0.3,
  winBase: 70, winCon: 5,
};

export function outsideBy(x, z) {
  const dx = x < ZONE.x0 ? ZONE.x0 - x : x > ZONE.x1 ? x - ZONE.x1 : 0;
  const dz = z < ZONE.z0 ? ZONE.z0 - z : z > ZONE.z1 ? z - ZONE.z1 : 0;
  return Math.hypot(dx, dz);
}
export const ringRadius = (b) => TUNE.ringBase + TUNE.ringCon * b.con;
export const timingWindow = (b) => TUNE.winBase + TUNE.winCon * b.con;

// How worn out the pitcher is: 0 fresh .. 1 gassed
export function staminaPool(p, innings = 9) { return Math.round((26 + 8 * p.sta) * Math.pow(innings / 9, 0.7) * (1 - 0.45 * (p.tired || 0))); }
export function fatigueOf(p, pitchCount, innings = 9) {
  const pool = staminaPool(p, innings);
  return clamp((pitchCount - pool * 0.8) / (pool * 0.6), 0, 1);
}
export function staminaLeft(p, pitchCount, innings = 9) { return clamp(1 - pitchCount / (staminaPool(p, innings) * 1.4), 0, 1); }

export function fastballMph(p, fatigue = 0) { return 76 + 2.4 * p.vel - 6 * fatigue; }

// sel: { type, tx, tz, err }  err 0 (perfect meter) .. 1 (awful)
export function makePitch(rng, pitcher, sel, fatigue = 0) {
  const info = PITCH_INFO[sel.type] || PITCH_INFO.FB;
  const hand = pitcher.throws === 'L' ? -1 : 1;
  const mph = fastballMph(pitcher, fatigue) * info.speed + rng.gauss(0, 0.6);
  const brkScale = (0.55 + 0.1 * pitcher.brk) * (1 - 0.3 * fatigue);
  const bx = info.bx * hand * brkScale, bz = info.bz * brkScale;
  const sigma = (7.2 - 0.48 * pitcher.ctl) * (1 + 0.8 * fatigue) * (0.4 + 2.2 * clamp(sel.err ?? 0.5, 0, 1));
  const x = sel.tx + rng.gauss(0, sigma), z = sel.tz + rng.gauss(0, sigma * 0.9);
  const flightMs = (55 / (mph * 1.467)) * 1000 * TUNE.slow;
  return { type: sel.type, name: info.name, mph: Math.round(mph), x, z, bx, bz, relX: 22 * hand * -1, relZ: 70, flightMs, inZone: outsideBy(x, z) === 0, out: outsideBy(x, z), hand };
}

// Position of the ball p=0 (release) .. 1 (plate). Returns plate-plane inches plus depth in feet.
export function pitchPos(pitch, p) {
  const sx = pitch.relX, sz = pitch.relZ;
  const ex = pitch.x - pitch.bx, ez = pitch.z - pitch.bz; // where it would end with no break
  const late = p * p * (0.4 + 0.6 * p);                   // break shows up late
  const arc = Math.sin(Math.PI * clamp(p, 0, 1)) * (5 + (100 - pitch.mph) * 0.22);
  return { x: sx + (ex - sx) * p + pitch.bx * late, z: sz + (ez - sz) * p + pitch.bz * late + arc, depth: 55 * (1 - p) };
}

// AI pitch selection
export function aiPickPitch(rng, pitcher, count, batter, skill = 0.5) {
  const types = pitcher.pitches;
  let type = 'FB';
  const offspeedP = count.strikes === 2 ? 0.62 : count.balls === 3 ? 0.18 : 0.42;
  if (types.length > 1 && rng.chance(offspeedP)) type = types[1 + rng.int(0, types.length - 2)];
  let tx, tz;
  const needStrike = count.balls === 3 || (count.balls === 2 && count.strikes === 0);
  const waste = count.strikes === 2 && count.balls < 2 && rng.chance(0.5);
  if (waste) {
    const side = rng.chance(0.5) ? 1 : -1;
    if (type === 'CU' || type === 'CH' || type === 'SI') { tx = rng.range(-6, 6); tz = ZONE.z0 - rng.range(1, 5); }
    else { tx = side * (ZONE.x1 + rng.range(1, 4)); tz = rng.range(22, 38); }
  } else if (needStrike) { tx = rng.range(-5, 5); tz = rng.range(23, 37); }
  else if (rng.chance(0.08 + 0.035 * pitcher.ctl)) {
    // nibble just off the plate: good control pitchers live here
    if (rng.chance(0.6)) { tx = (rng.chance(0.5) ? 1 : -1) * (ZONE.x1 + rng.range(0.5, 2.5)); tz = rng.range(21, 39); }
    else { tx = rng.range(-6, 6); tz = rng.chance(0.7) ? ZONE.z0 - rng.range(0.5, 2.5) : ZONE.z1 + rng.range(0.5, 2.5); }
  } else {
    // work the edges
    const edge = rng.int(0, 3);
    tx = edge === 0 ? -7.5 : edge === 1 ? 7.5 : rng.range(-6.5, 6.5);
    tz = edge === 2 ? 19.5 : edge === 3 ? 40.5 : rng.range(20.5, 39.5);
  }
  return { type, tx, tz, err: clamp(rng.range(0.1, 0.9) - skill * 0.25, 0, 1) };
}

// AI batter: decide whether to swing and how well. Returns null (take) or { te, dx, dz }.
export function aiSwing(rng, batter, pitch, count, ctx = {}) {
  const info = PITCH_INFO[pitch.type];
  const brkMag = Math.hypot(pitch.bx, pitch.bz);
  const eye = 1.3 - 0.07 * batter.con;                       // lower = better eye
  let pSwing;
  if (pitch.inZone) {
    pSwing = 0.66 + 0.012 * batter.con;
    if (count.strikes === 2) pSwing += 0.24;
    if (count.balls === 3 && count.strikes < 2) pSwing -= 0.25;
    if (count.balls === 0 && count.strikes === 0) pSwing -= 0.12;
  } else {
    pSwing = 0.62 * Math.exp(-pitch.out / (3.2 + brkMag * 0.32)) * eye;
    if (count.strikes === 2) pSwing *= 1.35;
    if (count.balls === 3) pSwing *= 0.55;
  }
  if (!rng.chance(clamp(pSwing, 0.01, 0.97))) return null;
  const expected = ctx.lastMph || pitch.mph / (info.speed || 1);
  const sdT = clamp(34 - 1.2 * batter.con + Math.abs(pitch.mph - expected) * 1.6 + (pitch.mph - 80) * 0.9, 12, 90);
  const sdA = clamp(2.6 - 0.1 * batter.con + brkMag * 0.2 + (pitch.mph - 84) * 0.05 + pitch.out * 0.45, 1.2, 12);
  return { te: rng.gauss(0, sdT), dx: rng.gauss(0, sdA), dz: rng.gauss(0, sdA) };
}

// Turn a swing into a result. swing: { te (ms, negative = early), dx, dz } where dx/dz = bat aim minus ball, inches.
export function resolveSwing(rng, batter, pitch, swing) {
  const r = ringRadius(batter), tw = timingWindow(batter);
  const d = Math.hypot(swing.dx, swing.dz);
  const dn = d / r, tn = Math.abs(swing.te) / tw;
  if (dn > 1 || tn > 1) return { kind: 'miss', dn, tn };
  const q = (1 - dn * dn) * (1 - 0.6 * tn * tn);
  const hand = batter.bats === 'L' ? -1 : 1;
  const sp = (swing.te / tw) * 62 * hand + swing.dx * 0.7 * hand + rng.gauss(0, 5);
  if (q < 0.25 || Math.abs(sp) > 45 || rng.chance(0.45 * (1 - q))) return { kind: 'foul', q, sp };
  const ev = (TUNE.evBase + TUNE.evPow * batter.pow) * (0.56 + 0.44 * Math.pow(q, 0.7)) + (pitch.mph - 85) * 0.18 + rng.gauss(0, 1.5);
  // bat under the ball (dz < 0) lifts it, bat over the ball beats it into the ground
  const la = clamp(11 + 36 * (-swing.dz / r) + rng.gauss(0, 5), -30, 62);
  return { kind: 'inplay', q, ev, la, sp };
}
