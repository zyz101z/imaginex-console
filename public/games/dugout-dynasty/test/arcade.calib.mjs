// Balance report for the playable model with the computer on both sides.   node test/arcade.calib.mjs [games] [innings]
import { makeRng } from '../src/engine/rng.js'; import { makeTeam } from '../src/engine/players.js'; import { simulateArcadeGame } from '../src/engine/arcade.js';
const N = +(process.argv[2] || 60), inn = +(process.argv[3] || 9);
function report(a, b, park, label) {
  const rng = makeRng(77); let ab = 0, h = 0, hr = 0, k = 0, bb = 0, r = 0, pit = 0, w = 0, ties = 0, e = 0;
  for (let i = 0; i < N; i++) { const g = simulateArcadeGame(makeTeam(rng, a, i * 2), makeTeam(rng, b, i * 2 + 1), { innings: inn, rng: makeRng(1000 + i), park }); if (g.winner === 0) w++; if (g.winner < 0) ties++; for (const s of Object.values(g.box)) { ab += s.ab; h += s.h; hr += s.hr; k += s.k; bb += s.bb; } for (const s of Object.values(g.pbox)) pit += s.pitches; r += g.score[0] + g.score[1]; e += g.errors[0] + g.errors[1]; }
  const pa = ab + bb;
  console.log(`${label.padEnd(12)} AVG ${(h / ab).toFixed(3)} K% ${(100 * k / pa).toFixed(1)} BB% ${(100 * bb / pa).toFixed(1)} HR/team ${(hr / N / 2).toFixed(2)} R/team ${(r / N / 2).toFixed(2)} BABIP ${((h - hr) / (ab - k - hr)).toFixed(3)} P/PA ${(pit / pa).toFixed(2)} E/g ${(e / N).toFixed(2)} A wins ${(100 * w / N).toFixed(0)}% ties ${ties}`);
}
report(2.6, 2.6, 0.78, 'sandlot'); report(5, 5, 0.9, 'county'); report(8.7, 8.7, 1.04, 'legends'); report(6, 5, 0.9, '6 vs 5'); report(4, 3, 0.8, '4 vs 3');
