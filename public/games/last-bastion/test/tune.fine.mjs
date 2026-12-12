// Fine pass for swingy levels + boss health.  node test/tune.fine.mjs [write]
// For each listed level: try a small grid of (hpMul, ramp) and print the PLAYER bot's lives on 3 seeds, pick the hardest
// setting whose mean is >= 0.72 of lives and whose worst seed still keeps >= 45%. Then every boss level: walk bossMul up
// until PLAYER first fails to kill the boss, step back with a margin.
import fs from 'node:fs';
import { LEVELS, waveHpMul, lateFactor } from '../src/data/levels.js';
import { ENEMIES } from '../src/data/enemies.js';
import { playLevel } from './bot.mjs';
const write = process.argv[2] === 'write'; const SEEDS = [1, 2, 3];
const frac = (w) => (w.state === 'lost' ? 0 : w.lives / w.maxLives);
const GRID = { 4: [[0.6, 0.6], [0.7, 0.6], [0.8, 0.3], [0.8, 0.8], [0.9, 0.4], [1.0, 0.3]], 5: [[0.77, 2.0], [0.77, 2.4]], 7: [[1.8, 0.6], [1.8, 1.2], [1.8, 2.0], [2.0, 1.5]], 8: [[1.74, 2.5], [1.74, 2.8], [1.74, 3.1]],
  11: [[1.24, 4.5], [1.24, 5.0], [1.24, 5.4]], 13: [[1.02, 3.5], [1.02, 3.9], [1.02, 4.2]], 14: [[0.63, 5.9], [0.63, 7.5], [0.63, 9.5]], 18: [[1.63, 4.5], [1.63, 5.0], [1.63, 5.4]] };
for (const id in GRID) { const L = LEVELS[id]; let best = null; const keepBoss = L.bossMul; if (L.boss) L.bossMul = 0.05;
  for (const [h, r] of GRID[id]) { L.hpMul = h; L.ramp = r; const f = SEEDS.map((seed) => frac(playLevel(L, { player: true, seed }))); const mean = f.reduce((a, b) => a + b, 0) / 3, min = Math.min(...f);
    console.log(`L${id} ${L.name.padEnd(20)} hpMul ${h} ramp ${r} -> ${f.map((x) => x.toFixed(2)).join(' ')} mean ${mean.toFixed(2)}`); if (mean >= 0.72 && min >= 0.45 && (!best || mean < best.mean)) best = { h, r, mean }; }
  if (!best) { best = { h: GRID[id][0][0], r: GRID[id][0][1] }; console.log('   (no setting met the bar; keeping the gentlest)'); }
  L.hpMul = best.h; L.ramp = best.r; if (L.boss) L.bossMul = keepBoss; console.log(`   => hpMul ${best.h} ramp ${best.r}`); }
for (const L of LEVELS) if (L.boss) { let b = 0.3, ok = 0.3; for (; b < 30; b *= 1.2) { L.bossMul = b; if (!SEEDS.every((seed) => { const w = playLevel(L, { player: true, seed }); return w.state === 'won' && w.stats.bossKills > 0 && w.lives >= w.maxLives * 0.5; })) break; ok = b; }
  L.bossMul = Math.round(ok * 0.85 * 100) / 100; const w = L.waves - 1; const eff = ENEMIES[L.boss].hp * waveHpMul(L, w) * L.bossMul / Math.sqrt(lateFactor(L, w)); const ogre = 640 * waveHpMul(L, w);
  console.log(`boss L${L.id} ${ENEMIES[L.boss].name}: bossMul ${L.bossMul}, effective health ${Math.round(eff)} (= ${(eff / ogre).toFixed(1)} ogres of that wave)`); }
if (write) { const p = new URL('../src/data/levels.js', import.meta.url); let s = fs.readFileSync(p, 'utf8');
  for (const L of LEVELS) { s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?hpMul: )[\\d.]+`), `$1${L.hpMul}`).replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?ramp: )[\\d.]+`), `$1${L.ramp}`); if (L.boss) s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?bossMul: )[\\d.]+`), `$1${L.bossMul}`); }
  fs.writeFileSync(p, s); console.log('levels.js updated'); }
