// Everything that stands still: ground, mountains, trees, dock, boat, cabin, reeds, lilies, rocks.
import * as THREE from 'three';
import { FOG } from './sky.mjs';
import { clamp, lerp, smooth, rng, noise, fbm, canvasTex, merge, tint } from './util.mjs';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES, SNAGS } from './data.mjs';
export const DOCK_Y = 1.0;
const CX = 0, CZ = -31, RX = 49, RZ = 38;
export function shore(x, z) { // metres outside the water line (negative = in the lake)
  const a = Math.atan2(z - CZ, x - CX), k = 1 + .17 * (fbm(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, 3) - .5) * smooth(0, 14, Math.hypot(x, z - 7));
  const e = Math.hypot((x - CX) / RX, (z - CZ) / RZ); return (e / k - 1) * 40;
}
export function heightAt(x, z) {
  const d = shore(x, z), n = fbm(x * .05 + 20, z * .05 + 20, 4);
  if (d < 0) { let h = -5.5 * (1 - Math.exp(d * .085)) - .02; const r = Math.hypot(x - ZONES.reeds.x, z - ZONES.reeds.z), p = Math.hypot(x - ZONES.pads.x, z - ZONES.pads.z);
    h = lerp(h, Math.max(h, -.75), smooth(8, 3, r)); h = lerp(h, Math.max(h, -1.5), smooth(9, 4, p)); return h + (n - .5) * .3 * smooth(0, -4, d); }
  const back = smooth(-20, -70, z); // hills are higher on the far side
  return .09 * d * smooth(0, 3, d) + .05 * d + smooth(4, 80, d) * (7 + 4 * back) * (.45 + n) + (noise(x * .3, z * .3) - .5) * .3 * smooth(0, 3, d);
}
const once = f => { let v; return () => v ||= f(); };
export const breeze = (t, sky) => { SUNW.value.copy(sky.lightDir); SUNC.value.copy(sky.light.color).multiplyScalar(sky.light.intensity * .5); WIND.value = t; };
const WIND = { value:0 }, SUNW = { value:new THREE.Vector3(0, 1, 0) }, SUNC = { value:new THREE.Color(0) };

// leaves are lit the same from both sides; without this half of them turn black
const evenly = f => f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
export function sway(mat, amount, by = 'position.y', glow = .55) {
  mat.onBeforeCompile = s => { s.uniforms.wt = WIND; s.uniforms.sunW = SUNW; s.uniforms.sunC = SUNC;
    // leaves let the sun through when it is behind them
    s.fragmentShader = 'uniform vec3 sunW, sunC;\n' + evenly(s.fragmentShader).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float through = pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(sunW, 0.)).xyz)), 0.), 3.); reflectedLight.directDiffuse += diffuseColor.rgb * sunC * (through * ${glow} + .05); }`); s.vertexShader = 'uniform float wt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 ip = vec3(0.); 
    #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
    #endif
      float k = ${by}; float g = sin(wt*1.1 + ip.x*.35 + ip.z*.3) + .5*sin(wt*2.7 + ip.x*1.3 + position.x*2. + position.z*2.); transformed.x += g*${amount}*k; transformed.z += g*${amount}*.5*k; }`); };
  return mat;
}
export const place = (() => { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(); return (mesh, i, x, y, z, ry, sx, sy = sx, sz = sx, rx = 0, rz = 0) => { e.set(rx, ry, rz); q.setFromEuler(e); m.compose(p.set(x, y, z), q, s.set(sx, sy, sz)); mesh.setMatrixAt(i, m); }; })();
// a flat card: centre, size, and the way it lies
function card(w, h, build, normal) { const g = new THREE.PlaneGeometry(w, h); build(g); const n = g.attributes.normal; if (normal) for (let i = 0; i < n.count; i++) { const v = normal(new THREE.Vector3().fromBufferAttribute(g.attributes.position, i)); n.setXYZ(i, v.x, v.y, v.z); } return g; }

function ground(scene) {
  const N = 230, S = 340, g = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const c = new THREE.Color(), sand = new THREE.Color('#a8956d'), wet = new THREE.Color('#5d5238'), grass = new THREE.Color('#5d7d2e'), gold = new THREE.Color('#93883a'), moss = new THREE.Color('#33502a'), rock = new THREE.Color('#77736b'), mud = new THREE.Color('#3f4a30'), litter = new THREE.Color('#57492a');
  for (let i = 0; i < p.count; i++) { // finer near the dock
    let x = p.getX(i) / (S / 2), z = p.getZ(i) / (S / 2); x = Math.sign(x) * Math.pow(Math.abs(x), 1.7) * S / 2; z = Math.sign(z) * Math.pow(Math.abs(z), 1.7) * S / 2 - 8; p.setXYZ(i, x, heightAt(x, z), z); }
  g.computeVertexNormals(); const nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = shore(x, z), n = fbm(x * .09, z * .09, 3), f = noise(x * .8, z * .8);
    if (d < 0) c.copy(wet).lerp(mud, smooth(0, -6, d)); else c.copy(wet).lerp(sand, smooth(0, .9, d)).lerp(grass, smooth(1.2, 3.4, d + (f - .5) * 2)).lerp(gold, smooth(.45, .75, n) * .6 * smooth(1, 4, d)).lerp(litter, smooth(.38, .66, fbm(x * .06 + 50, z * .06, 3)) * smooth(3.5, 9, d) * .8).lerp(moss, smooth(12, 34, d) * .8).lerp(rock, smooth(.82, .6, nn.getY(i)));
    c.multiplyScalar(.86 + .28 * f); c.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const det = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 16000; i++) { const v = 120 + r() * 135; x.strokeStyle = `rgba(${v},${v},${v * .92},.35)`; x.lineWidth = .8 + r(); const a = r() * w, b = r() * h, t = r() * 6.3, l = 3 + r() * 9; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke(); } });
  det.wrapS = det.wrapT = THREE.RepeatWrapping; const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * .32, p.getZ(i) * .32);
  const gm = new THREE.MeshStandardMaterial({ vertexColors:true, map:det, roughness:1 }); gm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .6*smoothstep(62., 115., vFogDepth)*(1. - smoothstep(.06, .2, dot(fogColor, vec3(.33)))));'); }; /* far hills take the haze the far trees have, or they show through as black holes at night */ const m = new THREE.Mesh(g, gm); m.receiveShadow = true; scene.add(m);
}
export const blade = (w, h, bend) => { const g = new THREE.PlaneGeometry(w, h, 1, 2); g.translate(0, h / 2, 0); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h; p.setX(i, p.getX(i) * (1 - k * .85)); p.setZ(i, k * k * bend); n.setXYZ(i, 0, 1, .35); } return g; };
export function mountains(scene, winter = false) {
  const A = 420, R = 60, pos = [], col = [], idx = [], c = new THREE.Color(), lowC = new THREE.Color('#33493a'), mid = new THREE.Color('#6b6f78'), snow = new THREE.Color('#f4f7ff');
  if (winter) { lowC.set('#8496a4'); mid.set('#77818d'); }
  const ridge = (x, z) => { let s = 0, a = .55, f = .0042; for (let i = 0; i < 6; i++) { const n = 1 - Math.abs(noise(x * f + i * 17, z * f + i * 9) * 2 - 1); s += a * n * n; a *= .5; f *= 2.07; } return s; };
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, r = 165 + j / R * 640, x = Math.cos(a) * r, z = Math.sin(a) * r - 31, e = Math.sin(Math.PI * clamp(j / R * 1.05)) ** 1.1;
    const front = .55 + .45 * smooth(.35, -1, Math.sin(a)); pos.push(x, 6 + e * front * 235 * (ridge(x, z) - .12) - 14 * smooth(5, 0, j), z); }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  for (let i = 0; i < pos.length / 3; i++) { const y = pos[i * 3 + 1], ny = g.attributes.normal.getY(i), n = noise(pos[i * 3] * .03, pos[i * 3 + 2] * .03); c.copy(lowC).lerp(mid, smooth(28, 66, y + n * 30)).lerp(snow, smooth(winter ? 20 : 66, winter ? 60 : 104, y + n * 36) * smooth(.34, .62, ny)); c.multiplyScalar(.85 + .3 * n); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:1, side:THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.wxFog = FOG; s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'float mf = .36 + .42*exp(-vHigh*.02); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mix(mf, 1., wxFog*(1. - .12*smoothstep(60., 200., vHigh))));').replace('void main() {', `uniform float wxFog; varying float vHigh; varying vec3 vAt; 
    float mh(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); } float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mh(i),mh(i+vec2(1,0)),f.x),mix(mh(i+vec2(0,1)),mh(i+vec2(1,1)),f.x),f.y); }
    void main() {`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 a = vec2(vAt.x + vAt.z*.6, vAt.y*1.3); float g = mn(a*.07)*.5 + mn(a*.19 + 7.)*.3 + mn(a*.5)*.2; float cut = mn(vec2(a.x*.09, vAt.y*.02) + 3.); float snowy = smoothstep(.5, .8, diffuseColor.b); diffuseColor.rgb *= mix(.55 + .9*g, .84 + .26*g, snowy); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.21,.25), snowy * smoothstep(.56, .74, g*.6 + cut*.45) * .8); }`); s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vHigh; varying vec3 vAt; void main() { vHigh = position.y; vAt = position;'); };
  scene.add(new THREE.Mesh(g, m));
}
// ---- trees
const firTex = once(() => canvasTex(512, 512, (x, w, h) => { const r = rng(3); x.clearRect(0, 0, w, h); x.lineCap = 'round';
  // one flat bough: a stem with side twigs, every twig thick with needles, paler toward the tips
  const twig = (ax, ay, ang, len, k) => { const n = Math.floor(len / 2.1); for (let i = 0; i < n; i++) { const t = i / n, px = ax + Math.cos(ang) * len * t, py = ay + Math.sin(ang) * len * t, l = 17 * (1 - t * .55); for (const s of [-1, 1]) { const a = ang + s * (.6 + r() * .5), v = (64 + 62 * t + r() * 46) * k; x.strokeStyle = `rgb(${v * .66},${v},${v * .5})`; x.lineWidth = 1.7 + r() * 1.3; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } } };
  for (let i = 0; i < 11; i++) { const t = .05 + i * .083, y = 500 - t * 470, l = 232 * Math.pow(1 - t, .8) * (.82 + r() * .3) + 16; for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * (1.02 + r() * .16 - t * .25); twig(256, y + r() * 12, a, l, .78 + t * .3); if (l > 90) { const m = .5; twig(256 + Math.cos(a) * l * m, y + Math.sin(a) * l * m, a - s * .55, l * .42, .9); } } }
  twig(256, 505, -Math.PI / 2, 470, 1.05); x.strokeStyle = '#3d3020'; x.lineWidth = 4; x.beginPath(); x.moveTo(256, 512); x.lineTo(256, 150); x.stroke(); }));
// shade a part by hand: dark near the trunk and low down, bright at the tips
function shade(g, f) { const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = v; a[i * 3 + 1] = v; a[i * 3 + 2] = v * .97; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function firGeo(r, tiers, per, fat = 1, ragged = .3) { const parts = [];
  for (let t = 0; t < tiers; t++) { const k = t / (tiers - 1), y = .07 + .88 * Math.pow(k, .95), tier = 1 - ragged * r(), len = (.25 * Math.pow(1 - k, .86) + .022) * fat * tier, n = Math.max(4, Math.round(per * (1 - k * .5)));
    for (let i = 0; i < n; i++) { const a = (i + (t % 2) * .5 + r() * .6) / n * Math.PI * 2, L = len * (.78 + r() * .42), droop = .18 + .34 * (1 - k) + r() * .2, yy = y + (r() - .5) * .025; const g = new THREE.PlaneGeometry(L * 1.02, L * 1.2, 1, 2); g.translate(0, L * .58, 0);
      { const p = g.attributes.position; for (let q = 0; q < p.count; q++) { const u = p.getY(q) / (L * 1.2), s = p.getX(q) / L; p.setZ(q, (.1 * u * u - .2 * s * s) * L); } } // curled like a real bough
      g.rotateX(Math.PI / 2 + droop); g.rotateY(a); g.translate(0, yy, 0); const nn = g.attributes.normal, p = g.attributes.position; for (let q = 0; q < p.count; q++) { const v = new THREE.Vector3(p.getX(q) * 3.2, .38 + (p.getY(q) - yy) * 2.4, p.getZ(q) * 3.2).normalize(); nn.setXYZ(q, v.x, v.y, v.z); }
      parts.push(shade(g, (X, Y, Z) => (.34 + .72 * clamp(Math.hypot(X, Z) / (len * 1.05))) * (.74 + .34 * k))); } }
  for (let i = 0; i < 3; i++) { const g = card(.055, .11, g => { g.translate(0, .965, 0); g.rotateY(i * 1.05); }, v => new THREE.Vector3(v.x, 1, v.z).normalize()); parts.push(shade(g, () => 1)); }
  return merge(parts); }
const leafTex = once(() => canvasTex(512, 512, (x, w, h) => { const r = rng(8); const leaf = (a, d, v, s) => { x.save(); x.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); x.rotate(r() * 6.28); x.fillStyle = `rgb(${v},${v},${v * .86})`; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(0, -s * .85, s, 0); x.quadraticCurveTo(0, s * .85, -s, 0); x.fill(); x.strokeStyle = `rgba(0,0,0,.16)`; x.lineWidth = 1; x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); x.restore(); };
  for (let i = 0; i < 560; i++) { const k = i / 560; leaf(r() * 6.28, Math.sqrt(r()) * 232, 118 + k * 95 + r() * 42, 9 + r() * 8); } }));
// a crown made of several leafy clumps, not one ball
function leafyGeo(r, clumps, each, bush = false) { const parts = [], C = []; for (let i = 0; i < clumps; i++) { const a = i * 2.4 + r(), k = i / clumps; C.push(bush ? [Math.cos(a) * .34 * Math.sqrt(k), .2 + r() * .22, Math.sin(a) * .34 * Math.sqrt(k), .2 + r() * .12] : [Math.cos(a) * (.05 + .15 * Math.sin(Math.PI * (k * .8 + .15))), .42 + k * .46, Math.sin(a) * (.05 + .15 * Math.sin(Math.PI * (k * .8 + .15))), .105 + .06 * Math.sin(Math.PI * (k * .85 + .1)) + r() * .02]); }
  const mid = new THREE.Vector3(0, bush ? .1 : .6, 0);
  for (const [cx, cy, cz, cr] of C) for (let i = 0; i < each; i++) { const a = r() * 6.28, u = r() * 1.7 - .7, k = Math.sqrt(Math.max(0, 1 - u * u)), R = cr * (.7 + r() * .45), c = new THREE.Vector3(cx + Math.cos(a) * k * R, cy + u * R * .85, cz + Math.sin(a) * k * R), s = cr * (.85 + r() * .5);
    const g = card(s, s, g => { g.rotateX(r() * 3); g.rotateY(r() * 6); g.rotateZ(r() * 3); g.translate(c.x, c.y, c.z); }, v => v.clone().sub(mid).multiplyScalar(.5).add(new THREE.Vector3(v.x - cx, v.y - cy, v.z - cz).multiplyScalar(1.6)).normalize()); const sh = clamp(.55 + .5 * (c.y - cy) / cr + .55 * (Math.hypot(c.x, c.z) - .06) / .22, .36, 1.08); parts.push(shade(g, () => sh)); }
  return merge(parts); }
// a picture of the real fir, for the ones too far away to build
function photo(renderer, geo, map) {
  const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-.45, .45, 1.02, -.02, .1, 9), rt = new THREE.WebGLRenderTarget(256, 384, { samples:4, generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter }); c.position.z = 4;
  const l = new THREE.DirectionalLight('#fff', 2.2); l.position.set(.6, 3, 1.5); s.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, vertexColors:true, alphaTest:.3, side:THREE.DoubleSide })), new THREE.HemisphereLight('#fff', '#556', 1.3), l);
  const old = new THREE.Color(), al = renderer.getClearAlpha(); renderer.getClearColor(old); renderer.setClearColor('#2c4a2a', 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, c); renderer.setRenderTarget(null); renderer.setClearColor(old, al); return rt.texture;
}
function trees(scene, q, renderer) {
  const r = rng(41), firs = [], leafy = [], far = [];
  const clear = (x, z) => Math.hypot(x - 20, z + 72) < 9 || (Math.abs(x) < 5 && z > 0);
  for (let i = 0; i < 9000 && firs.length < 620 * Math.min(1, q * 1.1); i++) { const x = (r() - .5) * 190, z = -31 + (r() - .5) * 170, d = shore(x, z); if (d < 2.5 || d > 48 || clear(x, z) || noise(x * .07 + 5, z * .07) < .36 + (d < 7 ? .16 : 0)) continue; firs.push([x, z, 5.5 + r() * 7]); }
  for (let i = 0; i < 4000 && leafy.length < 130 * q; i++) { const x = (r() - .5) * 150, z = -31 + (r() - .5) * 130, d = shore(x, z); if (d < 1.6 || d > 15 || clear(x, z) || noise(x * .06 + 60, z * .06) < .5) continue; leafy.push([x, z, 5.5 + r() * 4.5]); }
  for (let i = 0; i < 9000 && far.length < 1500 * q; i++) { const a = r() * 6.283, d0 = 75 + r() * 95, x = Math.cos(a) * d0, z = -31 + Math.sin(a) * d0, d = shore(x, z); if (d < 36 || noise(x * .04, z * .04) < .42) continue; far.push([x, z, 7 + r() * 6]); }
  // undergrowth: shrubs along every bank, thickest under the trees
  const shrubs = () => { const bushes = []; for (let i = 0; i < 9000 && bushes.length < 520 * q; i++) { const x = (r() - .5) * 128, z = -31 + (r() - .5) * 106, d = shore(x, z); if (d < .9 || d > 13 || (Math.abs(x) < 4.5 && z > 0) || Math.hypot(x - 20, z + 70) < 6 || noise(x * .13 + 31, z * .13) < .47) continue; bushes.push([x, z, .8 + Math.pow(r(), 2) * 2]); } return bushes; };
  plantTrees(scene, q, renderer, { r, firs, leafy, far, shrubs, heightAt });
}
// firs, leafy trees, distant firs and shrubs, standing at the given [x, z, height] spots
// one tree of its own, for a garden or an island
const soloM = once(() => sway(new THREE.MeshStandardMaterial({ map:leafTex(), vertexColors:true, alphaTest:.4, side:THREE.DoubleSide, roughness:.8 }), '.02', 'position.y', .9)), soloG = once(() => leafyGeo(rng(6), 9, 13));
export function oneTree(h, color) { const g = new THREE.Group(), m = soloM().clone(); m.onBeforeCompile = soloM().onBeforeCompile; m.color.set(color); const a = new THREE.Mesh(soloG(), m), t = new THREE.Mesh(new THREE.CylinderGeometry(.01, .026, .7, 8).translate(0, .34, 0), new THREE.MeshStandardMaterial({ color:'#6b5138', roughness:1 })); a.castShadow = a.receiveShadow = t.castShadow = true; g.add(a, t); g.scale.setScalar(h); return g; }
export function plantTrees(scene, q, renderer, { r, firs, leafy, far, shrubs, heightAt, dull = false, snow = false }) { // dull: no glare on the distant firs when you look toward the sun
  const ft = firTex(), c = new THREE.Color();
  const fm = sway(new THREE.MeshStandardMaterial({ map:ft, vertexColors:true, alphaTest:.24, side:THREE.DoubleSide, roughness:.95 }), '.012'), hi = q > .7;
  const snowy = (m, lo, hi, key) => { if (!snow) return m; const was = m.onBeforeCompile; m.onBeforeCompile = s => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `{ float sl = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb*.8, vec3(.56, .63, .7), smoothstep(${lo}, ${hi}, sl)); }\n#include <alphatest_fragment>`); }; m.customProgramCacheKey = () => 'snow' + key; return m; }; snowy(fm, '.05', '.16', 'fir'); // the needles that catch the light carry the snow
  const shapes = [firGeo(rng(2), hi ? 17 : 10, hi ? 9 : 6, 1.5, .25), firGeo(rng(5), hi ? 18 : 10, hi ? 8 : 6, 1.12, .2), firGeo(rng(9), hi ? 13 : 9, hi ? 9 : 6, 1.62, .45)], trunkG = new THREE.CylinderGeometry(.005, .019, 1, 7).translate(0, .5, 0), trunkM = new THREE.MeshStandardMaterial({ color:'#57432f', roughness:1 });
  const fir = { geometry:shapes[0] };
  shapes.forEach((geo, k) => { const list = firs.filter((_, i) => i % 3 === k), m = new THREE.InstancedMesh(geo, fm, list.length), t = new THREE.InstancedMesh(trunkG, trunkM, list.length); m.castShadow = m.receiveShadow = t.castShadow = true;
    list.forEach(([x, z, h], i) => { const y = heightAt(x, z) - .15, a = r() * 6.3, w = h * (.9 + r() * .3), ln = (r() - .5) * .05; place(m, i, x, y, z, a, w, h, w, 0, ln); place(t, i, x, y, z, a, w, h * .95, w, 0, ln); const warm = noise(x * .05 + 9, z * .05); m.setColorAt(i, c.setHSL(.21 + warm * .13 + r() * .03, .28 + r() * .2, .66 + r() * .26)); }); scene.add(m, t); });
  const lm = sway(new THREE.MeshStandardMaterial({ map:leafTex(), vertexColors:true, alphaTest:.4, side:THREE.DoubleSide, roughness:.8 }), '.02', 'position.y', .9);
  const lf = new THREE.InstancedMesh(leafyGeo(rng(6), hi ? 9 : 7, hi ? 15 : 9), lm, leafy.length); lf.castShadow = lf.receiveShadow = true;
  const bark = canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#d9d4c6'; x.fillRect(0, 0, w, h); const k = rng(4); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(40,34,28,${.3 + k() * .5})`; x.fillRect(k() * w, k() * h, 6 + k() * 24, 1 + k() * 4); } });
  const lt = new THREE.InstancedMesh(new THREE.CylinderGeometry(.006, .018, .85, 7).translate(0, .42, 0), new THREE.MeshStandardMaterial({ map:bark, roughness:.9 }), leafy.length); lt.castShadow = true;
  const fall = ['#f0b429', '#e8932a', '#d96a26', '#c9c23e', '#a9bb45', '#f3c64a'];
  leafy.forEach(([x, z, h], i) => { const y = heightAt(x, z) - .1, a = r() * 6.3, lean = (r() - .5) * .14; place(lf, i, x, y, z, a, h, h, h, 0, lean); place(lt, i, x, y, z, a, h, h, h, 0, lean); lf.setColorAt(i, c.set(fall[Math.floor(r() * fall.length)]).multiplyScalar(.85 + r() * .25)); });
  // distant firs: two crossed pictures each
  const pt = photo(renderer, fir.geometry, ft);
  const up = () => new THREE.Vector3(0, 1, .2).normalize(), pg = merge([0, 1].map(i => card(.9, 1.04, g => { g.translate(0, .5, 0); g.rotateY(i * Math.PI / 2); }, up)));
  const ffm = dull ? new THREE.MeshLambertMaterial({ map:pt, alphaTest:.3, side:THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map:pt, alphaTest:.3, side:THREE.DoubleSide, roughness:1 }); ffm.onBeforeCompile = s => { s.fragmentShader = evenly(s.fragmentShader); };
  snowy(ffm, '-.02', '.03', 'far'); const ff = new THREE.InstancedMesh(pg, ffm, far.length);
  far.forEach(([x, z, h], i) => { place(ff, i, x, heightAt(x, z) - .4, z, r() * 6, h * .95, h, h * .95); ff.setColorAt(i, c.setHSL(.24 + r() * .12, .3, .5 + r() * .28)); });
  const bushes = shrubs();
  const bm = new THREE.InstancedMesh(leafyGeo(rng(14), 5, hi ? 11 : 8, true), lm, bushes.length), shrub = ['#6f7d34', '#556b2c', '#8a7a2e', '#a8612a', '#93402a', '#4c6430', '#7a8a3c']; bm.castShadow = bm.receiveShadow = true;
  bushes.forEach(([x, z, h], i) => { place(bm, i, x, heightAt(x, z) - .12 * h, z, r() * 6.3, h * 1.25, h * (.8 + r() * .5), h * 1.25); bm.setColorAt(i, c.set(shrub[Math.floor(noise(x * .11, z * .11 + 7) * 6.9 + r() * 1.5) % 7]).multiplyScalar(1.05 + r() * .35)); });
  scene.add(lf, lt, ff, bm);
}
function plants(scene, q) {
  const r = rng(91), c = new THREE.Color();
  // grass on the near bank
  const tuft = merge([...Array(7)].map((_, i) => blade(.035, .32 + r() * .3, .1 + r() * .16).rotateY(i * .9 + r()).translate((r() - .5) * .16, 0, (r() - .5) * .16)));
  const gm = sway(new THREE.MeshStandardMaterial({ side:THREE.DoubleSide, roughness:.9 }), '.11', 'position.y', .16), spots = [];
  for (let i = 0; i < 60000 && spots.length < 8000 * q * q; i++) { const x = (r() - .5) * 76, z = -16 + r() * 34, d = shore(x, z); if (d < .7 || d > 16 || (Math.abs(x) < 1.1 && z < 12)) continue; spots.push([x, z]); }
  const gr = new THREE.InstancedMesh(tuft, gm, spots.length); spots.forEach(([x, z], i) => { const s = .8 + r() * .9; place(gr, i, x, heightAt(x, z) - .04, z, r() * 6, s, s * (.7 + r() * .7), s); gr.setColorAt(i, c.setHSL(.15 + r() * .11, .5, .24 + r() * .16)); }); gr.receiveShadow = true; gr.layers.set(1); scene.add(gr);
  const tall = []; for (let i = 0; i < 40000 && tall.length < 5200 * q * q; i++) { const x = (r() - .5) * 120, z = -31 + (r() - .5) * 100, d = shore(x, z); if (d < .8 || d > 11 || z > -8 || noise(x * .16 + 70, z * .16) < .4) continue; tall.push([x, z]); }
  const tg = new THREE.InstancedMesh(tuft, gm, tall.length); tall.forEach(([x, z], i) => { const n = noise(x * .12 + 4, z * .12 + 9), s = 1.5 + r() * 1.1 + n; place(tg, i, x, heightAt(x, z) - .05, z, r() * 6, s, s * (.35 + r() * .4 + n * .25), s); tg.setColorAt(i, c.setHSL(.24 - n * .12 + r() * .03, .45, .07 + n * .07 + r() * .05)); }); tg.layers.set(1); scene.add(tg);
  // reeds and cattails
  const reeds = [], Z = ZONES.reeds; for (let i = 0; i < 330 * q; i++) { const a = r() * 6.3, d = Math.pow(r(), .7) * 5.4; const x = Z.x + 1.5 + Math.cos(a) * d * 1.1, z = Z.z + Math.sin(a) * d * .8; if (noise(x * .55, z * .55) > .44) reeds.push([x, z]); }
  for (let i = 0; i < 30000 && reeds.length < 950 * q; i++) { const x = (r() - .5) * 110, z = -31 + (r() - .5) * 90, d = shore(x, z); if (d > .5 || d < -2.6 || noise(x * .14 + 3, z * .14) < .54 || Math.abs(x) < 4.5 && z > 0) continue; reeds.push([x, z]); }
  const rg = merge([...Array(6)].map((_, i) => blade(.055, 1.5 + r() * .9, .2 + r() * .45).rotateY(i * 1.05 + r()).translate((r() - .5) * .25, 0, (r() - .5) * .25)));
  const rm = new THREE.InstancedMesh(rg, sway(new THREE.MeshStandardMaterial({ side:THREE.DoubleSide, roughness:.8 }), '.045', 'position.y', .2), reeds.length); rm.castShadow = true;
  reeds.forEach(([x, z], i) => { const h = Math.min(0, heightAt(x, z)), s = .8 + r() * .55; place(rm, i, x, Math.max(h, -.7), z, r() * 6, s, s, s); rm.setColorAt(i, c.setHSL(.17 + r() * .09, .5, .09 + r() * .08)); }); scene.add(rm);
  const cat = reeds.filter((_, i) => i % 3 === 0), cg = merge([tint(new THREE.CylinderGeometry(.008, .012, 2.1, 5).translate(0, 1.05, 0).toNonIndexed(), '#8a8a45'), tint(new THREE.CapsuleGeometry(.035, .2, 3, 7).translate(0, 2.05, 0).toNonIndexed(), '#5b371c')]);
  const cm = new THREE.InstancedMesh(cg, sway(new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.9 }), '.045'), cat.length); cat.forEach(([x, z], i) => place(cm, i, x + .1, Math.max(Math.min(0, heightAt(x, z)), -.7), z, 0, .9 + r() * .3, .8 + r() * .35, .9, (r() - .5) * .15, (r() - .5) * .15)); scene.add(cm);
  // lily pads and flowers
  const pt = canvasTex(128, 128, (x) => { x.translate(64, 64); const g = x.createRadialGradient(0, 0, 4, 0, 0, 62); g.addColorStop(0, '#b4c96a'); g.addColorStop(.25, '#6d9a3f'); g.addColorStop(.9, '#4c7c33'); g.addColorStop(1, '#8a6a35'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); x.strokeStyle = 'rgba(200,220,130,.45)'; x.lineWidth = 1.5; for (let i = 0; i < 15; i++) { const a = .3 + i / 15 * 5.9; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); x.stroke(); } });
  const pg = new THREE.CircleGeometry(.5, 26, .2, 5.9).rotateX(-Math.PI / 2); { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, d * d * .12); } }
  const pads = [], P = ZONES.pads; for (let i = 0; i < 2600 && pads.length < 165; i++) { const a = r() * 6.3, d = Math.pow(r(), .6) * 7.6, x = P.x + Math.cos(a) * d * 1.15, z = P.z + Math.sin(a) * d * .85, s = .45 + r() * .75; if (noise(x * .32 + 2, z * .32) < .42 || pads.some(o => Math.hypot(o[0] - x, o[1] - z) < (o[2] + s) * .47)) continue; pads.push([x, z, s]); }
  const pm = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ map:pt, roughness:.45, side:THREE.DoubleSide }), pads.length); pads.forEach(([x, z, s], i) => { place(pm, i, x, .035, z, r() * 6, s); pm.setColorAt(i, c.setHSL(.22 + r() * .08, .3, .7 + r() * .25)); }); pm.receiveShadow = true; pm.renderOrder = 2; scene.add(pm);
  const petal = (len, w, tilt) => { const g = new THREE.SphereGeometry(1, 8, 6); g.scale(w, .012, len / 2); g.translate(0, 0, len / 2); g.rotateX(-tilt); return g; }, fp = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9 - k; i++) fp.push(tint(petal(.17 - k * .025, .036, .35 + k * .42).rotateY((i + k * .5) / (9 - k) * 6.283).toNonIndexed(), ['#f7b7cf', '#fbd3e0', '#fff3f5'][k]));
  fp.push(tint(new THREE.SphereGeometry(.035, 8, 6).translate(0, .05, 0).toNonIndexed(), '#f6c32f'));
  const fl = pads.filter((_, i) => i % 10 === 3), fm = new THREE.InstancedMesh(merge(fp), new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.6, side:THREE.DoubleSide }), fl.length); fl.forEach(([x, z, s], i) => place(fm, i, x + .1, .07, z + .1, r() * 6, 1.2 + r() * .5)); fm.castShadow = true; fm.renderOrder = 2; scene.add(fm);
  return { pads, pm };
}
export const rockMat = once(() => new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.95 }));
export const rockGeos = once(() => { const col = new THREE.Color(); return [0, 1, 2].map(k => { let g = new THREE.IcosahedronGeometry(1, 9); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fbm(v.x * 1.3 + 9 + k * 5, v.y * 1.3 + v.z * 1.3 + 9, 4), s = .68 + .62 * n; v.multiplyScalar(s); v.y = Math.max(-.5, v.y * .75); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); const c = []; for (let i = 0; i < p.count; i++) { const n = noise(p.getX(i) * 4 + 9, p.getZ(i) * 4 + p.getY(i) * 3 + 9); col.set('#8a8478').lerp(new THREE.Color('#5d7038'), smooth(.55, .95, g.attributes.normal.getY(i)) * smooth(.3, .6, n) * .85).multiplyScalar(.7 + n * .5); c.push(col.r, col.g, col.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; }); });
function rocks(scene) {
  const r = rng(17), geos = rockGeos(), mat = rockMat(), L = [[], [], []], Z = ZONES.rocks;
  for (const [x, z, s] of [[0, 0, 1.7], [2.4, -1.2, 1.15], [-2.1, -.8, .9], [3.6, .7, .7], [-.8, -2.6, 1.05], [1.3, 1.9, .5], [-3.3, .9, .45]]) L[Math.floor(r() * 3)].push([Z.x + x, -.2, Z.z + z, s]);
  for (let i = 0; i < 1500 && L[0].length + L[1].length + L[2].length < 150; i++) { const x = (r() - .5) * 112, z = -31 + (r() - .5) * 92, d = shore(x, z); if (d < -1.8 || d > 5 || (Math.abs(x) < 2.3 && z > 0) || noise(x * .2, z * .2 + 40) < .45) continue; L[i % 3].push([x, heightAt(x, z) - .05, z, .18 + Math.pow(r(), 3) * 1.3]); }
  L.forEach((list, k) => { const m = new THREE.InstancedMesh(geos[k], mat, list.length); list.forEach(([x, y, z, s], i) => place(m, i, x, y, z, r() * 6, s, s * (.8 + r() * .5), s * (.8 + r() * .5))); m.castShadow = m.receiveShadow = true; scene.add(m); });
}
export function deadTrees(scene, SNAGS) { // lying half under, pale and bare
  const r = rng(77), m = new THREE.MeshStandardMaterial({ color:'#a39a88', roughness:.9 }), tube = (pts, r0, r1, n = 14) => { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, n, 1, 8), p = g.attributes.position, o = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, o); const k = lerp(r0, r1, i / n); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; v.fromBufferAttribute(p, q).sub(o).multiplyScalar(k * (.9 + .2 * noise(i * 1.7 + 5, j * 1.3 + 5))).add(o); p.setXYZ(q, v.x, v.y, v.z); } } g.computeVertexNormals(); return g.toNonIndexed(); }, V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of SNAGS) { const parts = [tube([V(-2.6, -1.1, .3), V(-1.2, -.22, .05), V(.2, .2, -.1), V(1.3, .62, .1), V(2.3, .78, .5)], .24, .05, 22)];
    const limb = (o, d, l, w, deep) => { const bend = V((r() - .5) * .6, r() * .5 - .15, (r() - .5) * .6), m1 = o.clone().addScaledVector(d, l * .5).addScaledVector(bend, l * .3), e = o.clone().addScaledVector(d, l).addScaledVector(bend, l * .2); parts.push(tube([o, m1, e], w, w * .22, 7)); if (deep) for (let k = 0; k < 2; k++) limb(m1.clone().lerp(e, r() * .6), d.clone().add(V((r() - .5) * 1.5, (r() - .3) * .9, (r() - .5) * 1.5)).normalize(), l * (.35 + r() * .3), w * .5, false); };
    for (const [t, y] of [[.1, .18], [.75, .4], [1.15, .55], [1.7, .69]]) { const a = r() * 6.3; limb(V(t + r() * .3, y, 0), V(.55 + r() * .4, .25 + r() * .55, Math.sin(a) * .9).normalize(), .65 + r() * .85, .065, true); }
    const o = new THREE.Mesh(merge(parts), m); o.position.set(s.x, 0, s.z); o.rotation.y = s.r; o.scale.setScalar(1.15); o.castShadow = o.receiveShadow = true; scene.add(o); } }
export const woodTex = (base, seed) => canvasTex(256, 256, (x, w, h) => { const r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < 220; i++) { const y = r() * h; x.strokeStyle = r() < .5 ? `rgba(35,24,14,${.05 + r() * .22})` : `rgba(255,236,200,${r() * .13})`; x.lineWidth = .6 + r() * 2; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + r() * 9 - 4, 170, y + r() * 9 - 4, w, y + r() * 5 - 2); x.stroke(); } for (let i = 0; i < 3; i++) { const a = r() * w, b = r() * h; for (let k = 5; k > 0; k--) { x.strokeStyle = 'rgba(40,26,14,.35)'; x.beginPath(); x.ellipse(a, b, k * 3.2, k * 1.5, 0, 0, 7); x.stroke(); } } });
function dock(scene) {
  const r = rng(23), wood = woodTex('#94795a', 2), m = new THREE.MeshStandardMaterial({ map:wood, roughness:.85 }), dark = new THREE.MeshStandardMaterial({ map:woodTex('#6d563d', 9), roughness:.95 }), g = new THREE.Group(), c = new THREE.Color();
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, .07, .235), m, 46); for (let i = 0; i < 46; i++) { place(planks, i, (r() - .5) * .07, DOCK_Y - .035 + (r() - .5) * .014, -.95 + i * .25, (r() - .5) * .018, 1 + (r() - .5) * .04, 1, 1); planks.setColorAt(i, c.setScalar(.72 + r() * .42)); } planks.castShadow = planks.receiveShadow = true; g.add(planks);
  for (const x of [-.95, .95]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.13, .2, 11.6), dark); b.position.set(x, DOCK_Y - .17, 4.7); b.castShadow = true; g.add(b); }
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const tall = i === 0 || i === 2, p = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, tall ? 5.2 : 4.2, 10), dark); p.position.set(s * 1.2, DOCK_Y + (tall ? .55 : -.05) - (tall ? 2.6 : 2.1), -.8 + i * 2.5); p.castShadow = true; g.add(p); if (tall) { const rope = new THREE.Mesh(new THREE.TorusGeometry(.118, .025, 6, 18), new THREE.MeshStandardMaterial({ color:'#c9b27d', roughness:1 })); for (let k = 0; k < 3; k++) { const o = rope.clone(); o.rotation.x = Math.PI / 2 + .08; o.position.set(p.position.x, DOCK_Y + .3 + k * .045, p.position.z); g.add(o); } } }
  // lantern on the left post
  const L = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color:'#26221f', roughness:.5, metalness:.7 }), glass = new THREE.MeshStandardMaterial({ color:'#ffd08a', emissive:'#ffae4a', emissiveIntensity:0, roughness:.3, transparent:true, opacity:.9 });
  L.add(new THREE.Mesh(new THREE.CylinderGeometry(.085, .1, .05, 8), iron), Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(.068, .068, .19, 8), glass), {})); L.children[1].position.y = .12; const top = new THREE.Mesh(new THREE.ConeGeometry(.12, .1, 8), iron); top.position.y = .265; L.add(top);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .2, 4), iron); b.position.set(Math.cos(i * 1.57) * .078, .12, Math.sin(i * 1.57) * .078); L.add(b); }
  L.position.set(-1.2, DOCK_Y + .57, -.8); g.add(L); const lamp = new THREE.PointLight('#ffb45e', 0, 15, 1.7); lamp.position.set(-1.2, DOCK_Y + .8, -.8); g.add(lamp);
  // tackle box and bucket
  const box = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color:'#9c3a2a', roughness:.5 }); const bb = new THREE.Mesh(new THREE.BoxGeometry(.42, .2, .24), red), lid = new THREE.Mesh(new THREE.BoxGeometry(.43, .05, .25), new THREE.MeshStandardMaterial({ color:'#7d2c20', roughness:.5 })); bb.position.y = .1; lid.position.y = .225; const hd = new THREE.Mesh(new THREE.TorusGeometry(.07, .012, 6, 12, Math.PI), iron); hd.position.y = .25; box.add(bb, lid, hd); box.position.set(.85, DOCK_Y, -.45); box.rotation.y = .5; box.traverse(o => o.castShadow = true); g.add(box);
  scene.add(g);
  // rowing boat tied up on the left
  const hull = (inner) => { const a = 22, b = 14, pos = [], idx = [], uv = []; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { const u = i / a * 2 - 1, t = j / b * 2 - 1, w = .62 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), .62) * (inner ? .93 : 1) + .008, an = t * Math.PI / 2; pos.push(Math.sin(an) * w * (1 - .1 * (1 - Math.abs(t))), -.42 * Math.pow(Math.cos(an), .7) * (inner ? .88 : 1) * (1 - .25 * u * u) + .13 * u * u, u * 1.75); uv.push(i / 4, j / 5); } for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * (b + 1) + j; idx.push(k, k + b + 1, k + 1, k + 1, k + b + 1, k + b + 2); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); o.computeVertexNormals(); return o; };
  const boat = new THREE.Group(), out = new THREE.Mesh(hull(false), new THREE.MeshStandardMaterial({ map:woodTex('#4f7f86', 31), roughness:.6, side:THREE.DoubleSide })), inn = new THREE.Mesh(hull(true), new THREE.MeshStandardMaterial({ map:woodTex('#a98658', 33), roughness:.8, side:THREE.DoubleSide })); inn.position.y = .01; boat.add(out, inn);
  for (const z of [-.75, .15, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.02 - Math.abs(z) * .12, .035, .22), m); s.position.set(0, -.07, z); s.castShadow = s.receiveShadow = true; boat.add(s); }
  for (const s of [-1, 1]) { const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.9, 6), m)); const bl = new THREE.Mesh(new THREE.BoxGeometry(.13, .5, .02), m); bl.position.y = -1.1; o.add(bl); o.rotation.set(Math.PI / 2 - .05, 0, s * .1); o.position.set(s * .2, -.02, .2); boat.add(o); }
  boat.traverse(o => o.castShadow = true); boat.position.set(-3.1, .2, 1.9); boat.rotation.y = .22; scene.add(boat);
  return { lamp, glass, boat };
}
export function cabinModel() {
  const g = new THREE.Group(), logs = new THREE.MeshStandardMaterial({ map:woodTex('#8a5f3a', 51), roughness:.9 }), roof = new THREE.MeshStandardMaterial({ color:'#5b3d33', roughness:.95 }), stone = new THREE.MeshStandardMaterial({ color:'#8b857b', roughness:1 }), win = new THREE.MeshStandardMaterial({ color:'#ffd99a', emissive:'#ffab45', emissiveIntensity:.3 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  for (let i = 0; i < 9; i++) for (const z of [-2, 2]) add(new THREE.CylinderGeometry(.19, .19, 6.6, 7), logs, 0, .3 + i * .33, z, 0, 0, Math.PI / 2);
  for (let i = 0; i < 9; i++) for (const x of [-3, 3]) add(new THREE.CylinderGeometry(.19, .19, 4.5, 7), logs, x, .46 + i * .33, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(5.9, 2.9, 3.9), logs, 0, 1.6, 0);
  const gable = new THREE.Shape([[-2.25, 0], [2.25, 0], [0, 1.75]].map(p => new THREE.Vector2(...p))), gg = new THREE.ExtrudeGeometry(gable, { depth:6, bevelEnabled:false }); add(gg, logs, -3, 3.1, 0, 0, Math.PI / 2, 0);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(7.2, .14, 3.15), roof, 0, 3.95, s * 1.3, s * .66);
  add(new THREE.BoxGeometry(.9, 5.6, .9), stone, 3.3, 2.8, -.6); add(new THREE.BoxGeometry(6.6, .16, 1.7), logs, 0, .25, 2.9); for (const x of [-3, -1, 1, 3]) add(new THREE.CylinderGeometry(.09, .09, 2.5, 6), logs, x, 1.4, 3.6); add(new THREE.BoxGeometry(7, .1, 2.1), roof, 0, 2.75, 3, .22);
  add(new THREE.BoxGeometry(1, .95, .1), win, -1.7, 1.75, 2.17); add(new THREE.BoxGeometry(1, .95, .1), win, 1.7, 1.75, 2.17); add(new THREE.BoxGeometry(.95, 1.95, .1), new THREE.MeshStandardMaterial({ color:'#4b2f20' }), 0, 1.25, 2.17);
  return { g, win };
}
function cabin(scene) {
  const { g, win } = cabinModel();
  const x = 20, z = -73; g.position.set(x, heightAt(x, z) + .15, z); g.rotation.y = -.25; g.scale.setScalar(1.15); scene.add(g);
  const light = new THREE.PointLight('#ffa64d', 0, 30, 1.5); light.position.set(x - 1, heightAt(x, z) + 2.4, z + 6); scene.add(light);
  const smokeT = canvasTex(64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
  const smoke = [...Array(14)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:smokeT, transparent:true, depthWrite:false, opacity:0 })); s.userData.t = i / 14; scene.add(s); return s; });
  return { win, light, smoke, at:new THREE.Vector3(x + 3.5, heightAt(x, z) + 6.6, z - 1.5), smokeT };
}
export function makeWorld(scene, quality, renderer) {
  ground(scene); mountains(scene); trees(scene, quality, renderer); const plantsOut = plants(scene, quality); rocks(scene); deadTrees(scene, SNAGS); const D = dock(scene), C = cabin(scene);
  const r = rng(61), mist = [...Array(16)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:C.smokeT, transparent:true, depthWrite:false, opacity:0 })); s.position.set((r() - .5) * 84, 1 + r() * .8, -22 - r() * 42); s.scale.set(22 + r() * 18, 3 + r() * 2.5, 1); s.userData.v = .15 + r() * .3; s.layers.set(1); scene.add(s); return s; });
  const fg = new THREE.BufferGeometry(), fp = []; for (let i = 0; i < 70; i++) fp.push((r() - .5) * 56, .5 + r() * 2.2, 5 - r() * 34); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  const fly = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ t:WIND, on:{ value:0 } }, vertexShader:`uniform float t; varying float b; void main(){ vec3 p = position; float s = p.x*7. + p.z*3.; p += vec3(sin(t*.5+s), .5*sin(t*.9+s*2.), cos(t*.4+s*1.3))*.9; b = pow(max(0., sin(t*1.3 + s*5.)), 4.); vec4 m = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = min(14., 90./-m.z); }`, fragmentShader:`uniform float on; varying float b; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(1.6,1.5,.5, smoothstep(.5,0.,d)*b*on); }` })); fly.frustumCulled = false; scene.add(fly);
  // a few birds
  const birdG = new THREE.BufferGeometry(); birdG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .25, 0, 0, -.25, -1, .1, 0, 0, 0, .25, 1, .1, 0, 0, 0, -.25], 3)); birdG.computeVertexNormals();
  const birds = [...Array(7)].map((_, i) => { const b = new THREE.Mesh(birdG.clone(), new THREE.MeshBasicMaterial({ color:'#2a2a30', side:THREE.DoubleSide })); b.userData = { o:i * .4, side:i % 2 ? 1 : -1, n:Math.ceil(i / 2) }; scene.add(b); return b; });
  const smokeC = new THREE.Color();
  return { ...D, cabin:C, update(t, dt, sky) {
    breeze(t, sky); const n = sky.night, dusk = clamp(n + (sky.hour > 18.4 || sky.hour < 6 ? .6 : 0));
    D.lamp.intensity = dusk * 9 * (1 + .06 * Math.sin(t * 9) * Math.sin(t * 5.3)); D.glass.emissiveIntensity = dusk * 3.2; C.win.emissiveIntensity = .25 + dusk * 3; C.light.intensity = dusk * 40;
    D.boat.position.y = .2 + Math.sin(t * .9) * .025; D.boat.rotation.z = Math.sin(t * .7) * .025; D.boat.rotation.x = Math.sin(t * .55 + 1) * .012;
    smokeC.copy(sky.hor).lerp(new THREE.Color('#fff'), .35).multiplyScalar(1 - n * .6);
    for (const s of C.smoke) { s.userData.t = (s.userData.t + dt * .05) % 1; const k = s.userData.t; s.position.set(C.at.x + k * k * 7 + Math.sin(k * 9) * .4, C.at.y + k * 13, C.at.z); s.scale.setScalar(1 + k * 5.5); s.material.opacity = .5 * smooth(0, .1, k) * (1 - k); s.material.color.copy(smokeC); }
    for (const s of mist) { s.position.x += s.userData.v * dt; if (s.position.x > 46) s.position.x = -46; s.material.opacity = sky.mist * .36 * smooth(46, 30, Math.abs(s.position.x)); s.material.color.copy(sky.hor).multiplyScalar(1 + .14 * FOG.value); }
    fly.material.uniforms.on.value = n;
    const bt = (t * .018 + .2) % 1; for (const b of birds) { const u = b.userData; b.visible = n < .4; b.position.set(-130 + bt * 260 - u.n * 3.6, 40 + Math.sin(bt * 6) * 5 + u.n * .3, -120 + u.side * u.n * 2.6); b.rotation.y = -Math.PI / 2; const f = Math.sin(t * 7 + u.o) * .55, p = b.geometry.attributes.position; p.setY(2, f); p.setY(4, f); p.needsUpdate = true; b.scale.setScalar(1.5); }
  } };
}
