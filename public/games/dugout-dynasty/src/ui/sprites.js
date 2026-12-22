// Pixel-art sprites, authored as character grids and coloured per team.
// c cap, C brim, s skin, e eye, j jersey, J jersey shade / belt, p pants, P pants shade, t socks, k shoes, g glove, w white, o outline
const FIELD_FRONT = [
  '....cccc....',
  '...cccccc...',
  '...cccccc...',
  '..CCCCCCCC..',
  '...sessse...',
  '...ssssss...',
  '..jjjjjjjj..',
  '.sjjjjjjjjs.',
  '.sjjjjjjjjs.',
  '..jjjjjjjj..',
  '..JJJJJJJJ..',
  '..pppppppp..',
];
const FIELD_BACK = [
  '....cccc....',
  '...cccccc...',
  '...cccccc...',
  '...cccccc...',
  '...ssssss...',
  '...ssssss...',
  '..jjjjjjjj..',
  '.sjjjjjjjjs.',
  '.sjjjjjjjjs.',
  '..jjjjjjjj..',
  '..JJJJJJJJ..',
  '..pppppppp..',
];
const LEGS = [
  ['..ppp..ppp..', '..ppp..ppp..', '..ttt..ttt..', '..kkk..kkk..'],   // standing
  ['..ppp..ppp..', '..ppp...tt..', '..ttt...kk..', '..kkk.......'],   // run a
  ['..ppp..ppp..', '..tt...ppp..', '..kk...ttt..', '.......kkk..'],   // run b
];
const GLOVE_ROWS = { 7: '.gjjjjjjjjs.', 8: 'ggjjjjjjjjs.' };

// pitcher / batter bodies for the close view (arms are drawn in code)
const BIG_FRONT = [
  '.....cccccc.....',
  '....cccccccc....',
  '....cccccccc....',
  '...CCCCCCCCCC...',
  '....sessssse....',
  '....ssssssss....',
  '.....ssssss.....',
  '...jjjjjjjjjj...',
  '..jjjjjjjjjjjj..',
  '..jjjjjjjjjjjj..',
  '..jjjjjjjjjjjj..',
  '...jjjjjjjjjj...',
  '...jjjjjjjjjj...',
  '...JJJJJJJJJJ...',
  '...pppppppppp...',
  '...pppppppppp...',
];
const BIG_BACK = [
  '.....cccccc.....',
  '....cccccccc....',
  '....cccccccc....',
  '....cccccccc....',
  '....cccccccc....',
  '....ssssssss....',
  '.....ssssss.....',
  '...jjjjjjjjjj...',
  '..jjjjjjjjjjjj..',
  '..jjjjjjjjjjjj..',
  '..jjjjjjjjjjjj..',
  '...jjjjjjjjjj...',
  '...jjjjjjjjjj...',
  '...JJJJJJJJJJ...',
  '...pppppppppp...',
  '...pppppppppp...',
];
const BIG_LEGS = [
  ['...pppp..pppp...', '...pppp..pppp...', '...pppp..pppp...', '...pppp..pppp...', '...tttt..tttt...', '...tttt..tttt...', '..kkkkk..kkkkk..'],   // standing
  ['...pppp..pppp...', '...pppp..pppp...', '...pppp..ptttt..', '...pppp...tttt..', '...tttt...kkkk..', '...tttt.........', '..kkkkk.........'],   // leg kick
  ['..pppp....pppp..', '..pppp....pppp..', '.pppp......pppp.', '.pppp......pppp.', '.tttt......tttt.', '.tttt......tttt.', 'kkkkk......kkkkk'],   // wide (stride / batting stance)
];

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export const OUTLINE = '#1a1420';
function palette(st) {
  return { c: st.cap, C: shade(st.cap, -0.3), s: st.skin || '#e0ac7e', e: '#2a1c14', j: st.jersey, J: shade(st.jersey, -0.22), p: st.pants, P: shade(st.pants, -0.15), t: st.trim, k: '#22202a', g: '#8a5a2b', w: '#ffffff', o: OUTLINE };
}
function build(rows, pal, outline = true) {
  const w = rows[0].length, h = rows.length, pad = outline ? 1 : 0;
  const c = document.createElement('canvas'); c.width = w + pad * 2; c.height = h + pad * 2; const x = c.getContext('2d');
  const solid = (i, j) => j >= 0 && j < h && i >= 0 && i < w && rows[j][i] !== '.';
  if (outline) { x.fillStyle = OUTLINE; for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!solid(i, j) && (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1))) x.fillRect(i + pad, j + pad, 1, 1); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ch = rows[j][i]; if (ch === '.') continue; x.fillStyle = pal[ch] || '#f0f'; x.fillRect(i + pad, j + pad, 1, 1); }
  return c;
}
const cache = new Map();
// st: { jersey, pants, cap, trim, skin }
export function spriteSet(st) {
  const key = [st.jersey, st.pants, st.cap, st.trim, st.skin].join('|'); if (cache.has(key)) return cache.get(key);
  const pal = palette(st), withGlove = FIELD_FRONT.map((r, i) => GLOVE_ROWS[i] || r);
  const set = {
    front: LEGS.map((l) => build([...FIELD_FRONT, ...l], pal)), back: LEGS.map((l) => build([...FIELD_BACK, ...l], pal)),
    glove: LEGS.map((l) => build([...withGlove, ...l], pal)),
    bigFront: BIG_LEGS.map((l) => build([...BIG_FRONT, ...l], pal)), bigBack: BIG_LEGS.map((l) => build([...BIG_BACK, ...l], pal)), pal,
  };
  cache.set(key, set); return set;
}
// draw with the feet centred on (x, y)
export function blit(ctx, spr, x, y, flip = false) {
  const dx = Math.round(x - spr.width / 2), dy = Math.round(y - spr.height + 1);
  if (!flip) { ctx.drawImage(spr, dx, dy); return; }
  ctx.save(); ctx.translate(dx + spr.width, dy); ctx.scale(-1, 1); ctx.drawImage(spr, 0, 0); ctx.restore();
}
// chunky pixel line (for arms and bats)
export function pline(ctx, x0, y0, x1, y1, w, col, outline = true) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), o = Math.floor(w / 2);
  if (outline) { ctx.fillStyle = OUTLINE; for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - o - 1, Math.round(y0 + ((y1 - y0) * i) / n) - o - 1, w + 2, w + 2); }
  ctx.fillStyle = col; for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, w, w);
}
// The ball: round, with a dark rim, a shaded underside and (when it is big enough to see) a red seam.
export function pball(ctx, x, y, r, spin = 0) {
  x = Math.round(x); y = Math.round(y); r = Math.max(1, Math.round(r));
  const row = (dy, rad) => Math.round(Math.sqrt(Math.max(0, rad * rad - dy * dy)));
  ctx.fillStyle = OUTLINE; for (let dy = -r - 1; dy <= r + 1; dy++) { const h = row(dy, r + 1.3); ctx.fillRect(x - h, y + dy, 2 * h + 1, 1); }
  ctx.fillStyle = '#ffffff'; for (let dy = -r; dy <= r; dy++) { const h = row(dy, r + 0.3); ctx.fillRect(x - h, y + dy, 2 * h + 1, 1); }
  if (r >= 2) { ctx.fillStyle = '#cfd3e2'; for (let dy = Math.ceil(r * 0.35); dy <= r; dy++) { const h = row(dy, r + 0.3); ctx.fillRect(x - h + Math.round(h * 0.5), y + dy, 2 * h + 1 - Math.round(h * 0.5), 1); } }
  if (r >= 3) { ctx.fillStyle = '#d0342c'; const o = Math.round(r * 0.45); if (spin) { ctx.fillRect(x - r + 1, y - o, 2, 1); ctx.fillRect(x - 1, y - o - 1, 2, 1); ctx.fillRect(x + r - 2, y + o, 2, 1); ctx.fillRect(x, y + o + 1, 2, 1); } else { ctx.fillRect(x - o, y - r + 1, 1, 2); ctx.fillRect(x - o - 1, y - 1, 1, 2); ctx.fillRect(x + o, y + r - 2, 1, 2); ctx.fillRect(x + o + 1, y, 1, 2); } }
}
export { shade };
