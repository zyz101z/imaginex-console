// The wild animals: realistic models from Grab3D (CC0), slimmed and packed by tools/slim.py and tools/pack.py. This loads them and blends their own movements:
// standing, walking, running, and on top of that looking round and drinking. beasts.mjs says where they are and what they are doing.
import * as THREE from 'three';
import { clamp } from './util.mjs';
const V = THREE.Vector3, Q = THREE.Quaternion, at = f => new URL('../beasts/' + f, import.meta.url).href;
const DEERISH = { neck:['neck_01', 'neck_02', 'neck1', 'neck2', 'head'], low:[-.42, -.5, -.45, -.3, .35], pitch:-.3, part:.55, far:.12, fore:['frontUpr', 'frontLwr'], tail:null };
// neck: the bones it looks round and drinks with; low: how far each bends to drink; pitch: how far the body tips; part: how far the front feet part; far: how much the neck stretches
export const KINDS = {
  buck:{ ...DEERISH, yaw:.1, off:.085, file:'stag', coat:'stag' }, stag:{ ...DEERISH, yaw:.1, off:.085, file:'stag', coat:'white' }, doe:{ ...DEERISH, yaw:.1, off:.085, file:'doe', coat:'doe' }, fawn:{ ...DEERISH, yaw:.1, off:.085, file:'doe', coat:'fawn' },
  bear:{ file:'bear', coat:'bear', neck:['neck_01', 'neck1', 'head'], low:[-.5, -.35, -.1], pitch:-.16, part:.3, far:.1, fore:['clavicle', 'frontLwr'] },
  moose:{ ...DEERISH, file:'moose', coat:'moose', low:[-.5, -.5, -.42, -.3, .1], pitch:-.14, part:.35, face:.45 },
  otter:{ file:'otter', coat:'otter', neck:['neck1', 'head'], low:[0, 0], pitch:0, part:0, far:0, fore:['frontUpr', 'frontLwr'] }, beaver:{ file:'beaver', coat:'beaver', neck:['neck1', 'neck2', 'head'], low:[0, 0, 0], pitch:0, part:0, far:0, fore:['clavicle', 'frontLwr'] },
  wolf:{ file:'wolf', coat:'wolf' }, // prowl() walks it
  eagle:{ file:'eagle', coat:'eagle' }, // no movements of its own: fly() beats the wings
};
const rigs = {}, coats = {}, asked = {};
export const ready = k => !!KINDS[k] && !!rigs[KINDS[k].file] && !!coats[KINDS[k].coat];
async function rig(f) { const r = await fetch(at(f + '.bin')); if (!r.ok) throw new Error(f + ' ' + r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, g = new THREE.BufferGeometry(), set = (name, A, from, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(new A(b, o + from, h.n * size), size, norm));
  set('position', Float32Array, h.pos, 3); set('normal', Int8Array, h.nor, 4, true); set('uv', Uint16Array, h.uv, 2, true); set('skinIndex', Uint8Array, h.si, 4); set('skinWeight', Uint8Array, h.sw, 4, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + h.idx, h.i), 1));
  for (const k in h.clips) { const c = h.clips[k], a = new Int16Array(b, o + c.q, c.n * h.bones.length * 4); c.at = Float32Array.from(a, x => x / 32767); } rigs[f] = { g, bones:h.bones, clips:h.clips, soles:h.soles }; }
async function coat(k) { const m = await new THREE.TextureLoader().loadAsync(at(k + '.webp')); m.flipY = false; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; const c = coats[k] = new THREE.MeshStandardMaterial({ map:m, roughness:k === 'otter' || k === 'beaver' ? .5 : .88, side:k === 'eagle' ? THREE.DoubleSide : THREE.FrontSide }); if (k === 'white') { c.emissive.set('#9fb0c4'); c.emissiveIntensity = .12; } }
/** Fetches one animal. Resolves to whether it is here; a failed fetch can be tried again. */
export const load = async k => { const h = KINDS[k], get = (n, f) => asked[n] ||= f().catch(e => { delete asked[n]; throw e; }); try { await Promise.all([get(h.file + '.bin', () => rig(h.file)), get(h.coat + '.webp', () => coat(h.coat))]); return true; } catch (e) { console.warn('animal not loaded', k, e?.message || e); return false; } };
export function make(kind) {
  const how = KINDS[kind], R = rigs[how.file], list = R.bones.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }), B = {}; R.bones.forEach(([n, up, p], i) => { const q = up < 0 ? [0, 0, 0] : R.bones[up][2]; list[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (up >= 0) list[up].add(list[i]); B[n] = list[i]; });
  const m = new THREE.SkinnedMesh(R.g, coats[how.coat]), root = new THREE.Group(); for (const [i, [, up]] of R.bones.entries()) if (up < 0) m.add(list[i]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list)); m.castShadow = true; m.frustumCulled = false; m.rotation.y = how.yaw || 0; m.position.x = how.off || 0; root.add(m);
  if (kind === 'fawn') B.head.scale.setScalar(1.18); const home = list.map(b => b.position.clone()), soles = R.soles.map(([i, p]) => [list[i], new V(p[0] - R.bones[i][2][0], p[1] - R.bones[i][2][1], p[2] - R.bones[i][2][2])]);
  return { real:true, kind, root, B, list, home, soles, R, how, w:{ walk:0, run:0, act:0 }, ph:{ idle:Math.random(), walk:Math.random(), run:0, act:0 }, low:0, look:0, tr:0, go:0, hw:0, gait:Math.random() * 6, hop:0 };
}
const a = new Q(), b = new Q(), c = new Q(), d = new Q(), v = new V(), ease = (o, k, to, dt, s) => { o[k] += (to - o[k]) * (1 - Math.exp(-dt * s)); }, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const clip = (q, c, i, ph) => { const f = ph * c.n, p = Math.floor(f) % c.n, r = (p + 1) % c.n, k = c.at.length / c.n / 4; q.fromArray(c.at, (p * k + i) * 4); return q.slerp(d.fromArray(c.at, (r * k + i) * 4), f % 1); }, sway = (c, ax, ph) => { const f = ph * c.n, p = Math.floor(f) % c.n, r = (p + 1) % c.n; return c.root[p * 3 + ax] + (c.root[r * 3 + ax] - c.root[p * 3 + ax]) * (f % 1); };
/** Bends one bone by an angle, on top of whatever it is doing. */
export const tip = (o, n, ang, axis = X) => { const k = o.B[n]; if (k) k.quaternion.premultiply(c.setFromAxisAngle(axis, ang)); };
/** The eagle. beat: how hard it flaps (0 glides), ph: where in the beat, fold: wings half shut for the dive, tail: spread. */
export function fly(o, { beat = 0, ph = 0, fold = 0, look = 0 } = {}) { for (const k of o.list) k.quaternion.identity(); for (const [e, s] of [['.L', -1], ['.R', 1]]) { const up = Math.sin(ph) * .62 * beat + .1, hand = Math.sin(ph - .8) * .5 * beat + .05, end = Math.sin(ph - 1.3) * .35 * beat + .1; tip(o, 'wing' + e, s * (up + fold * .25), Z); tip(o, 'wing' + e, s * -fold * .55, Y); tip(o, 'hand' + e, s * hand, Z); tip(o, 'hand' + e, s * fold * 1.25, Y); tip(o, 'tip' + e, s * end, Z); } tip(o, 'head', look, Y); tip(o, 'tail', -.08 - fold * .1); }
/** The wolf. W.v: how fast it goes, W.turnTo: where it looks; howl: 0 to 1, head thrown back. */
const LEGS = [['backleg', 0, 0, 1], ['frontleg', .25, .5, 0], ['R_backleg', .5, .5, 1], ['R_frontleg', .75, 0, 0]]; // where in the stride each leg is, walking and trotting; hind?
export function prowl(o, W, dt, t, { size = 1, howl = 0 } = {}) {
  for (const k of o.list) k.quaternion.identity(); const v = W.v / size, go = clamp(v / .35), trot = clamp((v - .8) / .5), reach = .3 + .13 * trot; ease(o, 'tr', trot, dt, 4); ease(o, 'go', go, dt, 5); ease(o, 'hw', howl, dt, 2.2); ease(o, 'look', howl > .1 ? 0 : clamp(W.turnTo || 0, -1.1, 1.1), dt, 2); o.ph.walk = (o.ph.walk + Math.max(0, dt) * v / (1.02 + .5 * o.tr)) % 1;
  for (const [n, a, b, hind] of LEGS) { const ph = (o.ph.walk + a + (b - a) * o.tr) * 6.2832, sw = Math.sin(ph) * reach * o.go, up = Math.max(0, Math.cos(ph)) ** 1.3 * o.go * (.8 + .3 * o.tr); tip(o, n, sw + (hind ? .04 : .02) * o.go); if (hind) { tip(o, n + '0', -up * .62 - Math.max(0, -sw) * .15); tip(o, n + '1', up * .72 + Math.max(0, sw) * .2); tip(o, n + '2', -up * .5 + Math.max(0, -sw) * .5); } else { tip(o, n + '0', up * .55); tip(o, n + '1', -up * 1.25); tip(o, n + '2', -up * .35 + Math.max(0, -sw) * .4); } }
  const bob = Math.sin(o.ph.walk * 12.566) * o.go, breath = Math.sin(t * 1.5) * .012, h = o.hw; tip(o, 'Hips', .012 * bob); tip(o, 'chest', -.02 * bob + breath + h * .1 - .05 * o.go * (1 - h)); tip(o, 'head', .05 * bob - .06 * o.go - breath + h * (.5 + Math.sin(t * 5) * .012)); tip(o, 'neck', h * .42 - .04 * o.go); tip(o, 'head', o.look * .55, Y); tip(o, 'neck', o.look * .45, Y); for (const e of ['earend', 'R_earend']) tip(o, e, -h * .35);
  tip(o, 'tail', -.05 - .12 * o.go + h * .1); for (const [i, n] of ['tailstart', 'tail1', 'tail2', 'tail3'].entries()) { tip(o, n, Math.sin(t * 1.3 - i * .7) * .05 - .05 * o.go); tip(o, n, Math.sin(t * (1 + 3 * o.go) - i * .6) * (.05 + .05 * o.go), Y); }
  o.root.updateMatrixWorld(true); let low = 9; for (const [k, p] of o.soles) low = Math.min(low, o.root.worldToLocal(k.localToWorld(V3.copy(p))).y); ease(o, 'lift', -low, dt, 14); if (!Number.isFinite(o.lift)) o.lift = -low; o.hop = o.lift * size;
}
const V3 = new V();
/** One moment of an animal's life. W: how fast it goes (v) and where it looks (turnTo). down: drinking; act: a movement of its own to show (roar, sit...); swim: paddling, the body held still. Leaves o.hop, how far to lift it so that it stands on the ground. */
export function move(o, W, dt, t, { down = false, size = 1, act = null, swim = false } = {}) {
  const C = o.R.clips, { how, w, ph, B } = o, speed = W.v / size, run = !swim && W.v > 2.5, go = swim || W.v > .08, step = (k, r) => { ph[k] = (ph[k] + Math.max(0, dt) * r / C[k].secs) % 1; }; dt = Math.max(0, dt);
  const limb = o.limb ||= o.R.bones.map(([n]) => /rear|front|clav/.test(n)); ease(w, 'run', run ? 1 : 0, dt, 7); ease(w, 'walk', go ? 1 : 0, dt, 6); ease(w, 'act', act ? 1 : 0, dt, 3); ease(o, 'low', down ? 1 : 0, dt, 2); if (act && act !== o.act) { o.act = act; ph.act = 0; }
  step('idle', 1); step('walk', swim ? .55 : clamp(speed / C.walk.speed, .35, 2.2)); if (C.run) step('run', clamp(speed / C.run.speed, .45, 1.3)); const A = o.act && C[o.act]; if (A) ph.act = (ph.act + dt / A.secs) % 1;
  for (let i = 0; i < o.list.length; i++) { clip(a, C.idle, i, ph.idle); if (w.walk > .002 && (!swim || limb[i])) a.slerp(clip(b, C.walk, i, ph.walk), w.walk); if (w.run > .002 && C.run) a.slerp(clip(b, C.run, i, ph.run), w.run); if (A && w.act > .002) a.slerp(clip(b, A, i, ph.act), w.act); o.list[i].quaternion.copy(a); }
  const r = o.list[0]; r.position.copy(o.home[0]); for (let ax = 0; ax < 2; ax++) { let s = sway(C.idle, ax, ph.idle); if (!swim) s += (sway(C.walk, ax, ph.walk) - s) * w.walk; if (C.run) s += (sway(C.run, ax, ph.run) - s) * w.run; r.position.setComponent(ax, r.position.getComponent(ax) + s); }
  const L = o.low, tip = (n, ang, axis = X) => { const k = B[n]; if (k) k.quaternion.premultiply(c.setFromAxisAngle(axis, ang)); }; ease(o, 'look', down || run ? 0 : clamp(W.turnTo || 0, -1.3, 1.3) + Math.sin(t * .31 + o.gait) * .15, dt, 2); const sip = L * Math.sin(t * 2.2) * .03;
  how.neck.forEach((n, i) => { tip(n, L * how.low[i] + (i ? 0 : sip)); tip(n, (o.look + (how.face || 0)) / how.neck.length, Y); if (how.far) B[n].position.copy(o.home[o.list.indexOf(B[n])]).multiplyScalar(i ? 1 + L * how.far : 1); });
  if (L > .002) { tip(o.list[0].name, L * how.pitch); for (const [s, k] of [['.L', 1], ['.R', -.8]]) { tip(how.fore[0] + s, L * (k * how.part - how.pitch)); tip(how.fore[1] + s, L * -.3 * k * how.part); tip('rearUpr' + s, -L * how.pitch); } }
  if (swim) { o.hop = 0; return; } o.root.updateMatrixWorld(true); let low = 9; for (const [k, p] of o.soles) low = Math.min(low, o.root.worldToLocal(k.localToWorld(v.copy(p))).y); ease(o, 'lift', -low, dt, run ? 5 : 14); if (!Number.isFinite(o.lift)) o.lift = -low; o.hop = o.lift * size;
}
