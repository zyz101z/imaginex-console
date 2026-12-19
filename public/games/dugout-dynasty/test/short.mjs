// How do short games feel at each level? runs, ties, extra innings, plate appearances.   node test/short.mjs [innings]
import { makeRng } from '../src/engine/rng.js'; import { makeTeam } from '../src/engine/players.js'; import { simulateGame } from '../src/engine/game.js';
const inn = +(process.argv[2] || 3);
for (const [avg, park, name] of [[2.6, 0.78, 'sandlot'], [3.8, 0.84, 'town'], [5, 0.9, 'county'], [6.2, 0.95, 'state'], [7.4, 1, 'pro'], [8.7, 1.04, 'legends']]) {
  const rng = makeRng(5); let r = 0, ties = 0, extra = 0, pa = 0, shut = 0, N = 400, pit = 0;
  for (let i = 0; i < N; i++) { const g = simulateGame(makeTeam(rng, avg, 1), makeTeam(rng, avg, 2), { innings: inn, rng: makeRng(i + 1), park }); r += g.score[0] + g.score[1]; if (g.winner < 0) ties++; if (g.inning > inn) extra++; if (!g.score[0] || !g.score[1]) shut++; for (const s of Object.values(g.box)) pa += s.ab + s.bb; for (const s of Object.values(g.pbox)) pit += s.pitches; }
  console.log(`${name.padEnd(8)} runs/team ${(r / N / 2).toFixed(2)}  ties ${(100 * ties / N).toFixed(0)}%  extras ${(100 * extra / N).toFixed(0)}%  a side blanked ${(100 * shut / N).toFixed(0)}%  PA/game ${(pa / N).toFixed(0)}  pitches/game ${(pit / N).toFixed(0)}`);
}
