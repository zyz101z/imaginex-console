import * as THREE from 'three';
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const P = new Uint8Array(512); { const r = rng(77), a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
export function noise(x, y, wrap = 256) { // smooth value noise, 0..1
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, m = n => ((n % wrap) + wrap) % wrap;
  const v = (a, b) => P[P[m(a) & 255] + (m(b) & 255)] / 255, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), w = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(v(xi, yi), v(xi + 1, yi), u), lerp(v(xi, yi + 1), v(xi + 1, yi + 1), u), w);
}
export function fbm(x, y, oct = 5, wrap = 256) { let s = 0, a = .5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, wrap); n += a; x *= 2; y *= 2; wrap *= 2; a *= .5; } return s / n; }
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// several geometries into one; all must carry the same attributes
export function merge(list) {
  const names = Object.keys(list[0].attributes), out = new THREE.BufferGeometry(); let total = 0;
  const flat = list.map(g => g.index ? g.toNonIndexed() : g); flat.forEach(g => total += g.attributes.position.count);
  for (const n of names) { const size = flat[0].attributes[n].itemSize, arr = new Float32Array(total * size); let o = 0; for (const g of flat) { arr.set(g.attributes[n].array, o); o += g.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(arr, size)); }
  return out;
}
export function tint(g, c) { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
