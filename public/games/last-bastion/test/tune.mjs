// Balance report / tuner.
//   node test/tune.mjs          report with the current numbers
//   node test/tune.mjs tune     re-derive hpMul, ramp (+ bossMul) per level and WRITE them into src/data/levels.js
// Two bots (test/bot.mjs): PLAIN builds towers by a simple recipe and nothing else; PLAYER also uses the Commander, the
// three spells and the star upgrades a player would own by that level.
// Outcomes in this game are swingy (survive the opening and the economy snowballs), so every search walks UP from easy
// in small steps and stops at the FIRST setting that bites. Never search down from hard: that finds fluke passes.
//   1. hpMul  (opening toughness): raised until PLAIN first leaks in the opening 5 waves; one step back, with a margin.
//   2. ramp   (monster health that builds along a cubic curve to the final wave): raised until PLAYER first drops to about
//              80% of its lives on average (levels 1-3: 90%) while still winning on every seed. "Somewhat challenging":
//              a careful player keeps 3 stars, a careless one loses lives or the level.
//   3. bossMul (boss levels): raised until PLAYER first fails to kill the boss; one step back, with a margin.
// Hard mode (HARD_HP health, HARD_LIVES lives, played with 5 more levels' worth of stars) is reported, not tuned.
import fs from 'node:fs';
import { LEVELS } from '../src/data/levels.js';
import { playLevel } from './bot.mjs';
const tune = process.argv[2] === 'tune';
const SEEDS = [1, 2, 3];
const bite = (L) => (L.id < 3 ? 0.9 : 0.8);
const frac = (w) => (w.state === 'lost' ? 0 : w.lives / w.maxLives);
const openOk = (L) => SEEDS.slice(0, 2).every((seed) => { const w = playLevel(L, { seed, maxWave: 5 }); return w.state !== 'lost' && w.lives >= w.maxLives - 1; });
const playerRun = (L) => SEEDS.map((seed) => frac(playLevel(L, { player: true, seed })));
const bossOk = (L) => SEEDS.every((seed) => { const w = playLevel(L, { player: true, seed }); return w.state === 'won' && w.stats.bossKills > 0; });
for (const L of LEVELS) {
  if (tune) {
    L.bossMul = 0.05; L.ramp = 0;
    let v = 0.4, lastOk = 0.4; for (; v < 3; v *= 1.07) { L.hpMul = v; if (!openOk(L)) break; lastOk = v; }
    L.hpMul = Math.round(lastOk * 0.92 * 100) / 100;
    let r = 0.15, keep = 0; for (; r < 80; r *= 1.3) { L.ramp = r; const f = playerRun(L); const mean = f.reduce((a, b) => a + b, 0) / f.length; if (Math.min(...f) <= 0) break; keep = r; if (mean <= bite(L)) break; }
    L.ramp = Math.round(keep * 100) / 100;
    if (L.boss) { let b = 0.08, ok = 0.05; for (; b < 12; b *= 1.25) { L.bossMul = b; if (!bossOk(L)) break; ok = b; } L.bossMul = Math.round(ok * 0.85 * 100) / 100; }
  }
  const r = SEEDS.map((seed) => { const w = playLevel(L, { player: true, seed }); return `${w.state === 'won' ? 'W' : 'L'}${String(w.lives).padStart(2)}/${w.maxLives}`; });
  const lazy = playLevel(L, { player: true, skip: 'move reinforce horn' });
  const plain = playLevel(L, {}); const hard = SEEDS.slice(0, 2).map((seed) => { const w = playLevel(L, { player: true, seed, mode: 'heroic', extraLevels: 5 }); return `${w.state === 'won' ? 'W' : 'L'}${w.lives}`; });
  console.log(`L${String(L.id).padStart(2)} ${L.name.padEnd(20)} hpMul ${String(L.hpMul).padEnd(5)} ramp ${String(L.ramp).padEnd(6)} boss ${String(L.boss ? L.bossMul : '-').padEnd(5)} | player ${r.join(' ')} | lazy ${lazy.state === 'won' ? 'W' : 'L'}${String(lazy.lives).padStart(2)} w${lazy.wave + 1} | plain ${plain.state === 'won' ? 'W' : 'L'}${String(plain.lives).padStart(2)} w${plain.wave + 1}/${L.waves} | hard ${hard.join(' ')}`);
}
if (tune) {
  const p = new URL('../src/data/levels.js', import.meta.url); let s = fs.readFileSync(p, 'utf8');
  for (const L of LEVELS) {
    s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?hpMul: )[\\d.]+`), `$1${L.hpMul}`);
    s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?ramp: )[\\d.]+`), `$1${L.ramp}`);
    if (L.boss) s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?bossMul: )[\\d.]+`), `$1${L.bossMul}`);
  }
  fs.writeFileSync(p, s); console.log('levels.js updated');
}
