// Computer-vs-computer driver for the playable (classic) model: used by tests and balance reports.
import { batter, pitcher, defense, applyEvent, pitcherFatigue, pstat, newGame, aiManage } from './game.js';
import * as DU from './duel.js';
import { createPlay, stepPlay } from './fieldsim.js';

const DT = 1 / 60;
export function autoDuel(g, skill = 0.5) {
  const rng = g.rng, b = batter(g), p = pitcher(g), side = 1 - g.half, count = { balls: g.balls, strikes: g.strikes };
  const plan = DU.aiPitchPlan(rng, p, count, skill, b);
  const pitch = DU.newPitch(rng, p, plan, pitcherFatigue(g, side));
  g.pitchCount[side]++; pstat(g, p).pitches++;
  const bp = DU.aiBatPlan(rng, b, count, pitch, g.lastCls);
  let swingStart = null;
  while (pitch.t < pitch.T) { if (DU.aiBatStep(bp, b, pitch, DT) && swingStart == null) swingStart = pitch.t; DU.stepPitch(rng, pitch, DT, DU.aiSteer(pitch, plan)); }
  g.lastCls = pitch.cls;
  if (swingStart == null) return { pitch, kind: DU.hitsBatter(b, pitch.x, bp.ox) ? 'hbp' : DU.inZone(pitch.x) ? 'called' : 'ball' };
  const c = DU.resolveContact(rng, b, pitch.x, pitch.T - swingStart - DU.CONTACT_T, bp.ox, pitch.mph);
  return { pitch, kind: c.kind === 'miss' ? 'whiff' : c.kind, contact: c };
}
export function autoPlay(g, contact) {
  const P = createPlay(g.rng, { ev: contact.ev, la: contact.la, sp: contact.sp, batter: batter(g), runners: g.bases, outs: g.outs, defense: defense(g), park: g.park, carry: g.carry, slick: g.slick });
  let n = 0; while (!P.done && n++ < 4000) stepPlay(P, DT, {});
  return P;
}
export function autoPitchArcade(g, skill) {
  const d = autoDuel(g, skill); let play = null, P = null;
  if (d.kind === 'inplay') { P = autoPlay(g, d.contact); play = P.result; }
  return { ...d, P, out: applyEvent(g, d.kind, play, d.pitch.mph) };
}
export function simulateArcadeGame(away, home, opts = {}) {
  const g = newGame(away, home, opts); let guard = 0;
  while (!g.over && guard++ < 6000) { if (g.balls === 0 && g.strikes === 0) aiManage(g, 1 - g.half); autoPitchArcade(g, opts.aiSkill ?? 0.5); }
  return g;
}
