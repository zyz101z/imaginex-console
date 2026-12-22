// Sprite sheets baked from the 3D ballplayer (art/reg.png, slim.png, stocky.png: the same sheets for three builds;
// art/extra.png: catcher, umpire, portrait; art/manifest.json says where each sheet lies). Recoloured per club and per man.
let man = null; const imgs = {}; const cache = new Map(); const big = [];
export async function loadAtlas() {
  try {
    const r = await fetch('art/manifest.json?v=' + (globalThis.DD_V || ''), { cache: 'no-cache' }); if (!r.ok) return false; const m = await r.json();
    await Promise.all(m.images.map((n) => new Promise((res, rej) => { const im = new Image(); im.onload = () => { imgs[n] = im; res(); }; im.onerror = rej; im.src = 'art/' + n + '.png?v=' + (globalThis.DD_V || ''); })));
    man = m.sheets; return true;
  } catch (e) { man = null; return false; }
}
export const hasAtlas = () => !!man;
export const sheetInfo = (name) => man[name];
function hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0, mx / 255]; }
function rgb(h, s, v) { const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; let r, g, b; if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; }

// ---------- who he is to look at ----------
// Nothing is stored in the save: a player's looks come from his id and name, so the same man always looks the same.
export const SKINS = [[1, 1, 1], [0.9, 0.81, 0.73], [0.71, 0.57, 0.46], [0.5, 0.38, 0.31]];           // light, tan, brown, dark (multipliers on the baked skin)
const HAIR = [[58, 40, 26], [24, 20, 20], [196, 152, 76], [150, 70, 36], [120, 120, 124]];       // brown, black, blond, red, grey
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function lookOf(p) {
  if (!p) return { skin: 0, build: 'reg', hair: 0, face: 0, num: 0 };
  const h = hashStr((p.id ?? 0) + '|' + (p.name || '')), r = (n, m) => ((h >>> n) % m);
  const skin = [0, 0, 0, 1, 1, 2, 2, 3][r(0, 8)], d = (p.pow ?? 5) - (p.spd ?? 5);
  const build = p.vel != null ? ['reg', 'slim', 'stocky', 'reg', 'slim'][r(3, 5)] : d >= 3 ? 'stocky' : d <= -3 ? 'slim' : ['reg', 'reg', 'slim', 'stocky'][r(3, 4)];
  const old = (p.age ?? 25) >= 33;
  const hair = old && r(7, 3) === 0 ? 4 : skin >= 2 ? [1, 1, 0][r(9, 3)] : [0, 0, 1, 2, 3][r(9, 5)];
  // face: 0 clean, 1 stubble, 2 moustache, 3 beard, +16 glasses
  const face = ((p.age ?? 25) < 21 ? 0 : [0, 0, 1, 1, 2, 3, 3, 0][r(12, 8)]) + (r(19, 13) === 0 ? 16 : 0);
  return { skin, build, hair, face, num: 1 + r(5, 98) };
}
// squad numbers: every man gets his own (two who hash to the same number are moved apart)
export function teamNumbers(team) {
  const used = new Set(), out = new Map();
  for (const p of [...team.players].sort((a, b) => a.id - b.id)) { let n = lookOf(p).num; while (used.has(n)) n = (n % 99) + 1; used.add(n); out.set(p.id, n); }
  return out;
}

// ---------- recolouring ----------
// Is this baked colour skin? Wide enough to take the bright rim and the shaded side of an arm (a missed pixel stays pale and shows as a
// dot on a dark-skinned man), narrow enough to leave the glove leather (deeper, hue 24+) and the bat (hue 36+) alone.
const isSkinHSV = (h, s, v) => h >= 6 && h < 31 && v > 0.35 && s >= 0.17 && (s <= 0.62 || (s <= 0.75 && (v >= 0.66 || h < 22))) && !(h >= 29 && s > 0.56);
// style: { color: '#rrggbb' (the club colour replaces the red kit), away: bool (grey pants), skin: 0..3, build, role: 'ump', hair }
function tint(d, style) {
  const n = parseInt(style.color.slice(1), 16), t = hsv((n >> 16) & 255, (n >> 8) & 255, n & 255), sk = SKINS[style.skin || 0], ump = style.role === 'ump', hair = style.hair ? HAIR[style.hair] : null;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 255) continue;                               // transparent or outline
    const [h, s, v] = hsv(d[i], d[i + 1], d[i + 2]);
    if (s > 0.55 && (h < 13 || h > 345)) { const q = ump ? [44 * v + 8, 48 * v + 8, 62 * v + 10] : rgb(t[0], Math.min(1, t[1] * (0.6 + 0.4 * s)), Math.min(1, v * (0.35 + 0.75 * t[2]))); d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; }
    else if ((h < 6 || h > 340) && s >= 0.17 && s <= 0.55 && v > 0.4) { const q = ump ? [70 * v + 40, 74 * v + 40, 86 * v + 44] : rgb(t[0], Math.min(1, t[1] * s / 0.8), v); d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; }   // where the red kit meets the white: pink in the bake, a paler club colour here
    else if (isSkinHSV(h, s, v)) { if (style.skin) { d[i] *= sk[0]; d[i + 1] *= sk[1]; d[i + 2] *= sk[2]; } }
    else if (hair && v < 0.42 && s > 0.4 && h >= 14 && h < 46) { const k = 0.6 + v * 1.6; d[i] = Math.min(255, hair[0] * k); d[i + 1] = Math.min(255, hair[1] * k); d[i + 2] = Math.min(255, hair[2] * k); }
    else if (s < 0.16 && v > 0.62) { if (ump) { d[i] *= 0.5; d[i + 1] *= 0.52; d[i + 2] *= 0.58; } else if (style.away) { d[i] *= 0.78; d[i + 1] *= 0.8; d[i + 2] *= 0.86; } }
  }
}
function sheetOf(style, name) {
  const m = man[name], build = m.src === 'extra' ? 'extra' : style.build || 'reg', key = [name, build, style.color, style.away ? 1 : 0, style.skin || 0, style.role || '', style.hair || 0].join('|');
  let c = cache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = m.w * m.frames; c.height = m.h; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(imgs[build], m.x, m.y, c.width, m.h, 0, 0, c.width, m.h);
  const id = x.getImageData(0, 0, c.width, c.height); tint(id.data, style); x.putImageData(id, 0, 0);
  cache.set(key, c);
  if (c.width > 1500) { big.push(key); if (big.length > 8) cache.delete(big.shift()); }     // the batter sheets are large: keep only the latest few
  return c;
}
// An art set is a style: the sheets are tinted the first time each is drawn.
export function teamArt(style) { return { style: { build: 'reg', skin: 0, ...style } }; }
// the same club's kit on one particular man
export function manArt(base, p, extra) { const l = lookOf(p); return { style: { ...base.style, skin: l.skin, build: l.build, hair: l.hair, ...extra } }; }
// draw frame `f` of sheet `name` with the feet at (x, y)
export function drawArt(ctx, set, name, f, x, y, flip = false) {
  const m = man[name], fr = ((f % m.frames) + m.frames) % m.frames, img = sheetOf(set.style, name); x = Math.round(x); y = Math.round(y);
  if (!flip) ctx.drawImage(img, fr * m.w, 0, m.w, m.h, x - m.ax, y - m.ay, m.w, m.h);
  else { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(img, fr * m.w, 0, m.w, m.h, -m.ax, y - m.ay, m.w, m.h); ctx.restore(); }
}
export const frames = (name) => man[name].frames;
// a named point baked with a sheet (pixels from the feet anchor), mirrored for a flipped sprite
export function artPoint(name, f, pt, flip = false) { const m = man[name], q = m.pts && m.pts[Math.max(0, Math.min(m.frames - 1, f))][pt]; if (!q) return null; return [(q[0] - m.ax) * (flip ? -1 : 1), q[1] - m.ay, q[2], q[3]]; }

// ---------- the head-and-shoulders picture for the player cards ----------
const faces = new Map();
export function portrait(p, color, away = false) {
  if (!man || !man.face) return '';
  const l = lookOf(p), key = [color, away ? 1 : 0, l.skin, l.hair, l.face].join('|'); if (faces.has(key)) return faces.get(key);
  const src = sheetOf({ color, away, skin: l.skin, hair: l.hair, build: 'reg' }, 'face'), c = document.createElement('canvas'); c.width = 40; c.height = 40; const x = c.getContext('2d');
  x.drawImage(src, 4, 8, 40, 40, 0, 0, 40, 40);
  const id = x.getImageData(0, 0, 40, 40), d = id.data, hc = HAIR[l.hair] || HAIR[0], kind = l.face & 7, sk = SKINS[l.skin];
  const at = (px, py) => ((py - 8) * 40 + (px - 4)) * 4, isSkin = (k) => { if (d[k + 3] < 255) return false; const [h, s, v] = hsv(Math.min(255, d[k] / sk[0]), Math.min(255, d[k + 1] / sk[1]), Math.min(255, d[k + 2] / sk[2])); return isSkinHSV(h, s, v); };
  const put = (px, py, c3, a = 1) => { if (px < 4 || px >= 44 || py < 8 || py >= 48) return; const k = at(px, py); if (d[k + 3] < 255) return; for (let n = 0; n < 3; n++) d[k + n] = d[k + n] * (1 - a) + c3[n] * a; };
  if (kind === 1) for (let py = 35; py <= 41; py++) for (let px = 12; px <= 30; px++) { if (isSkin(at(px, py))) put(px, py, [40, 34, 34], py === 35 ? 0.1 : 0.2); }      // a five-o'clock shadow: an even shade, no pattern
  if (kind === 2 || kind === 3) for (let px = 16; px <= 25; px++) { put(px, 34, hc, 0.85); if (px > 16 && px < 25) put(px, 35, hc, 0.6); }
  if (kind === 3) for (let py = 33; py <= 41; py++) for (let px = 11; px <= 31; px++) { const k = at(px, py); if (isSkin(k) && (px < 15 || px > 26 || py >= 37)) put(px, py, hc, 0.8); }
  if (l.face & 16) { const fr = [26, 28, 40]; for (const ex of [14, 23]) for (let px = ex; px < ex + 7; px++) { put(px, 28, fr); put(px, 32, fr); } for (const ex of [14, 20, 23, 29]) for (let py = 28; py <= 32; py++) put(ex, py, fr); put(21, 30, fr); put(22, 30, fr); }
  x.putImageData(id, 0, 0);
  const url = c.toDataURL(); faces.set(key, url); return url;
}
