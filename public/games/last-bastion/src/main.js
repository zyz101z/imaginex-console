// Last Bastion — boot, screens, HUD and input. The simulation lives in engine/sim.js, drawing in render.js.
import { World, HARD_HP, HARD_LIVES, VET_KILLS, VET_BONUS, VET_NAMES } from './engine/sim.js';
import { LEVELS, BIOMES } from './data/levels.js';
import { TOWERS, TOWER_ORDER, SPELLS, SPELL_ORDER, SPEC_UNLOCK_LEVEL } from './data/towers.js';
import { ENEMIES } from './data/enemies.js';
import { Renderer, loadAssets, IMG } from './render.js';
import { W, H, nearestOnPaths } from './engine/path.js';
import { sfx, initAudio, unlockAudio, loadTracks, playMusic, setMusicOn, hasTrack, setAmbience, setSfxOn, duck } from './audio.js';
import { save, loadSave, persist, levelRec, progress, totalStars, freeStars, mods, recordResult, postScore, postStars, STARS_BOARD, UPGRADES, RANK_COST, buyUpgrade, refundUpgrades, resetSave, MAX_RANK, addLife, checkAchievements, achCount, heroUnlocked, currentHero, setHero, dateKey, recordDaily, dailyStreakAlive, profileName, postDaily, fetchDaily, fetchBoard, dailyBoardId } from './save.js';
import { HEROES, HERO_ORDER, BOONS, DAILY_RULES, DAILY_WAVES, dailySetup, ACHIEVEMENTS } from './data/extras.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const stage = $('#stage'), cv = $('#cv'), R = new Renderer(cv);
const STEP = 1 / 60;
let scale = 1, world = null, levelId = 0, mode = 'normal', speed = 1, paused = false, ended = false, screen = 'load', prevScreen = 'title', acc = 0, last = 0;
let lastExtra = null, draftOpen = false;
let armed = null, rallyPlot = -1, popupPlot = -1, popupKind = null, sellArm = false, hudCache = {}, introQ = [], introT = 0, tut = null, pointer = { x: 0, y: 0, touch: false };
const ui = { hoverPlot: -1, selPlot: -1, rangeAt: null, aim: null, canAfford: false, inspect: null, arrows: true };
// feel: slow motion / hit-stop timers (real seconds), the kill-streak chain, per-wave bookkeeping, the rolling gold counter
let slowT = 0, freezeT = 0, realDt = 0, shownGold = 0, lastBeat = 0;
let chain = { n: 0, t: 0, lv: 0 }, run = { bestStreak: 0, flawless: 0 }, ws = { wave: -9, lives: 0, cleared: true };
const STREAKS = [5, 10, 20, 35, 50, 75, 100, 150];
// node positions on the square world map (authored in a 900px space, shown 720px wide at x=280)
// World map: five 570px-wide regions side by side on a 3000 x 720 painting (tools/worldmap.mjs). Four levels per region, boss last.
const WORLD_W = 3000, REGION_W = 570, MAP_PAD = 280; // MAP_PAD: room for the sidebar before the first region
const MAP_NODES = [[[150, 500], [300, 590], [470, 470], [560, 250]], [[160, 290], [300, 520], [430, 300], [540, 520]], [[150, 330], [290, 560], [420, 380], [545, 200]], [[160, 420], [300, 220], [420, 500], [545, 330]], [[150, 540], [290, 300], [420, 560], [560, 330]]]
  .flatMap((r, k) => r.map((p) => [k * REGION_W + p[0], p[1]]));

// ------------------------------------------------------------------ layout
function fit() {
  const vw = window.innerWidth, vh = window.innerHeight; scale = Math.min(vw / W, vh / H);
  stage.style.transform = `scale(${scale})`; stage.style.left = (vw - W * scale) / 2 + 'px'; stage.style.top = (vh - H * scale) / 2 + 'px';
  const k = Math.max(1, Math.min(2, Math.round(scale * (window.devicePixelRatio || 1) * 4) / 4));
  if (cv.width !== W * k) { cv.width = W * k; cv.height = H * k; }
  R.k = k;
}
window.addEventListener('resize', fit);
function show(id) {
  if (screen !== id) { prevScreen = screen; if (screen !== 'load') sfx('page'); } screen = id;
  if (id !== 'hud') { setAmbience(null); $('#danger').classList.remove('on'); }
  for (const s of $$('.screen')) s.classList.toggle('on', s.id === (id === 'hud' ? 'hud' : 's-' + id));
  cv.style.visibility = id === 'hud' ? 'visible' : 'hidden';
  if (id === 'title') playMusic('title'); if (id === 'map') { playMusic('map'); buildMap(); postStars(); }
}
function toast(msg) { const t = el('div', 'toast', msg); $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2600); }
function modal(html, cls = 'card panel') { const m = $('#modal'); sfx('open'); m.innerHTML = ''; const c = el('div', cls, html); m.appendChild(c); m.classList.add('on'); return c; }
function closeModal() { if ($('#modal').classList.contains('on')) sfx('close'); $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; }
const click = (node, fn) => node.addEventListener('click', (e) => { unlockAudio(); sfx('click'); fn(e); });

const heroLevel = () => Math.min(10, 1 + Math.floor(totalStars() / 8));
// ------------------------------------------------------------------ settings buttons
function syncSet() { for (const b of $$('[data-set]')) b.classList.toggle('off', !save.settings[b.dataset.set]); setSfxOn(save.settings.sfx); setMusicOn(save.settings.music); if (save.settings.sfx && world && screen === 'hud') setAmbience(LEVELS[levelId].biome); }
for (const b of $$('[data-set]')) click(b, () => { save.settings[b.dataset.set] = !save.settings[b.dataset.set]; persist(); syncSet(); });

// ------------------------------------------------------------------ world map
const flagSvg = (col, hi) => `<svg viewBox="0 0 26 34" width="100%" height="100%"><path d="M4 3V33" stroke="#2a1808" stroke-width="4" stroke-linecap="round"/><path d="M4 3V33" stroke="#c9a46a" stroke-width="1.8" stroke-linecap="round"/><g class="cloth"><path d="M5 4 Q13 1 24 7 Q14 9 22 15 Q12 13 5 16Z" fill="${col}" stroke="#2a1808" stroke-width="1.6" stroke-linejoin="round"/><path d="M7 6 Q12 4.5 17 6.5 L8 9Z" fill="${hi}" opacity=".7"/></g><circle cx="4" cy="3" r="2.6" fill="${col}" stroke="#2a1808" stroke-width="1.2"/></svg>`;
// The map is wider than the screen: drag, swipe, mouse wheel or the region tabs move it. x = a point on the painting to centre.
const mapView = () => $('#mapscroll');
function mapScrollTo(x, smooth) { const v = mapView(), mid = (268 + W) / 2; v.scrollTo({ left: Math.max(0, MAP_PAD + x - mid), behavior: smooth ? 'smooth' : 'auto' }); }
{ const v = mapView(); let drag = null, moved = false;
  v.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, left: v.scrollLeft, id: e.pointerId }; moved = false; });
  window.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const dx = (e.clientX - drag.x) / scale; if (Math.abs(dx) > 6) moved = true; if (moved) { v.scrollLeft = drag.left - dx; v.classList.add('drag'); } });
  const end = () => { drag = null; v.classList.remove('drag'); }; window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  v.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true); // a drag is not a tap on a level
  v.addEventListener('wheel', (e) => { v.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY); e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', (e) => { if (screen !== 'map' || $('#modal').classList.contains('on')) return; if (e.key === 'ArrowRight') v.scrollBy({ left: 240, behavior: 'smooth' }); if (e.key === 'ArrowLeft') v.scrollBy({ left: -240, behavior: 'smooth' }); });
}
// A region is a run of levels in one biome ending at its boss level.
function regions() {
  const prog = progress(), out = []; let cur = null;
  LEVELS.forEach((L, i) => {
    if (!cur || cur.biome !== L.biome) { cur = { biome: L.biome, name: BIOMES[L.biome].name, first: i, nodes: [], done: 0, free: false }; out.push(cur); }
    cur.nodes.push(MAP_NODES[i]); if (levelRec(i).stars) cur.done++; if (L.boss && levelRec(i).stars) cur.free = true;
  });
  out.forEach((r, k) => { r.reached = prog >= r.first; r.x0 = k * REGION_W + 75; r.x1 = r.x0 + REGION_W; r.lx = r.x0 + REGION_W / 2; });
  return out;
}
function buildMap() {
  const prog = progress(), nodes = $('#nodes'); nodes.innerHTML = '';
  let d = ''; MAP_NODES.forEach((p, i) => { d += (i ? 'L' : 'M') + p[0] + ' ' + p[1]; });
  let dc = ''; MAP_NODES.slice(0, Math.min(LEVELS.length, prog + 1)).forEach((p, i) => { dc += (i ? 'L' : 'M') + p[0] + ' ' + p[1]; });
  $('#trail').innerHTML = `<path d="${d}" fill="none" stroke="rgba(40,22,8,.75)" stroke-width="7" stroke-dasharray="3 13" stroke-linecap="round"/>` + (prog > 0 ? `<path d="${dc}" fill="none" stroke="rgba(40,22,8,.9)" stroke-width="9" stroke-linecap="round"/><path d="${dc}" fill="none" stroke="#ffd56b" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="10 7"/>` : '');
  // Regions: dark until you reach them, dim while their boss stands, bright once it falls.
  const R = regions(), freed = R.filter((r) => r.free).length, was = Math.min(freed, save.mapFreed || 0), wasFlags = Math.min(prog, save.mapFlags ?? prog);
  const band = (r, k, pad) => `x="${k ? r.x0 - pad : -60}" y="-60" width="${(k === R.length - 1 ? WORLD_W + 60 : r.x1 + pad) - (k ? r.x0 - pad : -60)}" height="840"`;
  // freed land punches a hole in its neighbours' shrouds, so it stays fully bright
  let fxs = `<defs><filter id="mblur" filterUnits="userSpaceOnUse" x="-80" y="-80" width="${WORLD_W + 160}" height="880"><feGaussianBlur stdDeviation="26"/></filter><mask id="mkeep" maskUnits="userSpaceOnUse" x="0" y="0" width="${WORLD_W}" height="720"><rect width="${WORLD_W}" height="720" fill="#fff"/>` + R.map((r, k) => (r.free && k < was ? `<rect ${band(r, k, 10)} fill="#000" filter="url(#mblur)"/>` : '')).join('') + '</mask></defs><g mask="url(#mkeep)">', glows = '', labels = '', strip = '';
  R.forEach((r, k) => {
    const fresh = r.free && k >= was, op = r.free ? 0 : r.reached ? 0.32 : 0.6;
    fxs += `<rect class="shroud" data-r="${k}" ${band(r, k, 0)} fill="#06040a" filter="url(#mblur)" opacity="${fresh ? 0.32 : op}"/>`;
    glows += `<rect class="glow" data-r="${k}" ${band(r, k, -40)} fill="#ffe9a0" filter="url(#mblur)" opacity="${r.free && !fresh ? 0.1 : 0}"/>`;
    const txt = r.free ? '⚑ ' + r.name + ' freed' : r.reached ? r.name + ' ' + r.done + '/' + r.nodes.length : r.name, cls = r.free ? 'free' : r.reached ? '' : 'dark';
    labels += `<div class="rlabel ${cls}" style="left:${r.lx}px;top:96px">${txt}</div>`;
    strip += `<button class="rtab ${cls}" data-r="${k}">${r.free ? '⚑ ' : ''}${r.name}${r.reached && !r.free ? ' ' + r.done + '/' + r.nodes.length : ''}</button>`;
  });
  $('#rstrip').innerHTML = strip; for (const b of $$('#rstrip .rtab')) click(b, () => mapScrollTo(R[+b.dataset.r].lx, true));
  mapScrollTo(MAP_NODES[Math.min(prog, LEVELS.length - 1)][0], false);
  $('#mapfx').innerHTML = fxs + '</g>' + glows; $('#rlabels').innerHTML = labels;
  if (freed > was) { const k = freed - 1; setTimeout(() => { for (let j = was; j < freed; j++) { const s = $(`#mapfx .shroud[data-r="${j}"]`), gl = $(`#mapfx .glow[data-r="${j}"]`); if (s) s.setAttribute('opacity', 0); if (gl) gl.setAttribute('opacity', 0.2); } if (screen === 'map') { toast(`${R[k].name} is free! The land brightens.`); sfx('flawless'); } }, 350); }
  if (save.mapFreed !== freed || save.mapFlags !== prog) { save.mapFreed = freed; save.mapFlags = prog; persist(); }
  LEVELS.forEach((L, i) => {
    const rec = levelRec(i), locked = i > prog, n = el('div', 'node' + (locked ? ' locked' : '') + (i === prog ? ' next' : '') + (L.boss ? ' boss' : ''), L.boss ? '☠' : String(i + 1));
    n.style.left = MAP_NODES[i][0] + 'px'; n.style.top = MAP_NODES[i][1] + 'px';
    if (L.boss && rec.stars) n.classList.add('freed');
    if (rec.stars) n.appendChild(el('div', 'flag' + (i >= wasFlags ? ' new' : ''), flagSvg(rec.stars >= 3 ? '#ffd24a' : '#4f8fe0', rec.stars >= 3 ? '#fff3b8' : '#bfe0ff')));
    if (rec.stars) n.appendChild(el('div', 'st', '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) + (rec.heroic ? '<b>★</b>' : '')));
    if (!locked) click(n, () => levelCard(i));
    nodes.appendChild(n);
  });
  $('#starcount').textContent = `⭐ ${totalStars()} / ${LEVELS.length * 4} · Commander Lv ${heroLevel()}`;
  $('#b-up').textContent = freeStars() > 0 ? `⭐ Upgrades (${freeStars()})` : '⭐ Upgrades';
  buildSide();
}
// Left sidebar of the world map: today's Daily Challenge, the chosen hero, medals.
function todaysDaily() { const key = dateKey(), d = dailySetup(key, LEVELS.length); const rules = {}; for (const id of d.rules) Object.assign(rules, DAILY_RULES[id].rules); return { key, level: d.level, ruleIds: d.rules, rules, seed: d.seed }; }
function buildSide() {
  const side = $('#side'), d = todaysDaily(), L = LEVELS[d.level], best = save.daily.best[d.key], streak = dailyStreakAlive(), played = save.daily.last === d.key, h = HEROES[currentHero()];
  const open = progress() >= 1;
  side.innerHTML = `<div class="sidecard panel daily"><div class="sh">📅 DAILY CHALLENGE</div><h3>${L.name}</h3>
      <div class="rules">${d.ruleIds.map((id) => `<div><b>${DAILY_RULES[id].icon} ${DAILY_RULES[id].name}</b><span>${DAILY_RULES[id].desc}</span></div>`).join('')}</div>
      <div class="ds">${DAILY_WAVES} waves · every tower unlocked · same for everyone today</div>
      <div class="ds">${best ? `Your best today: <b>${best.toLocaleString()}</b>` : 'Not played today'} · 🔥 streak <b>${streak}</b>${played ? '' : streak ? ' (play to keep it)' : ''}</div>
      <button class="btn ${played ? 'dark' : ''}" id="b-daily" ${open ? '' : 'disabled'}>${open ? (played ? 'Play Again' : 'Play Today\'s Challenge') : 'Beat level 1 to unlock'}</button></div>
    <div class="sidecard panel herocard"><img src="sprites/${h.sprite}.png" alt=""><div><div class="sh">YOUR HERO · LV ${heroLevel()}</div><h3>${h.name}</h3><div class="ds">${h.title}</div><button class="btn dark small" id="b-hero">Change Hero</button></div></div>
    <button class="btn dark" id="b-ach">🏅 Medals ${achCount()} / ${ACHIEVEMENTS.length}</button>
    <button class="btn dark" id="b-lb">🏆 Leaderboards</button>`;
  if (open) click($('#b-daily'), () => startLevel(d.level, 'daily', d)); click($('#b-hero'), heroPicker); click($('#b-ach'), medals); click($('#b-lb'), leaderboards);
}
function heroPicker() {
  const c = modal(`<button class="ico x">✕</button><h2>Choose Your Hero</h2><div class="herogrid">${HERO_ORDER.map((id) => { const h = HEROES[id], un = heroUnlocked(id), a = h.unlock && ACHIEVEMENTS.find((x) => x.id === h.unlock);
    return `<div class="heropick panel ${un ? '' : 'locked'} ${currentHero() === id ? 'sel' : ''}" data-id="${id}"><img src="sprites/${h.sprite}.png" alt=""><h3>${h.name}</h3><div class="ds"><b>${h.title}</b></div><p>${h.desc}</p>${un ? `<button class="btn small ${currentHero() === id ? 'dark' : ''}">${currentHero() === id ? 'Selected' : 'Choose'}</button>` : `<div class="lock">🔒 ${a.name}: ${a.desc}</div>`}</div>`; }).join('')}</div>
    <p style="font-size:13px;opacity:.8">Every hero grows with your stars (level ${heroLevel()} now). You can switch between levels at any time.</p>`);
  c.style.width = '900px'; click(c.querySelector('.x'), closeModal);
  c.querySelectorAll('.heropick:not(.locked) .btn').forEach((b) => click(b, () => { setHero(b.closest('.heropick').dataset.id); closeModal(); buildSide(); }));
}
function boardHtml(rows, empty, n = 10) {
  if (!rows) return '<p>Leaderboard unavailable right now.</p>'; if (!rows.length) return `<p>${empty}</p>`;
  const me = profileName(), at = rows.findIndex((r) => r.nickname === me), row = (r, i) => `<div class="${r.nickname === me ? 'me' : ''}"><span>${i + 1}.</span><span>${String(r.nickname).replace(/[<>&]/g, '')}</span><span>${Number(r.score).toLocaleString()}</span></div>`;
  return rows.slice(0, n).map(row).join('') + (at >= n ? '<div><span></span><span>…</span><span></span></div>' + row(rows[at], at) : '');
}
function leaderboards() {
  const d = todaysDaily(), me = profileName(), mine = save.daily.best[d.key];
  const c = modal(`<button class="ico x">✕</button><h2>Leaderboards</h2><div class="lbgrid">
    <div class="lb"><b>📅 Today's Daily Challenge</b><small>${LEVELS[d.level].name} · resets at midnight</small><div class="dboard" id="lb-daily"><p>Loading…</p></div><small>${mine ? `Your best today: ${mine.toLocaleString()}` : 'You have not played today'}</small></div>
    <div class="lb"><b>⭐ Campaign — total stars</b><small>Out of ${LEVELS.length * 4} · a Hard Mode clear adds one star per level</small><div class="dboard" id="lb-stars"><p>Loading…</p></div><small>Your stars: ${totalStars()}</small></div>
    <div class="lb"><b>♾️ Endless — all time</b><small>Score = waves survived × 100 + monsters slain</small><div class="dboard" id="lb-endless"><p>Loading…</p></div><small>${save.life.bestEndlessWave ? `Your furthest wave: ${save.life.bestEndlessWave}` : 'Clear a level to unlock its Endless mode'}</small></div></div>
    <p class="ds">${me ? `You appear on the boards as <b>${me.replace(/[<>&]/g, '')}</b>.` : 'Set a nickname on the ImagineX console to post your scores.'}</p>`);
  c.style.width = '1180px'; click(c.querySelector('.x'), closeModal);
  const fill = (sel, id, empty) => fetchBoard(id).then((rows) => { const box = c.querySelector(sel); if (box && box.isConnected) box.innerHTML = boardHtml(rows, empty); });
  fill('#lb-daily', dailyBoardId(d.key), 'No scores yet today. Be the first!'); fill('#lb-endless', 'last-bastion', 'No scores yet. Be the first!'); postStars().then(() => fill('#lb-stars', STARS_BOARD, 'No stars posted yet. Be the first!'));
}
function medals() {
  const c = modal(`<button class="ico x">✕</button><h2>Medals ${achCount()} / ${ACHIEVEMENTS.length}</h2><div class="achgrid">${ACHIEVEMENTS.map((a) => { const got = !!save.ach[a.id]; let pr = ''; try { pr = a.test(save, save.life)[1]; } catch (e) { pr = ''; }
    return `<div class="ach ${got ? 'got' : ''}"><div class="ai">${a.icon}</div><div><b>${a.name}</b><span>${a.desc}</span>${a.reward ? `<i>${a.reward}</i>` : ''}</div><em>${got ? '✔' : pr || ''}</em></div>`; }).join('')}</div>`);
  c.style.width = '980px'; click(c.querySelector('.x'), closeModal);
}
function levelCard(i) {
  const L = LEVELS[i], rec = levelRec(i), b = BIOMES[L.biome];
  const c = modal(`<button class="ico x">✕</button><div style="opacity:.8;letter-spacing:3px;font-size:13px">${b.name.toUpperCase()} · LEVEL ${i + 1}</div><h2>${L.name}</h2>
    <div class="bigstars" style="font-size:40px">${[0, 1, 2].map((k) => `<span class="${k < rec.stars ? 'on' : ''}">★</span>`).join('')}${rec.heroic ? '<span class="on" style="color:#ff8a5a">★</span>' : ''}</div>
    <p>${L.blurb}</p><div class="stats"><div><b>${L.waves}</b>waves</div><div><b>${L.gold}</b>gold</div><div><b>${L.paths.length}</b>road${L.paths.length > 1 ? 's' : ''}</div>${save.endless[i] ? `<div><b>${save.endless[i]}</b>endless best</div>` : ''}</div>
    <div class="row"><button class="btn" id="go">Play</button>${rec.stars ? `<button class="btn red" id="go-h" title="Tougher monsters, only ${HARD_LIVES} lives. Earns a bonus star.">Hard Mode${rec.heroic ? ' ✔' : ''}</button><button class="btn dark" id="go-e" title="Survive as long as you can.">Endless</button>` : ''}</div>
    <p style="font-size:13px;opacity:.75;margin:12px 0 0">${rec.stars ? `<b>Hard Mode:</b> monsters have +${Math.round((HARD_HP - 1) * 100)}% health and you get only ${HARD_LIVES} lives. Beat it for a bonus ⭐${rec.heroic ? ' (earned)' : ''}.<br><b>Endless:</b> the waves never stop. Post your best score.` : 'Win this level to unlock its Hard Mode (bonus ⭐) and Endless mode.'}</p>`);
  click(c.querySelector('.x'), closeModal); click(c.querySelector('#go'), () => startLevel(i, 'normal'));
  if (rec.stars) { click(c.querySelector('#go-h'), () => startLevel(i, 'heroic')); click(c.querySelector('#go-e'), () => startLevel(i, 'endless')); }
}

// ------------------------------------------------------------------ upgrades / bestiary / help
function buildUpgrades() {
  const g = $('#upgrid'); g.innerHTML = ''; $('#upstars').textContent = `⭐ ${freeStars()} to spend`;
  for (const u of UPGRADES) {
    const r = save.up[u.id] || 0, c = el('div', 'up panel', `<div class="i">${u.icon}</div><h3>${u.name}</h3><div class="d">${u.desc}</div><div class="pips">${'<b>●</b>'.repeat(r)}${'●'.repeat(MAX_RANK - r)}</div><div class="v">${r ? u.fmt(u.vals[r - 1]) : '—'}</div>`);
    const b = el('button', 'btn small', r >= MAX_RANK ? 'Maxed' : `${u.fmt(u.vals[r])} · ${RANK_COST[r]} ⭐`); b.disabled = r >= MAX_RANK || freeStars() < RANK_COST[r];
    click(b, () => { if (buyUpgrade(u.id)) { sfx('buy'); buildUpgrades(); } else sfx('deny'); }); c.appendChild(b);
    const q = el('button', 'ico help', '?'); q.title = 'What does this do?'; click(q, () => upgradeHelp(u)); c.appendChild(q); g.appendChild(c);
  }
}
function upgradeHelp(u) {
  const r = save.up[u.id] || 0;
  const rows = u.vals.map((v, i) => `<tr class="${i < r ? 'have' : i === r ? 'next' : ''}"><td>Rank ${i + 1}</td><td><b>${u.fmt(v)}</b></td><td>${RANK_COST[i]} ⭐</td><td>${i < r ? 'owned' : i === r ? 'next' : ''}</td></tr>`).join('');
  const c = modal(`<button class="ico x">✕</button><div style="font-size:44px">${u.icon}</div><h2>${u.name}</h2><p style="text-align:left;font-size:15.5px">${u.detail}</p>
    <table class="ranks"><tr><th></th><th>Total bonus</th><th>Cost</th><th></th></tr>${rows}</table>
    <p style="font-size:13px;opacity:.8">Bonuses are totals, not added together: rank ${u.vals.length} gives ${u.fmt(u.vals[u.vals.length - 1])} in all. Maxing this track costs ${RANK_COST.reduce((a, b) => a + b, 0)} ⭐. Refunds are free.</p><div class="row"><button class="btn" id="ok">Got it</button></div>`);
  click(c.querySelector('.x'), closeModal); click(c.querySelector('#ok'), closeModal);
}
const pct = (v) => Math.round(v * 100) + '%';
function statList(def, s) {
  const o = [];
  if (def.kind === 'barracks') { o.push(['Soldiers', s.n], ['Health', s.hp], ['Damage', s.dmg], ['Armor', pct(s.armor)], ['Respawn', s.respawn + 's']); return o; }
  if (def.kind === 'support') { o.push(['Tower damage', '+' + pct(s.buff)], ['Range', s.range]); if (s.haste) o.push(['Tower speed', '+' + pct(s.haste)]); if (s.tithe) o.push(['Bounty', '+' + pct(s.tithe)]); if (s.smite) o.push(['Smite', s.smite + ' / ' + s.rate + 's']); return o; }
  if (def.kind === 'cloud') o.push(['Poison', s.dps + '/s'], ['Lasts', s.dotT + 's'], ['Cloud', s.radius]);
  else if (def.kind === 'cone') o.push(['Damage', Math.round(s.dmg / s.rate) + '/s'], ['Burn', s.burn + '/s']);
  else o.push(['Damage', s.dmg]);
  if (def.kind !== 'cone') o.push(['Reload', s.rate + 's']);
  o.push(['Range', s.range]);
  if (s.radius && def.kind !== 'cloud') o.push(['Blast', s.radius]);
  if (s.slow) o.push(['Slow', pct(s.slow)]); if (s.chain) o.push(['Jumps', s.chain]); if (s.pierce) o.push(['Pierce', s.pierce]);
  if (s.multi) o.push(['Arrows', s.multi]); if (s.crit) o.push(['Crit', pct(s.crit)]); if (s.vuln) o.push(['Weaken', '+' + pct(s.vuln)]); if (s.shred) o.push(['Armor strip', pct(s.shred)]); if (s.stun) o.push(['Stun', s.stun + 's']);
  return o;
}
const statHtml = (def, s, next) => { const a = statList(def, s), b = next ? statList(def, next) : null; return '<div class="st">' + a.map((x, i) => `<span><i>${x[0]}</i>${x[1]}${b && b[i] && b[i][0] === x[0] && String(b[i][1]) !== String(x[1]) ? ` <span class="upv">→ ${b[i][1]}</span>` : ''}</span>`).join('') + '</div>'; };
const dtypeName = { phys: 'Physical', magic: 'Magic', true: 'Pure' };
function buildBestiary(tab) {
  const g = $('#bestgrid'); g.innerHTML = ''; $('#tab-t').className = 'btn small' + (tab === 't' ? '' : ' dark'); $('#tab-e').className = 'btn small' + (tab === 'e' ? '' : ' dark');
  const prog = progress();
  if (tab === 't') for (const id of TOWER_ORDER) {
    const d = TOWERS[id], lock = d.unlock > prog;
    g.appendChild(el('div', 'be panel' + (lock ? ' unknown' : ''), `<img src="sprites/${d.sprite}.png"><div><h3>${lock ? '???' : d.name}</h3>${lock ? `<div class="s">Unlocks at level ${d.unlock + 1}.</div>` : `<div class="tags"><span class="tag">${dtypeName[d.dtype]}</span>${d.air ? '<span class="tag">Hits air</span>' : '<span class="tag">Ground only</span>'}<span class="tag"><i class="coin"></i> ${d.cost}</span></div><div class="s">${d.desc}<br><img src="sprites/m_${id}_0.png" style="width:34px;height:34px;vertical-align:middle" onerror="this.remove()"> <b style="color:#ffe17a">${d.specs[0].name}</b>: ${d.specs[0].desc}<br><img src="sprites/m_${id}_1.png" style="width:34px;height:34px;vertical-align:middle" onerror="this.remove()"> <b style="color:#ffe17a">${d.specs[1].name}</b>: ${d.specs[1].desc}</div>`}</div>`));
  } else for (const id in ENEMIES) {
    const d = ENEMIES[id]; if (d.hidden) continue; const known = save.seen.includes(id);
    g.appendChild(el('div', 'be panel' + (known ? '' : ' unknown'), `<img src="sprites/${d.sprite}.png"><div><h3>${known ? d.name : '???'}</h3>${known ? `<div class="tags">${d.boss ? '<span class="tag" style="color:#ff9a7a">BOSS</span>' : ''}${d.flying ? '<span class="tag">Flying</span>' : ''}${d.armor >= 0.3 ? `<span class="tag">Armor ${pct(d.armor)}</span>` : ''}${d.mres >= 0.3 ? `<span class="tag">Magic resist ${pct(d.mres)}</span>` : ''}${d.speed >= 60 ? '<span class="tag">Fast</span>' : ''}</div><div class="s">${d.tip}</div>` : '<div class="s">Not yet encountered.</div>'}</div>`));
  }
}
function howTo() {
  const c = modal(`<button class="ico x">✕</button><h2>How to Play</h2><p style="text-align:left;font-size:15px">
  <b>Build</b> — tap a stone build site beside the road and pick a tower. Tap a tower to upgrade it, change its target, or sell it. Barracks can move their rally flag anywhere on the road inside their circle. Towers earn veteran ranks from kills (10, 30 and 70), each worth +4% damage, and lose them when sold.<br>
  <b>Commander</b> — your hero fights on the road and cleaves through groups. Tap his portrait (or him), then the road, to send him where the line is breaking. He grows stronger as you earn stars.<br>
  <b>Know your enemy</b> — tap any monster to see its health, armor and weakness.<br>
  <b>Waves</b> — monsters march from the cave to your gate. Each one that gets through costs lives. Call the next wave early for bonus gold.<br>
  <b>Counters</b> — <span style="color:#c9d2dc">armored</span> monsters shrug off arrows and cannon shot: use magic, poison or fire. <span style="color:#c59bff">Magic-resistant</span> ones need steel. Flyers can only be hit by some towers.<br>
  <b>Spells</b> — Meteor, Militia and the War Horn recharge over time. Use them when a wave is about to break through.<br>
  <b>Daily Challenge</b> — one map a day with two twists, the same for everyone. Keep your streak and climb the day's board. In Daily and Endless you choose a boon every few waves.<br>
  <b>Stars</b> — finish with most of your lives for 3 ⭐ and spend stars on permanent upgrades. Every level you beat also unlocks its Hard Mode (one more ⭐) and Endless mode.<br>
  <b>Keys</b> — Space: call wave · 1-3: spells · H: move Commander · F: speed · P: pause · Esc: cancel.</p><div class="row"><button class="btn" id="ok">Got it</button></div>`);
  c.style.width = '680px'; click(c.querySelector('.x'), closeModal); click(c.querySelector('#ok'), closeModal);
}

// ------------------------------------------------------------------ level lifecycle
function startLevel(id, m, extra) {
  closeModal(); levelId = id; mode = m; const L = LEVELS[id]; lastExtra = m === 'daily' ? extra || todaysDaily() : null; draftOpen = false;
  // Daily Challenge is the same for everyone: no star upgrades, a fixed hero level, every tower, a fixed seed and the day's rules.
  world = m === 'daily'
    ? new World(L, { mode: 'daily', mods: {}, unlock: 99, seed: lastExtra.seed, rules: lastExtra.rules, drafts: 3, hero: true, heroLevel: 5, heroType: currentHero() })
    : new World(L, { mode: m, mods: mods(), unlock: Math.max(id, progress()), seed: (Math.random() * 1e6) | 0, hero: true, heroLevel: heroLevel(), heroType: currentHero(), drafts: m === 'endless' ? 3 : 0 });
  R.reset(); R.buildLevel(world); ended = false; paused = false; acc = 0; armed = null; ui.inspect = null; $('#inspect').classList.remove('on'); hudCache = {}; introQ = []; introT = 0; closePopup();
  $('#lvlname').textContent = (m === 'daily' ? 'Daily Challenge — ' : '') + L.name + (m === 'heroic' ? ' — Hard Mode' : m === 'endless' ? ' — Endless' : '');
  $('#boons').innerHTML = m === 'daily' ? lastExtra.ruleIds.map((r) => `<span class="rule" title="${DAILY_RULES[r].name}: ${DAILY_RULES[r].desc}">${DAILY_RULES[r].icon}</span>`).join('') : '';
  $('#paused').style.display = 'none'; $('#b-pause').textContent = '⏸'; $('#bossbar').style.display = 'none'; $('#intro').classList.remove('on');
  speed = save.settings.speed || 1; $('#b-speed').textContent = speed + '×';
  slowT = freezeT = 0; chain = { n: 0, t: 0, lv: 0 }; run = { bestStreak: 0, flawless: 0 }; ws = { wave: -9, lives: world.lives, cleared: true }; shownGold = world.gold; $('#streak').classList.remove('go');
  buildSpells(); show('hud'); setAmbience(L.biome); playMusic(L.boss ? 'boss' : L.biome === 'gloomfen' || L.biome === 'ashlands' || L.biome === 'dreadmarch' ? 'battle_dark' : 'battle');
  tut = id === 0 && m === 'normal' && !save.tut.l0 ? { step: 0, t: 0 } : null;
  if (!save.tut.hero && !tut) { save.tut.hero = 1; persist(); setTimeout(() => { if (world && !ended) toast('Tip: tap your Commander\'s portrait, then the road, to move him where the fight is'); }, 5000); }
  updateHud(true);
}
function endLevel(won) {
  if (ended) return; ended = true; closePopup(); disarm();
  const daily = mode === 'daily', stars = world.stars(), score = daily ? world.dailyScore() : world.score();
  const prevProg = progress();
  const gained = daily ? 0 : recordResult(levelId, mode, stars, score);
  if (mode === 'endless') postScore(score); else if (!daily) postStars();
  addLife({ kills: world.stats.kills, bosses: world.stats.bossKills, gold: world.stats.earned, boons: world.boons.length, wins: won ? 1 : 0, bestEndlessWave: mode === 'endless' ? world.wave + 1 : 0 });
  const dres = daily ? recordDaily(lastExtra.key, score, won) : null; if (daily) postDaily(lastExtra.key, score);
  const newMedals = checkAchievements();
  for (const t of world.seen) if (!save.seen.includes(t)) save.seen.push(t); persist();
  setTimeout(() => {
    setAmbience(null); $('#danger').classList.remove('on'); playMusic(won ? 'victory' : 'defeat'); if (!hasTrack(won ? 'victory' : 'defeat')) sfx(won ? 'victory' : 'defeat');
    const L = LEVELS[levelId], nextId = levelId + 1 < LEVELS.length ? levelId + 1 : -1;
    let unlock = '';
    if (won && mode === 'normal' && progress() > prevProg) {
      const p = progress(); const nt = TOWER_ORDER.find((k) => TOWERS[k].unlock === p), ns = SPELL_ORDER.find((k) => SPELLS[k].unlock === p);
      if (nt) unlock += `<div class="unlock"><img src="sprites/${TOWERS[nt].sprite}.png"><div><b>New tower: ${TOWERS[nt].name}</b><br>${TOWERS[nt].desc}</div></div>`;
      if (ns) unlock += `<div class="unlock"><div style="font-size:50px">${SPELLS[ns].icon}</div><div><b>New spell: ${SPELLS[ns].name}</b><br>${SPELLS[ns].desc}</div></div>`;
      if (p === SPEC_UNLOCK_LEVEL) unlock += `<div class="unlock"><div style="font-size:50px">🌟</div><div><b>Masteries unlocked</b><br>Rank-3 towers can now specialize into one of two powerful masteries.</div></div>`;
      if (p >= LEVELS.length) unlock += `<div class="unlock"><div style="font-size:50px">👑</div><div><b>The realm is saved!</b><br>Try Hard Mode and Endless on every map to prove your mastery.</div></div>`;
    }
    const medalHtml = newMedals.map((a) => `<div class="unlock"><div style="font-size:44px">${a.icon}</div><div><b>Medal earned: ${a.name}</b><br>${a.desc}${a.reward ? `<br><span style="color:#8dff8a">${a.reward}</span>` : ''}</div></div>`).join('');
    const head = daily ? `<h2>${won ? 'Daily Challenge Complete!' : 'Daily Challenge Over'}</h2><p>Score <b style="font-size:30px;color:#ffe17a">${score.toLocaleString()}</b>${dres.improved ? ' — your best today!' : ` (best today ${dres.best.toLocaleString()})`}<br>🔥 Daily streak: <b>${save.daily.streak}</b> day${save.daily.streak === 1 ? '' : 's'}${profileName() ? '' : '<br><span style="font-size:13px;opacity:.8">Set a nickname in the ImagineX console to appear on the board.</span>'}</p><div id="dboard" class="dboard">Loading today\'s leaderboard…</div>`
      : mode === 'endless' ? `<h2>Overrun at wave ${world.wave + 1}</h2><p>Score <b style="font-size:28px;color:#ffe17a">${score}</b>${score >= (save.endless[levelId] || 0) ? ' — new best!' : ''}</p>`
      : won ? `<h2>${mode === 'heroic' ? 'Hard Mode Victory!' : 'Victory!'}</h2><div class="bigstars">${mode === 'heroic' ? '<span data-s style="--c:#ff8a5a">★</span>' : '<span data-s>★</span><span data-s>★</span><span data-s>★</span>'}</div>${gained > 0 ? `<p>+${gained} ⭐ to spend on upgrades</p>` : ''}`
      : `<h2 style="color:#ff8a6a">Defeat</h2><p>The gate has fallen at wave ${world.wave + 1} of ${L.waves}. ${hintFor()}</p>`;
    const c = modal(`${head}<div class="stats"><div><b>${world.stats.kills}</b>slain</div><div><b>${world.lives}/${world.maxLives}</b>lives</div><div><b>${world.stats.earned}</b>gold earned</div>${run.bestStreak >= 5 ? `<div><b>${run.bestStreak}</b>best streak</div>` : ''}${run.flawless ? `<div><b>${run.flawless}</b>flawless wave${run.flawless > 1 ? 's' : ''}</div>` : ''}${world.boons.length ? `<div><b>${world.boons.length}</b>boons</div>` : ''}</div>${unlock}${medalHtml}
      <div class="row">${won && mode === 'normal' && nextId >= 0 ? '<button class="btn" id="e-next">Next Level</button>' : ''}<button class="btn ${won ? 'dark' : ''}" id="e-retry">${won ? 'Replay' : 'Try Again'}</button><button class="btn dark" id="e-map">World Map</button></div>`);
    if (won) { const n = mode === 'heroic' ? 1 : stars; c.querySelectorAll('[data-s]').forEach((s, i) => { if (i < n) setTimeout(() => { s.classList.add('on'); if (mode === 'heroic') s.style.color = '#ff8a5a'; sfx('star', i); }, 350 + i * 380); }); }
    const nx = c.querySelector('#e-next'); if (nx) click(nx, () => startLevel(nextId, 'normal'));
    click(c.querySelector('#e-retry'), () => startLevel(levelId, mode, lastExtra));
    if (daily) fetchDaily(lastExtra.key).then((rows) => { const box = c.querySelector('#dboard'); if (!box) return; if (!rows) { box.textContent = 'Leaderboard unavailable right now.'; return; } const me = profileName(); box.innerHTML = rows.length ? '<b>Today\'s top scores</b>' + rows.slice(0, 8).map((r, i) => `<div class="${r.nickname === me ? 'me' : ''}"><span>${i + 1}.</span><span>${String(r.nickname).replace(/[<>&]/g, '')}</span><span>${Number(r.score).toLocaleString()}</span></div>`).join('') : 'No scores posted yet today. Be the first!'; });
    newMedals.forEach((a, i) => setTimeout(() => toast(`🏅 Medal earned: ${a.name}`), 600 + i * 900)); click(c.querySelector('#e-map'), () => { closeModal(); world = null; show('map'); });
  }, won ? 1300 : 900);
}
function hintFor() {
  const counts = {}; for (const e of world.enemies) counts[e.type] = (counts[e.type] || 0) + 1;
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  return top && ENEMIES[top].tip ? `<br><i style="opacity:.85">${ENEMIES[top].name}: ${ENEMIES[top].tip}</i>` : '';
}
function pauseMenu() {
  if (!world || ended) return; paused = true;
  const c = modal(`<h2>Paused</h2><p>${LEVELS[levelId].name} — wave ${Math.max(1, world.wave + 1)}${world.endless ? '' : ' of ' + world.totalWaves}</p><div class="row" style="flex-direction:column;align-items:center"><button class="btn" id="p-r" style="width:240px">Resume</button><button class="btn dark" id="p-re" style="width:240px">Restart Level</button><button class="btn dark" id="p-h" style="width:240px">How to Play</button><button class="btn dark" id="p-q" style="width:240px">Quit to Map</button></div>`);
  click(c.querySelector('#p-r'), () => { closeModal(); paused = false; }); click(c.querySelector('#p-re'), () => startLevel(levelId, mode, lastExtra));
  click(c.querySelector('#p-h'), () => { howTo(); const m = $('#modal'); m.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setTimeout(pauseMenu, 0))); });
  click(c.querySelector('#p-q'), () => { closeModal(); if (world.endless && world.wave > 0) { recordResult(levelId, 'endless', 0, world.score()); postScore(world.score()); addLife({ kills: world.stats.kills, bosses: world.stats.bossKills, gold: world.stats.earned, boons: world.boons.length, bestEndlessWave: world.wave + 1 }); checkAchievements(); } world = null; show('map'); });
}

// ------------------------------------------------------------------ HUD
function buildSpells() {
  const box = $('#spells'); box.innerHTML = '';
  const hb = el('button', 'spell hero', `<img src="sprites/${HEROES[world.heroType].sprite}.png" alt=""><span class="k">H</span><div class="cd"></div><div class="hpb"><i></i></div><span class="n">Lv ${world.heroLvl}</span>`); hb.dataset.id = 'hero'; hb.title = `${HEROES[world.heroType].name}: tap, then tap the road to move`; click(hb, armHero); box.appendChild(hb);
  SPELL_ORDER.forEach((id, i) => {
    const sp = SPELLS[id]; if (sp.unlock > world.unlock) return;
    const b = el('button', 'spell', `${sp.icon}<span class="k">${i + 1}</span><div class="cd"></div><span class="n">${sp.name}</span>`); b.dataset.id = id; b.title = sp.desc;
    click(b, () => useSpell(id)); box.appendChild(b);
  });
}
function armHero() { if (!world || ended || paused) return; if (armed === 'rally') disarm(); armed = armed === 'hero' ? null : 'hero'; closePopup(); if (armed && pointer.touch) toast('Tap the road where the Commander should stand'); }
function useSpell(id) {
  if (!world || ended || paused) return;
  if (!world.spellReady(id)) { sfx('deny'); return; }
  if (id === 'horn') { world.cast('horn'); return; }
  if (armed === 'rally') disarm();
  armed = armed === id ? null : id; closePopup();
  if (armed && pointer.touch) toast(id === 'meteor' ? 'Tap where the meteor should land' : 'Tap the road to place militia');
}
function setChip(id, v, bump) { if (hudCache[id] === v) return; const c = $(id); c.querySelector('span').innerHTML = v; if (bump && hudCache[id] != null) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } hudCache[id] = v; }
function updateHud(force, dt = 1 / 60) {
  if (!world) return;
  setChip('#c-lives', world.lives, true);
  // the gold counter rolls toward the real value instead of snapping, and bumps on a big gain
  { const d = world.gold - shownGold; if (Math.abs(d) < 1) shownGold = world.gold; else shownGold += d * Math.min(1, realDt * 14); if (d >= 25 && hudCache.gbump !== world.gold) { hudCache.gbump = world.gold; const c = $('#c-gold'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } }
  setChip('#c-gold', Math.round(shownGold));
  setChip('#c-wave', world.endless ? `${Math.max(0, world.wave + 1)}` : `${Math.max(0, world.wave + 1)}<small> / ${world.totalWaves}</small>`);
  // wave button + preview
  const wb = $('#wavebtn'), can = world.canCallWave(), more = world.wave + 1 < world.totalWaves;
  let label, sub = '';
  if (world.state === 'prep') { label = '▶ START WAVE 1'; sub = 'Space'; }
  else if (!more) { label = 'FINAL WAVE'; }
  else if (can) { const rem = Math.max(0, world.nextWaveT - world.time); label = `▶ CALL WAVE ${world.wave + 2}`; sub = `arrives in ${Math.ceil(rem)}s · +${Math.floor(rem * 1.5)} gold now`; }
  else { label = `Wave ${world.wave + 1} incoming…`; }
  const key = label + sub; if (hudCache.wb !== key || force) { wb.innerHTML = label + (sub ? `<small>${sub}</small>` : ''); wb.disabled = !can; hudCache.wb = key; }
  if (hudCache.pw !== world.wave || force) {
    hudCache.pw = world.wave; const g = world.peekWave(), box = $('#incoming'); box.innerHTML = '';
    if (g) { box.appendChild(el('span', 'l', 'Next')); const agg = {}; for (const x of g) agg[x.type] = (agg[x.type] || 0) + x.n; for (const t in agg) { const d = ENEMIES[t]; const n = el('div', 'inc' + (d.flying ? ' fly' : ''), `<img src="sprites/${d.sprite}.png" title="${d.name}"><b>${agg[t]}</b>`); box.appendChild(n); } box.style.display = 'flex'; } else box.style.display = 'none';
  }
  // spells
  for (const b of $$('.spell')) { const id = b.dataset.id; if (id === 'hero') { const h = world.hero, alive = h && !h.dead; b.querySelector('.cd').style.height = alive ? '0%' : Math.min(100, (world.heroDeadT / 14) * 100) + '%'; b.querySelector('.hpb i').style.width = alive ? Math.max(0, (h.hp / h.maxhp) * 100) + '%' : '0%'; b.classList.toggle('armed', armed === 'hero'); continue; }
    const cd = world.spellCd[id], max = SPELLS[id].cd * (1 - world.mods.cd); b.querySelector('.cd').style.height = Math.max(0, Math.min(100, (cd / max) * 100)) + '%'; b.classList.toggle('ready', cd <= 0 && armed !== id); b.classList.toggle('armed', armed === id); }
  // boss bar
  const boss = world.enemies.find((e) => e.def.boss), bb = $('#bossbar');
  if (boss) { bb.style.display = 'block'; if (hudCache.boss !== boss.uid) { bb.querySelector('b').textContent = boss.def.name; hudCache.boss = boss.uid; } bb.querySelector('i').style.width = Math.max(0, (boss.hp / boss.maxhp) * 100) + '%'; } else if (hudCache.boss) { bb.style.display = 'none'; hudCache.boss = 0; }
  if (ui.inspect) { const e = ui.inspect, ic = $('#inspect'); if (e.dead) { ui.inspect = null; ic.classList.remove('on'); } else { ic.querySelector('.hp i').style.width = Math.max(0, (e.hp / e.maxhp) * 100) + '%'; ic.querySelector('.hp span').textContent = Math.ceil(e.hp) + ' / ' + Math.ceil(e.maxhp); } }
  let cheapest = Infinity; for (const id of TOWER_ORDER) if (world.canBuild(id)) cheapest = Math.min(cheapest, TOWERS[id].cost);
  ui.canAfford = world.gold >= cheapest;
  if (popupPlot >= 0) { const sig = popupSig(); if (hudCache.pg !== sig) { hudCache.pg = sig; refreshPopup(); } }
  // new-enemy intro cards
  for (const t of world.seen) if (!save.seen.includes(t) && !ENEMIES[t].hidden) { save.seen.push(t); introQ.push(t); persist(); }
  const ic = $('#intro');
  if (introT > 0) { introT -= dt; if (introT <= 0) ic.classList.remove('on'); }
  else if (introQ.length) { const d = ENEMIES[introQ.shift()]; ic.querySelector('img').src = `sprites/${d.sprite}.png`; ic.querySelector('small').textContent = d.boss ? 'BOSS' : 'NEW ENEMY'; ic.querySelector('h3').textContent = d.name; ic.querySelector('.tip').textContent = d.tip + (d.boss && !world.gen ? ' If a boss reaches the gate, the battle is lost.' : ''); ic.classList.add('on'); introT = d.boss ? 9 : 6; }
  // tutorial
  if (tut) {
    const h = $('#hint'); tut.t += dt; let txt = '', x = 0, y = 0;
    if (tut.step === 0) { if (world.towers.length) tut.step = 1; else { const p = world.plots.reduce((a, b) => ((b.cov || 0) > (a.cov || 0) ? b : a), world.plots[2]); txt = '👆 Tap a glowing build site to raise your first tower'; x = p.x - 150; y = p.y - 110; } }
    if (tut.step === 1) { if (world.state !== 'prep') { tut.step = 2; tut.t = 0; } else if (world.towers.length >= 2 || world.gold < 70) { txt = 'Ready? Start the first wave! 👇'; x = 30; y = H - 150; } else if (popupPlot < 0) { txt = 'Build another tower — you still have gold'; x = 440; y = 90; } }
    if (tut.step === 2) { if (world.spellCd.meteor > 0 || world.wave >= 2) { tut.step = 3; tut.t = 0; } else if (tut.t > 7 && world.enemies.length > 3) { txt = 'In trouble? Tap ☄️ Meteor, then tap the road 👉'; x = W - 420; y = H - 150; } }
    if (tut.step === 3) { if (tut.t > 14 || world.wave >= 3) { tut = null; save.tut.l0 = 1; persist(); } else if (tut.t > 2 && tut.t < 12 && world.towers.some((t) => world.upgradeCost(t) != null && world.upgradeCost(t) <= world.gold)) { txt = 'Tap a tower to upgrade it ⬆'; x = 440; y = 90; } }
    if (txt && popupPlot < 0) { h.textContent = txt; h.style.left = Math.max(10, Math.min(W - 310, x)) + 'px'; h.style.top = Math.max(60, y) + 'px'; h.classList.add('on'); } else h.classList.remove('on');
  } else if (hudCache.hint !== 0) { $('#hint').classList.remove('on'); hudCache.hint = 0; }
}

// ------------------------------------------------------------------ build / tower popup
// What the open popup would look like right now: which buttons are affordable. The popup is rebuilt only when this changes.
function popupSig() {
  const plot = world.plots[popupPlot]; if (!plot) return '';
  if (!plot.tower) return 'b' + TOWER_ORDER.map((id) => (world.canBuild(id) && world.gold >= TOWERS[id].cost ? 1 : 0)).join('');
  const t = plot.tower, c = world.upgradeCost(t);
  return 't' + t.uid + '/' + t.lvl + '/' + t.spec + '/' + (c != null && world.gold >= c ? 1 : 0) + (world.gold >= t.def.specCost ? 1 : 0) + '/' + t.mode + '/' + (sellArm ? 1 : 0) + '/' + world.sellValue(t);
}
function closePopup() { popupPlot = -1; popupKind = null; sellArm = false; ui.selPlot = -1; ui.rangeAt = null; $('#popup').classList.remove('on'); }
function placePopup(p) {
  const pop = $('#popup'); pop.classList.add('on'); const w = 368, h = pop.offsetHeight || 260;
  let x = p.x + 62; if (x + w > W - 8) x = p.x - 62 - w; let y = p.y - h / 2 - 20; y = Math.max(58, Math.min(H - h - 8, y));
  pop.style.left = Math.max(8, x) + 'px'; pop.style.top = y + 'px';
}
function openPopup(pi) { sfx('open'); popupPlot = pi; ui.selPlot = pi; sellArm = false; popupKind = world.plots[pi].tower ? 'tower' : 'build'; hudCache.sel = null; refreshPopup(); hudCache.pg = popupSig(); }
function refreshPopup() {
  if (popupPlot < 0 || !world) return; const plot = world.plots[popupPlot], pop = $('#popup');
  if (popupKind === 'build' && plot.tower) popupKind = 'tower';
  if (popupKind === 'tower' && !plot.tower) { closePopup(); return; }
  pop.innerHTML = '';
  if (popupKind === 'build') {
    const grid = el('div', 'tgrid'), info = el('div', 'info');
    const showInfo = (id) => { const d = TOWERS[id]; hudCache.sel = id; info.innerHTML = `<h3>${d.name}<small>${d.role}</small></h3>${d.desc}${statHtml(d, d.tiers[0])}`; ui.rangeAt = { x: plot.x, y: plot.y, r: d.tiers[0].range * (1 + world.mods.range) }; grid.querySelectorAll('.tc').forEach((c) => c.classList.toggle('sel', c.dataset.id === id)); };
    for (const id of TOWER_ORDER) {
      const d = TOWERS[id], locked = !world.canBuild(id), no = world.gold < d.cost;
      const c = el('button', 'tc' + (locked ? ' lock' : no ? ' no' : ''), `<img src="sprites/${d.sprite}.png"><b>${locked ? 'Lv ' + (d.unlock + 1) : '<i class="coin"></i>' + d.cost}</b>`); c.dataset.id = id;
      if (!locked) {
        c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showInfo(id); });
        c.addEventListener('click', () => {
          unlockAudio();
          if (pointer.touch && hudCache.sel !== id) { showInfo(id); sfx('click'); return; }
          if (world.build(popupPlot, id)) closePopup(); else { sfx('deny'); showInfo(id); }
        });
      }
      grid.appendChild(c);
    }
    pop.appendChild(grid); pop.appendChild(info);
    const first = hudCache.sel && world.canBuild(hudCache.sel) ? hudCache.sel : TOWER_ORDER.find((id) => world.canBuild(id));
    showInfo(first); if (pointer.touch) info.innerHTML += '<div style="opacity:.7;margin-top:4px">Tap again to build.</div>';
  } else {
    const t = plot.tower, d = t.def, s = t.s, lvl = t.spec >= 0 ? 4 : t.lvl + 1, next = t.spec < 0 && t.lvl < 2 ? d.tiers[t.lvl + 1] : null, cost = world.upgradeCost(t);
    ui.rangeAt = { x: t.x, y: t.y, r: world.range(t) };
    const info = el('div', 'info', `<h3>${t.spec >= 0 ? s.name : d.name}<small>${t.spec >= 0 ? '★ Mastery' : 'Rank ' + lvl}${t.dmgBuff > 1 ? ' · ☀ +' + pct(t.dmgBuff - 1) : ''}</small></h3>${t.spec >= 0 ? s.desc : d.role}${statHtml(d, s, next)}${d.kind !== 'support' ? `<div style="opacity:.7;margin-top:4px;font-size:12px">⚔ ${t.kills} kills · ${Math.round(t.dmgDone).toLocaleString()} damage dealt</div><div class="vet v${t.vet}">${t.vet ? `🎖 ${VET_NAMES[t.vet]} veteran · +${Math.round(VET_BONUS * t.vet * 100)}% damage` : '🎖 Recruit'}${t.vet < VET_KILLS.length ? ` · next rank at ${VET_KILLS[t.vet]} kills` : ''}</div>` : ''}`); info.style.marginTop = '0';
    pop.appendChild(info);
    if (t.spec < 0 && t.lvl >= 2) {
      if (world.canSpec()) {
        const sp = el('div', 'specs');
        d.specs.forEach((sx, i) => { const b = el('button', 'btn', `<img src="sprites/m_${t.id}_${i}.png" alt="" onerror="this.remove()"><u><i class="coin"></i>${d.specCost}</u>${sx.name}<small>${sx.desc}</small>`); b.disabled = world.gold < d.specCost; b.addEventListener('click', () => { unlockAudio(); if (world.specialize(popupPlot, i)) refreshPopup(); else sfx('deny'); }); sp.appendChild(b); });
        pop.appendChild(sp);
      } else pop.appendChild(el('div', 'info', `🌟 Masteries unlock after you clear level ${SPEC_UNLOCK_LEVEL}.`)).style.minHeight = '0';
    }
    const acts = el('div', 'acts');
    if (cost != null) { const b = el('button', 'btn', `⬆ Upgrade<small><i class="coin"></i> ${cost}</small>`); b.disabled = world.gold < cost; b.addEventListener('click', () => { unlockAudio(); if (world.upgrade(popupPlot)) refreshPopup(); else sfx('deny'); }); acts.appendChild(b); }
    if (d.kind === 'barracks') { const b = el('button', 'btn dark', '⚑ Rally<small>move soldiers</small>'); click(b, startRally); acts.appendChild(b); }
    if (d.kind !== 'barracks' && d.kind !== 'support') { const names = { first: 'First', strong: 'Strongest', near: 'Nearest' }, order = ['first', 'strong', 'near']; const b = el('button', 'btn dark', `🎯 ${names[t.mode]}<small>target</small>`); click(b, () => { world.setMode(popupPlot, order[(order.indexOf(t.mode) + 1) % 3]); refreshPopup(); }); acts.appendChild(b); }
    const sb = el('button', 'btn ' + (sellArm ? 'red' : 'dark'), sellArm ? `Confirm<small>+<i class="coin"></i> ${world.sellValue(t)}</small>` : `Sell<small>+<i class="coin"></i> ${world.sellValue(t)}</small>`);
    click(sb, () => { if (!sellArm) { sellArm = true; refreshPopup(); } else { world.sell(popupPlot); closePopup(); } }); acts.appendChild(sb);
    pop.appendChild(acts);
  }
  placePopup(plot);
}

function startRally() { const pi = popupPlot, t = world.plots[pi].tower; closePopup(); armed = 'rally'; rallyPlot = pi; ui.selPlot = pi; ui.rangeAt = { x: t.x, y: t.y, r: world.range(t) }; if (pointer.touch) toast('Tap the road inside the circle'); }
function disarm() { if (armed === 'rally') { ui.selPlot = -1; ui.rangeAt = null; } armed = null; ui.aim = null; }
function enemyAt(x, y) { let best = null, bd = 1e9; for (const e of world.enemies) { const cy = e.y - e.def.scale * 0.6 - (e.def.flying ? 34 : 0), d = Math.hypot(e.x - x, (cy - y) * 0.8); if (d < e.def.radius + 22 && d < bd) { bd = d; best = e; } } return best; }
function showInspect(e) {
  ui.inspect = e; const d = e.def, ic = $('#inspect'); ic.querySelector('img').src = `sprites/${d.sprite}.png`; ic.querySelector('h3').textContent = d.name;
  ic.querySelector('.tags').innerHTML = `${d.boss ? '<span class="tag" style="color:#ff9a7a">BOSS</span>' : ''}${d.flying ? '<span class="tag">Flying</span>' : ''}<span class="tag">Armor ${pct(d.armor)}</span><span class="tag">Magic resist ${pct(d.mres)}</span><span class="tag">Speed ${d.speed}</span>`;
  ic.querySelector('.tip').textContent = d.tip || ''; ic.classList.add('on');
}
// ------------------------------------------------------------------ input
function toStage(e) { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; }
function plotAt(x, y) {
  let best = -1, bd = 1e9;
  for (const p of world.plots) { const cy = p.tower ? p.y - 30 : p.y, ry = p.tower ? 62 : 34, d = ((p.x - x) / 46) ** 2 + ((cy - y) / ry) ** 2; if (d < 1 && d < bd) { bd = d; best = p.i; } }
  return best;
}
function aimInfo(x, y) { if (armed === 'hero') { const n = world.heroSpot(x, y); return { x: n ? n.x : x, y: n ? n.y : y, r: 24, ok: !!n }; } if (armed === 'rally') { const n = world.rallyOk(rallyPlot, x, y); return { x: n ? n.x : x, y: n ? n.y : y, r: 22, ok: !!n }; } const sp = SPELLS[armed]; if (armed === 'meteor') return { x, y, r: sp.radius, ok: true }; const n = nearestOnPaths(world.paths, x, y); return { x: n.dist <= 90 ? n.x : x, y: n.dist <= 90 ? n.y : y, r: 30, ok: n.dist <= 90 }; }
cv.addEventListener('pointermove', (e) => { if (!world) return; const p = toStage(e); pointer = { ...p, touch: e.pointerType !== 'mouse' }; ui.hoverPlot = armed ? -1 : plotAt(p.x, p.y); cv.style.cursor = armed ? 'crosshair' : ui.hoverPlot >= 0 ? 'pointer' : 'default'; ui.aim = armed ? aimInfo(p.x, p.y) : null; });
cv.addEventListener('pointerdown', (e) => {
  if (!world || ended || paused) return; unlockAudio(); const p = toStage(e); pointer = { ...p, touch: e.pointerType !== 'mouse' };
  if (e.button === 2) { disarm(); closePopup(); return; }
  if (armed === 'rally') { if (world.setRally(rallyPlot, p.x, p.y)) disarm(); else sfx('deny'); return; }
  if (armed === 'hero') { if (world.moveHero(p.x, p.y)) disarm(); else sfx('deny'); return; }
  if (armed) { const a = aimInfo(p.x, p.y), was = armed; if (a.ok && world.cast(armed, a.x, a.y)) { if (was === 'meteor') { sfx.x = a.x; sfx('meteor_fall'); } disarm(); } else sfx('deny'); return; }
  // tapping the Commander arms his move — only when nothing else is being aimed (a meteor dropped on the fight around him must still cast)
  if (world.hero && !world.hero.dead && plotAt(p.x, p.y) < 0 && Math.hypot(world.hero.x - p.x, world.hero.y - 28 - p.y) < 30) { sfx('click'); armHero(); return; }
  const pi = plotAt(p.x, p.y);
  if (pi >= 0) { if (pi === popupPlot) closePopup(); else { sfx('click'); openPopup(pi); } return; }
  closePopup(); const en = enemyAt(p.x, p.y);
  if (en) { sfx('click'); showInspect(en); } else { ui.inspect = null; $('#inspect').classList.remove('on'); }
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (screen !== 'hud' || !world) return;
  if (e.code === 'Space') { e.preventDefault(); if (!paused && !ended && world.callWave()) sfx('click'); }
  else if (e.key >= '1' && e.key <= '3') { const id = SPELL_ORDER[+e.key - 1]; if (SPELLS[id].unlock <= world.unlock) useSpell(id); }
  else if (e.key === 'Escape') { if (armed) disarm(); else if (popupPlot >= 0) closePopup(); else if ($('#modal').classList.contains('on')) { if (paused && !ended) { closeModal(); paused = false; } } else pauseMenu(); }
  else if (e.key === 'h' || e.key === 'H') armHero();
  else if (e.key === 'p' || e.key === 'P') togglePause(); else if (e.key === 'f' || e.key === 'F') cycleSpeed();
});
function togglePause() { if (!world || ended || $('#modal').classList.contains('on')) return; paused = !paused; sfx('pause'); $('#paused').style.display = paused ? 'block' : 'none'; $('#b-pause').textContent = paused ? '▶' : '⏸'; }
function cycleSpeed() { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; save.settings.speed = speed; persist(); sfx('speed', speed); $('#b-speed').textContent = speed + '×'; }
document.addEventListener('visibilitychange', () => { if (document.hidden && world && !ended && !paused && screen === 'hud') togglePause(); });

// ------------------------------------------------------------------ wiring
click($('#b-play'), () => show('map')); click($('#b-how'), howTo);
click($('#b-best'), () => { show('best'); buildBestiary('t'); }); click($('#b-best2'), () => { show('best'); buildBestiary('t'); });
click($('#tab-t'), () => buildBestiary('t')); click($('#tab-e'), () => buildBestiary('e'));
click($('#b-map-back'), () => show('title')); click($('#b-up'), () => { show('up'); buildUpgrades(); });
click($('#b-refund'), () => { refundUpgrades(); buildUpgrades(); });
for (const b of $$('[data-back]')) click(b, () => show(prevScreen === 'hud' ? 'map' : prevScreen === 'best' || prevScreen === 'up' ? 'map' : prevScreen));
click($('#wavebtn'), () => { if (world && !paused && !ended) world.callWave(); });
click($('#b-pause'), togglePause); click($('#b-speed'), cycleSpeed); click($('#b-quit'), pauseMenu);
$('#intro').addEventListener('click', () => { introT = 0.01; });
$('#inspect').addEventListener('click', () => { ui.inspect = null; $('#inspect').classList.remove('on'); });
window.addEventListener('pointerdown', unlockAudio, { once: true });
// a soft tick when the mouse moves onto anything clickable (never on touch, where it would fire with every tap)
{ let lastHover = null; document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const t = e.target.closest && e.target.closest('button, .node:not(.locked), .tc, .boon'); if (t && t !== lastHover && !t.disabled) sfx('hover'); lastHover = t; }); }

// Boon draft (Endless + Daily): the game pauses until one of three is picked.
function openDraft() {
  draftOpen = true; paused = true; closePopup(); disarm();
  const c = modal(`<div style="letter-spacing:3px;font-size:13px;opacity:.8">WAVE ${world.wave + 1} · CHOOSE A BOON</div><h2>A Gift for the Garrison</h2><div class="boongrid">${world.draft.map((id, i) => `<button class="boon panel" data-i="${i}"><div class="bi">${BOONS[id].icon}</div><b>${BOONS[id].name}</b><span>${BOONS[id].desc}</span></button>`).join('')}</div>${world.boons.length ? `<p style="font-size:13px;opacity:.8">Collected so far: ${world.boons.map((id) => BOONS[id].icon).join(' ')}</p>` : ''}`);
  c.style.width = '860px';
  c.querySelectorAll('.boon').forEach((b) => click(b, () => { world.takeBoon(+b.dataset.i); closeModal(); paused = false; draftOpen = false; const rules = mode === 'daily' ? lastExtra.ruleIds.map((r) => `<span class="rule" title="${DAILY_RULES[r].name}: ${DAILY_RULES[r].desc}">${DAILY_RULES[r].icon}</span>`).join('') : ''; $('#boons').innerHTML = rules + world.boons.map((id) => `<span title="${BOONS[id].name}: ${BOONS[id].desc}">${BOONS[id].icon}</span>`).join(''); buildSpells(); }));
}
function callout(text, cls) { const s = $('#streak'); s.textContent = text; s.className = cls || ''; void s.offsetWidth; s.classList.add('go'); }
// every kill: extend the chain (kills within 1.5 s of each other), raise the coin pitch, announce the milestones
function onKill(e) {
  const now = performance.now(); chain.n = now - chain.t < 1500 ? chain.n + 1 : 1; chain.t = now; if (chain.n === 1) chain.lv = 0;
  if (chain.n > run.bestStreak) run.bestStreak = chain.n;
  if (e.gold && chain.n > 1) sfx('coin', Math.min(14, chain.n - 2));
  const lv = STREAKS.filter((x) => chain.n >= x).length;
  if (lv > chain.lv) { chain.lv = lv; callout(STREAKS[lv - 1] + ' KILL STREAK!'); sfx('streak', Math.min(6, lv)); }
  if (e.boss) { slowT = 1.2; duck(1800); }
}
const hooks = { toast, wave: (e) => { hudCache.pw = null; if (e && e.boss) duck(2200); }, end: (won) => { if (won) slowT = 0.9; endLevel(won); }, kill: onKill, impact: () => { freezeT = 0.055; }, duck };
// Draw between the last two simulation steps. Positions are swapped in for the draw and restored straight after.
function lerpIn(a) { for (const arr of [world.enemies, world.soldiers, world.projs]) for (const e of arr) { if (e.px === undefined) continue; const dx = e.x - e.px, dy = e.y - e.py; if (dx * dx + dy * dy > 1600) continue; e._x = e.x; e._y = e.y; e.x = e.px + dx * a; e.y = e.py + dy * a; } }
function lerpOut() { for (const arr of [world.enemies, world.soldiers, world.projs]) for (const e of arr) if (e._x !== undefined) { e.x = e._x; e.y = e._y; e._x = undefined; } }
function waveFeel() {
  if (world.wave !== ws.wave) { ws = { wave: world.wave, lives: world.lives, cleared: false }; return; }
  if (!ws.cleared && world.state === 'run' && !world.pending.length && !world.enemies.length && world.wave + 1 < world.totalWaves) {
    ws.cleared = true;
    if (world.lives >= ws.lives) { run.flawless++; callout('FLAWLESS WAVE', 'gold'); sfx('flawless'); } else sfx('waveclear');
  }
  const danger = world.state === 'run' && world.enemies.length > 0 && world.lives <= Math.max(2, Math.ceil(world.maxLives * 0.25));
  $('#danger').classList.toggle('on', danger);
  if (danger && performance.now() - lastBeat > 950 / speed) { lastBeat = performance.now(); sfx('heartbeat'); }
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (world && screen === 'hud') {
    if (world.draft && !draftOpen && !ended && !$('#modal').classList.contains('on')) openDraft();
    // slow motion (boss kills, the winning blow) and a few frames of hit-stop (meteor impact) are real-time effects on top of the fixed step
    const ts = freezeT > 0 ? 0 : slowT > 0 ? 0.3 : 1; if (!paused) { slowT = Math.max(0, slowT - dt); freezeT = Math.max(0, freezeT - dt); } realDt = dt; ui.arrows = !ended;
    if (!paused && !ended) { acc += dt * speed * ts; let n = 0; while (acc >= STEP && n++ < 8) { world.step(STEP); acc -= STEP; } if (acc > STEP) acc = 0; waveFeel(); }
    else if (ended && !paused) { /* let effects finish */ }
    R.consume(world, sfx, hooks);
    R.ctx.setTransform(R.k, 0, 0, R.k, 0, 0);
    const lerp = !paused && !ended && world.state !== 'prep'; if (lerp) lerpIn(acc / STEP);
    R.draw(world, ui, paused ? 0 : dt * (ended ? 1 : speed) * ts);
    if (lerp) lerpOut();
    updateHud(false, paused ? 0 : dt);
  }
  requestAnimationFrame(frame);
}

async function boot() {
  if (new URLSearchParams(location.search).has('fresh')) resetSave(); // test hook: start from an empty save
  loadSave(); fit(); initAudio(); syncSet();
  await Promise.all([loadAssets((f) => { $('#bar i').style.width = Math.round(f * 100) + '%'; }), loadTracks()]);
  $('#s-title').style.backgroundImage = 'url(sprites/bg_title.jpg)'; $('#mapworld').style.backgroundImage = 'url(sprites/bg_world.jpg)';
  const q = new URLSearchParams(location.search);
  window.__eh = { get world() { return world; }, startLevel, save, show, R, ui, get state() { return { screen, paused, ended, speed, levelId, mode }; }, endLevel, LEVELS, TOWERS, ENEMIES, IMG, get feel() { return { slowT, freezeT, chain: chain.n, best: run.bestStreak, flawless: run.flawless, shownGold }; } };
  if (q.has('level')) startLevel(Math.max(0, Math.min(LEVELS.length - 1, +q.get('level') || 0)), q.get('mode') || 'normal'); else show('title');
  requestAnimationFrame(frame);
}
boot();
