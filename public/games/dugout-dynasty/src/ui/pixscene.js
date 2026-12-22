// Pixel-art ballparks. Everything is drawn at 320x180 and scaled up 4x with no smoothing.
import { fenceDist, BASES } from '../engine/play.js';
import { PLATE_X, PLATE_Y, MOUND_Y } from '../engine/duel.js';

export const K = 2;                       // pixels per logic unit: the duel view is laid out on a 320x180 grid
export const LW = 320 * K, LH = 180 * K;
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const CROWD = [[232, 201, 160], [201, 143, 98], [240, 224, 208], [217, 83, 79], [63, 127, 208], [241, 196, 15], [255, 255, 255], [46, 204, 113], [155, 89, 182], [230, 126, 34]];
// per league: sky top, sky bottom, grass a, grass b, dirt, wall, stands
const THEMES = [
  { sky: [92, 172, 240], grass: [86, 170, 74], grass2: [78, 158, 68], dirt: [200, 146, 92], wall: [146, 110, 70], top: [112, 82, 50], stands: [74, 120, 62], crowd: 0.0 },
  { sky: [104, 176, 236], grass: [84, 172, 76], grass2: [76, 160, 70], dirt: [204, 150, 96], wall: [150, 114, 74], top: [116, 86, 54], stands: [70, 78, 96], crowd: 0.35 },
  { sky: [120, 170, 226], grass: [80, 168, 78], grass2: [72, 156, 72], dirt: [198, 146, 96], wall: [36, 100, 66], top: [241, 196, 15], stands: [62, 68, 86], crowd: 0.6 },
  { sky: [228, 150, 110], grass: [74, 160, 78], grass2: [66, 148, 72], dirt: [190, 138, 92], wall: [34, 94, 62], top: [241, 196, 15], stands: [54, 58, 78], crowd: 0.8 },
  { sky: [22, 30, 66], grass: [58, 140, 74], grass2: [52, 130, 68], dirt: [170, 124, 84], wall: [28, 84, 58], top: [241, 196, 15], stands: [30, 34, 54], crowd: 0.9 },
  { sky: [14, 18, 48], grass: [56, 144, 80], grass2: [50, 134, 74], dirt: [172, 126, 88], wall: [30, 60, 110], top: [255, 220, 90], stands: [26, 28, 50], crowd: 1.0 },
];
// The hour a park is usually seen at, and the sky for any other hour a game is played there.
export const usualSky = (tier) => (tier === 3 ? 'dusk' : tier >= 4 ? 'night' : 'day');
const SKY = { day: [104, 176, 236], dusk: [228, 150, 110], night: [18, 24, 58] };
export const theme = (tier, sky) => { const th = THEMES[Math.max(0, Math.min(5, tier | 0))]; return sky && sky !== usualSky(tier) ? { ...th, sky: SKY[sky] } : th; };
// People in the seats: each is a little figure (a head over a shirt) in his own seat, with empty seats between them, and the
// colours pulled toward the shade of the stand so the crowd sits behind the play instead of fizzing like static.
const SKIN = [[232, 201, 160], [201, 143, 98], [240, 224, 208], [150, 104, 72]];
let MARK = 0, CSEED = 11;                 // MARK: what the last pixel was (1 a seat, 2 the steps and aisles between them), for the crowd layers
const seatTaken = (cx, cy, th) => hash(cx, cy, CSEED) <= th.crowd * 0.86;
const fanShirt = (cx, cy, home) => (hash(cx, cy, CSEED + 3) < 0.22 ? home : CROWD[Math.floor(hash(cx, cy, CSEED + 5) * CROWD.length)]);
const fanSkin = (cx, cy) => SKIN[Math.floor(hash(cx, cy, CSEED + 7) * SKIN.length)];
function crowdPx(x, y, th, home) {
  const cx = Math.floor(x / 3), cy = Math.floor(y / 4), ix = x - cx * 3, iy = y - cy * 4, back = th.stands.map((v) => v + ((cy & 1) ? 6 : 0));
  MARK = 1;
  if (!seatTaken(cx, cy, th) || ix === 2 || iy === 3) return back;                    // an empty seat, or the gap between seats
  const mix = (c, k) => c.map((v, n) => Math.round(v * k + back[n] * (1 - k)));
  if (iy === 0) return ix === 0 ? back : mix(fanSkin(cx, cy), 0.8);   // head
  return mix(fanShirt(cx, cy, home), 0.62);
}
// The same people on their feet with their arms in the air, one see-through layer for each third of the crowd (the keen ones,
// the ones who join in, and everybody else). The match lays these over the seats when something happens and bobs them up and down.
export const CROWD_SHARE = [0.2, 0.55, 1];
function crowdLayers(w, h, mask, th, home) {
  const imgs = [0, 1, 2].map(() => new ImageData(w, h)), sparks = [];
  if (th.crowd > 0) for (let cy = 0; cy * 4 < h; cy++) for (let cx = 0; cx * 3 < w; cx++) {
    const x0 = cx * 3, y0 = cy * 4; if (x0 + 1 >= w || y0 + 1 >= h || mask[(y0 + 1) * w + x0 + 1] !== 1 || !seatTaken(cx, cy, th)) continue;
    const q = hash(cx, cy, CSEED + 9), g = q < CROWD_SHARE[0] ? 0 : q < CROWD_SHARE[1] ? 1 : 2, d = imgs[g].data, skin = fanSkin(cx, cy), shirt = fanShirt(cx, cy, home).map((v) => Math.round(v * 0.86 + th.stands[0] * 0.14));
    const put = (i, j, c) => { if (i < 0 || j < 0 || i >= w || j >= h || !mask[j * w + i]) return; const k = (j * w + i) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; };
    put(x0 + 1, y0 - 1, skin); put(x0, y0 - 2, skin); put(x0 + 2, y0 - 2, skin);
    for (let b = 0; b < 3; b++) { put(x0, y0 + b, shirt); put(x0 + 1, y0 + b, shirt); }
    if (hash(cx, cy, CSEED + 13) < 0.12) sparks.push([x0 + 1, y0]);
  }
  return { layers: imgs.map((im) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(im, 0, 0); return c; }), sparks };
}
// 3x5 digits for the distance signs painted on the wall
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
export function paintNumber(ctx, n, cx, cy, s, col) {
  const str = String(Math.round(n)), w = str.length * 4 - 1; let x0 = Math.round(cx - (w * s) / 2); const y0 = Math.round(cy - (5 * s) / 2);
  ctx.fillStyle = col;
  for (const ch of str) { const g = DIGITS[+ch]; for (let k = 0; k < 15; k++) if (g[k] === '1') ctx.fillRect(x0 + (k % 3) * s, y0 + Math.floor(k / 3) * s, s, s); x0 += 4 * s; }
}
const shade = (c, d) => c.map((v) => Math.max(0, Math.min(255, v + d)));
const mixc = (a, b, k) => a.map((v, n) => Math.round(v + (b[n] - v) * k));
// smooth blotches (for worn ground and rough grass): 0..1
function vnoise(x, y, cell, s) { const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (hash(x0, y0, s) * (1 - u) + hash(x0 + 1, y0, s) * u) * (1 - v) + (hash(x0, y0 + 1, s) * (1 - u) + hash(x0 + 1, y0 + 1, s) * u) * v; }
// what lies beyond the wall: trees at the sandlot, banked rows of seats everywhere else. u runs along the wall, v away from it.
function beyondWall(u, v, i, j, th, tier, home, seed) {
  if (tier === 0) {
    const cu = Math.floor(u / 15), cv = Math.floor(v / 13);
    let best = null;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const gx = (cu + a + 0.5 + (hash(cu + a, cv + b, seed) - 0.5) * 0.7) * 15, gy = (cv + b + 0.5 + (hash(cu + a, cv + b, seed + 1) - 0.5) * 0.6) * 13, rad = 7 + hash(cu + a, cv + b, seed + 2) * 3;
      const d = Math.hypot(u - gx, v - gy) / rad; if (d <= 1 && (!best || gy < best.gy)) best = { d, dx: (u - gx) / rad, dy: (v - gy) / rad, gy, t: hash(cu + a, cv + b, seed + 4) };
    }
    if (!best) return [46, 108, 58];
    const base = best.t < 0.5 ? [52, 128, 62] : [60, 140, 70];
    if (best.d > 0.86) return shade(base, -26);
    return shade(base, best.dx + best.dy > 0.25 ? 14 : best.dx + best.dy < -0.5 ? -14 : 0);
  }
  const row = v / 5.5, fr = row - Math.floor(row);
  MARK = 2;
  if (fr < 0.22) return shade(th.stands, -14);                         // the step between rows
  if (Math.abs(((u / 46) % 1 + 1) % 1 - 0.5) > 0.47) return shade(th.stands, 10); // aisles
  return crowdPx(i, j, th, home);
}
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function canvasOf(w, h, fn, mask) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { MARK = 0; const p = fn(i, j), k = (j * w + i) * 4; d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; if (mask) mask[j * w + i] = MARK; }
  x.putImageData(img, 0, 0); return c;
}
// advertising boards along the wall of the small-town parks
const ADS = [[196, 60, 52], [36, 92, 160], [236, 190, 60], [240, 236, 224], [40, 130, 96], [226, 120, 40]];

// ---------- the sky and what stands against it ----------
// The top of the batting view, above the seats. Each park has its own landmark: it is what you remember the place by.
export const WY = 21;                                    // the row (in 320x180 units) where the outfield wall begins
export const STAND_TOP = [0, 13, 12, 11, 10, 9];        // and the row where the seats begin: the sky is above it
const SKYCOL = { day: [[70, 142, 222], [150, 204, 244]], dusk: [[96, 78, 150], [248, 172, 112]], night: [[8, 12, 36], [30, 38, 88]] };
function skyline(tier, sky, home) {
  const W = LW, H = WY * K, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const [top, low] = SKYCOL[sky], base = STAND_TOP[tier] * K || 20;
  for (let j = 0; j < H; j++) { x.fillStyle = `rgb(${mixc(top, low, Math.min(1, j / base)).join(',')})`; x.fillRect(0, j, W, 1); }
  const R = (a, b, w, h, col) => { x.fillStyle = Array.isArray(col) ? `rgb(${col.join(',')})` : col; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
  const night = sky === 'night', dusk = sky === 'dusk';
  if (night) for (let n = 0; n < 70; n++) R(hash(n, 1, 5) * W, hash(n, 2, 5) * base * 0.8, 1, 1, hash(n, 3, 5) < 0.3 ? '#fff' : 'rgba(210,220,255,.6)');
  else for (const [cx, cy, s] of [[236, 5, 1], [356, 9, 0.7], [566, 4, 0.9], [118, 9, 0.6]]) {      // a few flat-bottomed clouds
    const lit = dusk ? [255, 214, 190] : [250, 252, 255], dim = dusk ? [226, 150, 150] : [214, 228, 244];
    R(cx - 13 * s, cy, 26 * s, 3, lit); R(cx - 8 * s, cy - 2, 12 * s, 2, lit); R(cx + 1 * s, cy - 3, 8 * s, 3, lit); R(cx - 13 * s, cy + 3, 26 * s, 1, dim);
  }
  // far things are hazed toward the horizon colour
  const far = (col, k = 0.25) => mixc(col, low, k), lamp = night || dusk ? [255, 226, 130] : null;
  if (tier === 1) {                    // Founders Park: the town water tower, a steeple and a few roofs
    for (let n = 0; n < 12; n++) { const bx = 196 + n * 31 + hash(n, 4, 9) * 10, bw = 13 + hash(n, 5, 9) * 9, bh = 5 + hash(n, 6, 9) * 5, col = far([[166, 100, 84], [190, 172, 150], [128, 140, 160]][n % 3], 0.15); R(bx, base - bh, bw, bh, col); R(bx + bw - 3, base - bh, 3, bh, shade(col, -20)); for (let r = 0; r < 5; r++) R(bx - 2 + r * 1.4, base - bh - 1 - r, bw + 4 - r * 2.8, 1, far([104, 74, 70], 0.1)); R(bx + 3, base - bh + 2, 2, 2, lamp || [70, 90, 120]); }
    R(330, base - 15, 10, 15, [236, 232, 218]); R(337, base - 15, 3, 15, [206, 202, 190]); for (let r = 0; r < 11; r++) R(330 + r / 2.2, base - 16 - r, 10 - r / 1.1, 1, [84, 92, 118]); R(334, base - 30, 1, 4, [60, 60, 70]); R(333, base - 28, 3, 1, [60, 60, 70]); R(334, base - 12, 2, 4, [70, 90, 120]);   // steeple
    const cx = 440, leg = [78, 86, 100];
    R(cx - 11, 13, 2, base - 13, leg); R(cx + 9, 13, 2, base - 13, leg); R(cx - 1, 13, 2, base - 13, leg);
    for (let r = 0; r < 9; r++) { R(cx - 9 + r * 1.1, 14 + r, 1, 1, leg); R(cx + 8 - r * 1.1, 14 + r, 1, 1, leg); }
    R(cx - 14, 4, 28, 9, [214, 226, 236]); R(cx + 5, 4, 9, 9, [176, 192, 210]); R(cx - 12, 2, 24, 2, [232, 240, 246]); R(cx - 7, 1, 14, 1, [232, 240, 246]); R(cx - 1, 0, 2, 1, [200, 60, 60]);
    R(cx - 14, 7, 28, 3, home); R(cx - 15, 13, 30, 1, [58, 64, 78]); for (let k = 0; k < 6; k++) R(cx - 11 + k * 4, 8, 2, 1, [250, 250, 250]);
  } else if (tier === 2) {             // the County Fairgrounds: the big wheel and the striped tops of the tents
    const cx = 442, cy = base + 3, rad = 26, steel = [214, 70, 66];
    for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2 + 0.2; for (let r = 2; r < rad; r += 1) R(cx + Math.cos(t) * r, cy + Math.sin(t) * r, 1, 1, [226, 230, 240]); }
    for (let a = 0; a < 200; a++) { const t = (a / 200) * Math.PI * 2; R(cx + Math.cos(t) * rad, cy + Math.sin(t) * rad, 1, 1, steel); R(cx + Math.cos(t) * (rad - 1), cy + Math.sin(t) * (rad - 1), 1, 1, steel); R(cx + Math.cos(t) * (rad - 8), cy + Math.sin(t) * (rad - 8), 1, 1, [236, 190, 70]); }
    for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2 + 0.2, gx = cx + Math.cos(t) * rad, gy = cy + Math.sin(t) * rad; R(gx - 2, gy, 4, 4, CROWD[(a * 3 + 3) % CROWD.length]); R(gx - 2, gy, 4, 1, [50, 54, 70]); if (lamp) R(cx + Math.cos(t) * (rad - 4), cy + Math.sin(t) * (rad - 4), 1, 1, lamp); }
    R(cx - 2, cy - 2, 4, 4, [240, 200, 70]);
    for (const [tx, tw, th2] of [[330, 44, 14], [528, 34, 11]]) for (let r = 0; r < th2; r++) { const w2 = (tw * (r + 1)) / th2; for (let k = 0; k < w2; k++) R(tx - w2 / 2 + k, base - th2 + r, 1, 1, (Math.floor((k - w2 / 2) / 4 + 40) & 1) ? [240, 236, 224] : [210, 64, 56]); }
    R(330, base - 20, 1, 6, [80, 80, 90]); R(331, base - 20, 5, 3, home); R(528, base - 17, 1, 6, [80, 80, 90]); R(529, base - 17, 5, 3, [241, 196, 15]);
  } else if (tier === 3) {             // Riverside Stadium: the bridge over the river
    const steel = sky === 'day' ? [150, 60, 54] : [86, 52, 84], thin = sky === 'day' ? [176, 96, 88] : [118, 80, 112], y0 = base - 6;
    for (let n = 0; n < 7; n++) { const bx = 110 + n * 20, bh = 6 + hash(n, 2, 31) * 9, col = far([84, 74, 110], 0.25); R(bx, base - bh, 15, bh, col); for (let q = 0; q < 6; q++) if (hash(n, q, 33) < 0.6) R(bx + 2 + (q % 3) * 4, base - bh + 2 + (q / 3 | 0) * 3, 2, 1, lamp || shade(col, 30)); }
    R(238, y0, 356, 3, steel); R(238, y0 + 3, 356, 1, shade(steel, -30));
    for (let px = 244; px < 590; px += 30) R(px, y0 + 4, 3, base - y0 - 4, shade(steel, -20));                       // piers
    for (const px of [330, 510]) { R(px - 3, 1, 2, base - 1, steel); R(px + 2, 1, 2, base - 1, steel); R(px - 3, 1, 7, 2, steel); R(px - 3, 7, 7, 1, steel); R(px - 3, 12, 7, 1, steel); if (lamp) R(px, 0, 1, 1, [255, 110, 90]); }
    for (let px = 238; px < 594; px++) {           // the main cables hang between the towers, the hangers drop from them
      const seg = px < 330 ? [238, 330, 1] : px < 510 ? [330, 510, 0] : [510, 594, 2], u = (px - seg[0]) / (seg[1] - seg[0]);
      const yy = seg[2] === 0 ? 2 + (y0 - 4) * (1 - 4 * (u - 0.5) * (u - 0.5)) : seg[2] === 1 ? y0 - 1 - (y0 - 3) * u * u : y0 - 1 - (y0 - 3) * (1 - u) * (1 - u);
      R(px, yy, 1, 1, steel); R(px, yy + 1, 1, 1, steel); if (px % 5 === 0) R(px, yy, 1, y0 - yy, thin); if (lamp && px % 15 === 0) R(px, y0 - 1, 1, 1, lamp);
    }
  } else if (tier >= 4) {              // Union Park and the Grand Coliseum: downtown
    const body = night ? [24, 30, 62] : dusk ? [88, 70, 112] : [112, 128, 158], body2 = night ? [34, 42, 80] : dusk ? [108, 86, 128] : [134, 150, 178], win = night ? [255, 224, 130] : dusk ? [255, 206, 130] : [186, 214, 240];
    let bx = 92; for (let n = 0; bx < 566; n++) {
      const bw = 11 + Math.floor(hash(n, 1, 41 + tier) * 17), tall = hash(n, 2, 41 + tier), bh = Math.round(5 + tall * (base - 6)), by = base - bh, col = n & 1 ? body : body2;
      R(bx, by, bw, bh, col); R(bx + bw - 3, by, 3, bh, shade(col, -12));
      if (tall > 0.7) { R(bx + bw / 2 - 3, by - 2, 6, 2, col); R(bx + bw / 2, by - 5, 1, 3, shade(col, 40)); if (night || dusk) R(bx + bw / 2, by - 6, 1, 1, [255, 80, 70]); }
      for (let wy = by + 2; wy < base - 1; wy += 3) for (let wx = bx + 2; wx < bx + bw - 3; wx += 3) if (hash(wx, wy, 43) < (night ? 0.5 : dusk ? 0.35 : 0.75)) R(wx, wy, 1, 2, night || dusk ? win : shade(col, 26));
      bx += bw + (hash(n, 3, 41) < 0.3 ? 3 : 0);
    }
    if (tier === 4) { const cx = 440, st = night ? [96, 84, 100] : [186, 160, 136]; R(cx - 7, 3, 14, base - 3, st); R(cx + 3, 3, 4, base - 3, shade(st, -24)); R(cx - 8, 13, 16, 1, shade(st, 30)); for (let r = 0; r < 5; r++) R(cx - 6 + r, 2 - r, 12 - 2 * r, 1, [60, 110, 104]); R(cx - 4, 5, 8, 7, night ? [255, 244, 200] : [246, 240, 214]); R(cx, 6, 1, 3, [40, 40, 50]); R(cx, 8, 3, 1, [40, 40, 50]); }   // the Union Station clock
    else { for (let a = 0; a < 23; a++) { const ax = 100 + a * 20; R(ax, base - 5, 14, 5, night ? [70, 66, 92] : [214, 204, 184]); R(ax + 3, base - 3, 8, 3, night ? [255, 214, 130] : [120, 110, 100]); R(ax + 4, base - 4, 6, 1, night ? [255, 214, 130] : [120, 110, 100]); if (a % 3 === 0) { R(ax + 16, base - 12, 1, 12, [200, 200, 210]); R(ax + 17, base - 12, 5, 3, a % 2 ? home : [255, 220, 90]); } } }   // the Coliseum's crown of arches and pennants
  }
  if (tier >= 2) for (const tx of [204, 524, 60, 610]) {          // the light towers
    R(tx, 3, 2, H, [84, 90, 104]); R(tx - 9, 0, 20, 7, [58, 62, 76]);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) R(tx - 8 + a * 4, 1 + b * 3, 2, 2, night || dusk ? [255, 250, 220] : [206, 214, 226]);
    if (night) { x.fillStyle = 'rgba(255,250,220,.16)'; x.fillRect(tx - 12, 0, 26, 9); }
  }
  return x.getImageData(0, 0, W, H).data;
}
// the row of houses behind the fence at the vacant lot (they stand in front of the trees)
function paintHouses(ctx, home) {
  const R = (a, b, w, h, col) => { ctx.fillStyle = `rgb(${col.join(',')})`; ctx.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); }, base = WY * K;
  [[300, 30, 16, [222, 206, 170], [150, 70, 60]], [392, 36, 20, [186, 200, 214], [84, 92, 116]], [476, 28, 15, [226, 190, 150], [112, 84, 64]]].forEach(([hx, hw, hh, wall, roof], n) => {
    R(hx, base - hh, hw, hh, wall); R(hx + hw - 5, base - hh, 5, hh, shade(wall, -22));
    for (let r = 0; r < 8; r++) R(hx - 3 + r * 1.6, base - hh - 1 - r, hw + 6 - r * 3.2, 1, r === 0 ? shade(roof, -24) : roof);
    R(hx + 5, base - hh + 5, 5, 5, [96, 132, 168]); R(hx + 7, base - hh + 5, 1, 5, wall); if (hw > 28) R(hx + 17, base - hh + 5, 5, 5, [96, 132, 168]);
    R(hx + hw - 9, base - hh - 9, 3, 5, [130, 76, 62]);                                             // chimney
    if (n === 1) { R(hx + 26, base - 8, 5, 8, [110, 72, 50]); for (let k = 0; k < 5; k++) R(hx - 30 + k * 6, base - 12 + (k % 2), 4, 5, [[240, 240, 240], home, [240, 200, 80], [240, 240, 240], [120, 170, 220]][k]); R(hx - 32, base - 13, 32, 1, [60, 60, 60]); }   // the washing on the line
  });
}

// ---------- the pitching / batting view ----------
export const DUEL_BASES = [[PLATE_X + 112, PLATE_Y - 56], [PLATE_X + 15, PLATE_Y - 104], [PLATE_X - 112, PLATE_Y - 56]];   // first, second, third as seen from behind the plate
export const DUEL_BOARD = { x: PLATE_X - 17, y: -2, w: 34, h: 8.5 };   // the scoreboard in centre field (above y -1.5 from the top of the seats)
export function buildDuelBg(tier, homeColor, park = 1, sky) {
  const th = theme(tier, sky), home = hex(homeColor), white = [246, 244, 234], top = STAND_TOP[tier], far = skyline(tier, sky || usualSky(tier), home);
  const inEl = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const mask = new Uint8Array(LW * LH), wear = [1, 0.8, 0.6, 0.45, 0.32, 0.22][tier], rough = tier === 0;
  const dirt = (i, j, d = 0) => th.dirt.map((v) => v - (hash(i, j, 2) < 0.08 ? 14 : 0) + d);
  CSEED = 11;
  const cv = canvasOf(LW, LH, (i, j) => {
    const x = i / K, y = j / K, eq = (a, b) => a >= b && a < b + 1;
    // beyond the outfield: sky, then trees or seats, then the wall with its yellow cap and padded panels
    if (y < WY) {
      const k = (j * LW + i) * 4, skyPx = [far[k], far[k + 1], far[k + 2]];
      if (tier === 0) { const t = beyondWall(x * 1.6, (WY - y) * 2.2, i, j, th, tier, home, 11); return t[0] === 46 && y < 11 ? skyPx : t; }
      if (y < top) return skyPx;
      if (y < top + 0.5) return shade(th.stands, 34);                    // the rail along the back row
      if (tier >= 4 && Math.abs(y - (top + 5.4)) < 0.7) return shade(th.stands, y < top + 5.4 ? -20 : 26);   // the face of the upper deck
      return beyondWall(x * 1.6, (WY - y) * 2.2, i, j, th, tier, home, 11);
    }
    if (y < WY + 1.5) return th.top;
    if (y < WY + 11) {
      const low = y > WY + 8.5, lite = (low ? -12 : y < WY + 3 ? 8 : 0);
      if (tier === 0) { const pk = Math.floor(x / 5), gap = x - pk * 5 < 0.5; return shade(th.wall, (gap ? -30 : Math.round((hash(pk, 0, 61) - 0.5) * 22)) + lite + (hash(pk, 1, 61) < 0.08 && y < WY + 3.5 ? -40 : 0)); }
      const pn = Math.floor((x + 4) / 26), px = (x + 4) - pn * 26, seam = px < 0.6;
      if ((tier === 1 || tier === 2) && !seam && px > 1.5 && px < 24.5 && y > WY + 2.5 && y < WY + 9.5 && hash(pn, 7, 63) < 0.72 && ![2, 6, 10].includes(pn)) {
        const ad = ADS[Math.floor(hash(pn, 8, 63) * ADS.length)], ink = ad[0] + ad[1] + ad[2] > 560 ? [40, 44, 60] : [246, 244, 234], row = Math.floor(y - WY - 4), words = hash(pn, 9, 63);
        if ((row === 0 || row === 3) && px > 4 + words * 4 && px < 21 - words * 3 && (row === 0 || Math.floor(px / 2.5) % 3 !== 1)) return ink;
        return shade(ad, lite / 2);
      }
      return shade(th.wall, (seam ? -18 : 0) + lite);
    }
    if (y < WY + 12) return shade(th.grass2, -34);                          // the wall's shadow on the grass
    // the bases, far off across the infield: first and third on the foul lines, second behind the mound
    for (const [bx, by] of DUEL_BASES) if (Math.abs(x - bx) <= 2.5 && Math.abs(y - by) <= 1) return white;
    // home plate area
    const px = x - PLATE_X, py = y - PLATE_Y, chalk = !rough || hash(i >> 1, j >> 1, 71) > 0.22;     // the sandlot's lines are scuffed half away
    if (Math.abs(px) <= 8 && py >= -3 && py <= 3 && Math.abs(px) <= 8 - Math.max(0, py - 0) * 2.6) return white;
    for (const s of [-1, 1]) { const bx0 = PLATE_X + s * 13, bx1 = PLATE_X + s * 54, lo = Math.min(bx0, bx1), hi = Math.max(bx0, bx1); if (chalk && x >= lo && x < hi + 1 && y >= 128 && y < 175 && (eq(x, lo) || eq(x, hi) || eq(y, 128) || eq(y, 174))) return white; }
    if (inEl(x, y, PLATE_X, PLATE_Y + 8, 92, 42)) {
      // dug-out footholds in both boxes, and the scrape where the catcher squats
      let w = 0; for (const s of [-1, 1]) { const q = ((x - PLATE_X - s * 28) / 13) ** 2 + ((y - PLATE_Y - 2) / 15) ** 2; if (q < 1) w = Math.max(w, (1 - q) * (0.5 + vnoise(i, j, 9, 73))); }
      const qc = ((x - PLATE_X) / 15) ** 2 + ((y - PLATE_Y - 20) / 8) ** 2; if (qc < 1) w = Math.max(w, (1 - qc) * (0.5 + vnoise(i, j, 9, 75)));
      return dirt(i, j, (inEl(x, y, PLATE_X, PLATE_Y + 8, 89, 40) ? 0 : 10) - Math.round(Math.min(1, w) * 26 * (0.5 + wear / 2)));   // a paler lip round the edge of the dirt
    }
    if (inEl(x, y, PLATE_X, PLATE_Y + 8, 94, 43.2)) return shade(th.grass2, -30);   // and a dark line where the grass is cut to meet it
    // mound
    if (inEl(x, y, PLATE_X, MOUND_Y + 1, 24, 8)) { if (Math.abs(x - PLATE_X) <= 4 && eq(y, MOUND_Y)) return white; const land = ((x - PLATE_X) / 9) ** 2 + ((y - MOUND_Y - 4.5) / 3) ** 2; return dirt(i, j, (y < MOUND_Y - 2 ? 8 : y > MOUND_Y + 5 ? -10 : 0) - (land < 1 ? Math.round((1 - land) * 22) : 0)); }   // lit on top, shaded at the foot: it reads as a mound
    if (inEl(x, y, PLATE_X, MOUND_Y + 1.6, 25.5, 9)) return shade(th.grass2, -30);
    // infield skin: a band of dirt far behind the mound, and the base paths
    const ring = ((x - PLATE_X) / 230) ** 2 + ((y - PLATE_Y) / 104) ** 2;
    if (ring > 0.86 && ring < 1.12 && y < 80) { let w = 0; for (const [bx, by] of DUEL_BASES) { const q = ((x - bx) / 13) ** 2 + ((y - by) / 5) ** 2; if (q < 1) w = Math.max(w, 1 - q); } return dirt(i, j, -Math.round(w * 20 * (0.5 + wear / 2)) + (vnoise(i, j, 13, 77) > 0.62 ? 6 : 0)); }
    if (((ring > 0.845 && ring <= 0.86) || (ring >= 1.12 && ring < 1.135)) && y < 80) return shade(th.grass2, -26);
    const lineY = PLATE_Y - Math.abs(px) * 0.5;      // foul lines run up and away from the plate
    if (Math.abs(px) > 40 && Math.abs(y - lineY) <= 0.5 && y > WY + 12 && chalk) return white;
    if (Math.abs(px) > 40 && y > lineY - 5 && y < lineY + 3 && y > WY + 12) return th.dirt;
    const foul = y > lineY + 3 && Math.abs(px) > 40;
    // the grass: every park is mown its own way (the sandlot is not mown at all)
    const acr = (x - PLATE_X) / (0.42 + (PLATE_Y + 30 - y) / 150), band = (Math.floor(y - WY - 12) >> 3) & 1, fan = Math.floor(acr / 15 + 100) & 1;
    let g;
    if (tier === 0) {
      const n = vnoise(i, j, 22, 81), n2 = vnoise(i, j, 9, 83);
      g = shade(n > 0.5 ? th.grass : th.grass2, Math.round((n2 - 0.5) * 16));
      if (n * 0.6 + n2 * 0.4 > 0.8) g = mixc(g, th.dirt, 0.4);                                 // bare patches
      else if (hash(i, j, 85) < 0.004) return [240, 220, 96];                                    // dandelions
      else if (hash(i, j, 87) < 0.03) g = shade(g, -16);                                         // tufts
    } else if (tier === 1) g = shade(band ? th.grass : th.grass2, 0);
    else if (tier === 2) g = shade(fan ? th.grass : th.grass2, 0);
    else if (tier === 3) g = shade(band ? th.grass : th.grass2, fan ? 5 : -3);
    else if (tier === 4) { const dy = (y - WY - 12) * 2.4, a = Math.floor((acr + dy) / 24 + 100) & 1, b = Math.floor((acr - dy) / 24 + 100) & 1; g = shade(a ^ b ? th.grass : th.grass2, a ? 3 : -2); }
    else { const rr = Math.floor(Math.hypot(acr * 0.42, (PLATE_Y - y) * 1.9) / 13) & 1; g = shade(rr ? th.grass : th.grass2, fan ? 3 : -2); }
    if (foul) g = g.map((v) => v - 10);  // foul ground, a touch darker
    return hash(i, j, 1) < 0.04 ? g.map((v) => v + 10) : g;
  }, mask);
  const ctx = cv.getContext('2d'), ink = tier === 0 ? 'rgba(246,244,234,.85)' : '#ffe27a';
  if (tier === 0) paintHouses(ctx, home);
  for (const [n, x] of [[fenceDist(36, park), 52], [fenceDist(0, park), PLATE_X], [fenceDist(36, park), 320 - 52]]) {
    if (tier === 1 || tier === 2) { ctx.fillStyle = `rgb(${shade(th.wall, -22).join(',')})`; ctx.fillRect((x - 7) * K, (WY + 3) * K, 14 * K, 6 * K); }
    paintNumber(ctx, n, x * K, (WY + 6) * K, K, ink);
  }
  if (tier >= 1) {                     // the scoreboard in centre field: the match writes the runs on it
    const b = DUEL_BOARD, bx = b.x * K, by = Math.round((top + b.y) * K), bw = b.w * K, bh = b.h * K;
    ctx.fillStyle = '#0c1018'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4); ctx.fillStyle = tier >= 4 ? '#10202c' : '#17301f'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(bx, by, bw, 1); ctx.fillStyle = '#0c1018'; ctx.fillRect(bx + bw / 2 - 1, by + 2, 2, bh - 4);
    for (let yy = by - 2; yy < by + bh + 2; yy++) for (let xx = bx - 2; xx < bx + bw + 2; xx++) mask[yy * LW + xx] = 0;
    cv.board = { x: bx, y: by, w: bw, h: bh };
  }
  cv.crowd = crowdLayers(LW, (WY + 1) * K, mask.subarray(0, LW * (WY + 1) * K), th, home);
  return cv;
}

// ---------- the field from above ----------
export const FS = 0.62 * K, TILT = 0.85, FX0 = 400, FY1 = 470, FY0 = -70;
export const fieldW = Math.round(FX0 * 2 * FS), fieldH = Math.round((FY1 - FY0) * FS * TILT);
export const f2p = (x, y) => [(x + FX0) * FS, (FY1 - y) * FS * TILT];
export const DUGOUT = [[-104, 30], [104, 30]];              // where each bench sits: visitors on the third-base side, home on the first
const SPOTS = [[56, 80], [34, 132], [-34, 132], [-56, 80]], OUT_SPOTS = [[-140, 250], [0, 300], [140, 250]];
export function buildFieldBg(tier, park, homeColor, sky, awayColor = '#8a93a8') {
  const th = theme(tier, sky), home = hex(homeColor), away = hex(awayColor), white = [246, 244, 234];
  const lineLen = fenceDist(45, park), WALL = 9;                      // feet of wall face showing above the track
  const mask = new Uint8Array(fieldW * fieldH), wear = [1, 0.8, 0.6, 0.45, 0.32, 0.22][tier], rough = tier === 0, cf = fenceDist(0, park);
  CSEED = 21;
  const cv = canvasOf(fieldW, fieldH, (i, j) => {
    const x = i / FS - FX0, y = FY1 - j / (FS * TILT);
    const r = Math.hypot(x, y), ang = (Math.atan2(x, y) * 180) / Math.PI, aa = Math.abs(ang);
    const fence = fenceDist(Math.min(45, aa), park);
    const fair = aa <= 45;
    const perp = fair ? 0 : Math.abs(Math.abs(x) - y) / Math.SQRT2;          // distance outside the foul line
    const along = (Math.abs(x) + y) / Math.SQRT2;
    const inPlay = (fair && r <= fence) || (!fair && perp <= 46 && along <= lineLen + 4 && along > -30) || r <= 58;
    if (!inPlay) {
      if (fair) {
        const h = r - fence;                                             // feet behind the foot of the wall
        if (aa > 44.2 && h <= WALL + 9) return [255, 222, 70];            // foul pole
        if (h <= WALL) {
          if (tier === 0) { const pk = Math.floor((ang + 45) / 0.9), gap = (ang + 45) / 0.9 - pk < 0.12; return shade(th.wall, (gap ? -30 : Math.round((hash(pk, 0, 61) - 0.5) * 22)) + (h < 2.5 ? -14 : h > WALL - 2.5 ? 8 : 0)); }
          const pn = Math.floor((ang + 45) / 3.6), pf = (ang + 45) / 3.6 - pn, seam = pf < 0.07;
          if ((tier === 1 || tier === 2) && !seam && pf > 0.12 && pf < 0.94 && h > 1.6 && h < WALL - 1.4 && hash(pn, 7, 63) < 0.72 && ![2, 12, 22].includes(pn)) return ADS[Math.floor(hash(pn, 8, 63) * ADS.length)];
          return shade(th.wall, (seam ? -18 : 0) + (h < 2.5 ? -14 : h > WALL - 2.5 ? 8 : 0));
        }
        if (h <= WALL + 2.6) return th.top;
        if (tier >= 1 && Math.abs(x) < 26 && y > cf + WALL + 11 && y < cf + WALL + 33) {     // the scoreboard, seen from over the field
          const bx = Math.abs(x), by = y - cf - WALL - 11;
          if (bx > 24 || by < 1.6 || by > 20.4) return [12, 16, 24];
          if (by < 6) return [8, 10, 16];                                                    // its shadowed back edge and the posts under it
          if (bx < 0.8) return [12, 16, 24];
          const lit = (Math.floor(bx / 2.2) + Math.floor(by / 2.2)) % 3 === 0 && hash(Math.floor(x / 2.2), Math.floor(by / 2.2), 91) < 0.7;
          return lit ? [255, 196, 70] : tier >= 4 ? [16, 32, 44] : [23, 48, 31];
        }
        return beyondWall((ang + 45) * 5.2, h - WALL - 2.6, i, j, th, tier, home, 21);
      }
      const side = perp - 46;                                            // the low wall down each foul line
      if (along <= lineLen + 4 && along > -30) { if (side <= 4) return shade(th.wall, side < 1.5 ? -14 : 0); if (side <= 5.6) return th.top; }
      // the benches: a dugout with a roof (a plank at the sandlot), and the caps of the players sitting in it
      if (along > 62 && along < 128 && side > 5.6 && side < 21) {
        const team = x > 0 ? home : away, seat = Math.floor(along / 5.5), sf = along / 5.5 - seat;
        if (tier === 0) { if (side > 8 && side < 11.5) return sf > 0.25 && sf < 0.7 && hash(seat, x > 0 ? 1 : 2, 93) < 0.7 ? (side < 9.6 ? team : [226, 190, 150]) : [128, 92, 60]; }
        else {
          if (along < 63.5 || along > 126.5 || side > 19.6) return [22, 24, 34];
          if (side < 10.5) return sf > 0.3 && sf < 0.7 && side > 6.6 && side < 9.4 && hash(seat, x > 0 ? 1 : 2, 93) < 0.8 ? team : [14, 16, 24];   // the men on the bench, in the shade
          if (side < 11.6) return team;                                                                                                          // the lip of the roof in the club's colour
          return shade([70, 76, 92], Math.floor(along / 8) & 1 ? 0 : 6);
        }
      }
      return tier === 0 ? beyondWall(x + 600, y + 200, i, j, th, tier, home, 23) : beyondWall(along, Math.max(1.3, side - 5.6, along - lineLen - 4, -30 - along), i, j, th, tier, home, 23);
    }
    if (fair && r > fence - 2.6) return shade(th.dirt, -44);            // the wall's shadow on the warning track
    const chalk = !rough || hash(i >> 1, j >> 1, 71) > 0.22;
    for (let b = 1; b <= 3; b++) if (Math.abs(x - BASES[b][0]) + Math.abs(y - BASES[b][1]) <= 3.2) return white;
    if (Math.abs(x) <= 1.8 && y >= -1.5 && y <= 1.8) return white;
    if (fair && Math.abs(Math.abs(x) - y) < 1.5 && r > 14 && chalk) return white;
    // worn ground: dark where spikes dig in round the bases and the plate, pale where the infielders stand
    let w = 0; for (let b = 0; b <= 3; b++) { const d = Math.hypot(x - BASES[b][0], y - BASES[b][1]); if (d < 11) w = Math.max(w, (1 - d / 11) * (0.55 + vnoise(i, j, 7, 73))); }
    let pale = 0; for (const [sx, sy] of SPOTS) { const d = Math.hypot(x - sx, y - sy); if (d < 9) pale = Math.max(pale, (1 - d / 9) * vnoise(i, j, 6, 75)); }
    const soil = (d0) => th.dirt.map((v) => v - (hash(i, j, 2) < 0.06 ? 12 : 0) + d0 - Math.round(Math.min(1, w) * 24 * (0.5 + wear / 2)) + Math.round(pale * 16));
    if (r <= 13) return soil(0);
    const dm = Math.hypot(x, y - 60.5);
    if (dm <= 9) return Math.abs(x) <= 1.6 && Math.abs(y - 60.5) <= 0.8 ? white : th.dirt.map((v) => v - (Math.hypot(x, y - 55) < 3.4 ? 20 : 0));
    const dia = Math.abs(x) + Math.abs(y - 63.64);
    if (dm <= 95 && dia > 54) return soil(dm > 92.5 || dia < 56 ? 9 : 0);   // paler lip at the edges
    if (fair && ((dm > 95 && dm <= 97) || (dia <= 54 && dia > 52.2 && dm > 9))) return shade(th.grass2, -28);                       // the cut line
    if (dm > 9 && dm <= 10.8) return shade(th.grass2, -28);
    if (fair && r > fence - 13) return th.dirt.map((v) => v - 16);
    // the grass: mown differently at every park
    const wedge = fair && (Math.floor((ang + 45) / 7.5) & 1);
    let g;
    if (tier === 0) {
      const n = vnoise(i, j, 26, 81), n2 = vnoise(i, j, 10, 83);
      g = shade(n > 0.5 ? th.grass : th.grass2, Math.round((n2 - 0.5) * 16));
      let bare = n * 0.6 + n2 * 0.4 > 0.8 ? 0.4 : 0; for (const [sx, sy] of OUT_SPOTS) { const d = Math.hypot(x - sx * park, y - sy * park); if (d < 14) bare = Math.max(bare, (1 - d / 14) * (0.4 + n2)); }
      if (dia <= 54 && Math.abs(x) < 5 && y > 4 && y < 52) bare = Math.max(bare, 0.5 + n2 * 0.4);                 // the path the pitchers have walked to the plate
      if (bare > 0) g = mixc(g, th.dirt, Math.min(0.8, bare));
      else if (hash(i, j, 85) < 0.004) return [240, 220, 96];
      else if (hash(i, j, 87) < 0.03) g = shade(g, -16);
    } else if (tier === 1) g = shade(Math.floor((x + 400) / 22) & 1 ? th.grass : th.grass2, 0);
    else if (tier === 2) g = shade(wedge ? th.grass : th.grass2, 0);
    else if (tier === 3) g = shade((Math.floor(r / 24) & 1) ? th.grass : th.grass2, wedge ? 5 : -3);   // rings and wedges
    else if (tier === 4) { const a = Math.floor((x + y + 900) / 26) & 1, b = Math.floor((x - y + 900) / 26) & 1; g = shade(a ^ b ? th.grass : th.grass2, a ? 3 : -2); }
    else { const a = Math.floor((x + 400) / 22) & 1, b = Math.floor((y + 100) / 22) & 1; g = shade(a ^ b ? th.grass : th.grass2, a ? 3 : -2); }
    if (tier > 0 && tier < 3) for (const [sx, sy] of OUT_SPOTS) { const d = Math.hypot(x - sx * park, y - sy * park); if (d < 10 && vnoise(i, j, 6, 79) > 0.45 + d / 20) g = shade(g, -9); }   // trodden where the outfielders stand
    return hash(i, j, 1) < 0.04 ? g.map((v) => v + 10) : g;
  }, mask);
  const ctx = cv.getContext('2d'), ink = tier === 0 ? 'rgba(246,244,234,.85)' : '#ffe27a';
  for (const a of [-36, 0, 36]) { const d = fenceDist(Math.abs(a), park) + WALL / 2, q = f2p(d * Math.sin((a * Math.PI) / 180), d * Math.cos((a * Math.PI) / 180)); if (tier === 1 || tier === 2) { ctx.fillStyle = `rgb(${shade(th.wall, -22).join(',')})`; ctx.fillRect(Math.round(q[0]) - 7, Math.round(q[1]) - 2, 13, 7); } paintNumber(ctx, fenceDist(Math.abs(a), park), q[0], q[1] + 1, 1, ink); }
  cv.crowd = crowdLayers(fieldW, fieldH, mask, th, home);
  return cv;
}

// ---------- light ----------
// Laid over the finished frame: darker toward the corners so the eye stays on the play, tinted for the hour
// (warm at the evening parks, cool with pools of floodlight at the night ones).
// wx: { sky: day | dusk | night, weather: clear | overcast | rain }. A park painted for one hour can be played at
// another: the paint stays, the light changes (a day game under the big lights is washed brighter, a night game at
// the fairgrounds is pushed well down into blue).
export function buildLight(tier, w, h, wx = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const usual = usualSky(tier), sky = wx.sky || usual, night = sky === 'night', fill = (col) => { x.fillStyle = col; x.fillRect(0, 0, w, h); };
  if (sky !== usual) {
    // c.mul is multiplied into the frame before this overlay goes on (it cannot live in the overlay: there is nothing under it to multiply)
    if (night) c.mul = usual === 'dusk' ? 'rgb(120,130,205)' : 'rgb(104,118,200)';
    else if (sky === 'dusk' && usual === 'day') c.mul = 'rgb(255,214,176)';
    if (usual === 'night') fill(sky === 'day' ? 'rgba(255,250,214,.20)' : 'rgba(255,170,90,.16)');
    else if (usual === 'dusk' && sky === 'day') fill('rgba(214,236,255,.12)');
  }
  fill(sky === 'dusk' ? 'rgba(255,150,70,.09)' : night ? 'rgba(20,34,110,.16)' : 'rgba(255,244,200,.05)');
  if (wx.weather === 'overcast') fill('rgba(120,128,140,.20)'); else if (wx.weather === 'rain') fill('rgba(74,86,106,.30)');
  if (night) for (const fx of [0.16, 0.5, 0.84]) { const g = x.createRadialGradient(w * fx, -h * 0.1, 0, w * fx, -h * 0.1, h * 0.95); g.addColorStop(0, 'rgba(255,250,225,.20)'); g.addColorStop(1, 'rgba(255,250,225,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  const v = x.createRadialGradient(w / 2, h * 0.52, h * 0.38, w / 2, h * 0.52, h * 1.02); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, night ? 'rgba(0,0,12,.5)' : 'rgba(0,0,0,.3)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
  return c;
}
