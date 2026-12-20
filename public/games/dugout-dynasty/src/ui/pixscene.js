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
function crowdPx(x, y, th, home, seed) {
  const cx = Math.floor(x / 3), cy = Math.floor(y / 4), ix = x - cx * 3, iy = y - cy * 4, back = th.stands.map((v) => v + ((cy & 1) ? 6 : 0));
  if (hash(cx, cy, seed) > th.crowd * 0.86 || ix === 2 || iy === 3) return back;                    // an empty seat, or the gap between seats
  const mix = (c, k) => c.map((v, n) => Math.round(v * k + back[n] * (1 - k)));
  if (iy === 0) return ix === 0 ? back : mix(SKIN[Math.floor(hash(cx, cy, seed + 7) * SKIN.length)], 0.8);   // head
  const shirt = hash(cx, cy, seed + 3) < 0.22 ? home : CROWD[Math.floor(hash(cx, cy, seed + 5) * CROWD.length)];
  return mix(shirt, 0.62);
}
// 3x5 digits for the distance signs painted on the wall
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
function paintNumber(ctx, n, cx, cy, s, col) {
  const str = String(Math.round(n)), w = str.length * 4 - 1; let x0 = Math.round(cx - (w * s) / 2); const y0 = Math.round(cy - (5 * s) / 2);
  ctx.fillStyle = col;
  for (const ch of str) { const g = DIGITS[+ch]; for (let k = 0; k < 15; k++) if (g[k] === '1') ctx.fillRect(x0 + (k % 3) * s, y0 + Math.floor(k / 3) * s, s, s); x0 += 4 * s; }
}
const shade = (c, d) => c.map((v) => Math.max(0, Math.min(255, v + d)));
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
  if (fr < 0.22) return shade(th.stands, -14);                         // the step between rows
  if (Math.abs(((u / 46) % 1 + 1) % 1 - 0.5) > 0.47) return shade(th.stands, 10); // aisles
  return crowdPx(i, j, th, home, seed);
}
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function canvasOf(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = fn(i, j), k = (j * w + i) * 4; d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; }
  x.putImageData(img, 0, 0); return c;
}

// ---------- the pitching / batting view ----------
export const DUEL_BASES = [[PLATE_X + 112, PLATE_Y - 56], [PLATE_X + 15, PLATE_Y - 104], [PLATE_X - 112, PLATE_Y - 56]];   // first, second, third as seen from behind the plate
export function buildDuelBg(tier, homeColor, park = 1, sky) {
  const th = theme(tier, sky), home = hex(homeColor), white = [246, 244, 234];
  const inEl = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const cv = canvasOf(LW, LH, (i, j) => {
    const x = i / K, y = j / K, eq = (a, b) => a >= b && a < b + 1;
    // beyond the outfield: sky, then trees or seats, then the wall with its yellow cap and padded panels
    if (y < 19) { const far = beyondWall(x * 1.6, (19 - y) * 2.2, i, j, th, tier, home, 11); if (tier === 0 && far[0] === 46 && y < 9) return th.sky; return y < 4 && tier !== 0 ? th.sky : far; }
    if (y < 20.5) return th.top;
    if (y < 30) { const seam = ((x + 4) % 26) < 0.6, low = y > 27.5; return shade(th.wall, (seam ? -18 : 0) + (low ? -12 : y < 22 ? 8 : 0)); }
    if (y < 31) return shade(th.grass2, -34);                          // the wall's shadow on the grass
    // the bases, far off across the infield: first and third on the foul lines, second behind the mound
    for (const [bx, by] of DUEL_BASES) if (Math.abs(x - bx) <= 2.5 && Math.abs(y - by) <= 1) return white;
    // home plate area
    const px = x - PLATE_X, py = y - PLATE_Y;
    if (Math.abs(px) <= 8 && py >= -3 && py <= 3 && Math.abs(px) <= 8 - Math.max(0, py - 0) * 2.6) return white;
    for (const s of [-1, 1]) { const bx0 = PLATE_X + s * 13, bx1 = PLATE_X + s * 54, lo = Math.min(bx0, bx1), hi = Math.max(bx0, bx1); if (x >= lo && x < hi + 1 && y >= 128 && y < 175 && (eq(x, lo) || eq(x, hi) || eq(y, 128) || eq(y, 174))) return white; }
    if (inEl(x, y, PLATE_X, PLATE_Y + 8, 92, 42)) return th.dirt.map((v) => v - (hash(i, j, 2) < 0.08 ? 14 : 0) + (inEl(x, y, PLATE_X, PLATE_Y + 8, 89, 40) ? 0 : 10));   // a paler lip round the edge of the dirt
    if (inEl(x, y, PLATE_X, PLATE_Y + 8, 94, 43.2)) return shade(th.grass2, -30);   // and a dark line where the grass is cut to meet it
    // mound
    if (inEl(x, y, PLATE_X, MOUND_Y + 1, 24, 8)) { if (Math.abs(x - PLATE_X) <= 4 && eq(y, MOUND_Y)) return white; return th.dirt.map((v) => v - (hash(i, j, 2) < 0.08 ? 14 : 0) + (y < MOUND_Y - 2 ? 8 : y > MOUND_Y + 5 ? -10 : 0)); }   // lit on top, shaded at the foot: it reads as a mound
    if (inEl(x, y, PLATE_X, MOUND_Y + 1.6, 25.5, 9)) return shade(th.grass2, -30);
    // infield skin: a band of dirt far behind the mound, and the base paths
    const ring = ((x - PLATE_X) / 230) ** 2 + ((y - PLATE_Y) / 104) ** 2;
    if (ring > 0.86 && ring < 1.12 && y < 80) return th.dirt.map((v) => v - (hash(i, j, 2) < 0.08 ? 14 : 0));
    if (((ring > 0.845 && ring <= 0.86) || (ring >= 1.12 && ring < 1.135)) && y < 80) return shade(th.grass2, -26);
    const lineY = PLATE_Y - Math.abs(px) * 0.5;      // foul lines run up and away from the plate
    if (Math.abs(px) > 40 && Math.abs(y - lineY) <= 0.5 && y > 31) return white;
    if (Math.abs(px) > 40 && y > lineY - 5 && y < lineY + 3 && y > 31) return th.dirt;
    if (y > lineY + 3 && Math.abs(px) > 40) return th.grass2.map((v) => v - 10);  // foul ground, a touch darker
    // mown in a check: bands across, and stripes that fan out from behind the plate
    const band = (Math.floor(y - 31) >> 3) & 1, fan = Math.floor(((x - PLATE_X) / (0.42 + (PLATE_Y + 30 - y) / 150)) / 15 + 100) & 1;
    const g = shade(band ? th.grass : th.grass2, fan ? 5 : -3);
    return hash(i, j, 1) < 0.04 ? g.map((v) => v + 10) : g;
  });
  const ctx = cv.getContext('2d'), ink = tier === 0 ? 'rgba(246,244,234,.85)' : '#ffe27a';
  for (const [n, x] of [[fenceDist(36, park), 52], [fenceDist(0, park), PLATE_X], [fenceDist(36, park), 320 - 52]]) paintNumber(ctx, n, x * K, 25 * K, K, ink);
  return cv;
}

// ---------- the field from above ----------
export const FS = 0.62 * K, TILT = 0.85, FX0 = 400, FY1 = 470, FY0 = -70;
export const fieldW = Math.round(FX0 * 2 * FS), fieldH = Math.round((FY1 - FY0) * FS * TILT);
export const f2p = (x, y) => [(x + FX0) * FS, (FY1 - y) * FS * TILT];
export function buildFieldBg(tier, park, homeColor, sky) {
  const th = theme(tier, sky), home = hex(homeColor), white = [246, 244, 234];
  const lineLen = fenceDist(45, park), WALL = 9;                      // feet of wall face showing above the track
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
        if (h <= WALL) { const seam = (((ang + 45) / 3.6) % 1) < 0.07; return shade(th.wall, (seam ? -18 : 0) + (h < 2.5 ? -14 : h > WALL - 2.5 ? 8 : 0)); }
        if (h <= WALL + 2.6) return th.top;
        return beyondWall((ang + 45) * 5.2, h - WALL - 2.6, i, j, th, tier, home, 21);
      }
      const side = perp - 46;                                            // the low wall down each foul line
      if (along <= lineLen + 4 && along > -30) { if (side <= 4) return shade(th.wall, side < 1.5 ? -14 : 0); if (side <= 5.6) return th.top; }
      return tier === 0 ? beyondWall(x + 600, y + 200, i, j, th, tier, home, 23) : beyondWall(along, Math.max(1.3, side - 5.6, along - lineLen - 4, -30 - along), i, j, th, tier, home, 23);
    }
    if (fair && r > fence - 2.6) return shade(th.dirt, -44);            // the wall's shadow on the warning track
    for (let b = 1; b <= 3; b++) if (Math.abs(x - BASES[b][0]) + Math.abs(y - BASES[b][1]) <= 3.2) return white;
    if (Math.abs(x) <= 1.8 && y >= -1.5 && y <= 1.8) return white;
    if (fair && Math.abs(Math.abs(x) - y) < 1.5 && r > 14) return white;
    if (r <= 13) return th.dirt;
    const dm = Math.hypot(x, y - 60.5);
    if (dm <= 9) return Math.abs(x) <= 1.6 && Math.abs(y - 60.5) <= 0.8 ? white : th.dirt;
    const dia = Math.abs(x) + Math.abs(y - 63.64);
    if (dm <= 95 && dia > 54) return th.dirt.map((v) => v - (hash(i, j, 2) < 0.06 ? 12 : 0) + (dm > 92.5 || dia < 56 ? 9 : 0));   // paler lip at the edges
    if (fair && ((dm > 95 && dm <= 97) || (dia <= 54 && dia > 52.2 && dm > 9))) return shade(th.grass2, -28);                       // the cut line
    if (dm > 9 && dm <= 10.8) return shade(th.grass2, -28);
    if (fair && r > fence - 13) return th.dirt.map((v) => v - 16);
    const g = shade((Math.floor(r / 24) & 1) ? th.grass : th.grass2, fair && (Math.floor((ang + 45) / 7.5) & 1) ? 5 : -3);   // mown in rings and wedges
    return hash(i, j, 1) < 0.04 ? g.map((v) => v + 10) : g;
  });
  const ctx = cv.getContext('2d'), ink = tier === 0 ? 'rgba(246,244,234,.85)' : '#ffe27a';
  for (const a of [-36, 0, 36]) { const d = fenceDist(Math.abs(a), park) + WALL / 2, q = f2p(d * Math.sin((a * Math.PI) / 180), d * Math.cos((a * Math.PI) / 180)); paintNumber(ctx, fenceDist(Math.abs(a), park), q[0], q[1] + 1, 1, ink); }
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
