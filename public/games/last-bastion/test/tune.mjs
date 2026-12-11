// Bot balance report / tuner.
//   node test/tune.mjs          report with the current numbers
//   node test/tune.mjs tune     re-derive hpMul (+ bossMul) per level from the bot and WRITE them into src/data/levels.js
// Method: scan hpMul downward until the bot reaches the final wave with >= target lives on 2 seeds, keep a safety margin;
// then (boss levels) scan bossMul downward until the bot kills the boss, keep a margin. Humans also have spells, so Normal
// plays a little easier than the bot's result; Heroic (+40% hp, 5 lives) is the challenge mode.
import fs from 'node:fs';
import { LEVELS } from '../src/data/levels.js';
import { playLevel } from './bot.mjs';
const tune = process.argv[2] === 'tune';
const SEEDS = [1, 2];
const target = (L) => (L.id < 3 ? 19 : 16);
const trashOk = (L) => SEEDS.every((seed) => { const w = playLevel(L, { seed, maxWave: L.boss ? L.waves - 1 : undefined }); return w.state !== 'lost' && w.lives >= target(L); });
const bossOk = (L) => SEEDS.every((seed) => playLevel(L, { seed }).state === 'won');
for (const L of LEVELS) {
  if (tune) {
    let v = 3.2; L.bossMul = 0.05;
    for (; v > 0.25; v *= 0.93) { L.hpMul = v; if (trashOk(L)) break; }
    L.hpMul = Math.round(v * 0.93 * 100) / 100;
    if (L.boss) { let b = 4; for (; b > 0.1; b *= 0.9) { L.bossMul = b; if (bossOk(L)) break; } L.bossMul = Math.round(b * 0.85 * 100) / 100; }
  }
  const r = SEEDS.map((seed) => { const w = playLevel(L, { seed }); return `${w.state} ${String(w.lives).padStart(2)}♥ w${w.wave + 1} ${Math.round(w.time)}s`; });
  const wk = playLevel(L, { skill: 0 });
  console.log(`L${String(L.id).padStart(2)} ${L.name.padEnd(20)} hpMul ${String(L.hpMul).padEnd(5)} boss ${String(L.bossMul ?? '-').padEnd(5)} | ${r.join(' | ')} | archers-only: ${wk.state} ${wk.lives}♥ w${wk.wave + 1}`);
}
if (tune) {
  const p = new URL('../src/data/levels.js', import.meta.url); let s = fs.readFileSync(p, 'utf8');
  for (const L of LEVELS) {
    const re = new RegExp(`(\\{ id: ${L.id}, [^\\n]*?hpMul: )[\\d.]+`); s = s.replace(re, `$1${L.hpMul}`);
    if (L.boss) s = s.replace(new RegExp(`(\\{ id: ${L.id}, [^\\n]*?bossMul: )[\\d.]+`), `$1${L.bossMul}`);
  }
  fs.writeFileSync(p, s); console.log('levels.js updated');
}
