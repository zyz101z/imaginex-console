// How does the game play for a PERSON?  node test/arcade.human.mjs [games]
// The computer pitches and fields as it does in a real game; the user's side bats with a model of a human: he reads the
// pitch, slides to it with some error, and swings with some timing error, and he gets HUMAN_EASE like the real player.
// His pitching is the computer's (a person steering is about as good as the computer's plan). Prints what a novice, an
// average and a sharp player should expect in each league with a team of the right strength for it.
import { makeRng } from '../src/engine/rng.js'; import { makeTeam } from '../src/engine/players.js';
import { newGame, batter, pitcher, applyEvent, pitcherFatigue, pstat, aiManage } from '../src/engine/game.js';
import * as DU from '../src/engine/duel.js'; import { autoPlay, autoDuel } from '../src/engine/arcade.js';
const N = +(process.argv[2] || 80), DT = 1 / 60;
const HUMANS = { novice: { st: 0.075, sx: 5.5, chase: 0.55, take: 0.18 }, average: { st: 0.05, sx: 3.5, chase: 0.35, take: 0.08 }, sharp: { st: 0.032, sx: 2.2, chase: 0.18, take: 0.03 } };
function humanDuel(g, H, skill, tier) {
  const rng = g.rng, b = batter(g), p = pitcher(g), side = 1 - g.half, count = { balls: g.balls, strikes: g.strikes };
  const plan = DU.aiPitchPlan(rng, p, count, skill, b), pitch = DU.newPitch(rng, p, plan, pitcherFatigue(g, side));
  g.pitchCount[side]++; pstat(g, p).pitches++;
  while (pitch.t < pitch.T) DU.stepPitch(rng, pitch, DT, DU.aiSteer(pitch, plan));
  g.lastCls = pitch.cls;
  const zone = DU.inZone(pitch.x), near = Math.abs(pitch.x - DU.PLATE_X) - DU.PLATE_HALF;   // how far off the plate
  const swing = zone ? !rng.chance(H.take) : rng.chance(H.chase * Math.exp(-Math.max(0, near) / 4) + (count.strikes === 2 ? 0.15 : 0));
  const ox0 = Math.max(-DU.BOX, Math.min(DU.BOX, pitch.x - DU.sweetX(b, 0) + rng.gauss(0, H.sx)));
  if (!swing) return { pitch, kind: DU.hitsBatter(b, pitch.x, ox0) ? 'hbp' : zone ? 'called' : 'ball' };
  const ox = Math.max(-DU.BOX, Math.min(DU.BOX, pitch.x - DU.sweetX(b, 0) + rng.gauss(0, H.sx)));
  const c = DU.resolveContact(rng, b, pitch.x, rng.gauss(0, H.st), ox, pitch.mph, DU.humanEase(tier));
  return { pitch, kind: c.kind === 'miss' ? 'whiff' : c.kind, contact: c };
}
function run(tierAvg, myAvg, park, H, label, tier = 0, skill = 0.5) {
  let w = 0, l = 0, t = 0, rf = 0, ra = 0, ab = 0, h = 0, hr = 0, k = 0, bb = 0, pit = 0, pa = 0;
  for (let i = 0; i < N; i++) {
    const r = makeRng(500 + i), me = makeTeam(r, myAvg, 0), opp = makeTeam(r, tierAvg, 1), home = i % 2, teams = home ? [opp, me] : [me, opp], us = home ? 1 : 0;
    const g = newGame(teams[0], teams[1], { innings: 3, rng: makeRng(9000 + i), park, aiSkill: skill }); let guard = 0;
    while (!g.over && guard++ < 6000) {
      if (g.balls === 0 && g.strikes === 0) aiManage(g, 1 - g.half);
      const mine = g.half === us, d = mine ? humanDuel(g, H, skill, tier) : autoDuel(g, skill); let play = null;
      if (d.kind === 'inplay') play = autoPlay(g, d.contact).result;
      if (mine) pit++;
      applyEvent(g, d.kind, play, d.pitch.mph);
    }
    rf += g.score[us]; ra += g.score[1 - us]; if (g.winner === us) w++; else if (g.winner < 0) t++; else l++;
    for (const id of me.lineup) { const s = g.box[id]; if (s) { ab += s.ab; h += s.h; hr += s.hr; k += s.k; bb += s.bb; } }
  }
  pa = ab + bb;
  console.log(`${label.padEnd(26)} W-L-T ${String(w).padStart(2)}-${String(l).padStart(2)}-${String(t).padStart(2)}  runs ${(rf / N).toFixed(1)}-${(ra / N).toFixed(1)}  AVG ${(h / ab).toFixed(3)} K% ${(100 * k / pa).toFixed(0)} BB% ${(100 * bb / pa).toFixed(0)} HR/g ${(hr / N).toFixed(2)} pitches/PA ${(pit / pa).toFixed(1)}`);
}
for (const [name, H] of Object.entries(HUMANS)) {
  console.log('--- ' + name + ' batter (3-inning games)');
  run(2.6, 2.2, 0.78, H, 'Sandlot, starting team');
  run(2.6, 3.0, 0.78, H, 'Sandlot, trained a bit');
  run(5.0, 5.0, 0.9, H, 'County, level team', 2);
  run(8.7, 8.7, 1.04, H, 'Legends, level team', 5);
}
