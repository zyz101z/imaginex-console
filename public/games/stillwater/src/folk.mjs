// The people at your lake: twelve characters from Microsoft's free Rocketbox library (people/LICENSE.md), posed bone by bone (walking, or both hands on a rod).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, lerp } from './util.mjs';
const WHO = { vest:{ tall:1.24 }, flannel:{ tall:1.24 }, pink:{ tall:1.22 }, shorts:{ tall:1.2 }, grandad:{ tall:1.2, slow:.9 }, denim:{ tall:1.25 }, jacket:{ tall:1.22 }, hoodie:{ tall:1.23 }, green:{ tall:1.22 }, cap:{ tall:1.22, slow:.95 }, boy:{ tall:1.2, stride:.9, kid:.8 }, girl:{ tall:1.18, stride:.9, kid:.8 } };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), cast = {};
let loading = null;
export const ready = () => Object.keys(cast).length > 0;
export function load() {
  return loading ||= Promise.all(Object.keys(WHO).map(async n => {
    const g = await new GLTFLoader().loadAsync(new URL(`../people/${n}.glb`, import.meta.url).href); let m = null; g.scene.traverse(o => { if (o.isMesh) m = o.material; }); m.map.anisotropy = 4; m.color.setScalar(1.2); return [n, { scene:g.scene, skin:m }];
  })).then(a => { for (const [n, c] of a) cast[n] = c; }).catch(() => { loading = null; }); // no connection: the lake works without them, and tries again on the next visit
}
const ORDER = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
const NEXT = { LeftArm:'LeftForeArm', LeftForeArm:'LeftHand', RightArm:'RightForeArm', RightForeArm:'RightHand', LeftUpLeg:'LeftLeg', LeftLeg:'LeftFoot', RightUpLeg:'RightLeg', RightLeg:'RightFoot' };
const q1 = Q(), q2 = Q(), v1 = V(), v2 = V(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

export function makePerson(used, rnd = Math.random, grown = false, face = '', not = []) { // face: this very one. not: faces that belong to somebody you know
  const count = k => used.filter(u => u === k).length, look = cast[face] ? face : Object.keys(cast).filter(n => (!grown || !WHO[n].kid) && !not.includes(n)).sort(() => rnd() - .5).sort((a, b) => count(a) - count(b))[0], c = cast[look], who = WHO[look];
  const body = clone(c.scene), skel = []; body.traverse(o => { if (o.isMesh) { o.material = c.skin; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; skel.push(o.skeleton); } });
  // where every bone rests, measured in the character's own space
  body.updateMatrixWorld(true); const B = {}; body.traverse(o => { if (o.isBone) B[o.name] = o; });
  const R = {}; for (const n of ORDER) { const b = B[n]; R[n] = { b, q:b.getWorldQuaternion(Q()), p:b.getWorldPosition(V()), local:b.quaternion.clone(), up:b.parent.isBone ? b.parent.name : null, pq:b.parent.getWorldQuaternion(Q()), P:V(), W:Q() }; }
  for (const n in R) { const r = R[n]; r.off = r.up ? r.p.clone().sub(R[r.up].p).applyQuaternion(R[r.up].q.clone().invert()) : r.p.clone(); if (NEXT[n]) { r.dir = R[NEXT[n]].p.clone().sub(r.p); r.len = r.dir.length(); r.dir.normalize(); } }
  const hipAt = R.Hips.b.position.clone(), hipS = R.Hips.b.parent.getWorldScale(V()).x;
  for (const side of ['Left', 'Right']) { const knuckles = B[side + 'HandIndex1'].getWorldPosition(V()).sub(B[side + 'HandPinky1'].getWorldPosition(V())).normalize(); for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const i of [1, 2, 3]) { const b = B[`${side}Hand${f}${i}`]; if (!b) continue; b.getWorldQuaternion(q1); v1.copy(knuckles).applyQuaternion(q1.invert()).normalize(); b.quaternion.multiply(q2.setFromAxisAngle(v1, (side === 'Left' ? -1 : 1) * [.9, 1.25, .8][i - 1])); } } // fingers closed round the rod
  const turn = Q(), aim = {}, want = {};
  const reach = (arm, fore, to, pole) => { const a = R[arm], f = R[fore], d = v1.copy(to).sub(a.P), L = clamp(d.length(), .05, (a.len + f.len) * .995); d.normalize(); const k = (a.len ** 2 - f.len ** 2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a.len ** 2 - k * k)); v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const el = a.P.clone().addScaledVector(d, k).addScaledVector(v2, h); aim[arm] = el.clone().sub(a.P).normalize(); aim[fore] = a.P.clone().addScaledVector(d, L).sub(el).normalize(); };
  // the fist, not the wrist, belongs on the rod: work out the arm once, then pull the wrist back along it
  const hold = (arm, fore, grip, pole) => { reach(arm, fore, grip, pole); const g = grip.clone(); for (let i = 0; i < 2; i++) reach(arm, fore, g.copy(grip).addScaledVector(aim[fore], -.095), pole); };
  // s: { walk 0..1 phase or null, t, pull, rod (Object3D in the same space), look }
  function pose(s) {
    for (const k in aim) delete aim[k]; for (const k in want) delete want[k]; const walk = s.step !== null, st = who.stride || 1, hip = v1.set(0, 0, 0); let down = 0;
    for (const [side, g] of [['Left', 1], ['Right', -1]]) { let th, kn, x;
      if (walk) { const ph = s.step * .5 * 2 + (g > 0 ? 0 : Math.PI), sw = Math.sin(ph); th = sw * .5 * st + .06; kn = (.12 + .85 * Math.max(0, Math.cos(ph)) ** 1.5) * st; x = .01; } else { th = .1 + s.pull * .16; kn = .2 + s.pull * .35; x = .1; if (g < 0) { th -= .2; } }
      aim[side + 'UpLeg'] = V(g * x, -Math.cos(th), Math.sin(th)).normalize(); aim[side + 'Leg'] = V(g * x * .6, -Math.cos(th - kn), Math.sin(th - kn)).normalize(); const u = R[side + 'UpLeg'], l = R[side + 'Leg']; down = Math.max(down, u.len * -aim[side + 'UpLeg'].y + l.len * -aim[side + 'Leg'].y); }
    const drop = down - (R.LeftUpLeg.len + R.LeftLeg.len) * Math.abs(R.LeftUpLeg.dir.y); // keep the lower foot on the ground
    want.Hips = walk ? q1.setFromAxisAngle(Y, Math.sin(s.step) * .09).clone() : q1.setFromAxisAngle(Y, .12).clone(); want.Spine01 = q1.setFromEuler(new THREE.Euler(walk ? .05 : .04 - s.pull * .34 + Math.sin(s.t * 1.3) * .012, walk ? -Math.sin(s.step) * .08 : -.05, 0)).clone(); want.Head = q1.setFromEuler(new THREE.Euler(walk ? .02 : .14 + s.pull * .05, walk ? 0 : s.look, 0)).clone();
    for (const n of ORDER) { const r = R[n], u = r.up && R[r.up];
      if (u) r.P.copy(r.off).applyQuaternion(u.W).add(u.P); else r.P.copy(r.p).add(hip).setY(r.p.y + drop);
      if (n === 'LeftArm') { if (walk) { const a = -Math.sin(s.step) * .42 * st; aim.LeftArm = V(.2, -Math.cos(a), Math.sin(a)).normalize(); aim.LeftForeArm = V(.1, -Math.cos(a + .35), Math.sin(a + .35)).normalize(); } else hold('LeftArm', 'LeftForeArm', s.fore, V(.7, -1, -.1)); }
      if (n === 'RightArm') hold('RightArm', 'RightForeArm', s.butt, V(-.7, -1, -.35));
      if (aim[n]) { r.W.setFromUnitVectors(r.dir, aim[n]); if (n.endsWith('ForeArm')) r.W.premultiply(turn.setFromAxisAngle(aim[n], (n[0] === 'L' ? -1 : 1) * 1.35)); r.W.multiply(r.q); }
      else if (want[n]) { if (n === 'Head') r.W.copy(want.Hips).multiply(want.Head).multiply(r.q); else r.W.copy(u ? want.Hips : Q()).multiply(want[n]).multiply(r.q); }
      else if (n.endsWith('Foot')) r.W.copy(r.q); else if (u) r.W.copy(u.W).multiply(r.local);
      if (walk && n.endsWith('Foot')) { const ph = s.step + (n[0] === 'L' ? 0 : Math.PI); r.W.premultiply(turn.setFromAxisAngle(X, (Math.sin(ph) < 0 ? .55 * -Math.sin(ph) : -.22 * Math.sin(ph)) * st)); }
      r.b.quaternion.copy(q1.copy(u ? u.W : r.pq).invert().multiply(r.W)); }
    R.Hips.b.position.copy(hipAt).add(v1.set(0, drop / hipS, 0).applyQuaternion(q1.copy(R.Hips.pq).invert()));
  }
  return { look, body, tall:who.tall * (.97 + rnd() * .06), slow:who.slow || 1, high:who.kid || 1, pose, hand:R.RightHand, dispose() { for (const k of skel) k.dispose(); } };
}
