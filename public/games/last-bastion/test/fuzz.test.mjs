// Random-action fuzz: hammer every level with random builds, upgrades, masteries, sells, rally moves, hero moves and spells.
// Fails on any exception, NaN/Infinity in the world, or a run that never ends.   node test/fuzz.test.mjs [runsPerLevel]
import { World } from '../src/engine/sim.js';
import { LEVELS } from '../src/data/levels.js';
import { TOWER_ORDER } from '../src/data/towers.js';
import { mulberry32 } from '../src/engine/path.js';
import { DAILY_RULES, DAILY_RULE_ORDER } from '../src/data/extras.js';
const RUNS = +(process.argv[2] || 3); let bad = 0, runs = 0;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
for (const L of LEVELS) for (let r = 0; r < RUNS; r++) for (const mode of r === 0 ? ['normal', 'heroic', 'endless', 'daily'] : ['normal']) {
  const rng = mulberry32(L.id * 97 + r * 13 + mode.length); const pick = (a) => a[(rng() * a.length) | 0]; runs++;
  try {
    const rules = {}; if (mode === 'daily') for (let k = 0; k < 2; k++) Object.assign(rules, DAILY_RULES[pick(DAILY_RULE_ORDER)].rules);
    const w = new World(L, { mode, rules, drafts: mode === 'endless' || mode === 'daily' ? 2 : 0, heroType: pick(['knight', 'ranger', 'mage']), unlock: 99, hero: true, heroLevel: 1 + ((rng() * 10) | 0), seed: r + 1, mods: { phys: rng() * 0.3, magic: rng() * 0.3, range: rng() * 0.1, soldier: rng(), hero: rng(), gold: rng() * 0.5, lives: (rng() * 10) | 0, spell: rng(), cd: rng() * 0.2, dot: rng() * 0.4 } });
    w.gold += 400; let steps = 0; const maxSteps = 60 * (mode === 'endless' ? 900 : 1500);
    while (w.state !== 'won' && w.state !== 'lost' && steps++ < maxSteps) {
      w.step(1 / 60); if (w.draft && rng() < 0.05) w.takeBoon((rng() * 3) | 0);
      if (steps % 20 === 0) {
        const a = rng(), pi = (rng() * w.plots.length) | 0, x = rng() * 1280, y = rng() * 720;
        if (a < 0.25) w.build(pi, pick(TOWER_ORDER)); else if (a < 0.45) w.upgrade(pi); else if (a < 0.55) w.specialize(pi, (rng() * 2) | 0); else if (a < 0.58) w.sell(pi);
        else if (a < 0.66) w.setRally(pi, x, y); else if (a < 0.74) w.moveHero(x, y); else if (a < 0.8) w.cast('meteor', x, y); else if (a < 0.86) w.cast('reinforce', x, y); else if (a < 0.9) w.cast('horn');
        else if (a < 0.95) w.setMode(pi, pick(['first', 'strong', 'near'])); else w.callWave();
        if (rng() < 0.3) w.gold += 60; // keep the action space reachable
        w.events.length = 0;
        if (!finite(w.gold) || !finite(w.lives) || !finite(w.time)) throw new Error(`non-finite world value gold=${w.gold} lives=${w.lives}`);
        for (const e of w.enemies) if (!finite(e.hp) || !finite(e.x) || !finite(e.y) || !finite(e.dist)) throw new Error(`non-finite enemy ${e.type} hp=${e.hp} x=${e.x} dist=${e.dist}`);
        for (const s of w.soldiers) if (!finite(s.hp) || !finite(s.x) || !finite(s.y)) throw new Error(`non-finite soldier hp=${s.hp} x=${s.x}`);
        for (const t of w.towers) if (!finite(t.cd) || !finite(t.dmgDone) || !t.s) throw new Error(`bad tower ${t.id}`);
        if (w.enemies.length > 600 || w.soldiers.length > 80 || w.projs.length > 800) throw new Error(`runaway counts e=${w.enemies.length} s=${w.soldiers.length} p=${w.projs.length}`);
        if (w.gold < 0) throw new Error('negative gold ' + w.gold);
        for (const e of w.enemies) if (e.blocker && (e.blocker.dead || !w.soldiers.includes(e.blocker))) throw new Error('enemy blocked by a removed soldier');
      }
    }
    if (mode === 'daily' && w.wave > 14) throw new Error('daily ran past 15 waves');
    if (mode !== 'endless' && w.state !== 'won' && w.state !== 'lost') throw new Error(`run never ended (wave ${w.wave + 1}/${L.waves}, enemies ${w.enemies.length}, pending ${w.pending.length})`);
  } catch (e) { bad++; console.log(`FAIL L${L.id} ${L.name} run ${r} ${mode}: ${e.message}`); }
}
console.log(`${runs - bad}/${runs} fuzz runs clean`); process.exit(bad ? 1 : 0);
