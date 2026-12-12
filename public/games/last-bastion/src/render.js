// Last Bastion renderer: pre-rendered level backdrop + per-frame entities, effects and particles (Canvas 2D).
import { BIOMES } from './data/levels.js';
import { ENEMIES } from './data/enemies.js';
import { HALF_W, W, H, posAt, distToPaths, mulberry32 } from './engine/path.js';

export const IMG = {};
export const SPRITES = ['t_archer', 't_cannon', 't_mage', 't_frost', 't_storm', 't_poison', 't_barracks', 't_ballista', 't_flame', 't_shrine',
  'e_goblin', 'e_wolf', 'e_orc', 'e_shieldorc', 'e_skeleton', 'e_slime', 'e_spider', 'e_troll', 'e_shaman', 'e_necro', 'e_wraith', 'e_knight', 'e_ogre', 'e_golem', 'e_imp', 'e_ratling',
  'e_bat', 'e_harpy', 'e_gargoyle', 'e_wyvern', 'b_warlord', 'b_lich', 'b_dragon', 'b_treant', 'b_demonking', 'e_hellhound', 'e_demon', 'e_warlock', 'e_fiend', 'u_soldier', 'u_knight', 'u_militia', 'u_hero', 'u_hero_atk', 'u_ranger', 'u_ranger_atk', 'u_mage', 'u_mage_atk',
  'p_obelisk', 'p_thorns', 'p_bones', 'p_darkcrystal',
  ...['archer', 'cannon', 'barracks', 'mage', 'frost', 'poison', 'ballista', 'storm', 'flame', 'shrine'].flatMap((t) => [`m_${t}_0`, `m_${t}_1`]),
  'p_oak', 'p_pine', 'p_bush', 'p_rock', 'p_snowpine', 'p_icerock', 'p_deadtree', 'p_lavarock', 'p_mushroom', 'p_swamptree', 'p_ruin', 'p_plot', 'p_gate', 'p_cave'];
export const JPGS = ['bg_title', 'bg_map5', 'tex_grass', 'tex_snow', 'tex_ash', 'tex_swamp', 'tex_dread', 'tex_path'];
export function loadAssets(onProgress) {
  const all = [...SPRITES.map((s) => [s, `sprites/${s}.png`]), ...JPGS.map((s) => [s, `sprites/${s}.jpg`])];
  let done = 0;
  return Promise.all(all.map(([id, src]) => new Promise((res) => {
    const im = new Image(); im.onload = im.onerror = () => { done++; onProgress && onProgress(done / all.length); res(); }; im.src = src; IMG[id] = im;
  })));
}

const TOWER_H = { archer: 104, cannon: 96, mage: 118, frost: 104, storm: 116, poison: 112, barracks: 96, ballista: 100, flame: 104, shrine: 106 };
const PROP_H = { p_oak: 104, p_pine: 118, p_bush: 44, p_rock: 50, p_snowpine: 122, p_icerock: 58, p_deadtree: 104, p_lavarock: 56, p_mushroom: 62, p_swamptree: 112, p_ruin: 74, p_obelisk: 100, p_thorns: 72, p_bones: 54, p_darkcrystal: 62 };
// Mirror a texture into a 2x2 tile so it repeats without seams.
function seamless(im, size) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d');
  for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.save(); g.translate(fx ? size * 2 : 0, fy ? size * 2 : 0); g.scale(fx ? -1 : 1, fy ? -1 : 1); g.drawImage(im, 0, 0, size, size); g.restore(); }
  return c;
}
const KICK = { cannon: 7, ballista: 6, archer: 2, mage: 1.5, frost: 1.5, poison: 3, storm: 2 };
const FLASH = { mage: '#d8baff', frost: '#cdf5ff', storm: '#fff7b8', poison: '#c8ffa8', flame: '#ffd27a', shrine: '#fff2a8' };
const GLOWS = { mage: 'rgba(185,140,255,', frost: 'rgba(160,232,255,', storm: 'rgba(255,238,120,', poison: 'rgba(140,255,110,', flame: 'rgba(255,150,60,', shrine: 'rgba(255,233,160,' };
const ES = 1.22; // on-screen enemy size multiplier
const tintCache = new Map();
function tinted(id, color, alpha) {
  const key = id + color + alpha; let c = tintCache.get(key);
  if (!c) {
    const im = IMG[id]; c = document.createElement('canvas'); c.width = im.width || 1; c.height = im.height || 1;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    tintCache.set(key, c);
  }
  return c;
}
const ok = (im) => im && im.complete && im.naturalWidth > 0;

export class Renderer {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.parts = []; this.fx = []; this.texts = []; this.shake = 0; this.flash = 0; this.flashCol = '#f00'; this.t = 0; this.banner = null;
    this.bg = null; this.over = []; this.amb = []; this.biome = ''; this.decals = [];
  }
  reset() { this.decals.length = 0; this.parts.length = 0; this.fx.length = 0; this.texts.length = 0; this.shake = 0; this.flash = 0; this.banner = null; }

  // ---------------------------------------------------------------- backdrop
  buildLevel(world) {
    const L = world.level, biome = BIOMES[L.biome];
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const rng = mulberry32(L.id * 77 + 5);
    const tex = IMG[biome.tex];
    if (ok(tex)) g.fillStyle = g.createPattern(seamless(tex, 400), 'repeat'); else g.fillStyle = biome.tint;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) { // break up the tiling with soft light/dark blotches
      const x = rng() * W, y = rng() * H, r = 70 + rng() * 170, gr = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = rng() < 0.55; gr.addColorStop(0, dark ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // roads
    const trace = (p) => { g.beginPath(); g.moveTo(p.xs[0], p.ys[0]); for (let i = 2; i < p.n; i += 2) g.lineTo(p.xs[i], p.ys[i]); g.lineTo(p.xs[p.n - 1], p.ys[p.n - 1]); };
    g.lineJoin = g.lineCap = 'round';
    for (const p of world.paths) { trace(p); g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = HALF_W * 2 + 22; g.stroke(); }
    for (const p of world.paths) { trace(p); g.strokeStyle = biome.edge; g.lineWidth = HALF_W * 2 + 10; g.stroke(); }
    const pt = IMG.tex_path;
    for (const p of world.paths) {
      trace(p);
      if (ok(pt)) g.strokeStyle = g.createPattern(seamless(pt, 256), 'repeat'); else g.strokeStyle = '#a98a5c';
      g.lineWidth = HALF_W * 2; g.stroke();
    }
    if (L.biome !== 'greenwood') { for (const p of world.paths) { trace(p); g.strokeStyle = L.biome === 'frostpeak' ? 'rgba(220,235,255,0.30)' : L.biome === 'ashlands' ? 'rgba(30,10,10,0.42)' : L.biome === 'dreadmarch' ? 'rgba(40,20,60,0.5)' : 'rgba(20,50,40,0.36)'; g.lineWidth = HALF_W * 2; g.stroke(); } }
    for (const p of world.paths) { trace(p); g.strokeStyle = 'rgba(255,240,200,0.10)'; g.lineWidth = HALF_W * 0.9; g.stroke(); }
    // scenery
    const props = [];
    for (let tries = 0; tries < 900 && props.length < 64; tries++) {
      const id = biome.props[(rng() * biome.props.length) | 0], x = 20 + rng() * (W - 40), y = 70 + rng() * (H - 80);
      const big = PROP_H[id] > 80;
      if (distToPaths(world.paths, x, y) < HALF_W + (big ? 46 : 30)) continue;
      if (world.plots.some((q) => Math.hypot(q.x - x, q.y - y) < (big ? 78 : 56))) continue;
      if (props.some((q) => Math.hypot(q.x - x, q.y - y) < (big ? 54 : 40))) continue;
      props.push({ id, x, y, s: 0.82 + rng() * 0.36, flip: rng() < 0.5 });
    }
    props.sort((a, b) => a.y - b.y);
    for (const q of props) {
      const im = IMG[q.id]; if (!ok(im)) continue;
      const h = PROP_H[q.id] * q.s, w = h * im.width / im.height;
      g.fillStyle = 'rgba(0,0,0,0.26)'; g.beginPath(); g.ellipse(q.x, q.y, w * 0.36, w * 0.13, 0, 0, 7); g.fill();
      g.save(); g.translate(q.x, q.y); if (q.flip) g.scale(-1, 1); g.drawImage(im, -w / 2, -h * 0.96, w, h); g.restore();
    }
    // vignette + biome haze
    g.fillStyle = biome.fog; g.fillRect(0, 0, W, H);
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    this.bg = c;
    // overlay structures (drawn above walkers so they emerge from / vanish into them)
    this.over = []; const o = { x: 0, y: 0, dx: 0, dy: 0 }; const seen = [];
    for (const p of world.paths) {
      posAt(p, 0, o);
      const fromBottom = o.dy < -0.5 && o.y > H - 20;
      posAt(p, Math.min(96, p.total), o);
      if (!fromBottom && !seen.some((s) => Math.hypot(s.x - o.x, s.y - o.y) < 60)) { this.over.push({ id: 'p_cave', x: o.x, y: o.y + 34, h: 128 }); seen.push({ x: o.x, y: o.y }); }
      posAt(p, p.total - 74, o);
      if (!seen.some((s) => Math.hypot(s.x - o.x, s.y - o.y) < 60)) { this.over.push({ id: 'p_gate', x: o.x, y: o.y + 44, h: 150 }); seen.push({ x: o.x, y: o.y }); }
    }
    this.over.sort((a, b) => a.y - b.y);
    // ambient life: drifting pollen, fireflies, snowfall, rising embers
    this.biome = L.biome; this.amb = [];
    const n = { greenwood: 26, gloomfen: 34, frostpeak: 110, ashlands: 60, dreadmarch: 50 }[L.biome] || 0;
    for (let i = 0; i < n; i++) this.amb.push({ x: Math.random() * W, y: Math.random() * H, p: Math.random() * 6.28, s: 0.5 + Math.random(), v: 0.6 + Math.random() * 0.8 });
  }

  // ---------------------------------------------------------------- effects
  puff(x, y, n, col, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = (o.sp || 60) * (0.3 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), life: 0, max: (o.life || 0.5) * (0.6 + Math.random() * 0.6), size: (o.size || 4) * (0.6 + Math.random() * 0.8), col, grav: o.grav ?? 0, add: !!o.add, grow: o.grow || 0 });
    }
  }
  glow(x, y, r, col, max = 0.14) { this.fx.push({ k: 'glow', x, y, r, col, t: 0, max }); }
  decal(x, y, r, col, max, a = 0.5) { if (this.decals.length > 60) this.decals.shift(); this.decals.push({ x, y, r, col, t: 0, max, a }); }
  // a short directional burst (muzzle blast, impact sparks)
  burst(x, y, a, spread, n, col, o = {}) {
    for (let i = 0; i < n; i++) { const an = a + (Math.random() - 0.5) * spread, sp = (o.sp || 160) * (0.4 + Math.random() * 0.8); this.parts.push({ x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * 0.8, life: 0, max: (o.life || 0.3) * (0.6 + Math.random() * 0.7), size: (o.size || 3) * (0.6 + Math.random() * 0.8), col, grav: o.grav ?? 0, add: o.add !== false, grow: o.grow || 0, ramp: o.ramp }); }
  }
  text(x, y, s, col = '#ffe07a', size = 16) { this.texts.push({ x, y, s, col, size, life: 0, max: 1.1 }); }
  consume(world, sfx, hooks) {
    const ev = world.events;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i]; sfx.x = e.x;
      switch (e.k) {
        case 'vet': { const c = ['#e09a5a', '#e6edf5', '#ffd84a'][e.rank - 1]; this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 54, t: 0, max: 0.6, col: c }); this.puff(e.x, e.y - 50, 12, c, { sp: 100, up: 50, add: true }); this.text(e.x, e.y - 70, ['Bronze', 'Silver', 'Gold'][e.rank - 1] + ' veteran!', c, 17); sfx('vet', e.rank); break; }
        case 'build': this.puff(e.x, e.y, 16, '#d8c7a0', { sp: 90, size: 7, life: 0.6 }); sfx('build'); break;
        case 'upgrade': this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 60, t: 0, max: 0.5, col: e.spec ? '#ffd86b' : '#9fe7ff' }); this.puff(e.x, e.y - 40, 14, e.spec ? '#ffd86b' : '#bfefff', { sp: 110, up: 40, add: true }); sfx(e.spec ? 'spec' : 'upgrade'); break;
        case 'sell': this.puff(e.x, e.y - 20, 12, '#ffd24a', { sp: 120, up: 60, grav: 300 }); sfx('coin'); break;
        case 'shot': {
          const t = e.t, mx = e.x, my = e.y - (t ? t.def.mz : 50), a = e.a || 0, ca = Math.cos(a), sa = Math.sin(a);
          if (t) t.flash = 1;
          if (e.fx === 'cannon') { this.glow(mx + ca * 18, my + sa * 9, 44, '#ffb347', 0.16); this.burst(mx + ca * 16, my + sa * 8, a, 0.7, 12, '#ffd27a', { sp: 260, size: 4, life: 0.22 }); this.burst(mx + ca * 14, my + sa * 7, a, 1.3, 7, '#6a625a', { sp: 70, size: 7, life: 0.8, grow: 16, add: false, grav: -30 }); this.shake = Math.max(this.shake, 1.8); }
          else if (e.fx === 'archer') { this.burst(mx + ca * 8, my + sa * 4, a, 0.5, 3, '#fff6d8', { sp: 120, size: 2, life: 0.16 }); }
          else if (e.fx === 'mage') { this.glow(mx, my, 34, '#b98cff', 0.2); this.burst(mx, my, 0, 6.3, 8, '#d8baff', { sp: 90, size: 3, life: 0.35 }); this.fx.push({ k: 'ring', x: mx, y: my, r: 22, t: 0, max: 0.25, col: '#c79bff' }); }
          else if (e.fx === 'frost') { this.glow(mx, my, 36, '#9fe8ff', 0.2); this.burst(mx, my, 0, 6.3, 9, '#e6fbff', { sp: 100, size: 2.5, life: 0.4 }); }
          else if (e.fx === 'poison') { this.glow(mx, my, 28, '#8dff6a', 0.18); this.burst(mx, my, -1.57, 1.6, 6, '#a6ff7a', { sp: 90, size: 3, life: 0.4, grav: 320, add: false }); }
          sfx('shot_' + e.fx); break;
        }
        case 'hit': if (e.crit) { this.text(e.x, e.y - 18, 'CRIT!', '#ff7a4a', 17); this.glow(e.x, e.y, 30, '#ffb07a', 0.16); this.burst(e.x, e.y, 0, 6.3, 8, '#ffd0a0', { sp: 200, size: 2.6, life: 0.25 }); } if (e.fx === 'mage') { this.glow(e.x, e.y, 26, '#c79bff', 0.16); this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 20, t: 0, max: 0.22, col: '#d8baff' }); this.puff(e.x, e.y, 7, '#c79bff', { sp: 90, size: 3, life: 0.3, add: true }); } else this.puff(e.x, e.y, 3, '#fff1c2', { sp: 80, size: 2.6, life: 0.2 }); break;
        case 'boom': {
          const col = { cannon: '#ffb347', frost: '#a8ecff', poison: '#7dff6a', meteor: '#ff7b2e', fire: '#ff9a3c' }[e.fx] || '#ffb347';
          this.fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, t: 0, max: e.fx === 'meteor' ? 0.55 : 0.35, col, fill: true });
          this.puff(e.x, e.y, e.fx === 'meteor' ? 40 : 14, col, { sp: e.r * 2.2, size: e.fx === 'meteor' ? 9 : 5, life: 0.5, add: e.fx !== 'cannon' });
          if (e.fx === 'cannon' || e.fx === 'meteor') {
            const big = e.fx === 'meteor';
            this.puff(e.x, e.y, big ? 14 : 8, '#4a4038', { sp: 60, size: 8, life: 0.9, grow: 16 }); this.shake = Math.max(this.shake, big ? 10 : 3.2);
            this.burst(e.x, e.y - 4, -1.57, 2.6, big ? 26 : 12, '#7a5a3a', { sp: big ? 380 : 260, size: 3.2, life: 0.7, grav: 700, add: false }); // flying dirt
            this.glow(e.x, e.y - 6, e.r * 1.5, big ? '#ffd9a0' : '#ffcf8a', big ? 0.3 : 0.16); this.decal(e.x, e.y, e.r * (big ? 0.95 : 0.7), 'rgba(20,12,8,', big ? 14 : 7);
            if (big) { this.fx.push({ k: 'pillar', x: e.x, y: e.y, t: 0, max: 0.5 }); this.burst(e.x, e.y - 10, -1.57, 1.2, 30, '#ffb04a', { sp: 420, size: 6, life: 0.6, ramp: 'fire' }); }
          } else if (e.fx === 'frost') { this.decal(e.x, e.y, e.r * 0.85, 'rgba(190,240,255,', 2.4, 0.2); this.fx.push({ k: 'shards', x: e.x, y: e.y, r: e.r, t: 0, max: 0.4, seed: Math.random() * 9 }); this.glow(e.x, e.y, e.r * 1.3, '#bff3ff', 0.2); }
          else if (e.fx === 'poison') { this.burst(e.x, e.y - 4, -1.57, 2.8, 12, '#8dff6a', { sp: 200, size: 3.5, life: 0.5, grav: 600, add: false }); this.glow(e.x, e.y, e.r, '#8dff6a', 0.2); }
          else if (e.fx === 'fire') { this.burst(e.x, e.y - 6, -1.57, 6.3, 22, '#ffb04a', { sp: 220, size: 6, life: 0.55, ramp: 'fire' }); this.decal(e.x, e.y, e.r * 0.6, 'rgba(20,12,8,', 5); }
          sfx('boom_' + (e.fx || 'cannon')); if (e.fx === 'meteor' && hooks.impact) hooks.impact(); break;
        }
        case 'zap': {
          this.fx.push({ k: 'zap', pts: e.pts, t: 0, max: e.big ? 0.26 : 0.18, big: e.big, seed: Math.random() * 99 }); if (e.t) e.t.flash = 1;
          this.glow(e.pts[0].x, e.pts[0].y, e.big ? 60 : 40, '#fff3a0', 0.2);
          for (let j = 1; j < e.pts.length; j++) { const q = e.pts[j]; this.glow(q.x, q.y, e.big ? 46 : 26, '#fff7b8', 0.16); this.burst(q.x, q.y, 0, 6.3, e.big ? 10 : 5, '#fff3a0', { sp: 170, size: 2.4, life: 0.25 }); }
          if (e.big) { this.shake = Math.max(this.shake, 3); this.decal(e.pts[1].x, e.pts[1].y + 12, 22, 'rgba(20,12,8,', 4); }
          sfx('zap'); break;
        }
        case 'beam': this.fx.push({ k: 'beam', x: e.x, y: e.y, tx: e.tx, ty: e.ty, w: e.w, t: 0, max: 0.14 }); if (e.t) e.t.flash = 0.6; this.glow(e.x, e.y, 18 + e.w * 8, '#c79bff', 0.14); this.glow(e.tx, e.ty, 10 + e.w * 9, '#e2c8ff', 0.14); if (Math.random() < 0.5) this.burst(e.tx, e.ty, 0, 6.3, 2 + (e.w | 0), '#e2c8ff', { sp: 120, size: 2.5, life: 0.3 }); sfx('beam'); break;
        case 'bolt': {
          this.fx.push({ k: 'bolt', x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 0, max: 0.2 }); if (e.t) e.t.flash = 1;
          const ca = Math.cos(e.a || 0), sa = Math.sin(e.a || 0);
          this.burst(e.x + ca * 14, e.y + sa * 7, e.a || 0, 0.9, 6, '#e8dcc0', { sp: 150, size: 3, life: 0.3, add: false }); this.shake = Math.max(this.shake, 1.2);
          for (const h of e.hits || []) { this.burst(h.x, h.y, e.a || 0, 1.4, 7, '#fff1c2', { sp: 240, size: 2.6, life: 0.25 }); this.glow(h.x, h.y, 22, '#fff1c2', 0.12); }
          sfx('shot_ballista'); break;
        }
        case 'flame': {
          const n = e.ring ? 16 : 9; if (e.t) e.t.flash = Math.max(e.t.flash || 0, 0.5);
          for (let j = 0; j < n; j++) { const a = e.ring ? Math.random() * 6.283 : e.a + (Math.random() - 0.5) * 0.85, sp = e.r * (1.5 + Math.random() * 1.1); this.parts.push({ x: e.x + Math.cos(a) * 10, y: e.y + 6 + Math.sin(a) * 5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.82, life: 0, max: 0.5 + Math.random() * 0.2, size: 4 + Math.random() * 5, col: '#ffb04a', grav: -60, add: true, grow: 13, ramp: 'fire' }); }
          this.glow(e.x + Math.cos(e.a) * (e.ring ? 0 : e.r * 0.45), e.y + 10 + Math.sin(e.a) * (e.ring ? 0 : e.r * 0.4), e.r * (e.ring ? 1.1 : 0.7), '#ff9a3c', 0.3);
          sfx('flame'); break;
        }
        case 'smite': this.fx.push({ k: 'smite', x: e.x, y: e.y, t: 0, max: 0.4 }); this.puff(e.x, e.y, 16, '#fff2a8', { sp: 130, add: true }); this.glow(e.x, e.y, 60, '#fff2a8', 0.3); this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 44, t: 0, max: 0.35, col: '#fff2a8' }); if (e.t) { e.t.flash = 1; this.glow(e.t.x, e.t.y - e.t.def.mz, 44, '#fff2a8', 0.3); } sfx('smite'); break;
        case 'boss': this.banner = { s: e.name.toUpperCase(), t: 0, boss: true, small: true }; sfx('bosshorn'); if (hooks.duck) hooks.duck(2200); break;
        case 'rally': this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 34, t: 0, max: 0.4, col: '#9fd0ff' }); sfx('click'); break;
        case 'die': {
          if (!e.boss) this.fx.push({ k: 'ghost', type: e.type, x: e.x, y: e.y, face: e.face, t: 0, max: 0.34 });
          const big = e.boss ? 60 : 12; this.puff(e.x, e.y - (e.flying ? 30 : 10), big, e.boss ? '#ffcf6b' : '#e9e2d0', { sp: e.boss ? 260 : 90, size: e.boss ? 10 : 5, life: e.boss ? 1 : 0.45, add: !!e.boss });
          this.puff(e.x, e.y - 8, 5, '#9a2f2f', { sp: 70, size: 3, grav: 260, life: 0.5 });
          if (e.gold) this.text(e.x, e.y - 26, '+' + e.gold, '#ffd94a', e.boss ? 26 : 14);
          if (e.boss) { this.shake = 14; this.flash = 0.5; this.flashCol = '#fff4c8'; }
          sfx(e.boss ? 'bossdie' : 'die'); if (hooks.kill) hooks.kill(e); break;
        }
        case 'cleave': this.fx.push({ k: 'slash', x: e.x, y: e.y - 16, face: e.face, t: 0, max: 0.18 }); sfx('swing'); break;
        case 'herodie': this.puff(e.x, e.y - 20, 24, '#ffe9a0', { sp: 140, add: true, life: 0.8 }); this.text(e.x, e.y - 60, 'Commander down!', '#ff8a6a', 18); sfx('sdie'); hooks.toast('Your Commander has fallen and will return in 14 seconds'); break;
        case 'herospawn': this.fx.push({ k: 'smite', x: e.x, y: e.y, t: 0, max: 0.5 }); this.puff(e.x, e.y - 20, 20, '#ffe9a0', { sp: 120, add: true }); sfx('reinforce'); break;
        case 'heroshot': this.glow(e.x, e.y, e.fx === 'mage' ? 30 : 14, e.fx === 'mage' ? '#8fd0ff' : '#fff1c2', 0.16); sfx('shot_' + e.fx); break;
        case 'boon': this.flash = 0.35; this.flashCol = '#ffe9a0'; sfx('spec'); break;
        case 'sdie': this.puff(e.x, e.y - 10, 8, '#c9d6ff', { sp: 70 }); sfx('sdie'); break;
        case 'clang': if (Math.random() < 0.5) this.puff(e.x, e.y - 14, 2, '#fff', { sp: 60, size: 2.5, life: 0.2 }); sfx('clang'); break;
        case 'heal': this.text(e.x, e.y - 24, '+', '#7dff8a', 16); break;
        case 'ward': this.fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, t: 0, max: 0.6, col: '#c08cff' }); this.glow(e.x, e.y - 20, 50, '#c08cff', 0.3); sfx('summon'); break;
        case 'wardbreak': this.burst(e.x, e.y - 20, 0, 6.3, 10, '#d8baff', { sp: 180, size: 3, life: 0.35 }); break;
        case 'healcast': this.fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, t: 0, max: 0.6, col: '#6dff8f' }); sfx('heal'); break;
        case 'summon': this.puff(e.x, e.y - 10, 16, '#b06bff', { sp: 80, add: true }); sfx('summon'); break;
        case 'warcry': this.fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, t: 0, max: 0.7, col: '#ff5a3c' }); this.text(e.x, e.y - 110, 'WAR CRY!', '#ff6a4a', 22); sfx('warcry'); break;
        case 'enrage': this.text(e.x, e.y - 120, 'ENRAGED!', '#ff3b2e', 26); this.shake = 8; sfx('warcry'); break;
        case 'disable': this.fx.push({ k: 'beam', x: e.from.x, y: e.from.y - 60, tx: e.x, ty: e.y - 40, w: 2, t: 0, max: 0.45, col: e.fx === 'fire' ? '#ff7a2e' : e.fx === 'roots' ? '#7a5a2e' : '#8cff9a' }); this.text(e.x, e.y - 100, e.fx === 'fire' ? 'BURNING!' : e.fx === 'roots' ? 'ENTANGLED!' : 'CURSED!', '#ff8a6a', 16); sfx('disable'); break;
        case 'leak': this.flash = 0.45; this.flashCol = '#ff2a2a'; this.shake = Math.max(this.shake, 6); this.text(e.x, Math.min(H - 40, Math.max(60, e.y)) - 30, '-' + e.n + ' ♥', '#ff5a5a', 22); sfx('leak'); break;
        case 'steal': if (e.n) hooks.toast(`A thief stole ${e.n} gold!`); break;
        case 'bonus': hooks.toast(`${e.label || 'Early wave bonus'} +${e.n} gold`); sfx('coin'); break;
        case 'wave': this.banner = { s: e.boss ? 'BOSS WAVE' : 'WAVE ' + (e.n + 1), t: 0, boss: e.boss }; sfx(e.boss ? 'bosshorn' : 'wave'); hooks.wave(e); break;
        case 'reinforce': this.puff(e.x, e.y, 18, '#cfe4ff', { sp: 100, add: true }); sfx('reinforce'); break;
        case 'horn': this.flash = 0.4; this.flashCol = '#ffe9a0'; sfx('bosshorn'); break;
        case 'won': hooks.end(true); break;
        case 'lost': hooks.end(false); break;
      }
    }
    ev.length = 0;
  }

  // ---------------------------------------------------------------- frame
  draw(world, ui, dt) {
    const g = this.ctx; this.t += dt; this.fdt = dt;
    g.save();
    if (this.shake > 0.3) { g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake); this.shake *= Math.pow(0.002, dt); } else this.shake = 0;
    if (this.bg) g.drawImage(this.bg, 0, 0);
    // build sites
    const plotIm = IMG.p_plot;
    for (const p of world.plots) {
      if (p.tower) continue;
      const hot = ui.hoverPlot === p.i || ui.selPlot === p.i, w = 62, h = ok(plotIm) ? w * plotIm.height / plotIm.width : 40;
      if (hot) { g.fillStyle = 'rgba(255,230,140,0.35)'; g.beginPath(); g.ellipse(p.x, p.y + 4, 44, 26, 0, 0, 7); g.fill(); }
      if (ok(plotIm)) g.drawImage(plotIm, p.x - w / 2, p.y - h / 2, w, h);
      if (ui.canAfford && !hot) { g.globalAlpha = 0.25 + 0.2 * Math.sin(this.t * 3 + p.i); g.strokeStyle = '#ffe9a0'; g.lineWidth = 2; g.beginPath(); g.ellipse(p.x, p.y + 2, 36, 21, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
    }
    for (let i = this.decals.length - 1; i >= 0; i--) { const d = this.decals[i]; d.t += dt; if (d.t >= d.max) { this.decals.splice(i, 1); continue; } const al = Math.min(d.a, (d.max - d.t) * 0.5); g.fillStyle = d.col + al + ')'; g.beginPath(); g.ellipse(d.x, d.y, d.r, d.r * 0.6, 0, 0, 7); g.fill(); g.fillStyle = d.col + al * 0.7 + ')'; g.beginPath(); g.ellipse(d.x, d.y, d.r * 0.6, d.r * 0.36, 0, 0, 7); g.fill(); }
    // ground auras / clouds / spell markers
    for (const t of world.towers) if (t.def.kind === 'support') { const r = world.range(t); g.fillStyle = `rgba(255,220,120,${0.045 + 0.02 * Math.sin(this.t * 2)})`; g.beginPath(); g.ellipse(t.x, t.y, r, r * 0.92, 0, 0, 7); g.fill(); }
    for (const c of world.clouds) {
      const a = Math.min(1, c.t) * 0.34;
      for (let k = 0; k < 6; k++) { const an = this.t * 0.6 + k * 1.3 + c.x, rr = c.r * (0.45 + 0.12 * Math.sin(this.t * 2 + k)); g.fillStyle = `rgba(${k % 2 ? 150 : 110},230,90,${a * 0.8})`; g.beginPath(); g.ellipse(c.x + Math.cos(an) * c.r * 0.38, c.y + Math.sin(an * 1.3) * c.r * 0.26, rr, rr * 0.72, 0, 0, 7); g.fill(); }
      if (Math.random() < 0.35) this.parts.push({ x: c.x + (Math.random() - 0.5) * c.r * 1.4, y: c.y + (Math.random() - 0.5) * c.r * 0.8, vx: 0, vy: -26, life: 0, max: 0.8, size: 3.5, col: '#b6ff8a', grav: -10, add: false });
    }
    for (const m of world.meteors) { g.strokeStyle = 'rgba(255,120,40,0.9)'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.ellipse(m.x, m.y, m.r, m.r * 0.8, 0, 0, 7); g.stroke(); g.setLineDash([]); }
    if (ui.rangeAt) { const r = ui.rangeAt; g.fillStyle = 'rgba(255,255,255,0.10)'; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.beginPath(); g.arc(r.x, r.y, r.r, 0, 7); g.fill(); g.stroke(); }
    if (ui.aim) { const a = ui.aim; g.strokeStyle = a.ok ? 'rgba(255,200,80,0.95)' : 'rgba(255,80,80,0.9)'; g.fillStyle = a.ok ? 'rgba(255,170,60,0.18)' : 'rgba(255,60,60,0.15)'; g.lineWidth = 3; g.beginPath(); g.ellipse(a.x, a.y, a.r, a.r * 0.85, 0, 0, 7); g.fill(); g.stroke(); }
    if (ui.inspect && !ui.inspect.dead) { const e = ui.inspect, r = e.def.radius + 12; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2.5; g.setLineDash([6, 5]); g.lineDashOffset = -this.t * 20; g.beginPath(); g.ellipse(e.x, e.y + 1, r, r * 0.5, 0, 0, 7); g.stroke(); g.setLineDash([]); }
    // rally flags
    for (const t of world.towers) if (t.rally && (ui.selPlot === t.plot)) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(t.rally.x, t.rally.y); g.stroke(); g.setLineDash([]); g.fillStyle = '#6fb6ff'; g.strokeStyle = '#123'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(t.rally.x, t.rally.y); g.lineTo(t.rally.x, t.rally.y - 26); g.lineTo(t.rally.x + 16, t.rally.y - 20); g.lineTo(t.rally.x, t.rally.y - 14); g.fill(); g.stroke(); }
    // depth-sorted actors
    const list = [];
    for (const t of world.towers) list.push([t.y + 18, 0, t]);
    for (const s of world.soldiers) list.push([s.y, 1, s]);
    for (const e of world.enemies) if (!e.def.flying) list.push([e.y, 2, e]);
    list.sort((a, b) => a[0] - b[0]);
    for (const [, kind, o] of list) { if (kind === 0) this.drawTower(g, world, o, ui); else if (kind === 1) this.drawSoldier(g, o); else this.drawEnemy(g, o); }
    for (const o of this.over) { const im = IMG[o.id]; if (!ok(im)) continue; const w = o.h * im.width / im.height; g.drawImage(im, o.x - w / 2, o.y - o.h, w, o.h); }
    for (const e of world.enemies) if (e.def.flying) this.drawEnemy(g, e);
    this.drawAmbient(g, dt);
    // projectiles
    for (const p of world.projs) {
      if (p.k === 'bolt') {
        if (p.fx === 'mage') { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(190,120,255,0.9)'; g.beginPath(); g.arc(p.x, p.y, 6, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; if (Math.random() < 0.5) this.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0, max: 0.25, size: 4, col: '#b98cff', grav: 0, add: true }); }
        else { g.save(); g.translate(p.x, p.y); g.rotate(p.a || 0); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-26, 0); g.lineTo(-9, 0); g.stroke(); g.strokeStyle = '#5a3a1c'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-9, 0); g.lineTo(6, 0); g.stroke(); g.fillStyle = '#dfe6ee'; g.beginPath(); g.moveTo(9, 0); g.lineTo(4, -2.6); g.lineTo(4, 2.6); g.fill(); g.restore(); }
      } else {
        const col = p.fx === 'frost' ? '#bff3ff' : p.cloud ? '#7dff6a' : '#2b2b2f';
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(p.sx + (p.tx - p.sx) * (1 - p.life / p.ft), p.sy + 50 + (p.ty - p.sy - 50) * (1 - p.life / p.ft), 6, 3, 0, 0, 7); g.fill();
        g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, p.fx === 'cannon' ? 6.5 : 5, 0, 7); g.fill();
        if (dt > 0) { if (p.fx === 'cannon') this.parts.push({ x: p.x, y: p.y, vx: 0, vy: -8, life: 0, max: 0.45, size: 4, col: '#8a8078', grav: 0, add: false, grow: 7 }); else this.parts.push({ x: p.x + (Math.random() - 0.5) * 5, y: p.y + (Math.random() - 0.5) * 5, vx: 0, vy: 20, life: 0, max: 0.35, size: 2.6, col: p.fx === 'frost' ? '#d8f8ff' : '#9dff7a', grav: 0, add: true }); }
        if (p.fx !== 'cannon') { g.globalCompositeOperation = 'lighter'; g.fillStyle = p.fx === 'frost' ? 'rgba(150,230,255,0.5)' : 'rgba(120,255,100,0.45)'; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
      }
    }
    for (const m of world.meteors) { const u = Math.max(0, m.t) / 0.7, x = m.x + u * 260, y = m.y - u * 520; g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,140,40,0.9)'; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); g.fillStyle = 'rgba(255,240,180,0.95)'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; for (let k = 0; k < 3; k++) this.parts.push({ x: x + Math.random() * 10, y: y - Math.random() * 10, vx: 60, vy: -120, life: 0, max: 0.4, size: 8, col: '#ff7a2e', grav: 0, add: true }); }
    this.drawFx(g, dt);
    // hp bars
    for (const e of world.enemies) {
      if (e.hp >= e.maxhp && !e.def.boss && !(e.shield > 0)) continue;
      const w = e.def.boss ? 90 : Math.max(22, e.def.scale * 0.6), y = e.y - e.def.scale * ES - (e.def.flying ? 40 : 0) - 8, x = e.x - w / 2;
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x - 1, y - 1, w + 2, e.def.boss ? 9 : 6);
      g.fillStyle = e.def.boss ? '#ff4b3a' : e.hp / e.maxhp > 0.5 ? '#6ee04b' : e.hp / e.maxhp > 0.25 ? '#f2c230' : '#ef4a3a'; g.fillRect(x, y, w * Math.max(0, e.hp / e.maxhp), e.def.boss ? 7 : 4);
      if (e.armor - (e.shredT > 0 ? e.shred : 0) > 0.3) { g.fillStyle = '#c9d2dc'; g.fillRect(x - 6, y - 1, 4, 6); }
      if (e.mres > 0.3) { g.fillStyle = '#c59bff'; g.fillRect(x + w + 2, y - 1, 4, 6); }
      if (e.shield > 0) { g.fillStyle = '#d0a8ff'; g.fillRect(x, y - 4, w * Math.min(1, e.shield / (e.maxhp * 0.3)), 2.5); }
    }
    for (const s of world.soldiers) if (s.hp < s.maxhp || s.hero) { const bw = s.hero ? 36 : 22, by2 = s.y - (s.hero ? 66 : 46); g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(s.x - bw / 2 - 1, by2, bw + 2, s.hero ? 6 : 5); g.fillStyle = s.hero ? '#ffd24a' : '#4fb8ff'; g.fillRect(s.x - bw / 2, by2 + 1, bw * Math.max(0, s.hp / s.maxhp), s.hero ? 4 : 3); }
    // floating text
    g.textAlign = 'center';
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]; t.life += dt; if (t.life > t.max) { this.texts.splice(i, 1); continue; }
      g.globalAlpha = Math.min(1, (t.max - t.life) * 3); g.font = `900 ${t.size}px "Trebuchet MS", Verdana, sans-serif`; g.lineWidth = 3.5; g.strokeStyle = 'rgba(20,10,5,0.9)'; const y = t.y - t.life * 34;
      g.strokeText(t.s, t.x, y); g.fillStyle = t.col; g.fillText(t.s, t.x, y);
    }
    g.globalAlpha = 1;
    g.restore();
    if (this.flash > 0) { this.flash -= dt; const a = Math.max(0, this.flash) * 0.9; const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, this.flashCol); g.globalAlpha = a; g.fillStyle = vg; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (world.hornT > 0) { g.strokeStyle = `rgba(255,220,120,${0.35 + 0.2 * Math.sin(this.t * 10)})`; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10); }
    if (this.banner) {
      const b = this.banner; b.t += dt; if (b.t > 2.2) this.banner = null; else {
        const a = Math.min(1, b.t * 4, (2.2 - b.t) * 3), sc = 1 + Math.max(0, 0.25 - b.t) * 2;
        g.save(); g.globalAlpha = a; g.translate(W / 2, 170); g.scale(sc, sc); g.textAlign = 'center'; g.font = `900 ${b.small ? 46 : b.boss ? 64 : 52}px Georgia, "Times New Roman", serif`;
        g.lineWidth = 9; g.strokeStyle = 'rgba(30,14,6,0.92)'; g.strokeText(b.s, 0, 0); const gr = g.createLinearGradient(0, -44, 0, 8); gr.addColorStop(0, b.boss ? '#ffd2b0' : '#fff3c4'); gr.addColorStop(1, b.boss ? '#ff4a2e' : '#f2a93b'); g.fillStyle = gr; g.fillText(b.s, 0, 0); g.restore();
      }
    }
  }

  drawTower(g, world, t, ui) {
    const mi = t.spec >= 0 ? IMG[`m_${t.id}_${t.spec}`] : null, spr = ok(mi) ? `m_${t.id}_${t.spec}` : t.def.sprite;
    const im = IMG[spr]; if (!ok(im)) return;
    const lvl = t.spec >= 0 ? 3 : t.lvl, h = (TOWER_H[t.id] || 100) * (1 + lvl * 0.055), w = h * im.width / im.height;
    const sq = t.recoil > 0 ? t.recoil * 0.05 : 0, by = t.y + 20;
    if (ui.selPlot === t.plot) { g.fillStyle = 'rgba(255,240,170,0.4)'; g.beginPath(); g.ellipse(t.x, t.y + 8, 50, 26, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(t.x, by - 6, w * 0.42, w * 0.16, 0, 0, 7); g.fill();
    if (t.spec >= 0) { g.strokeStyle = `rgba(255,196,70,${0.55 + 0.25 * Math.sin(this.t * 3 + t.x)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(t.x, by - 8, Math.min(58, w * 0.6), Math.min(58, w * 0.6) * 0.42, 0, 0, 7); g.stroke(); }
    const src = t.disabledT > 0 ? tinted(spr, '#20242c', 0.6) : im;
    const kick = t.recoil > 0 ? t.recoil * (KICK[t.id] || 1.5) : 0, kx = -Math.cos(t.aim) * kick, ky = -Math.sin(t.aim) * kick * 0.5;
    g.drawImage(src, t.x + kx - (w * (1 + sq)) / 2, by + ky - h * (1 - sq), w * (1 + sq), h * (1 - sq));
    if (t.flash > 0) { g.globalAlpha = Math.min(1, t.flash) * 0.45; g.drawImage(tinted(spr, FLASH[t.id] || '#ffffff', 0.85), t.x + kx - (w * (1 + sq)) / 2, by + ky - h * (1 - sq), w * (1 + sq), h * (1 - sq)); g.globalAlpha = 1; t.flash -= this.fdt * 7; }
    const gc = GLOWS[t.id];
    if (gc && t.disabledT <= 0) { const gy = t.y - t.def.mz * (1 + lvl * 0.055), pr = 15 + lvl * 2 + 3 * Math.sin(this.t * 3 + t.x) + (t.flash > 0 ? t.flash * 12 : 0); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(t.x, gy, 0, t.x, gy, pr); gr.addColorStop(0, gc + '0.55)'); gr.addColorStop(1, gc + '0)'); g.fillStyle = gr; g.fillRect(t.x - pr, gy - pr, pr * 2, pr * 2); g.globalCompositeOperation = 'source-over';
      if (t.id === 'storm' && Math.random() < 0.05) this.fx.push({ k: 'zap', pts: [{ x: t.x - 8, y: gy }, { x: t.x + (Math.random() - 0.5) * 34, y: gy - 6 + (Math.random() - 0.5) * 26 }], t: 0, max: 0.1, seed: Math.random() * 99, tiny: true });
      if (t.id === 'flame' && Math.random() < 0.2) this.parts.push({ x: t.x + (Math.random() - 0.5) * 10, y: gy, vx: (Math.random() - 0.5) * 14, vy: -40, life: 0, max: 0.6, size: 3, col: '#ffb04a', grav: -30, add: true, ramp: 'fire' });
      if (t.id === 'poison' && Math.random() < 0.05) this.parts.push({ x: t.x + (Math.random() - 0.5) * 12, y: gy, vx: 0, vy: -24, life: 0, max: 0.8, size: 3, col: '#a6ff7a', grav: -8, add: false });
      if (t.id === 'frost' && Math.random() < 0.06) this.parts.push({ x: t.x + (Math.random() - 0.5) * 30, y: gy + (Math.random() - 0.5) * 40, vx: 0, vy: 12, life: 0, max: 0.7, size: 2, col: '#e6fbff', grav: 0, add: true });
      if (t.id === 'shrine' && ((this.t + t.x * 0.013) % 2.6) < this.fdt) this.fx.push({ k: 'ring', x: t.x, y: t.y, r: world.range(t), t: 0, max: 1.1, col: 'rgba(255,225,140,0.9)' }); }
    // rank pips
    for (let k = 0; k <= Math.min(2, lvl); k++) { g.fillStyle = '#2a1a08'; g.beginPath(); g.arc(t.x - 10 + k * 10, by + 2, 4.6, 0, 7); g.fill(); g.fillStyle = t.spec >= 0 ? '#ff9a3c' : '#ffd84a'; g.beginPath(); g.arc(t.x - 10 + k * 10, by + 2, 3.2, 0, 7); g.fill(); }
    if (t.vet > 0) { const vx = t.x - 27, vc = ['#e09a5a', '#e6edf5', '#ffd84a'][t.vet - 1]; g.lineCap = 'round'; g.lineJoin = 'round'; for (const [lw, col] of [[5, '#2a1a08'], [2.4, vc]]) { g.lineWidth = lw; g.strokeStyle = col; for (let k = 0; k < t.vet; k++) { const vy = by + 5 - k * 6; g.beginPath(); g.moveTo(vx - 6, vy); g.lineTo(vx, vy - 5); g.lineTo(vx + 6, vy); g.stroke(); } } g.lineCap = 'butt'; g.lineJoin = 'miter'; }
    if (t.spec >= 0) { g.font = '16px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffe58a'; g.strokeStyle = '#3a2208'; g.lineWidth = 3; g.strokeText('★', t.x + 24, by + 6); g.fillText('★', t.x + 24, by + 6); }
    // "you can afford this" arrow: green = next rank, gold = a mastery. Hidden on the selected tower and once the level is over.
    if (ui.arrows && t.disabledT <= 0 && ui.selPlot !== t.plot) {
      const c = world.upgradeCost(t), spec = c == null && t.spec < 0 && t.lvl >= 2 && world.canSpec();
      if ((c != null && world.gold >= c) || (spec && world.gold >= t.def.specCost)) {
        const ax = t.x + 24, ay = by - h * 0.82 + Math.sin(this.t * 4 + t.x * 0.05) * 3.5;
        g.globalAlpha = 0.92; g.beginPath(); g.moveTo(ax, ay - 9); g.lineTo(ax + 8, ay + 1); g.lineTo(ax + 3.5, ay + 1); g.lineTo(ax + 3.5, ay + 8); g.lineTo(ax - 3.5, ay + 8); g.lineTo(ax - 3.5, ay + 1); g.lineTo(ax - 8, ay + 1); g.closePath();
        g.fillStyle = spec ? '#ffd84a' : '#6dff7a'; g.strokeStyle = '#12300f'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.stroke(); g.fill(); g.globalAlpha = 1;
      }
    }
    if (t.disabledT > 0) { g.font = '26px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('⛓', t.x, by - h * 0.5); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(t.x - 20, by - h - 8, 40, 5); g.fillStyle = '#ff8a5a'; g.fillRect(t.x - 20, by - h - 8, 40 * Math.min(1, t.disabledT / 5), 5); }
    if (t.def.kind === 'barracks' && t.respawn.length) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(t.x - 18, by - h - 6, 36, 4); g.fillStyle = '#7fc4ff'; g.fillRect(t.x - 18, by - h - 6, 36 * (1 - Math.min(1, t.respawn[0] / t.s.respawn)), 4); }
  }
  drawSoldier(g, s) {
    // attack motion: a quick lunge toward the enemy; the hero also swaps to his sword-slash frame for the swing
    const sw = s.swingT > 0 ? Math.min(1, s.swingT / 0.32) : 0, atk = s.hero && sw > 0 && ok(IMG[s.ht.atk]);
    const id = atk ? s.ht.atk : s.sprite, im = IMG[id]; if (!ok(im)) return;
    const h = (s.hero ? (s.ht.range ? 62 : 58) : 40) * (atk && !s.ht.range ? 0.84 : atk && s.ht.fx === 'mage' ? 0.88 : 1), w = h * im.width / im.height, hop = s.target && !sw ? Math.abs(Math.sin(this.t * 9 + s.uid)) * 3 : 0;
    const lunge = sw ? Math.sin(sw * Math.PI) * (s.hero ? (s.ht.range ? 2 : 9) : 5) : 0;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(s.x, s.y, s.hero ? 16 : 11, s.hero ? 6 : 4.5, 0, 0, 7); g.fill();
    if (s.hero) { g.strokeStyle = `rgba(255,214,90,${0.7 + 0.25 * Math.sin(this.t * 4)})`; g.lineWidth = 2.5; g.beginPath(); g.ellipse(s.x, s.y, 21, 9, 0, 0, 7); g.stroke(); }
    g.save(); g.translate(s.x + s.face * lunge, s.y - hop); g.scale(s.face, 1); if (sw && !s.hero) g.rotate(Math.sin(sw * Math.PI) * 0.22);
    if (s.life < 3) g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(this.t * 8));
    g.drawImage(s.hitT > 0 ? tinted(id, '#ff5a4a', 0.55) : im, -w / 2, -h, w, h); g.restore();
  }
  drawEnemy(g, e) {
    const def = e.def, im = IMG[def.sprite]; if (!ok(im)) return;
    const h = def.scale * ES, w = h * im.width / im.height, fly = def.flying ? 34 + Math.sin(e.age * 3) * 5 : 0;
    const moving = !(e.stunT > 0 || e.blocker), ph = e.age * (4 + def.speed * 0.11);
    const hop = def.flying ? 0 : moving ? Math.abs(Math.sin(ph)) * 3.2 * def.bob : e.blocker ? Math.abs(Math.sin(e.age * 9)) * 2 : 0;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(e.x, e.y + 1, w * (def.flying ? 0.26 : 0.36), w * 0.12, 0, 0, 7); g.fill();
    let src = im;
    if (e.hitT > 0) src = tinted(def.sprite, '#ffffff', 0.6);
    else if (e.stunT > 0 && e.frozenT) src = tinted(def.sprite, '#8fdcff', 0.6);
    else if (e.slowT > 0) src = tinted(def.sprite, '#69c7ff', 0.34);
    else if (e.poisonT > 0) src = tinted(def.sprite, '#62e04a', 0.28);
    else if (e.enraged || e.hasteT > 0) src = tinted(def.sprite, '#ff3a2a', 0.3);
    g.save(); g.translate(e.x, e.y - fly - hop);
    if (e.dx < -0.05) g.scale(-1, 1);
    let sy = 1; if (def.bob === 2) sy = 1 + Math.sin(ph * 2) * 0.09; if (def.flying) sy = 1 + Math.sin(e.age * 10) * 0.05;
    if (!def.flying && def.bob && moving) g.rotate(Math.sin(ph) * 0.05);
    if (def.ghost) g.globalAlpha = 0.82 + 0.12 * Math.sin(e.age * 4);
    g.drawImage(src, -w / 2, -h * sy, w, h * sy);
    g.restore();
    if (e.burnT > 0 && Math.random() < 0.35) this.parts.push({ x: e.x + (Math.random() - 0.5) * w * 0.5, y: e.y - fly - h * 0.5, vx: 0, vy: -50, life: 0, max: 0.4, size: 5, col: '#ff8a2e', grav: 0, add: true });
    if (e.poisonT > 0 && Math.random() < 0.12) this.parts.push({ x: e.x + (Math.random() - 0.5) * w * 0.5, y: e.y - fly - h * 0.6, vx: 0, vy: -30, life: 0, max: 0.6, size: 3.5, col: '#7dff6a', grav: 0 });
    if (e.shield > 0) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(200,150,255,${0.6 + 0.25 * Math.sin(this.t * 6 + e.uid)})`; g.fillStyle = 'rgba(170,110,255,0.16)'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(e.x, e.y - fly - h * 0.5, w * 0.5 + 5, h * 0.56 + 4, 0, 0, 7); g.fill(); g.stroke(); g.globalCompositeOperation = 'source-over'; }
    if (e.vulnT > 0) { g.strokeStyle = 'rgba(210,120,255,0.8)'; g.lineWidth = 2; g.beginPath(); g.ellipse(e.x, e.y + 1, w * 0.42, w * 0.15, 0, 0, 7); g.stroke(); }
    if (e.stunT > 0 && !e.frozenT) { g.font = '14px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffe14a'; g.fillText('✦', e.x + Math.cos(this.t * 8) * 8, e.y - fly - h - 2); }
  }
  drawAmbient(g, dt) {
    const b = this.biome, a = this.amb; if (!a.length) return;
    if (b === 'gloomfen' || b === 'ashlands' || b === 'dreadmarch') g.globalCompositeOperation = 'lighter';
    for (const p of a) {
      p.p += dt * p.v;
      if (b === 'frostpeak') { p.y += (26 + p.s * 30) * dt; p.x += Math.sin(p.p) * 14 * dt - 8 * dt; if (p.y > H + 4) { p.y = -4; p.x = Math.random() * W; } if (p.x < -4) p.x = W + 4; g.fillStyle = `rgba(255,255,255,${0.45 + p.s * 0.3})`; g.beginPath(); g.arc(p.x, p.y, 1 + p.s * 1.3, 0, 7); g.fill(); }
      else if (b === 'ashlands') { p.y -= (14 + p.s * 22) * dt; p.x += Math.sin(p.p * 1.7) * 16 * dt; if (p.y < -4) { p.y = H + 4; p.x = Math.random() * W; } g.fillStyle = `rgba(255,${120 + ((p.s * 80) | 0)},40,${0.35 + 0.35 * Math.sin(p.p * 3) ** 2})`; g.beginPath(); g.arc(p.x, p.y, 1 + p.s, 0, 7); g.fill(); }
      else if (b === 'dreadmarch') { p.y -= (10 + p.s * 16) * dt; p.x += Math.sin(p.p * 1.3) * 20 * dt; if (p.y < -4) { p.y = H + 4; p.x = Math.random() * W; } const al = 0.3 + 0.4 * Math.sin(p.p * 2) ** 2; g.fillStyle = `rgba(190,110,255,${al * 0.3})`; g.beginPath(); g.arc(p.x, p.y, 5, 0, 7); g.fill(); g.fillStyle = `rgba(225,180,255,${al})`; g.beginPath(); g.arc(p.x, p.y, 1.4, 0, 7); g.fill(); }
      else if (b === 'gloomfen') { p.x += Math.cos(p.p * 0.7) * 12 * dt; p.y += Math.sin(p.p) * 9 * dt; const al = 0.25 + 0.55 * Math.sin(p.p * 1.6) ** 2; g.fillStyle = `rgba(170,255,120,${al * 0.35})`; g.beginPath(); g.arc(p.x, p.y, 6, 0, 7); g.fill(); g.fillStyle = `rgba(230,255,170,${al})`; g.beginPath(); g.arc(p.x, p.y, 1.6, 0, 7); g.fill(); }
      else { p.x += (10 + p.s * 10) * dt; p.y += Math.sin(p.p) * 8 * dt + 3 * dt; if (p.x > W + 4) { p.x = -4; p.y = Math.random() * H; } g.fillStyle = `rgba(255,250,200,${0.25 + 0.3 * Math.sin(p.p * 2) ** 2})`; g.beginPath(); g.arc(p.x, p.y, 1.2 + p.s * 0.8, 0, 7); g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
  }
  drawFx(g, dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt; if (f.t >= f.max) { this.fx.splice(i, 1); continue; }
      const u = f.t / f.max;
      if (f.k === 'ring') { g.globalAlpha = 1 - u; if (f.fill) { g.fillStyle = f.col; g.globalAlpha = (1 - u) * 0.35; g.beginPath(); g.ellipse(f.x, f.y, f.r * (0.4 + u * 0.6), f.r * (0.4 + u * 0.6) * 0.85, 0, 0, 7); g.fill(); g.globalAlpha = 1 - u; } g.strokeStyle = f.col; g.lineWidth = 4 * (1 - u) + 1; g.beginPath(); g.ellipse(f.x, f.y, f.r * (0.3 + u * 0.7), f.r * (0.3 + u * 0.7) * 0.85, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'slash') { g.strokeStyle = `rgba(255,245,210,${1 - u})`; g.lineWidth = 5 * (1 - u) + 1; g.lineCap = 'round'; g.beginPath(); g.ellipse(f.x, f.y, 34, 18, 0, f.face > 0 ? -1.2 + u * 1.2 : Math.PI - 1.2 + u * 1.2, f.face > 0 ? 0.6 + u * 1.2 : Math.PI + 0.6 + u * 1.2); g.stroke(); }
      else if (f.k === 'glow') { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); gr.addColorStop(0, f.col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = (1 - u) * 0.85; g.fillStyle = gr; g.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      else if (f.k === 'pillar') { g.globalCompositeOperation = 'lighter'; const wv = 46 * (1 - u * 0.6), gr = g.createLinearGradient(f.x, f.y - 300, f.x, f.y); gr.addColorStop(0, 'rgba(255,160,60,0)'); gr.addColorStop(1, `rgba(255,200,110,${(1 - u) * 0.9})`); g.fillStyle = gr; g.fillRect(f.x - wv, f.y - 300, wv * 2, 300); g.globalCompositeOperation = 'source-over'; }
      else if (f.k === 'shards') { g.strokeStyle = `rgba(225,250,255,${1 - u})`; g.lineWidth = 2.5; g.beginPath(); for (let k = 0; k < 9; k++) { const a = f.seed + k * 0.698, r0 = f.r * 0.25 * u, r1 = f.r * (0.45 + 0.55 * u); g.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0 * 0.7); g.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1 * 0.7); } g.stroke(); }
      else if (f.k === 'zap') {
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,245,150,${1 - u})`; g.lineWidth = f.tiny ? 1.5 : f.big ? 7 : 3.5; g.beginPath();
        for (let s = 0; s < f.pts.length - 1; s++) { const a = f.pts[s], b = f.pts[s + 1]; g.moveTo(a.x, a.y); const n = 5; for (let k = 1; k <= n; k++) { const q = k / n, j = k === n ? 0 : (Math.sin(f.seed + s * 7 + k * 3.7 + f.t * 90) * 9); g.lineTo(a.x + (b.x - a.x) * q + j, a.y + (b.y - a.y) * q + j * 0.7); } }
        if (!f.tiny) for (let s2 = 0; s2 < f.pts.length - 1; s2++) { const a = f.pts[s2], b = f.pts[s2 + 1], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, an = f.seed * 7 + s2 * 2.4, L = f.big ? 34 : 20; g.moveTo(mx, my); g.lineTo(mx + Math.cos(an) * L * 0.5 + 4, my + Math.sin(an) * L * 0.5); g.lineTo(mx + Math.cos(an + 0.5) * L, my + Math.sin(an + 0.5) * L); }
        g.stroke(); g.strokeStyle = `rgba(255,255,255,${(1 - u) * 0.95})`; g.lineWidth = f.big ? 2.4 : 1.3; g.stroke(); g.globalCompositeOperation = 'source-over';
      } else if (f.k === 'beam') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = f.col || '#c08cff'; g.globalAlpha = 1 - u * 0.7; g.lineWidth = 2 + (f.w || 1) * 2.2; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.tx, f.ty); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      else if (f.k === 'bolt') { const q = Math.min(1, u * 2.2), a = Math.max(0, q - 0.35); g.lineCap = 'round'; g.strokeStyle = `rgba(255,255,255,${(1 - u) * 0.55})`; g.lineWidth = 9; g.beginPath(); g.moveTo(f.x + (f.tx - f.x) * Math.max(0, q - 0.6), f.y + (f.ty - f.y) * Math.max(0, q - 0.6)); g.lineTo(f.x + (f.tx - f.x) * q, f.y + (f.ty - f.y) * q); g.stroke(); g.strokeStyle = `rgba(70,45,22,${1 - u * 0.5})`; g.lineWidth = 4; g.beginPath(); g.moveTo(f.x + (f.tx - f.x) * a, f.y + (f.ty - f.y) * a); g.lineTo(f.x + (f.tx - f.x) * q, f.y + (f.ty - f.y) * q); g.stroke(); g.strokeStyle = `rgba(220,228,236,${1 - u * 0.5})`; g.lineWidth = 5; g.beginPath(); g.moveTo(f.x + (f.tx - f.x) * Math.max(a, q - 0.05), f.y + (f.ty - f.y) * Math.max(a, q - 0.05)); g.lineTo(f.x + (f.tx - f.x) * q, f.y + (f.ty - f.y) * q); g.stroke(); }
      else if (f.k === 'ghost') { const d = ENEMIES[f.type], im = IMG[d.sprite]; if (ok(im)) { const h = d.scale * ES * (1 - u * 0.25), w = h * im.width / im.height; g.save(); g.globalAlpha = (1 - u) * 0.85; g.translate(f.x, f.y - (d.flying ? 34 : 0) + u * 6); g.scale(f.face, 1); g.rotate(u * 0.5); g.drawImage(tinted(d.sprite, '#ffffff', 0.55), -w / 2, -h, w, h); g.restore(); } }
      else if (f.k === 'smite') { g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(f.x, f.y - 400, f.x, f.y); gr.addColorStop(0, 'rgba(255,240,160,0)'); gr.addColorStop(1, `rgba(255,240,160,${1 - u})`); g.fillStyle = gr; g.fillRect(f.x - 12 * (1 - u * 0.5), f.y - 400, 24 * (1 - u * 0.5), 400); g.globalCompositeOperation = 'source-over'; }
    }
    const ps = this.parts; let wr = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]; p.life += dt; if (p.life >= p.max) continue;
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
      const u = p.life / p.max; g.globalAlpha = (1 - u) * (p.add ? 0.8 : 0.9); if (p.add) g.globalCompositeOperation = 'lighter';
      g.fillStyle = p.ramp ? (u < 0.2 ? '#fff6c8' : u < 0.45 ? '#ffc64a' : u < 0.75 ? '#ff6a1e' : '#7a2a12') : p.col; g.beginPath(); g.arc(p.x, p.y, Math.max(0.5, p.size * (1 - u * 0.6) + (p.grow || 0) * u), 0, 7); g.fill();
      if (p.add) g.globalCompositeOperation = 'source-over';
      ps[wr++] = p;
    }
    ps.length = Math.min(wr, 900); g.globalAlpha = 1;
  }
}
export { ENEMIES };
