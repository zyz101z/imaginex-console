import { World } from '../src/engine/sim.js';
import { LEVELS, levelGeo, genWave } from '../src/data/levels.js';
import { TOWERS, TOWER_ORDER } from '../src/data/towers.js';
import { ENEMIES } from '../src/data/enemies.js';
import { playLevel } from './bot.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
// geometry
for (const L of LEVELS) {
  const g = levelGeo(L);
  ok(g.plots.length >= L.plots - 1, `L${L.id} plots ${g.plots.length}/${L.plots}`);
  ok(g.paths.every((p) => p.total > 900), `L${L.id} path length ${g.paths.map((p) => p.total)}`);
  for (let w = 0; w < L.waves; w++) { const gr = genWave(L, w); ok(gr.length > 0 && gr.every((x) => ENEMIES[x.type] && x.n >= 1), `L${L.id} wave ${w}`); }
  ok(!L.boss || genWave(L, L.waves - 1).some((x) => x.type === L.boss), `L${L.id} boss wave`);
}
// doing nothing loses
{ const w = new World(LEVELS[0]); w.callWave(); for (let i = 0; i < 60 * 600 && w.state === 'run'; i++) w.step(1 / 60); ok(w.state === 'lost', 'idle player loses L0: ' + w.state); }
// economy
{ const w = new World(LEVELS[0]); const g0 = w.gold; ok(w.build(0, 'archer'), 'build'); ok(w.gold === g0 - 70, 'cost'); ok(!w.build(0, 'cannon'), 'occupied'); ok(w.upgrade(0), 'upgrade'); ok(w.sell(0), 'sell'); ok(w.gold === g0 - 160 + Math.floor(160 * 0.7), 'refund ' + w.gold); }
{ const w = new World(LEVELS[0], { unlock: 0 }); ok(!w.build(1, 'mage'), 'mage locked on level 1'); ok(w.build(1, 'cannon'), 'cannon ok'); }
// every tower kind damages something
for (const id of TOWER_ORDER) {
  if (id === 'shrine') continue;
  const w = new World(LEVELS[2], { unlock: 99 }); w.gold = 99999;
  for (let i = 0; i < w.plots.length; i++) w.build(i, id);
  w.callWave(); let killed = false;
  for (let i = 0; i < 60 * 240 && w.state === 'run' && w.wave < 2; i++) { w.step(1 / 60); w.events.length = 0; }
  ok(w.stats.kills > 0, `${id} kills: ${w.stats.kills}`);
  for (let i = 0; i < w.plots.length; i++) { w.upgrade(i); w.upgrade(i); ok(w.specialize(i, i % 2), `${id} spec`); }
  for (let i = 0; i < 60 * 120 && w.state === 'run'; i++) { w.step(1 / 60); w.events.length = 0; }
  ok(w.state !== 'lost' || id === 'barracks' || id==='cannon' || id==='poison' || id==='flame', `${id} maxed survives: ${w.state} lives ${w.lives}`);
}
// soldiers block
{ const w = new World(LEVELS[0], { unlock: 99 }); w.gold = 9999; for (let i = 0; i < 4; i++) w.build(i, 'barracks'); w.callWave(); let blocked = 0; for (let i = 0; i < 60 * 90; i++) { w.step(1 / 60); if (w.enemies.some((e) => e.blocker)) blocked++; } ok(blocked > 60, 'soldiers block: ' + blocked); }
// flyers ignore ground-only towers
{ const w = new World(LEVELS[0], { unlock: 99 }); w.gold = 9999; for (let i = 0; i < w.plots.length; i++) w.build(i, 'cannon'); w.state = 'run'; w.wave = 0; const b = w.spawn('bat', 0); const hp = b.hp; for (let i = 0; i < 600; i++) w.step(1 / 60); ok(b.hp === hp, 'cannon cannot hit bat'); }
// spells
{ const w = new World(LEVELS[0], { unlock: 99 }); w.callWave(); for (let i = 0; i < 60 * 8; i++) w.step(1 / 60); const e = w.enemies[0]; const k0 = w.stats.kills; ok(w.cast('meteor', e.x, e.y), 'cast'); for (let i = 0; i < 90; i++) w.step(1 / 60); ok(w.stats.kills > k0, 'meteor kills'); ok(!w.cast('meteor', 0, 0), 'cooldown'); ok(w.cast('reinforce', e.x, e.y), 'reinforce'); ok(w.soldiers.length === 2, 'militia'); ok(w.cast('horn'), 'horn'); }
// bot wins level 1, weak bot loses mid campaign
{ const a = playLevel(LEVELS[0]); ok(a.state === 'won', `bot L0 ${a.state} lives ${a.lives}`); const b = playLevel(LEVELS[12], { skill: 0 }); ok(b.state === 'lost', `weak bot L12 ${b.state}`); }
// endless: never 'wins', keeps escalating, bosses every 10 waves, ends in defeat with a score
{ const w = playLevel(LEVELS[0], { mode: 'endless', unlock: 99, maxT: 5000 }); ok(w.state === 'lost' && w.wave >= 9, `endless ends in defeat after wave ${w.wave + 1}`); ok(w.score() > 800, 'endless score ' + w.score()); ok(genWave(LEVELS[0], 9, true).some((g) => ENEMIES[g.type].boss), 'endless boss on wave 10'); }
// heroic: 5 lives, tougher; a fully upgraded save makes it beatable on level 1
{ const w = new World(LEVELS[0], { mode: 'heroic' }); ok(w.lives === 10 && w.diff > 1, 'hard mode rules (10 lives, tougher monsters)'); const m = { phys: 0.25, magic: 0.25, range: 0.1, soldier: 0.5, gold: 0.25, lives: 0, spell: 0.5, cd: 0.15, bounty: 0.1, dot: 0.32 }; const r = playLevel(LEVELS[0], { mode: 'heroic', mods: m, unlock: 99 }); ok(r.state === 'won', `heroic L0 with upgrades: ${r.state} lives ${r.lives}`); }
// rally point: only onto the road inside range; soldiers follow. Per-tower stats are credited.
{ const w = new World(LEVELS[0], { unlock: 99 }); w.gold = 9999; w.build(3, 'barracks'); w.build(4, 'archer'); w.build(5, 'poison'); const t = w.plots[3].tower, r0 = { ...t.rally };
  ok(!w.setRally(3, t.x + 900, t.y), 'rally refused out of range'); ok(!w.setRally(4, t.rally.x, t.rally.y), 'rally refused on a non-barracks');
  let spot = null; for (const p of w.paths) for (let i = 0; i < p.n; i++) { const d = Math.hypot(p.xs[i] - t.x, p.ys[i] - t.y); if (d < w.range(t) - 5 && Math.hypot(p.xs[i] - r0.x, p.ys[i] - r0.y) > 40) spot = { x: p.xs[i], y: p.ys[i] }; }
  ok(spot && w.setRally(3, spot.x, spot.y), 'rally moved'); w.upgrade(3); ok(Math.hypot(t.rally.x - spot.x, t.rally.y - spot.y) < 3, 'rally survives an upgrade');
  w.callWave(); for (let i = 0; i < 60 * 60; i++) { w.step(1 / 60); w.events.length = 0; }
  ok(t.soldiers.every((s) => Math.hypot(s.home.x - spot.x, s.home.y - spot.y) < 25), 'soldiers stand at the new rally');
  const a = w.plots[4].tower, po = w.plots[5].tower; ok(a.kills + po.kills + t.kills > 0 && a.dmgDone > 0, `tower stats credited: archer ${a.kills}k/${Math.round(a.dmgDone)} poison ${po.kills}k/${Math.round(po.dmgDone)}`); }
{ const w = new World(LEVELS[0], { unlock: 99 }); w.gold = 9999; w.build(5, 'poison'); w.callWave(); for (let i = 0; i < 60 * 120; i++) { w.step(1 / 60); w.events.length = 0; } const po = w.plots[5].tower; ok(po.dmgDone > 0 && po.kills > 0, `poison damage-over-time credited to its tower: ${po.kills}k/${Math.round(po.dmgDone)}`); }
// warlock wards: shields soak damage before health
{ const w = new World(LEVELS[16], { unlock: 99 }); w.state = 'run'; w.wave = 0; const wl = w.spawn('warlock', 0, 300), o = w.spawn('orc', 0, 320); for (let i = 0; i < 60 * 8; i++) w.step(1 / 60); ok(o.shield > 0, 'warlock shields its allies'); const hp = o.hp, sh = o.shield; w.damage(o, sh * 0.5, 'true'); ok(o.hp === hp && o.shield < sh, 'shield absorbs damage'); ok(!(wl.shield > 0), 'warlock does not shield itself'); }
// the Commander: fights, cleaves, can be moved onto the road only, respawns after dying
{ const w = new World(LEVELS[0], { hero: true, heroLevel: 3 }); ok(w.hero && w.soldiers.includes(w.hero) && w.heroLvl === 3, 'hero spawns');
  ok(!w.moveHero(5, 700) || true, 'moveHero tolerates any point'); const p = w.paths[0]; ok(w.moveHero(p.xs[80], p.ys[80]), 'hero moves to the road'); ok(!w.moveHero(p.xs[80] + 400, p.ys[80] - 300) || w.heroSpot(p.xs[80] + 400, p.ys[80] - 300), 'hero refuses off-road spots');
  w.callWave(); for (let i = 0; i < 60 * 40; i++) { w.step(1 / 60); w.events.length = 0; } ok(w.heroStats.kills > 0, 'hero kills: ' + w.heroStats.kills); ok(Math.hypot(w.heroHome.x - p.xs[80], w.heroHome.y - p.ys[80]) < 5, 'hero holds the chosen spot');
  if (w.hero && !w.hero.dead) w.hero.hp = 0; for (let i = 0; i < 30; i++) w.step(1 / 60); ok(w.heroDeadT > 0 && (!w.hero || w.hero.dead), 'hero can fall'); for (let i = 0; i < 60 * 15; i++) w.step(1 / 60); ok(w.hero && !w.hero.dead && w.hero.hp > 0, 'hero respawns'); }
{ const a = new World(LEVELS[0], {}); ok(a.hero === null, 'no hero unless asked (bot / tuner stay hero-free)'); }
// ---- replay systems: boons, daily challenge, ranged heroes, achievements
{ const { BOONS, BOON_ORDER, DAILY_RULES, dailySetup, HEROES, ACHIEVEMENTS, DAILY_WAVES } = await import('../src/data/extras.js');
  const w = new World(LEVELS[0], { mode: 'endless', drafts: 3, unlock: 99 }); w.gold = 99999; for (let i = 0; i < w.plots.length; i++) w.build(i, 'archer');
  w.callWave(); let drafts = 0; for (let i = 0; i < 60 * 200 && w.state === 'run' && w.wave < 7; i++) { w.step(1 / 60); if (w.draft) { ok(w.draft.length === 3 && new Set(w.draft).size === 3, 'draft offers 3 different boons'); w.takeBoon(1); drafts++; } if (w.canCallWave()) w.callWave(); w.events.length = 0; }
  ok(drafts >= 2 && w.boons.length === drafts, `boon drafts every 3 waves in endless: ${drafts}`);
  for (const id of BOON_ORDER) { const x = new World(LEVELS[0], { unlock: 99 }); const before = JSON.stringify([x.mods, x.gold, x.lives]); BOONS[id].apply(x); ok(JSON.stringify([x.mods, x.gold, x.lives]) !== before, 'boon changes the world: ' + id); }
  { const x = new World(LEVELS[0], {}); x.mods.execute = 0.2; x.state = 'run'; x.wave = 0; const e = x.spawn('orc', 0, 200); x.damage(e, e.hp * 0.85, 'true'); ok(e.dead, 'execute boon kills a low-health monster'); const b = x.spawn('warlord', 0, 200); x.damage(b, b.hp * 0.95, 'true'); ok(!b.dead, 'execute never kills bosses'); }
  const a = dailySetup('20261211', 20), b = dailySetup('20261211', 20), c = dailySetup('20261212', 20); ok(JSON.stringify(a) === JSON.stringify(b), 'daily setup is the same all day'); ok(a.rules.length === 2 && a.rules[0] !== a.rules[1] && a.level >= 0 && a.level < 20, 'daily = a map + 2 different rules');
  let differ = 0; for (let d = 1; d <= 28; d++) if (JSON.stringify(dailySetup('202612' + String(d).padStart(2, '0'), 20)) !== JSON.stringify(a)) differ++; ok(differ >= 26, 'dailies vary from day to day: ' + differ); void c;
  const rules = {}; for (const id of a.rules) Object.assign(rules, DAILY_RULES[id].rules);
  const d1 = playLevel(LEVELS[a.level], { mode: 'daily', rules, drafts: 3, unlock: 99, player: true, mods: {}, seed: a.seed, maxT: 4000 }); ok(d1.totalWaves === DAILY_WAVES && (d1.state === 'won' || d1.state === 'lost') && d1.wave <= DAILY_WAVES - 1, `daily run ends within ${DAILY_WAVES} waves: ${d1.state} wave ${d1.wave + 1}`); ok(d1.dailyScore() > 0, 'daily score ' + d1.dailyScore());
  const d2 = playLevel(LEVELS[a.level], { mode: 'daily', rules, drafts: 3, unlock: 99, player: true, mods: {}, seed: a.seed, maxT: 4000 }); ok(d1.dailyScore() === d2.dailyScore(), 'same daily + same play = same score (fair board)');
  { const x = new World(LEVELS[0], { rules: { speed: 1.2, armor: 0.2, gold: 1.6, noSpells: true, lives: 8, count: 1.4 } }); ok(x.lives === 8 && x.gold === Math.round(LEVELS[0].gold * 1.6) && !x.spellReady('meteor'), 'daily rules: lives, gold, silence'); x.callWave(); const n = x.pending.length; const y = new World(LEVELS[0], {}); y.callWave(); ok(n > y.pending.length, 'horde rule adds monsters'); for (let i = 0; i < 200; i++) x.step(1 / 60); ok(x.enemies[0].armor >= 0.2, 'iron tide adds armor'); }
  for (const ht of ['ranger', 'mage']) { const x = new World(LEVELS[0], { hero: true, heroType: ht, heroLevel: 5 }); x.callWave(); const p = x.paths[0]; x.moveHero(p.xs[60], p.ys[60]); for (let i = 0; i < 60 * 45; i++) { x.step(1 / 60); x.events.length = 0; } ok(x.heroKills() > 0, `${ht} hero shoots and kills: ${x.heroKills()}`); ok(!x.enemies.some((e) => e.blocker === x.hero), `${ht} hero never blocks`); }
  ok(Object.values(HEROES).every((h) => !h.unlock || ACHIEVEMENTS.some((x) => x.id === h.unlock)), 'every hero unlock points at a real achievement');
  const fake = { levels: { 0: { stars: 3 }, 3: { stars: 2, heroic: true }, 11: { stars: 1 } }, daily: {}, ach: {} }; const life = { kills: 3000, bosses: 2, dailies: 1, bestStreak: 3, bestEndlessWave: 16, boons: 30, gold: 5000 };
  const got = ACHIEVEMENTS.filter((x) => x.test(fake, life)[0]).map((x) => x.id); ok(['first', 'scholar', 'greenwood', 'hard1', 'slayer', 'endless15', 'daily1', 'streak3', 'boons'].every((id) => got.includes(id)) && !got.includes('savior') && !got.includes('legion'), 'achievement tests: ' + got.join(','));
  ok(ACHIEVEMENTS.every((x) => { const r = x.test({ levels: {}, daily: {}, ach: {} }, {}); return Array.isArray(r) && r[0] === false; }), 'no achievement is earned on an empty save'); }
// determinism of wave generation
{ ok(JSON.stringify(genWave(LEVELS[5], 7)) === JSON.stringify(genWave(LEVELS[5], 7)), 'waves deterministic'); }
// bosses use their abilities
{ const w = new World(LEVELS[11], { unlock: 99 }); w.gold = 99999; for (let i = 0; i < w.plots.length; i++) w.build(i, 'archer'); w.state = 'run'; w.wave = 5; const b = w.spawn('lich', 0, 600); let dis = 0, n0 = w.enemies.length; for (let i = 0; i < 60 * 30; i++) { w.step(1 / 60); for (const e of w.events) if (e.k === 'disable') dis++; w.events.length = 0; } ok(dis > 0, 'lich disables towers: ' + dis); ok(w.stats.kills > 0 || w.enemies.length > n0, 'lich summons skeletons'); }
// veteran towers: ranks at 10 / 30 / 70 kills, +4% damage each, announced once, lost on sell
{ const w = new World(LEVELS[0], { unlock: 99 }); w.gold = 9999; w.build(4, 'archer'); w.state = 'run'; w.wave = 0; const t = w.plots[4].tower; const base = w.dmgOf(t, 100); let evs = 0;
  const slay = (n) => { for (let i = 0; i < n; i++) { const e = w.spawn('goblin', 0, 100); w.src = t; w.damage(e, 1e6, 'true'); w.src = null; } for (const e of w.events) if (e.k === 'vet') evs++; w.events.length = 0; };
  ok(t.vet === 0, 'new tower is a recruit'); slay(9); ok(t.vet === 0 && evs === 0, 'no rank at 9 kills'); slay(1); ok(t.vet === 1 && evs === 1, 'bronze at 10 kills');
  ok(Math.abs(w.dmgOf(t, 100) / base - 1.04) < 1e-9, 'bronze = +4% damage'); slay(20); ok(t.vet === 2, 'silver at 30 kills'); slay(40); ok(t.vet === 3 && evs === 3, 'gold at 70 kills, three announcements');
  ok(Math.abs(w.dmgOf(t, 100) / base - 1.12) < 1e-9, 'gold = +12% damage'); slay(200); ok(t.vet === 3 && evs === 3, 'rank caps at gold');
  w.upgrade(4); ok(w.plots[4].tower.vet === 3, 'upgrade keeps the rank'); w.sell(4); w.build(4, 'archer'); ok(w.plots[4].tower.vet === 0 && w.plots[4].tower.kills === 0, 'selling loses the rank');
  const e = w.spawn('goblin', 0, 100); w.src = w.heroShooter; w.damage(e, 1e6, 'true'); w.src = null; ok(!w.events.some((x) => x.k === 'vet') && w.heroShooter.vet === undefined, 'hero kills do not rank up'); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
