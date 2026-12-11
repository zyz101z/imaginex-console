// Greedy bot that plays a level headlessly. Used by the balance tests and the tuner.
import { World } from '../src/engine/sim.js';
import { TOWERS, TOWER_ORDER } from '../src/data/towers.js';

// composition recipe: desired share per tower type given what is unlocked
const WANT = { archer: 2.5, cannon: 1.6, barracks: 1.0, mage: 3, frost: 1.2, poison: 1.4, ballista: 1.4, storm: 2, flame: 1, shrine: 0.7 };
export function playLevel(level, opts = {}) {
  const w = new World(level, { unlock: opts.unlock ?? level.id, mods: opts.mods, mode: opts.mode, seed: opts.seed ?? 1 });
  const skill = opts.skill ?? 1; // 0 = builds archers only and never upgrades
  const order = w.plots.map((p, i) => [p.cov ?? 0, i]);
  const cov = w.plots.map((p) => { let c = 0; for (const path of w.paths) for (let i = 0; i < path.n; i += 3) if ((path.xs[i] - p.x) ** 2 + (path.ys[i] - p.y) ** 2 < 150 * 150) c++; return c; });
  const byCov = w.plots.map((p, i) => i).sort((a, b) => cov[b] - cov[a]);
  const maxT = opts.maxT ?? 3600; let think = 0;
  const dt = 1 / 30;
  function act() {
    const avail = TOWER_ORDER.filter((id) => w.canBuild(id));
    const counts = {}; for (const t of w.towers) counts[t.id] = (counts[t.id] || 0) + 1;
    for (let guard = 0; guard < 6; guard++) {
      // candidate: build
      const free = byCov.find((i) => !w.plots[i].tower);
      let buildId = null;
      if (free != null) {
        if (skill === 0) buildId = 'archer';
        else { let best = -1; for (const id of avail) { const sc = WANT[id] / ((counts[id] || 0) + 0.6); if (sc > best) { best = sc; buildId = id; } } }
      }
      // candidate: upgrade the most-covering tower that can be upgraded
      let up = null;
      if (skill > 0) for (const i of byCov) { const t = w.plots[i].tower; if (!t) continue; const c = w.upgradeCost(t); if (c != null) { up = { i, c, spec: false }; break; } if (t.lvl === 2 && t.spec < 0 && w.canSpec()) { up = { i, c: t.def.specCost, spec: true }; break; } }
      const nT = w.towers.length;
      const preferUp = up && (free == null || nT >= 3 && nT % 2 === 0 && up.c < 260 || nT >= 7);
      if (preferUp) { if (w.gold >= up.c) { up.spec ? w.specialize(up.i, (up.i % 2)) : w.upgrade(up.i); continue; } return; }
      if (buildId && w.gold >= TOWERS[buildId].cost) { w.build(free, buildId); counts[buildId] = (counts[buildId] || 0) + 1; continue; }
      if (up && free == null && w.gold >= up.c) { up.spec ? w.specialize(up.i, up.i % 2) : w.upgrade(up.i); continue; }
      return;
    }
  }
  act(); w.callWave();
  while (w.state !== 'won' && w.state !== 'lost' && w.time < maxT) {
    w.step(dt); think -= dt;
    if (think <= 0) { think = 0.5; act(); if (opts.spells && w.enemies.length > 6 && w.spellReady('meteor')) { const e = w.enemies[(w.enemies.length / 2) | 0]; w.cast('meteor', e.x, e.y); } }
    if (opts.maxWave != null && w.wave >= opts.maxWave) break;
    w.events.length = 0;
  }
  return w;
}
