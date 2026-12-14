// Save data + permanent upgrades (bought with campaign stars; refundable at any time).
import { LEVELS, V1_LEVEL_MAP } from './data/levels.js';
import { ACHIEVEMENTS, HEROES } from './data/extras.js';
const KEY = 'last_bastion_save_v1', OLD_KEY = 'emberhold_save_v1'; // OLD_KEY: pre-rename saves are picked up once

// Each track has 4 ranks costing 1, 2, 3, 4 stars (8 tracks x 10 = 80 = every star in the game). vals = cumulative bonus per rank.
export const UPGRADES = [
  { id: 'phys', detail: 'Raises the damage of every physical attack: Archer Towers, Bombards and Ballistae (and all their masteries), plus every sword blow from barracks soldiers and your Commander. Physical damage is reduced by enemy armor, so this is strongest against unarmored monsters.', name: 'Fletching', icon: '🏹', desc: 'Physical tower damage', vals: [0.08, 0.16, 0.25, 0.35], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.phys += v; } },
  { id: 'magic', detail: 'Raises the damage of every magic tower: Mage Spires, Frost Obelisks, Storm Totems and Dragon Braziers, including the burning the brazier leaves behind. Magic ignores armor but is reduced by magic resistance.', name: 'Arcana', icon: '🔮', desc: 'Magic tower damage', vals: [0.08, 0.16, 0.25, 0.35], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.magic += v; } },
  { id: 'dot', detail: "Raises pure damage, which ignores both armor and magic resistance: the poison from Venom Groves (and Plaguebloom / Corrosive Brew clouds) and the searing beam of the Sun's Wrath shrine. It does not affect the Meteor spell (see Sorcery).", name: 'Alchemy', icon: '⚗️', desc: 'Poison and holy damage', vals: [0.1, 0.2, 0.32, 0.45], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.dot += v; } },
  { id: 'range', detail: "Every tower reaches further: attack range, the Sun Shrine's aura, and how far from a barracks you may plant its rally flag. A small number, but it applies to everything you build.", name: 'Spyglass', icon: '🔭', desc: 'Range of every tower', vals: [0.03, 0.06, 0.1, 0.14], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.range += v; } },
  { id: 'soldier', detail: 'More health for barracks soldiers (all ranks and both masteries) and for your Commander, so they hold the road longer. It does not change the Militia spell (see Sorcery).', name: 'Garrison', icon: '🛡️', desc: 'Soldier and hero health', vals: [0.15, 0.3, 0.5, 0.75], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.soldier += v; m.hero += v; } },
  { id: 'gold', detail: 'You start every level with more gold, and every monster pays a slightly larger bounty (40% of the listed bonus). More towers on the first wave, and it keeps paying all level.', name: 'Treasury', icon: '<i class="coin"></i>', desc: 'Starting gold and bounties', vals: [0.08, 0.16, 0.25, 0.35], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.gold += v; m.bounty += v * 0.4; } },
  { id: 'lives', detail: 'Extra lives in Normal and Endless. Star ratings are based on the share of lives you keep, so the thresholds scale with it. Hard Mode always has exactly 10 lives and ignores this upgrade.', name: 'Ramparts', icon: '❤️', desc: 'Extra lives', vals: [2, 4, 7, 10], fmt: (v) => `+${v}`, apply: (m, v) => { m.lives += v; } },
  { id: 'spell', detail: 'Stronger spells: Meteor deals more damage and Militia have more health by the listed amount. Every spell also recharges faster (cooldowns shrink by 30% of the listed bonus; for example +50% power means 15% shorter cooldowns).', name: 'Sorcery', icon: '☄️', desc: 'Spell power, shorter cooldowns', vals: [0.15, 0.3, 0.5, 0.75], fmt: (v) => `+${Math.round(v * 100)}%`, apply: (m, v) => { m.spell += v; m.cd += v * 0.3; } },
];
export const RANK_COST = [1, 2, 3, 4];
export const MAX_RANK = 4;

const fresh = () => ({ v: 2, levels: {}, up: {}, seen: [], endless: {}, settings: { sfx: true, music: true, speed: 1 }, tut: {}, life: {}, ach: {}, daily: { last: '', streak: 0, best: {} }, hero: 'knight' });
export let save = fresh();
export function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY) || 'null'); if (s && s.v === 1) { // v1 had 12 levels: remap ids onto the 20-level campaign
      const lv = {}, en = {}; for (const k in s.levels || {}) if (V1_LEVEL_MAP[k] != null) lv[V1_LEVEL_MAP[k]] = s.levels[k]; for (const k in s.endless || {}) if (V1_LEVEL_MAP[k] != null) en[V1_LEVEL_MAP[k]] = s.endless[k];
      s.levels = lv; s.endless = en; s.v = 2;
    }
    if (s && s.v === 2) save = { ...fresh(), ...s, settings: { ...fresh().settings, ...(s.settings || {}) } }; } catch (e) { save = fresh(); }
  return save;
}
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } }
export function resetSave() { save = fresh(); persist(); }

export const levelRec = (id) => save.levels[id] || { stars: 0, heroic: false, best: 0 };
// Furthest point reached: the level after the highest one cleared (levels added to the middle of the campaign later stay open).
export function progress() { let n = 0; for (let i = 0; i < LEVELS.length; i++) if (levelRec(i).stars > 0) n = i + 1; return n; }
export function totalStars() { let s = 0; for (const k in save.levels) s += (save.levels[k].stars || 0) + (save.levels[k].heroic ? 1 : 0); return s; }
export function spentStars() { let s = 0; for (const u of UPGRADES) { const r = save.up[u.id] || 0; for (let i = 0; i < r; i++) s += RANK_COST[i]; } return s; }
export const freeStars = () => totalStars() - spentStars();
export function buyUpgrade(id) { const r = save.up[id] || 0; if (r >= MAX_RANK || freeStars() < RANK_COST[r]) return false; save.up[id] = r + 1; persist(); return true; }
export function refundUpgrades() { save.up = {}; persist(); }
export function mods() {
  const m = { phys: 0, magic: 0, range: 0, soldier: 0, hero: 0, gold: 0, lives: 0, spell: 0, cd: 0, bounty: 0, refund: 0, early: 0, dot: 0 };
  for (const u of UPGRADES) { const r = save.up[u.id] || 0; if (r > 0) u.apply(m, u.vals[r - 1]); }
  return m;
}
export function recordResult(id, mode, stars, score) {
  const r = save.levels[id] || (save.levels[id] = { stars: 0, heroic: false, best: 0 });
  const before = totalStars();
  if (mode === 'normal') r.stars = Math.max(r.stars, stars);
  if (mode === 'heroic' && stars > 0) r.heroic = true;
  if (mode === 'endless') save.endless[id] = Math.max(save.endless[id] || 0, score);
  persist(); return totalStars() - before;
}

// ---- lifetime counters, achievements, heroes, daily challenge
export function addLife(d) { const l = save.life; for (const k in d) { if (k.startsWith('best')) l[k] = Math.max(l[k] || 0, d[k]); else l[k] = (l[k] || 0) + d[k]; } persist(); }
// Returns the achievements that were just earned (and records them).
export function checkAchievements() { const out = []; for (const a of ACHIEVEMENTS) { if (save.ach[a.id]) continue; let done = false; try { done = a.test(save, save.life)[0]; } catch (e) { done = false; } if (done) { save.ach[a.id] = Date.now(); out.push(a); } } if (out.length) persist(); return out; }
export const achCount = () => Object.keys(save.ach).length;
export const heroUnlocked = (id) => !HEROES[id].unlock || !!save.ach[HEROES[id].unlock];
export function currentHero() { return HEROES[save.hero] && heroUnlocked(save.hero) ? save.hero : 'knight'; }
export function setHero(id) { if (HEROES[id] && heroUnlocked(id)) { save.hero = id; persist(); return true; } return false; }
export function dateKey(d = new Date()) { return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; }
// Streak counts consecutive calendar days with at least one finished daily run.
export function recordDaily(key, score, won) {
  const dly = save.daily; const firstToday = dly.last !== key;
  if (firstToday) { const y = new Date(); y.setDate(y.getDate() - 1); dly.streak = dly.last === dateKey(y) ? dly.streak + 1 : 1; dly.last = key; }
  const prev = dly.best[key] || 0; if (score > prev) dly.best[key] = score;
  for (const k of Object.keys(dly.best)) if (k < key && Object.keys(dly.best).length > 14) delete dly.best[k];
  addLife({ dailies: firstToday ? 1 : 0, dailyWins: won && !dly.won?.[key] ? 1 : 0, bestStreak: dly.streak });
  if (won) { dly.won = { [key]: true }; }
  persist(); return { firstToday, best: dly.best[key], improved: score > prev };
}
export function dailyStreakAlive() { const y = new Date(); y.setDate(y.getDate() - 1); return save.daily.last === dateKey() || save.daily.last === dateKey(y) ? save.daily.streak : 0; }
export function profileName() { try { const p = JSON.parse(localStorage.getItem('imaginex_profile') || 'null'); return p && p.nickname ? String(p.nickname).trim().slice(0, 16) : ''; } catch (e) { return ''; } }
export const dailyBoardId = (key) => 'last-bastion-daily-' + key;
export function postDaily(key, score) { const n = profileName(); if (!n || !(score > 0)) return Promise.resolve(false); return fetch('/api/leaderboard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: n, gameId: dailyBoardId(key), score: Math.round(score) }) }).then((r) => r.ok).catch(() => false); }
// Campaign board: total stars (a Hard Mode clear counts as one more star). Posted once per new total; retried next time if the server was unreachable.
export const STARS_BOARD = 'last-bastion-stars';
export function postStars() { const n = profileName(), s = totalStars(); if (!n || !(s > 0) || save.starsPosted === n + ':' + s) return Promise.resolve(false); return fetch('/api/leaderboard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: n, gameId: STARS_BOARD, score: s }) }).then((r) => { if (r.ok) { save.starsPosted = n + ':' + s; persist(); } return r.ok; }).catch(() => false); }
// Any board by id -> rows, or null when the server cannot be reached (e.g. the game opened outside the console).
export function fetchBoard(id) { return fetch('/api/leaderboard?gameId=' + id).then((r) => (r.ok ? r.json() : null)).then((rows) => (Array.isArray(rows) ? rows : null)).catch(() => null); }
export function fetchDaily(key) { return fetch('/api/leaderboard?gameId=' + dailyBoardId(key)).then((r) => (r.ok ? r.json() : [])).then((rows) => (Array.isArray(rows) ? rows : [])).catch(() => null); }

// ImagineX console leaderboard contract (the console stamps the profile nickname).
export function postScore(score) { try { window.parent && window.parent.postMessage({ type: 'imaginex-score', gameId: 'last-bastion', score: Math.round(score) }, '*'); } catch (e) { /* standalone */ } }
