// Greedy bot that plays a level headlessly. Used by the balance tests and the tuner.
import { World } from '../src/engine/sim.js';
import { TOWERS, TOWER_ORDER } from '../src/data/towers.js';
import { UPGRADES, RANK_COST } from '../src/save.js';

// Star upgrades a typical player owns when they reach a level: ~2.3 stars per earlier level, spent evenly across tracks.
export function expectedStars(levelId, perLevel = 2.3) { return Math.floor(levelId * perLevel); }
export function expectedMods(levelId, perLevel = 2.3) {
  let stars = expectedStars(levelId, perLevel); const rank = {}; const order = ['phys', 'magic', 'gold', 'spell', 'range', 'soldier', 'dot', 'lives'];
  for (let pass = 0; pass < 4; pass++) for (const id of order) { const r = rank[id] || 0; if (r === pass && stars >= RANK_COST[r]) { stars -= RANK_COST[r]; rank[id] = r + 1; } }
  const m = { phys: 0, magic: 0, range: 0, soldier: 0, hero: 0, gold: 0, lives: 0, spell: 0, cd: 0, bounty: 0, refund: 0, early: 0, dot: 0 };
  for (const u of UPGRADES) if (rank[u.id]) u.apply(m, u.vals[rank[u.id] - 1]);
  return m;
}
// Spells + hero the way a reasonably attentive player uses them.
function playerActs(w, skip = '') {
  const es = w.enemies; if (!es.length) return;
  const ready = (id) => !skip.includes(id) && w.spellReady(id);
  const rem = (e) => w.paths[e.path].total - e.dist;
  const boss = es.find((e) => e.def.boss);
  if (ready('meteor')) {
    let best = null, bn = 0; for (const e of es) { let n = 0; for (const o of es) if (Math.hypot(o.x - e.x, o.y - e.y) < 75) n += o.def.threat >= 4 ? 2 : 1; if (n > bn) { bn = n; best = e; } }
    if (boss) w.cast('meteor', boss.x, boss.y); else if (best && (bn >= 6 || (bn >= 3 && rem(best) < 500))) w.cast('meteor', best.x, best.y);
  }
  const ground = es.filter((e) => !e.def.flying && !e.def.ghost);
  const lead = ground.reduce((a, e) => (!a || rem(e) < rem(a) ? e : a), null);
  if (lead && ready('reinforce') && rem(lead) < 520) { const p = w.paths[lead.path]; const i = Math.min(p.n - 1, Math.round((lead.dist + 50) / 4)); w.cast('reinforce', p.xs[i], p.ys[i]); }
  if (ready('horn') && (boss || es.length >= 12)) w.cast('horn');
  // a person repositions the Commander now and then, not twice a second
  if (w.hero && !skip.includes('move') && lead && w.time - (w._heroMoveT || -99) > 8) { const p = w.paths[lead.path]; if (rem(lead) < p.total * 0.5) { w._heroMoveT = w.time; const i = Math.min(p.n - 20, Math.round((lead.dist + 70) / 4)); if (Math.hypot(w.heroHome.x - p.xs[i], w.heroHome.y - p.ys[i]) > 90) w.moveHero(p.xs[i], p.ys[i]); } }
}

// composition recipe: desired share per tower type given what is unlocked
const WANT = { archer: 2.5, cannon: 1.6, barracks: 1.0, mage: 3, frost: 1.2, poison: 1.4, ballista: 1.4, storm: 2, flame: 1, shrine: 0.7 };
export function playLevel(level, opts = {}) {
  const player = !!opts.player; // player profile: hero + spells + the upgrades expected at this point of the campaign
  const stars = expectedStars(level.id + (opts.extraLevels || 0));
  const w = new World(level, { unlock: opts.unlock ?? level.id, mods: opts.mods ?? (player ? expectedMods(level.id + (opts.extraLevels || 0)) : undefined), mode: opts.mode, rules: opts.rules, drafts: opts.drafts, heroType: opts.heroType, hardHp: opts.hardHp, hardLives: opts.hardLives, seed: opts.seed ?? 1, hero: player && !(opts.skip || '').includes('hero'), heroLevel: player ? Math.min(10, 1 + Math.floor(stars / 8)) : 1 });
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
    w.step(dt); think -= dt; if (w.draft) w.takeBoon(opts.boonPick ?? 0);
    if (think <= 0) { think = 0.5; act(); if (player) playerActs(w, opts.skip || ''); if (opts.spells && w.enemies.length > 6 && w.spellReady('meteor')) { const e = w.enemies[(w.enemies.length / 2) | 0]; w.cast('meteor', e.x, e.y); } }
    if (opts.maxWave != null && w.wave >= opts.maxWave) break;
    w.events.length = 0;
  }
  return w;
}
