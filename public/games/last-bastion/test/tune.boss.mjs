// Boss levels, tuned against a CASUAL player (the first real playtest found the first boss far too hard):
//   hero left where he spawns, no Militia, Meteor used, and only about half the star upgrades a keen player would own.
// For each boss level: lower `ramp` until that player wins with the boss made trivial, then raise `bossMul` until the casual
// player first fails to kill the boss and step back with a margin.   node test/tune.boss.mjs [write]
import fs from 'node:fs';
import { LEVELS, waveHpMul, lateFactor } from '../src/data/levels.js';
import { ENEMIES } from '../src/data/enemies.js';
import { playLevel, expectedMods } from './bot.mjs';
const write = process.argv[2] === 'write'; const SEEDS = [1, 2, 3];
const casual = (L, seed) => playLevel(L, { player: true, seed, skip: 'move reinforce', mods: expectedMods(L.id, 1.2) });
const keen = (L, seed) => playLevel(L, { player: true, seed });
for (const L of LEVELS) if (L.boss) {
  L.bossMul = 0.05; let guard = 0;
  while (guard++ < 12 && !SEEDS.every((s) => { const w = casual(L, s); return w.state === 'won' && w.lives >= w.maxLives * 0.5; })) L.ramp = Math.round(L.ramp * 0.8 * 100) / 100;
  let b = 0.08, ok = 0.06; for (; b < 30; b *= 1.2) { L.bossMul = b; if (!SEEDS.every((s) => { const w = casual(L, s); return w.state === 'won' && w.stats.bossKills > 0; })) break; ok = b; }
  L.bossMul = Math.round(ok * 0.8 * 100) / 100; const w = L.waves - 1; const eff = ENEMIES[L.boss].hp * waveHpMul(L, w) * L.bossMul / Math.sqrt(lateFactor(L, w));
  const show = (f) => SEEDS.map((s) => { const x = f(L, s); return (x.state === 'won' ? 'W' : 'L') + x.lives; }).join(' ');
  console.log(`L${L.id} ${L.name.padEnd(20)} ramp ${L.ramp} bossMul ${L.bossMul} boss health ${Math.round(eff)} | casual ${show(casual)} | keen ${show(keen)}`);
}
if (write) { const p = new URL('../src/data/levels.js', import.meta.url); let s = fs.readFileSync(p, 'utf8');
  for (const L of LEVELS) if (L.boss) s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?ramp: )[\\d.]+`), `$1${L.ramp}`).replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?bossMul: )[\\d.]+`), `$1${L.bossMul}`);
  fs.writeFileSync(p, s); console.log('levels.js updated'); }
