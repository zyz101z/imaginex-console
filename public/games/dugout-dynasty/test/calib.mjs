// Balance report: league-wide batting numbers at several talent levels.  node test/calib.mjs [games]
import { makeRng } from '../src/engine/rng.js';
import { makeTeam } from '../src/engine/players.js';
import { simulateGame } from '../src/engine/game.js';
const N = +(process.argv[2] || 300);
function report(avgA, avgB, label, park = 1) {
  const rng = makeRng(77);
  let ab = 0, h = 0, hr = 0, k = 0, bb = 0, r = 0, outs = 0, pitches = 0, winsA = 0, kinds = {}, games = 0, e = 0, ties = 0;
  for (let i = 0; i < N; i++) {
    const A = makeTeam(rng, avgA, i * 2), Bt = makeTeam(rng, avgB, i * 2 + 1);
    const g = simulateGame(A, Bt, { innings: 9, rng: makeRng(1000 + i), park });
    games++; if (g.winner === 0) winsA++; if (g.winner < 0) ties++;
    for (const s of Object.values(g.box)) { ab += s.ab; h += s.h; hr += s.hr; k += s.k; bb += s.bb; }
    for (const s of Object.values(g.pbox)) { outs += s.outs; pitches += s.pitches; }
    r += g.score[0] + g.score[1]; e += g.errors[0] + g.errors[1];
  }
  const pa = ab + bb;
  console.log(`${label.padEnd(18)} AVG ${(h / ab).toFixed(3)}  K% ${(100 * k / pa).toFixed(1)}  BB% ${(100 * bb / pa).toFixed(1)}  HR/game(team) ${(hr / games / 2).toFixed(2)}  R/game(team) ${(r / games / 2).toFixed(2)}  BABIP ${((h - hr) / (ab - k - hr)).toFixed(3)}  P/PA ${(pitches / pa).toFixed(2)}  E/g ${(e / games).toFixed(2)}  A wins ${(100 * winsA / games).toFixed(0)}% ties ${ties}`);
}
report(2.6, 2.6, 'sandlot 2.6', 0.78);
report(3.8, 3.8, 'town 3.8', 0.84);
report(5, 5, 'county 5', 0.9);
report(6.2, 6.2, 'state 6.2', 0.95);
report(7.4, 7.4, 'pro 7.4', 1);
report(8.8, 8.8, 'legends 8.8', 1.04);
report(4, 3, '4 vs 3');
report(6, 5, '6 vs 5');
report(7, 5, '7 vs 5');
