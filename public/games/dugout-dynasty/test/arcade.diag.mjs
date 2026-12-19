// Pitch-by-pitch breakdown for the playable model.  node test/arcade.diag.mjs [level]
import { makeRng } from '../src/engine/rng.js'; import { makeTeam, getPlayer } from '../src/engine/players.js'; import * as DU from '../src/engine/duel.js';
const avg = +(process.argv[2] || 5), rng = makeRng(4), A = makeTeam(rng, avg, 0), B = makeTeam(rng, avg, 1), p = getPlayer(B, B.rotation[0]);
let n = 0, zone = 0, sw = 0, swZ = 0, swO = 0, missT = 0, missR = 0, foul = 0, inp = 0, absX = 0, mis = 0, la = [0, 0, 0], ev = 0;
for (let i = 0; i < 20000; i++) {
  const b = getPlayer(A, A.lineup[i % 9]), count = { balls: rng.int(0, 2), strikes: rng.int(0, 1) };
  const plan = DU.aiPitchPlan(rng, p, count), pitch = DU.newPitch(rng, p, plan, 0), bp = DU.aiBatPlan(rng, b, count, pitch, null); let st = null;
  while (pitch.t < pitch.T) { if (DU.aiBatStep(bp, b, pitch, 1 / 60) && st == null) st = pitch.t; DU.stepPitch(rng, pitch, 1 / 60, DU.aiSteer(pitch, plan)); }
  n++; const z = DU.inZone(pitch.x); if (z) zone++; absX += Math.abs(pitch.x - 160);
  if (st == null) continue; sw++; z ? swZ++ : swO++;
  const c = DU.resolveContact(rng, b, pitch.x, pitch.T - st - DU.CONTACT_T, bp.ox, pitch.mph);
  if (c.kind === 'miss') { c.tn > 1 ? missT++ : missR++; } else if (c.mishit && c.kind === 'foul') { foul++; mis++; } else if (c.mishit) { mis++; inp++; ev += c.ev; la[0]++; } else if (c.kind === 'foul') foul++; else { inp++; ev += c.ev; la[c.la < 7 ? 0 : c.la < 20 ? 1 : 2]++; }
}
console.log(`zone ${(100 * zone / n).toFixed(0)}% mean|x| ${(absX / n).toFixed(1)} | swing ${(100 * sw / n).toFixed(0)}% (in-zone ${(100 * swZ / zone).toFixed(0)}%, out ${(100 * swO / (n - zone)).toFixed(0)}%) | of swings: miss-timing ${(100 * missT / sw).toFixed(0)}% miss-reach ${(100 * missR / sw).toFixed(0)}% foul ${(100 * foul / sw).toFixed(0)}% in play ${(100 * inp / sw).toFixed(0)}% | EV ${(ev / inp).toFixed(0)} GB/LD/FB ${la.map((x) => (100 * x / inp).toFixed(0)).join('/')}`);
