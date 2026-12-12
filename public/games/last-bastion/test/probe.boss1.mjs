// First-boss feel probe: how four kinds of player fare on Warlord's Crossing for a grid of (ramp, bossMul).
//   node test/probe.boss1.mjs            W<lives> = won, L<wave> = lost on that wave; 4 seeds each
import { LEVELS } from '../src/data/levels.js';
import { playLevel, expectedMods } from './bot.mjs';
const L = LEVELS[3], SEEDS = [1, 2, 3, 4];
const PROFILES = {
  keen: (s) => playLevel(L, { player: true, seed: s }),
  casual: (s) => playLevel(L, { player: true, seed: s, skip: 'move reinforce', mods: expectedMods(L.id, 1.2) }),
  nospell: (s) => playLevel(L, { player: true, seed: s, skip: 'move reinforce meteor horn', mods: {} }),
  towers: (s) => playLevel(L, { seed: s }),
};
const grid = process.argv[2] ? [process.argv[2].split(',').map(Number)] : [[1.0, 0.3], [1.0, 0.36], [1.0, 0.42], [1.15, 0.33], [1.15, 0.38], [1.3, 0.33], [1.3, 0.38]];
for (const [ramp, bossMul] of grid) {
  L.ramp = ramp; L.bossMul = bossMul;
  console.log(`ramp ${ramp} bossMul ${bossMul} | ` + Object.entries(PROFILES).map(([n, f]) => n + ' ' + SEEDS.map((s) => { const w = f(s); return w.state === 'won' ? 'W' + w.lives : 'L' + (w.wave + 1); }).join(' ')).join(' | '));
}
