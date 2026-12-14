// Last Bastion simulation core. Pure logic (no DOM) so it runs headless in tests. Fixed step: world.step(1/60).
import { TOWERS, SPELLS, SELL_REFUND, SPEC_UNLOCK_LEVEL } from '../data/towers.js';
import { ENEMIES } from '../data/enemies.js';
import { levelGeo, genWave, waveDuration, waveHpMul, lateFactor, HP_SCALE } from '../data/levels.js';
import { posAt, nearestOnPaths, mulberry32 } from './path.js';
import { HEROES, BOONS, BOON_ORDER, DAILY_WAVES } from '../data/extras.js';

export const DEFAULT_MODS = { phys: 0, magic: 0, range: 0, soldier: 0, hero: 0, gold: 0, lives: 0, spell: 0, cd: 0, bounty: 0, refund: 0, early: 0, dot: 0, haste: 0, crit: 0, execute: 0, interest: 0 };
export const DEFAULT_RULES = { speed: 1, hp: 1, count: 1, armor: 0, gold: 1, bounty: 1, noSpells: false, lives: null, phys: 0, magic: 0, drafts: 0 };
export const BASE_LIVES = 20;
export const HARD_HP = 1.15;   // Hard mode (internal id 'heroic'): monster health multiplier. The game is swingy, so +15% is a big step.
export const HARD_LIVES = 10;
const tmp = { x: 0, y: 0, dx: 0, dy: 0 };
let UID = 1;

// Veteran ranks: a tower earns a rank at each kill count, each rank adds VET_BONUS damage. Lost when the tower is sold.
export const DMG_SHOW = 32; // direct hits at least this big get a floating number (render only)
export const VET_KILLS = [10, 30, 70], VET_BONUS = 0.04, VET_NAMES = ['', 'Bronze', 'Silver', 'Gold'];
export class World {
  constructor(level, opts = {}) {
    this.level = level;
    this.mode = opts.mode || 'normal'; // normal | heroic | endless
    this.endless = this.mode === 'endless';
    this.daily = this.mode === 'daily';        // daily challenge: the endless wave generator, capped, with the day's rules
    this.gen = this.daily ? 'daily' : this.endless;      // true = waves come from the open-ended generator, not the level's own list
    this.rules = { ...DEFAULT_RULES, ...(opts.rules || {}) };
    this.mods = { ...DEFAULT_MODS, ...(opts.mods || {}) };
    this.unlock = opts.unlock ?? 99;          // highest campaign index reached (gates towers/spells/masteries)
    this.diff = this.mode === 'heroic' ? opts.hardHp ?? HARD_HP : 1;
    const geo = levelGeo(level);
    this.paths = geo.paths;
    this.plots = geo.plots.map((p, i) => ({ i, x: p.x, y: p.y, cov: p.cov, tower: null }));
    this.rng = mulberry32((opts.seed ?? 1) * 9973 + level.id);
    this.mods.phys += this.rules.phys; this.mods.magic += this.rules.magic; this.mods.bounty += this.rules.bounty - 1;
    this.gold = Math.round((this.gen ? Math.max(450, level.gold) : level.gold) * (1 + this.mods.gold) * this.rules.gold);
    this.lives = this.mode === 'heroic' ? opts.hardLives ?? HARD_LIVES : this.rules.lives ?? BASE_LIVES + this.mods.lives;
    this.maxLives = this.lives;
    this.totalWaves = this.endless ? Infinity : this.daily ? DAILY_WAVES : level.waves;
    this.boons = []; this.draft = null; this.draftEvery = this.rules.drafts || opts.drafts || 0; // boon drafts (Endless / Daily)
    this.wave = -1; this.time = 0; this.state = 'prep';
    this.nextWaveT = Infinity; this.spawnEndT = 0;
    this.enemies = []; this.soldiers = []; this.projs = []; this.clouds = []; this.meteors = []; this.pending = [];
    this.towers = [];
    this.spellCd = { meteor: 0, reinforce: 0, horn: 0 };
    this.hornT = 0;
    this.events = [];
    this.stats = { kills: 0, leaked: 0, earned: 0, spent: 0, bossKills: 0 };
    this.seen = new Set();
    this.blast = null; this.blastBy = ''; // centre / kind of the explosion being resolved (render-only detail on events)
    this.src = null; // tower currently dealing damage (for per-tower kill / damage stats)
    // The Commander: one hero on the road, moved by the player, respawns after a delay. Off by default (tests / bot).
    this.hero = null; this.heroDeadT = 0; this.heroLvl = Math.max(1, Math.min(10, opts.heroLevel || 1)); this.heroStats = { kills: 0 }; this.heroType = HEROES[opts.heroType] ? opts.heroType : 'knight'; this.heroShooter = { id: 'hero', def: { dtype: HEROES[this.heroType].dtype || 'phys' }, kills: 0, dmgDone: 0 };
    if (opts.hero) { const p0 = this.paths[0]; posAt(p0, p0.total * 0.72, tmp); this.heroHome = { x: tmp.x, y: tmp.y }; this.spawnHero(); }
  }
  ev(e) { if (this.events.length < 4000) this.events.push(e); }

  // ------------------------------------------------------------------ economy / building
  towerStats(t) { return t.spec >= 0 ? t.def.specs[t.spec] : t.def.tiers[t.lvl]; }
  canBuild(id) { return TOWERS[id] && TOWERS[id].unlock <= this.unlock; }
  build(pi, id) {
    const plot = this.plots[pi], def = TOWERS[id];
    if (!plot || plot.tower || !def || !this.canBuild(id) || this.gold < def.cost || this.state === 'won' || this.state === 'lost') return false;
    this.gold -= def.cost; this.stats.spent += def.cost;
    const t = { uid: UID++, id, def, lvl: 0, spec: -1, x: plot.x, y: plot.y, plot: pi, cd: 0.3, aim: 0, target: null, invested: def.cost, mode: 'first',
      dmgBuff: 1, haste: 0, tithe: 0, disabledT: 0, ramp: 1, rampUid: 0, soldiers: [], respawn: [], recoil: 0, s: null, rally: null, kills: 0, dmgDone: 0, vet: 0 };
    t.s = this.towerStats(t);
    plot.tower = t; this.towers.push(t);
    if (def.kind === 'barracks') this.setupBarracks(t, true);
    this.refreshBuffs(); this.ev({ k: 'build', x: t.x, y: t.y, id });
    return true;
  }
  upgradeCost(t) { return t.spec >= 0 ? null : t.lvl < 2 ? t.def.up[t.lvl] : null; }
  canSpec() { return this.unlock >= SPEC_UNLOCK_LEVEL; }
  upgrade(pi) {
    const t = this.plots[pi]?.tower; if (!t) return false;
    const c = this.upgradeCost(t); if (c == null || this.gold < c) return false;
    this.gold -= c; this.stats.spent += c; t.invested += c; t.lvl++; t.s = this.towerStats(t);
    if (t.def.kind === 'barracks') this.setupBarracks(t, false);
    this.refreshBuffs(); this.ev({ k: 'upgrade', x: t.x, y: t.y });
    return true;
  }
  specialize(pi, which) {
    const t = this.plots[pi]?.tower; if (!t || t.lvl < 2 || t.spec >= 0 || !this.canSpec() || !(which === 0 || which === 1)) return false;
    const c = t.def.specCost; if (this.gold < c) return false;
    this.gold -= c; this.stats.spent += c; t.invested += c; t.spec = which; t.s = this.towerStats(t); t.ramp = 1;
    if (t.def.kind === 'barracks') this.setupBarracks(t, false);
    this.refreshBuffs(); this.ev({ k: 'upgrade', x: t.x, y: t.y, spec: true });
    return true;
  }
  sellValue(t) { return Math.floor(t.invested * (SELL_REFUND + this.mods.refund)); }
  sell(pi) {
    const plot = this.plots[pi], t = plot?.tower; if (!t) return false;
    this.gold += this.sellValue(t);
    for (const s of t.soldiers) this.removeSoldier(s);
    plot.tower = null; this.towers.splice(this.towers.indexOf(t), 1);
    this.refreshBuffs(); this.ev({ k: 'sell', x: t.x, y: t.y });
    return true;
  }
  setMode(pi, mode) { const t = this.plots[pi]?.tower; if (t) t.mode = mode; }
  range(t) { return t.s.range * (1 + this.mods.range); }
  refreshBuffs() {
    for (const t of this.towers) { t.dmgBuff = 1; t.haste = 0; t.tithe = 0; }
    for (const sh of this.towers) {
      if (sh.def.kind !== 'support') continue;
      const r = this.range(sh);
      for (const t of this.towers) {
        if (t === sh || t.def.kind === 'support') continue;
        if (Math.hypot(t.x - sh.x, t.y - sh.y) > r) continue;
        t.dmgBuff = Math.max(t.dmgBuff, 1 + sh.s.buff);
        if (sh.s.haste) t.haste = Math.max(t.haste, sh.s.haste);
      }
    }
  }

  // ------------------------------------------------------------------ soldiers
  setupBarracks(t, fresh) {
    if (!t.rally) { const near = nearestOnPaths(this.paths, t.x, t.y); t.rally = { x: near.x, y: near.y }; }
    const s = t.s, hp = s.hp * (1 + this.mods.soldier);
    for (const sol of t.soldiers) { sol.maxhp = hp; sol.hp = hp; sol.dmg = s.dmg; sol.armor = s.armor; sol.selfHeal = s.selfHeal || 0; sol.sprite = s.unit || 'u_soldier'; }
    while (t.soldiers.length + t.respawn.length < s.n) { if (fresh || t.soldiers.length + t.respawn.length < 3) this.spawnSoldier(t, t.soldiers.length + t.respawn.length); else t.respawn.push(1.5); }
  }
  // Move a barracks' rally point to the road spot nearest (x, y); must be inside the barracks' range.
  rallyOk(pi, x, y) { const t = this.plots[pi]?.tower; if (!t || t.def.kind !== 'barracks') return null; const n = nearestOnPaths(this.paths, x, y); return n.dist <= 60 && Math.hypot(n.x - t.x, n.y - t.y) <= this.range(t) ? n : null; }
  setRally(pi, x, y) {
    const n = this.rallyOk(pi, x, y); if (!n) return false; const t = this.plots[pi].tower;
    t.rally = { x: n.x, y: n.y };
    for (const s of t.soldiers) { const a = s.slot * 2.4 + 0.6; s.home = { x: n.x + Math.cos(a) * 15, y: n.y + Math.sin(a) * 11 }; if (s.target) { if (s.target.blocker === s) s.target.blocker = null; s.target = null; } }
    this.ev({ k: 'rally', x: n.x, y: n.y }); return true;
  }
  spawnSoldier(t, slot) {
    const s = t.s, a = slot * 2.4 + 0.6, hp = s.hp * (1 + this.mods.soldier);
    const sol = { uid: UID++, owner: t, x: t.x, y: t.y, home: { x: t.rally.x + Math.cos(a) * 15, y: t.rally.y + Math.sin(a) * 11 }, hp, maxhp: hp, dmg: s.dmg, armor: s.armor, selfHeal: s.selfHeal || 0,
      sprite: s.unit || 'u_soldier', life: Infinity, target: null, atk: 0, dead: false, face: 1, hitT: 0, slot };
    t.soldiers.push(sol); this.soldiers.push(sol); return sol;
  }
  spawnHero() {
    // Tuned so the Commander is worth roughly one good tower plus a blocker: towers must stay the main defence.
    const ht = HEROES[this.heroType], L = this.heroLvl, k = 1 + this.level.id * 0.06, hp = (ht.hp[0] + ht.hp[1] * L) * k * (1 + this.mods.hero);
    const h = { uid: UID++, hero: true, ht, owner: null, x: this.heroHome.x, y: this.heroHome.y - (this.time > 0 ? 40 : 0), home: this.heroHome, hp, maxhp: hp, dmg: (ht.dmg[0] + ht.dmg[1] * L) * k, armor: ht.armor, selfHeal: 0, speed: 125,
      sprite: ht.sprite, life: Infinity, target: null, atk: 0, dead: false, face: 1, hitT: 0, slot: 0 };
    this.hero = h; this.soldiers.push(h); if (this.time > 0) this.ev({ k: 'herospawn', x: h.x, y: h.y }); return h;
  }
  heroSpot(x, y) { const n = nearestOnPaths(this.paths, x, y); return n.dist <= 80 ? n : null; }
  moveHero(x, y) {
    const n = this.heroSpot(x, y); if (!n) return false;
    this.heroHome = { x: n.x, y: n.y }; const h = this.hero;
    if (h && !h.dead) { h.home = this.heroHome; if (h.target) { if (h.target.blocker === h) h.target.blocker = null; h.target = null; } h.moveT = 0.6; }
    this.ev({ k: 'rally', x: n.x, y: n.y }); return true;
  }
  removeSoldier(s) {
    s.dead = true; s.target = null;
    for (const e of this.enemies) if (e.blocker === s) e.blocker = null; // never leave a monster 'held' by a soldier that is gone
    const i = this.soldiers.indexOf(s); if (i >= 0) this.soldiers.splice(i, 1);
  }
  stepSoldiers(dt) {
    for (const t of this.towers) {
      if (t.def.kind !== 'barracks') continue;
      for (let i = t.respawn.length - 1; i >= 0; i--) { t.respawn[i] -= dt; if (t.respawn[i] <= 0) { t.respawn.splice(i, 1); const used = new Set(t.soldiers.map((s) => s.slot)); let slot = 0; while (used.has(slot)) slot++; this.spawnSoldier(t, slot); } }
    }
    if (this.heroDeadT > 0 && this.state !== 'prep') { this.heroDeadT -= dt; if (this.heroDeadT <= 0) this.spawnHero(); }
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];
      if (s.hitT > 0) s.hitT -= dt;
      if (s.swingT > 0) s.swingT -= dt;
      s.life -= dt;
      if (s.hp <= 0 || s.life <= 0) {
        if (s.owner && s.hp <= 0) { s.owner.soldiers.splice(s.owner.soldiers.indexOf(s), 1); s.owner.respawn.push(s.owner.s.respawn); }
        if (s.hero) { this.heroDeadT = 14; this.ev({ k: 'herodie', x: s.x, y: s.y }); }
        this.ev({ k: 'sdie', x: s.x, y: s.y }); this.removeSoldier(s); continue;
      }
      if (s.hero && s.ht.range) { this.stepRangedHero(s, dt); continue; }
      let tg = s.target;
      if (tg && (tg.dead || Math.hypot(tg.x - s.home.x, tg.y - s.home.y) > 95)) { if (tg.blocker === s) tg.blocker = null; tg = s.target = null; }
      if (s.moveT > 0) s.moveT -= dt;
      if (!tg && !(s.moveT > 0 && Math.hypot(s.x - s.home.x, s.y - s.home.y) > 40)) {
        let best = null, bs = Infinity;
        for (const e of this.enemies) {
          if (e.dead || e.def.flying || e.def.ghost) continue;
          const d = Math.hypot(e.x - s.home.x, e.y - s.home.y); if (d > 72) continue;
          const sc = d + (e.blocker ? 200 : 0);
          if (sc < bs) { bs = sc; best = e; }
        }
        tg = s.target = best;
      }
      if (tg) {
        const dx = tg.x - s.x, dy = tg.y - s.y, d = Math.hypot(dx, dy);
        s.face = dx >= 0 ? 1 : -1;
        if (d > 20) { const v = Math.min(d - 18, (s.speed || 85) * dt); s.x += (dx / d) * v; s.y += (dy / d) * v; }
        if (d <= 24) {
          if (!tg.blocker || tg.blocker.dead) tg.blocker = s;
          s.atk -= dt;
          if (s.atk <= 0) { s.atk = 1; s.swingT = 0.32; this.src = s.owner; const k0 = this.stats.kills;
            if (s.hero) { for (const o of this.enemies) if (!o.dead && o !== tg && !o.def.flying && Math.hypot(o.x - tg.x, o.y - tg.y) < 38) this.damage(o, s.dmg * 0.4 * (1 + this.mods.phys), 'phys'); this.ev({ k: 'cleave', x: tg.x, y: tg.y, face: s.face }); }
            this.damage(tg, s.dmg * (1 + this.mods.phys) * (s.owner && s.owner.vet ? 1 + VET_BONUS * s.owner.vet : 1), 'phys'); this.src = null; if (s.hero) this.heroStats.kills += this.stats.kills - k0; this.ev({ k: 'clang', x: (s.x + tg.x) / 2, y: (s.y + tg.y) / 2 }); }
          if (s.selfHeal) s.hp = Math.min(s.maxhp, s.hp + s.selfHeal * dt);
        }
      } else {
        const dx = s.home.x - s.x, dy = s.home.y - s.y, d = Math.hypot(dx, dy);
        if (d > 2) { const v = Math.min(d, (s.speed || 85) * dt); s.x += (dx / d) * v; s.y += (dy / d) * v; s.face = dx >= 0 ? 1 : -1; }
        s.hp = Math.min(s.maxhp, s.hp + s.maxhp * 0.08 * dt);
      }
    }
  }

  // Ranger / Battle Mage: stand at the chosen spot and shoot the monster closest to the gate (flyers included). They never block.
  stepRangedHero(s, dt) {
    const ht = s.ht, dx = s.home.x - s.x, dy = s.home.y - s.y, d = Math.hypot(dx, dy);
    if (d > 2) { const v = Math.min(d, s.speed * dt); s.x += (dx / d) * v; s.y += (dy / d) * v; s.face = dx >= 0 ? 1 : -1; if (d > 30) return; }
    s.atk -= dt; if (s.atk > 0) return;
    let best = null, bs = Infinity; const r2 = (ht.range * (1 + this.mods.range)) ** 2;
    for (const e of this.enemies) { if (e.dead) continue; const d2 = (e.x - s.x) ** 2 + (e.y - s.y) ** 2; if (d2 > r2) continue; const sc = this.remaining(e); if (sc < bs) { bs = sc; best = e; } }
    if (!best) { s.atk = 0.1; return; }
    s.atk = ht.rate; s.swingT = 0.32; s.face = best.x >= s.x ? 1 : -1;
    const dmg = s.dmg * (1 + (ht.dtype === 'magic' ? this.mods.magic : this.mods.phys));
    this.projs.push({ k: 'bolt', fx: ht.fx, x: s.x + s.face * 12, y: s.y - 34, tg: best, tx: best.x, ty: best.y, sp: ht.fx === 'mage' ? 380 : 540, t: this.heroShooter, s: ht, dmg, splash: ht.splash || 0 });
    this.ev({ k: 'heroshot', fx: ht.fx, x: s.x + s.face * 14, y: s.y - 36 });
  }

  // ------------------------------------------------------------------ boons (pick 1 of 3; Endless + Daily)
  rollDraft() { const pool = BOON_ORDER.slice(), out = []; while (out.length < 3 && pool.length) out.push(pool.splice((this.rng() * pool.length) | 0, 1)[0]); return out; }
  takeBoon(i) { if (!this.draft || !BOONS[this.draft[i]]) return false; const id = this.draft[i]; BOONS[id].apply(this); this.boons.push(id); this.draft = null; this.ev({ k: 'boon', id }); return true; }

  // ------------------------------------------------------------------ waves
  peekWave(w = this.wave + 1) { return w < this.totalWaves ? genWave(this.level, w, this.gen) : null; }
  canCallWave() { return (this.state === 'prep' || this.state === 'run') && this.wave + 1 < this.totalWaves && this.time >= this.spawnEndT; }
  callWave() {
    if (!this.canCallWave()) return false;
    if (this.state === 'run' && isFinite(this.nextWaveT)) {
      const bonus = Math.floor(Math.max(0, this.nextWaveT - this.time) * 1.5 * (1 + this.mods.early));
      if (bonus > 0) { this.gold += bonus; this.stats.earned += bonus; this.ev({ k: 'bonus', n: bonus }); }
    }
    this.launch(); return true;
  }
  launch() {
    this.wave++; this.state = 'run';
    const groups = genWave(this.level, this.wave, this.gen);
    if (this.rules.count !== 1) for (const g of groups) if (!ENEMIES[g.type].boss) g.n = Math.max(1, Math.round(g.n * this.rules.count));
    if (this.mods.interest > 0 && this.wave > 0) { const gain = Math.min(80, Math.floor(this.gold * this.mods.interest)); if (gain > 0) { this.gold += gain; this.stats.earned += gain; this.ev({ k: 'bonus', n: gain, label: 'Interest' }); } }
    if (this.draftEvery && this.wave > 0 && this.wave % this.draftEvery === 0 && !this.draft) this.draft = this.rollDraft();
    for (const g of groups) for (let i = 0; i < g.n; i++) this.pending.push({ t: this.time + 1 + g.delay + i * g.gap, type: g.type, path: g.path % this.paths.length });
    this.pending.sort((a, b) => b.t - a.t);
    const dur = waveDuration(groups) + 1;
    this.spawnEndT = this.time + dur;
    this.nextWaveT = this.wave + 1 < this.totalWaves ? this.time + dur + 16 : Infinity;
    this.ev({ k: 'wave', n: this.wave, boss: groups.some((g) => ENEMIES[g.type].boss) });
  }
  spawn(type, pi, dist = 0, hpScale = 1) {
    const def = ENEMIES[type];
    const w = Math.max(0, this.wave);
    // bosses take only the square root of the late-level ramp (their own bossMul sets how long the fight lasts)
    const bossK = def.boss && !this.gen ? (this.level.bossMul || 1) / Math.sqrt(lateFactor(this.level, w)) : 1;
    const hp = def.hp * waveHpMul(this.level, w, this.gen) * this.diff * hpScale * bossK * this.rules.hp;
    const e = { uid: UID++, type, def, path: pi, dist, off: (this.rng() - 0.5) * (def.boss ? 4 : 26), x: 0, y: 0, dx: 1, dy: 0, hp, maxhp: hp, armor: Math.min(0.9, def.armor + this.rules.armor), mres: def.mres,
      slow: 0, slowT: 0, stunT: 0, burn: 0, burnT: 0, poison: 0, poisonT: 0, shred: 0, shredT: 0, vuln: 0, vulnT: 0, hasteT: 0, plague: null, wildfire: null,
      blocker: null, atk: 0, hitT: 0, dead: false, t1: def.heal ? def.heal.every : def.summon ? def.summon.every : 0, t2: def.warcry ? def.warcry.every * 0.6 : def.disable ? def.disable.every * 0.7 : 0, enraged: false, age: this.rng() * 10 };
    this.place(e); this.enemies.push(e); this.seen.add(type);
    if (def.boss) this.ev({ k: 'boss', name: def.name });
    return e;
  }
  // Monster melee scales with the same toughness factor as monster health (relative to an untuned wave-1 monster).
  // The late-level ramp only counts by its square root here, or soldiers would evaporate on the final waves.
  meleeMul() { const w = Math.max(0, this.wave); const late = this.gen ? 1 : lateFactor(this.level, w); return Math.max(0.6, (waveHpMul(this.level, w, this.gen) / late) * Math.sqrt(late) * this.diff / HP_SCALE); }
  place(e) {
    posAt(this.paths[e.path], e.dist, tmp);
    e.dx = tmp.dx; e.dy = tmp.dy; e.x = tmp.x - tmp.dy * e.off; e.y = tmp.y + tmp.dx * e.off;
  }

  // ------------------------------------------------------------------ damage / status
  damage(e, amt, dtype, opt) {
    if (e.dead) return 0;
    let m = 1;
    if (dtype === 'phys') m = 1 - (opt && opt.ignoreArmor ? 0 : Math.max(0, e.armor - (e.shredT > 0 ? e.shred : 0)));
    else if (dtype === 'magic') m = 1 - e.mres;
    if (e.vulnT > 0) m *= 1 + e.vuln;
    let d = amt * m, crit = !!(opt && opt.crit);
    if (this.src && this.mods.crit > 0 && this.rng() < this.mods.crit) { d *= 2; crit = true; this.ev({ k: 'hit', fx: 'crit', x: e.x, y: e.y - 14, crit: true }); }
    if (this.src) this.src.dmgDone += Math.min(d, Math.max(0, e.hp + (e.shield || 0)));
    const shown = d;
    if (e.shield > 0) { const ab = Math.min(e.shield, d); e.shield -= ab; d -= ab; if (e.shield <= 0) this.ev({ k: 'wardbreak', x: e.x, y: e.y }); }
    if (shown >= DMG_SHOW || crit) this.ev({ k: 'dmg', x: e.x, y: e.y, h: e.def.scale, fly: !!e.def.flying, n: Math.round(shown), crit, magic: dtype === 'magic', spell: this.blastBy === 'meteor' });
    e.hp -= d; e.hitT = 0.1;
    if (this.mods.execute > 0 && !e.def.boss && e.hp > 0 && e.hp < e.maxhp * this.mods.execute) e.hp = 0;
    if (e.hp <= 0) this.kill(e);
    return d;
  }
  applySlow(e, f, t) { if (e.def.noSlow) return; if (e.def.boss) f *= 0.5; if (f >= e.slow || e.slowT <= 0) { e.slow = f; e.slowT = Math.max(e.slowT, t); } }
  applyStun(e, t) { if (e.def.boss) t *= 0.3; e.stunT = Math.max(e.stunT, t); }
  kill(e) {
    if (e.dead) return; e.dead = true;
    if (this.src) { const k = this.src; k.kills++; if (k.vet < VET_KILLS.length && k.kills >= VET_KILLS[k.vet]) { k.vet++; this.ev({ k: 'vet', x: k.x, y: k.y, rank: k.vet }); } }
    if (e.blocker && e.blocker.target === e) e.blocker.target = null;
    for (const sol of this.soldiers) if (sol.target === e) sol.target = null;
    e.blocker = null;
    let g = e.def.bounty * (1 + this.mods.bounty);
    for (const t of this.towers) if (t.spec === 1 && t.s.tithe && Math.hypot(t.x - e.x, t.y - e.y) <= this.range(t)) { g *= 1 + t.s.tithe; break; }
    g = Math.round(g); this.gold += g; this.stats.earned += g; this.stats.kills++; if (e.def.boss) this.stats.bossKills++;
    { const k = this.src, bl = this.blast; // how it died: render-only detail for the death animation
      this.ev({ k: 'die', x: e.x, y: e.y, type: e.type, gold: g, boss: !!e.def.boss, flying: !!e.def.flying, face: e.dx < -0.05 ? -1 : 1,
        by: this.blastBy || (k ? k.id : ''), sx: bl ? bl.x : k && k.x !== undefined ? k.x : e.x - e.dx, sy: bl ? bl.y : k && k.y !== undefined ? k.y : e.y - e.dy,
        st: (e.frozenT > 0 ? 1 : 0) | (e.burnT > 0 ? 2 : 0) | (e.poisonT > 0 ? 4 : 0) | (e.slowT > 0 ? 8 : 0) }); }
    if (e.def.split) for (let i = 0; i < e.def.split.n; i++) { const c = this.spawn(e.def.split.type, e.path, Math.max(0, e.dist - i * 9 + 6)); c.off = e.off + (i - (e.def.split.n - 1) / 2) * 10; this.place(c); }
    if (e.poisonT > 0 && e.plague) this.clouds.push({ x: e.x, y: e.y, r: e.plague.radius * 0.8, t: 2.5, tick: 0, s: e.plague, mul: e.plagueMul || 1, owner: e.poisonBy || null });
    if (e.burnT > 0 && e.wildfire) {
      const s = e.wildfire; this.ev({ k: 'boom', x: e.x, y: e.y, r: 62, fx: 'fire' });
      for (const o of this.enemies) if (!o.dead && o !== e && !o.def.flying && Math.hypot(o.x - e.x, o.y - e.y) < 62) { this.setBurn(o, s.burn * (e.burnMul || 1), s.burnT, s, e.burnMul); this.damage(o, s.dmg * 4 * (e.burnMul || 1), 'magic'); }
    }
  }
  setBurn(e, dps, t, s, mul) { if (this.src) e.burnBy = this.src; if (dps >= e.burn || e.burnT <= 0) { e.burn = dps; } e.burnT = Math.max(e.burnT, t); if (s && s.wildfire) { e.wildfire = s; e.burnMul = mul || 1; } }

  // ------------------------------------------------------------------ enemies
  stepEnemies(dt) {
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i]; if (e.dead) continue;
      const def = e.def; e.age += dt;
      if (e.hitT > 0) e.hitT -= dt;
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0; }
      if (e.shredT > 0) e.shredT -= dt;
      if (e.vulnT > 0) e.vulnT -= dt;
      if (e.hasteT > 0) e.hasteT -= dt;
      let dot = 0; const vm = (e.vulnT > 0 ? 1 + e.vuln : 1) * dt;
      if (e.burnT > 0) { e.burnT -= dt; const b = e.burn * (1 - e.mres * 0.5); dot += b; if (e.burnBy) e.burnBy.dmgDone += b * vm; if (e.burnT <= 0) e.burn = 0; }
      if (e.poisonT > 0) { e.poisonT -= dt; dot += e.poison; if (e.poisonBy) e.poisonBy.dmgDone += e.poison * vm; if (e.poisonT <= 0) e.poison = 0; }
      if (dot > 0) { let dd = dot * vm; if (e.shield > 0) { const ab = Math.min(e.shield, dd); e.shield -= ab; dd -= ab; } e.hp -= dd; if (e.hp <= 0) { this.src = e.poisonBy || e.burnBy || null; this.kill(e); this.src = null; continue; } }
      else if (def.regen && e.hp < e.maxhp) e.hp = Math.min(e.maxhp, e.hp + def.regen * (e.maxhp / def.hp) * dt);
      if (def.enrage && !e.enraged && e.hp < e.maxhp * def.enrage) { e.enraged = true; this.ev({ k: 'enrage', x: e.x, y: e.y }); }
      // abilities
      if (def.ward) {
        e.t3 = (e.t3 ?? def.ward.every * 0.4) - dt;
        if (e.t3 <= 0) { e.t3 = def.ward.every; let any = false; for (const o of es) if (!o.dead && o !== e && !o.def.boss && !o.def.ward && Math.hypot(o.x - e.x, o.y - e.y) < def.ward.r) { o.shield = Math.max(o.shield || 0, o.maxhp * def.ward.frac); any = true; } if (any) this.ev({ k: 'ward', x: e.x, y: e.y, r: def.ward.r }); }
      }
      if (def.heal || def.summon) {
        e.t1 -= dt;
        if (e.t1 <= 0) {
          if (def.heal) {
            e.t1 = def.heal.every; let any = false; const amt = def.heal.amt * (e.maxhp / def.hp);
            for (const o of es) if (!o.dead && o !== e && o.hp < o.maxhp && Math.hypot(o.x - e.x, o.y - e.y) < def.heal.r) { o.hp = Math.min(o.maxhp, o.hp + amt); any = true; this.ev({ k: 'heal', x: o.x, y: o.y }); }
            if (any) this.ev({ k: 'healcast', x: e.x, y: e.y, r: def.heal.r });
          } else {
            e.t1 = def.summon.every;
            if (es.length < 260) { for (let k = 0; k < def.summon.n; k++) { const c = this.spawn(def.summon.type, e.path, Math.max(0, e.dist - 14 - k * 10), 0.8); c.summoned = true; } this.ev({ k: 'summon', x: e.x, y: e.y }); }
          }
        }
      }
      if (def.warcry || def.disable) {
        e.t2 -= dt;
        if (e.t2 <= 0) {
          if (def.warcry) {
            e.t2 = def.warcry.every;
            for (const o of es) if (!o.dead && Math.hypot(o.x - e.x, o.y - e.y) < def.warcry.r) o.hasteT = def.warcry.t;
            this.ev({ k: 'warcry', x: e.x, y: e.y, r: def.warcry.r });
          } else {
            e.t2 = def.disable.every;
            const c = this.towers.filter((t) => t.disabledT <= 0 && t.def.kind !== 'support' && Math.hypot(t.x - e.x, t.y - e.y) < def.disable.r).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y));
            for (const t of c.slice(0, def.disable.n || 1)) { t.disabledT = def.disable.t; this.ev({ k: 'disable', x: t.x, y: t.y, fx: def.disable.fx, from: { x: e.x, y: e.y } }); }
          }
        }
      }
      // movement / melee
      if (e.stunT > 0) { e.stunT -= dt; if (e.stunT <= 0) e.frozenT = 0; continue; }
      if (e.blocker) {
        const b = e.blocker;
        if (b.dead || b.hp <= 0 || b.target !== e) e.blocker = null;
        else { e.atk -= dt; if (e.atk <= 0) { e.atk = 1; b.hp -= def.melee * (1 - b.armor) * this.meleeMul(); b.hitT = 0.12; } continue; }
      }
      let sp = def.speed * this.rules.speed * (1 - (e.slowT > 0 ? e.slow : 0));
      if (e.hasteT > 0) sp *= 1.4; if (e.enraged) sp *= 1.35;
      e.dist += sp * dt;
      const path = this.paths[e.path];
      if (e.dist >= path.total) {
        const cost = this.gen ? Math.min(def.lives, 10) : def.lives; // in Endless / Daily a boss breaking through costs 10 lives, not the whole gate
        e.dead = true; e.leaked = true; this.lives -= cost; this.stats.leaked++;
        if (def.steal) { const st = Math.min(this.gold, def.steal); this.gold -= st; this.ev({ k: 'steal', n: st }); }
        this.ev({ k: 'leak', x: e.x, y: e.y, n: cost });
        if (this.lives <= 0) { this.lives = 0; this.state = 'lost'; this.ev({ k: 'lost' }); }
        continue;
      }
      this.place(e);
    }
    // compact
    let w = 0; for (let i = 0; i < es.length; i++) if (!es[i].dead) es[w++] = es[i]; es.length = w;
  }

  // ------------------------------------------------------------------ towers
  remaining(e) { return this.paths[e.path].total - e.dist; }
  pick(t, range, used) {
    const s = t.s, air = s.air ?? t.def.air, r2 = range * range;
    let best = null, bs = Infinity;
    for (const e of this.enemies) {
      if (e.dead || (e.def.flying ? !air : !t.def.ground)) continue;
      if (used && used.has(e)) continue;
      const d2 = (e.x - t.x) ** 2 + (e.y - t.y) ** 2; if (d2 > r2) continue;
      const sc = t.mode === 'strong' ? -e.hp : t.mode === 'near' ? d2 : this.remaining(e);
      if (sc < bs) { bs = sc; best = e; }
    }
    return best;
  }
  dmgOf(t, base) { const d = t.def.dtype; return base * t.dmgBuff * (1 + VET_BONUS * (t.vet || 0)) * (1 + (d === 'phys' ? this.mods.phys : d === 'magic' ? this.mods.magic : this.mods.dot)); }
  stepTowers(dt) {
    const horn = this.hornT > 0 ? SPELLS.horn.haste : 0;
    for (const t of this.towers) {
      this.src = t;
      if (t.recoil > 0) t.recoil -= dt * 4;
      if (t.disabledT > 0) { t.disabledT -= dt; continue; }
      const kind = t.def.kind, s = t.s;
      if (kind === 'barracks' || (kind === 'support' && !s.smite)) continue;
      t.cd -= dt * (1 + t.haste + horn + this.mods.haste);
      if (t.cd > 0) continue;
      const range = this.range(t);
      const tg = this.pick(t, range);
      if (!tg) { t.cd = 0.08; if (kind === 'bolt') t.ramp = 1; t.target = null; continue; }
      t.cd = s.rate; t.target = tg; t.aim = Math.atan2(tg.y - t.y, tg.x - t.x); t.recoil = 1;
      if (kind === 'bolt') {
        if (s.ramp) {
          if (t.rampUid === tg.uid) t.ramp = Math.min(s.rampMax, t.ramp + s.ramp); else { t.ramp = 1; t.rampUid = tg.uid; }
          this.damage(tg, this.dmgOf(t, s.dmg) * t.ramp, t.def.dtype);
          this.ev({ k: 'beam', t, x: t.x, y: t.y - t.def.mz, tx: tg.x, ty: tg.y - (tg.def.flying ? 34 : 14), w: t.ramp });
        } else {
          const used = new Set(); let cur = tg;
          for (let k = 0; k < (s.multi || 1) && cur; k++) {
            used.add(cur);
            this.projs.push({ k: 'bolt', fx: t.id, x: t.x, y: t.y - t.def.mz, tg: cur, tx: cur.x, ty: cur.y, sp: t.id === 'mage' ? 360 : 520, t, s, dmg: this.dmgOf(t, s.dmg) });
            cur = this.pick(t, range, used);
          }
          this.ev({ k: 'shot', fx: t.id, x: t.x, y: t.y, t, a: t.aim });
        }
      } else if (kind === 'pierce') {
        const ax = Math.cos(t.aim), ay = Math.sin(t.aim), len = range + 50, air = s.air ?? t.def.air;
        const hits = [];
        for (const e of this.enemies) {
          if (e.dead || (e.def.flying && !air)) continue;
          const px = e.x - t.x, py = e.y - t.y, along = px * ax + py * ay; if (along < 0 || along > len) continue;
          if (Math.abs(px * ay - py * ax) < e.def.radius + 9) hits.push([along, e]);
        }
        hits.sort((a, b) => a[0] - b[0]);
        let n = 0; const hp = []; for (const [, e] of hits) { if (n++ >= s.pierce) break; hp.push({ x: e.x, y: e.y - (e.def.flying ? 34 : 14) }); this.damage(e, this.dmgOf(t, s.dmg) * (s.bossMul && e.def.boss ? s.bossMul : 1), 'phys', s); }
        this.ev({ k: 'bolt', t, a: t.aim, hits: hp, x: t.x, y: t.y - t.def.mz, tx: t.x + ax * len, ty: t.y + ay * len - 14 });
      } else if (kind === 'splash' || kind === 'cloud') {
        const ft = 0.55, lead = tg.blocker || tg.stunT > 0 ? 0 : tg.def.speed * (1 - (tg.slowT > 0 ? tg.slow : 0)) * ft;
        posAt(this.paths[tg.path], tg.dist + lead, tmp);
        this.projs.push({ k: 'lob', fx: t.def.proj || t.id, x: t.x, y: t.y - t.def.mz, sx: t.x, sy: t.y - t.def.mz, tx: tmp.x - tmp.dy * tg.off, ty: tmp.y + tmp.dx * tg.off, life: ft, ft, t, s, dmg: this.dmgOf(t, s.dmg || 0), cloud: kind === 'cloud', air: tg.def.flying });
        this.ev({ k: 'shot', fx: t.def.proj || t.id, x: t.x, y: t.y, t, a: t.aim });
      } else if (kind === 'chain') {
        const pts = [{ x: t.x, y: t.y - t.def.mz }]; const used = new Set(); let cur = tg, dmg = this.dmgOf(t, s.dmg);
        for (let k = 0; k < s.chain && cur; k++) {
          used.add(cur); pts.push({ x: cur.x, y: cur.y - (cur.def.flying ? 34 : 12) });
          if (s.stun) this.applyStun(cur, s.stun);
          this.damage(cur, dmg, 'magic'); dmg *= s.falloff;
          let nb = null, nd = s.jump * s.jump;
          for (const e of this.enemies) { if (e.dead || used.has(e)) continue; const d2 = (e.x - cur.x) ** 2 + (e.y - cur.y) ** 2; if (d2 < nd) { nd = d2; nb = e; } }
          cur = nb;
        }
        this.ev({ k: 'zap', t, pts, big: !!s.stun });
      } else if (kind === 'cone') {
        const air = s.air ?? t.def.air; let hit = 0;
        for (const e of this.enemies) {
          if (e.dead || (e.def.flying && !air)) continue;
          const dx = e.x - t.x, dy = e.y - t.y; if (dx * dx + dy * dy > range * range) continue;
          if (s.arc < 3) { let da = Math.atan2(dy, dx) - t.aim; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > s.arc) continue; }
          this.setBurn(e, s.burn * t.dmgBuff * (1 + this.mods.magic), s.burnT, s, t.dmgBuff);
          this.damage(e, this.dmgOf(t, s.dmg), 'magic'); hit++;
        }
        this.ev({ k: 'flame', t, x: t.x, y: t.y - t.def.mz, a: t.aim, r: range, ring: s.arc >= 3 });
      } else if (kind === 'support') {
        const save = t.mode; t.mode = 'strong'; const st = this.pick(t, range); t.mode = save;
        if (st) { this.damage(st, s.smite * (1 + this.mods.dot), 'true'); this.ev({ k: 'smite', t, x: st.x, y: st.y - (st.def.flying ? 30 : 0) }); }
      }
    }
    this.src = null;
  }
  stepProjs(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (p.k === 'bolt') {
        if (p.tg && !p.tg.dead) { p.tx = p.tg.x; p.ty = p.tg.y - (p.tg.def.flying ? 34 : 14); }
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), v = p.sp * dt;
        p.a = Math.atan2(dy, dx);
        if (d <= v + 4) {
          this.projs.splice(i, 1);
          const e = p.tg; if (!e || e.dead) continue;
          const s = p.s; let dmg = p.dmg, crit = false, opt = null;
          if (s.crit && this.rng() < s.crit) { dmg *= s.critMul; crit = true; opt = { ignoreArmor: true, crit: true }; }
          if (s.vuln) { e.vuln = Math.max(e.vuln, s.vuln); e.vulnT = Math.max(e.vulnT, s.vulnT); }
          if (s.slow) this.applySlow(e, s.slow, s.slowT);
          this.ev({ k: 'hit', fx: p.fx, x: e.x, y: p.ty, crit });
          this.src = p.t; this.damage(e, dmg, p.t.def.dtype, opt);
          if (p.splash) for (const o of this.enemies) if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < p.splash) { this.damage(o, dmg * 0.5, p.t.def.dtype); if (s.slow) this.applySlow(o, s.slow, s.slowT); }
          this.src = null;
        } else { p.x += (dx / d) * v; p.y += (dy / d) * v; }
      } else {
        p.life -= dt; const u = 1 - Math.max(0, p.life) / p.ft;
        p.x = p.sx + (p.tx - p.sx) * u; p.y = p.sy + (p.ty - p.sy) * u - Math.sin(u * Math.PI) * 70;
        if (p.life <= 0) { this.projs.splice(i, 1); this.src = p.t; this.blast = { x: p.tx, y: p.ty }; this.land(p); this.src = null; this.blast = null; }
      }
    }
  }
  land(p) {
    const s = p.s, t = p.t;
    if (p.cloud) { this.clouds.push({ x: p.tx, y: p.ty, r: s.radius, t: s.cloudT, tick: 0, s, mul: t.dmgBuff, owner: t }); this.ev({ k: 'boom', x: p.tx, y: p.ty, r: s.radius, fx: 'poison' }); return; }
    const air = s.air ?? t.def.air, r = s.radius;
    this.ev({ k: 'boom', x: p.tx, y: p.ty, r, fx: p.fx });
    for (const e of this.enemies) {
      if (e.dead || (e.def.flying && !air)) continue;
      const d = Math.hypot(e.x - p.tx, e.y - p.ty); if (d > r + e.def.radius * 0.5) continue;
      if (s.slow) this.applySlow(e, s.slow, s.slowT);
      if (s.freeze && this.rng() < s.freeze) { this.applyStun(e, s.freezeT); e.frozenT = s.freezeT; }
      if (s.vuln) { e.vuln = Math.max(e.vuln, s.vuln); e.vulnT = Math.max(e.vulnT, s.vulnT); }
      if (s.stun && this.rng() < 0.6) this.applyStun(e, s.stun);
      if (s.shred) { e.shred = Math.max(e.shred, s.shred); e.shredT = Math.max(e.shredT, s.shredT); }
      this.damage(e, p.dmg * (d < r * 0.5 ? 1 : 0.7), t.def.dtype);
    }
  }
  stepClouds(dt) {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]; c.t -= dt; c.tick -= dt;
      if (c.tick <= 0) {
        c.tick = 0.4; const s = c.s, dps = s.dps * c.mul * (1 + this.mods.dot);
        for (const e of this.enemies) {
          if (e.dead || e.def.flying || Math.hypot(e.x - c.x, e.y - c.y) > c.r + 6) continue;
          if (dps >= e.poison || e.poisonT <= 0) e.poison = dps; e.poisonT = Math.max(e.poisonT, s.dotT); if (c.owner) e.poisonBy = c.owner;
          if (s.shred) { e.shred = Math.max(e.shred, s.shred); e.shredT = Math.max(e.shredT, s.shredT); }
          if (s.plague) { e.plague = s; e.plagueMul = c.mul; }
        }
      }
      if (c.t <= 0) this.clouds.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------ spells
  spellScale() { return 1 + this.level.id * 0.1; }
  spellReady(id) { return !this.rules.noSpells && SPELLS[id].unlock <= this.unlock && this.spellCd[id] <= 0 && (this.state === 'run' || this.state === 'prep'); }
  cast(id, x, y) {
    if (!this.spellReady(id)) return false;
    const sp = SPELLS[id];
    this.stats.casts = (this.stats.casts || 0) + 1;
    if (id === 'meteor') this.meteors.push({ x, y, t: sp.delay, r: sp.radius, dmg: sp.dmg * (1 + this.mods.spell) * this.spellScale() });
    else if (id === 'reinforce') {
      const near = nearestOnPaths(this.paths, x, y); if (near.dist > 90) return false;
      for (let i = 0; i < sp.n; i++) {
        const hp = sp.hp * (1 + this.mods.spell) * this.spellScale();
        this.soldiers.push({ uid: UID++, owner: null, x: near.x + (i ? 12 : -12), y: near.y - 30, home: { x: near.x + (i ? 13 : -13), y: near.y + (i ? 6 : -6) }, hp, maxhp: hp, dmg: sp.dmg * this.spellScale(), armor: 0.1, selfHeal: 0, sprite: 'u_militia', life: sp.life, target: null, atk: 0, dead: false, face: 1, hitT: 0, slot: i });
      }
      this.ev({ k: 'reinforce', x: near.x, y: near.y });
    } else if (id === 'horn') { this.hornT = sp.t; this.ev({ k: 'horn' }); }
    this.spellCd[id] = sp.cd * (1 - this.mods.cd);
    return true;
  }
  stepSpells(dt) {
    for (const k in this.spellCd) if (this.spellCd[k] > 0 && this.state === 'run') this.spellCd[k] -= dt;
    if (this.hornT > 0) this.hornT -= dt;
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]; m.t -= dt;
      if (m.t <= 0) {
        this.meteors.splice(i, 1); this.ev({ k: 'boom', x: m.x, y: m.y, r: m.r, fx: 'meteor' }); this.blast = m; this.blastBy = 'meteor';
        for (const e of this.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - m.x, e.y - m.y); if (d < m.r + e.def.radius) { this.damage(e, m.dmg * (e.def.boss ? 2 : 1) * (d < m.r * 0.5 ? 1 : 0.65), 'true'); if (!e.dead) this.setBurn(e, m.dmg * 0.06, 3); } }
        this.blast = null; this.blastBy = '';
      }
    }
  }

  // ------------------------------------------------------------------ main step
  step(dt) {
    if (this.state === 'won' || this.state === 'lost') return;
    // previous positions: the renderer draws between the last two steps so motion stays smooth above 60 Hz
    for (const e of this.enemies) { e.px = e.x; e.py = e.y; } for (const s of this.soldiers) { s.px = s.x; s.py = s.y; } for (const p of this.projs) { p.px = p.x; p.py = p.y; }
    if (this.state === 'prep') { this.stepSoldiers(dt); return; }
    this.time += dt;
    while (this.pending.length && this.pending[this.pending.length - 1].t <= this.time) { const p = this.pending.pop(); this.spawn(p.type, p.path); }
    this.stepEnemies(dt);
    if (this.state === 'lost') return;
    this.stepSoldiers(dt);
    this.stepTowers(dt);
    this.stepProjs(dt);
    this.stepClouds(dt);
    this.stepSpells(dt);
    const clear = !this.pending.length && !this.enemies.length;
    if (this.wave + 1 < this.totalWaves) {
      if (clear && this.nextWaveT - this.time > 5) this.nextWaveT = this.time + 5;
      if (this.time >= this.nextWaveT) this.launch();
    } else if (clear) { this.state = 'won'; this.ev({ k: 'won' }); }
  }
  stars() { const f = this.lives / this.maxLives; return this.state !== 'won' ? 0 : f >= 0.9 ? 3 : f >= 0.45 ? 2 : 1; }
  heroKills() { return this.heroStats.kills + this.heroShooter.kills; }
  // Daily Challenge score: finishing matters most, then lives kept, then kills and thrift.
  // A win also earns a speed bonus, so calling waves early is how good players pull ahead.
  dailyScore() { const won = this.state === 'won'; return Math.round((won ? 1500 + Math.max(0, 600 - this.time) * 4 : 0) + Math.max(0, this.wave + (this.state === 'lost' ? 0 : 1)) * 60 + this.lives * 120 + this.stats.kills * 2 + this.gold / 5); }
  score() { return Math.max(0, (this.wave + (this.state === 'lost' ? 0 : 1)) * 100 + this.stats.kills); }
}
