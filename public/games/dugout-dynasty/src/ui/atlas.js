// Sprite sheets baked from the 3D ballplayer (art/*.png + manifest.json), recoloured per team.
let man = null; const imgs = {}; const cache = new Map();
export async function loadAtlas() {
  try {
    const r = await fetch('art/manifest.json', { cache: 'no-cache' }); if (!r.ok) return false; man = await r.json();
    await Promise.all(Object.keys(man).map((n) => new Promise((res, rej) => { const im = new Image(); im.onload = () => { imgs[n] = im; res(); }; im.onerror = rej; im.src = 'art/' + n + '.png?v=' + (globalThis.DD_V || ''); })));
    return true;
  } catch (e) { man = null; return false; }
}
export const hasAtlas = () => !!man;
function hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0, mx / 255]; }
function rgb(h, s, v) { const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; let r, g, b; if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; }
// style: { color: '#rrggbb' (team colour replaces the red kit), away: bool (grey pants) }
export function teamArt(style) {
  const key = style.color + (style.away ? 'A' : 'H'); if (cache.has(key)) return cache.get(key);
  const n = parseInt(style.color.slice(1), 16), t = hsv((n >> 16) & 255, (n >> 8) & 255, n & 255), set = {};
  for (const name in man) {
    const im = imgs[name], c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 255) continue;                               // transparent or outline
      const [h, s, v] = hsv(d[i], d[i + 1], d[i + 2]);
      if (s > 0.55 && (h < 13 || h > 345)) { const q = rgb(t[0], Math.min(1, t[1] * (0.6 + 0.4 * s)), Math.min(1, v * (0.35 + 0.75 * t[2]))); d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; }
      else if (style.away && s < 0.16 && v > 0.62) { d[i] *= 0.78; d[i + 1] *= 0.8; d[i + 2] *= 0.86; }
    }
    x.putImageData(id, 0, 0); set[name] = c;
  }
  cache.set(key, set); return set;
}
// draw frame `f` of sheet `name` with the feet at (x, y)
export function drawArt(ctx, set, name, f, x, y, flip = false) {
  const m = man[name], fr = ((f % m.frames) + m.frames) % m.frames; x = Math.round(x); y = Math.round(y);
  if (!flip) ctx.drawImage(set[name], fr * m.w, 0, m.w, m.h, x - m.ax, y - m.ay, m.w, m.h);
  else { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(set[name], fr * m.w, 0, m.w, m.h, -m.ax, y - m.ay, m.w, m.h); ctx.restore(); }
}
export const frames = (name) => man[name].frames;
