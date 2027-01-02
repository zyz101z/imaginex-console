// The rod in your hands, the line, the bobber, and the splashes.
import * as THREE from 'three';
import { clamp, lerp, canvasTex, rng, merge, tint } from './util.mjs';
const SEG = 26, SIDES = 8, LEN = 2.5;
const furry = () => new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.85, side:THREE.DoubleSide });
const hair = (pts, w, c) => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 5, w, 3), c);
// a dry fly sitting on the water. Its head is at 0, 0 (where the line is tied) and its tail points to -x
function floatFly() {
  const r = rng(12), L = [], body = new THREE.SphereGeometry(1, 14, 10); body.scale(.095, .026, .026); body.translate(-.12, .03, 0); L.push(tint(body, '#5d7a35'));
  for (let i = 0; i < 4; i++) { const t = new THREE.TorusGeometry(.0255, .0045, 5, 12); t.rotateY(Math.PI / 2); t.translate(-.18 + i * .034, .03, 0); L.push(tint(t, '#e9b949')); }
  const head = new THREE.SphereGeometry(.022, 10, 8); head.translate(-.012, .03, 0); L.push(tint(head, '#1b1714'));
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + r() * .12, l = .085 + r() * .03, x = -.045 - r() * .025; L.push(hair([[x, .04, 0], [x - .004, .045 + Math.cos(a) * l * .5, Math.sin(a) * l * .5], [x - .018, .05 + Math.cos(a) * l * .8, Math.sin(a) * l]], .0024, i % 3 ? '#c0652f' : '#7a3a1a')); } // the ruff of feather it floats on
  for (const s of [-1, 1]) { const w = new THREE.SphereGeometry(1, 12, 8); w.scale(.034, .085, .007); w.rotateZ(.35); w.rotateX(s * .3); w.translate(-.085, .13, s * .028); L.push(tint(w, '#f6f1e2')); } // two pale wings standing up, so you can follow it
  for (let i = 0; i < 9; i++) L.push(hair([[-.2, .032, 0], [-.27, .045, (i - 4) * .006], [-.34, .055 + r() * .02, (i - 4) * .016]], .0024, '#d79a4a'));
  const g = new THREE.Group(); g.add(new THREE.Mesh(merge(L), furry())); g.scale.setScalar(1.35); return g;
}
function floatYarn() {
  const r = rng(4), L = []; for (let i = 0; i < 64; i++) { const a = r() * 6.283, s = r(), o = .03 + s * .075, h = .15 - s * .07 + r() * .02; L.push(hair([[0, -.015, 0], [Math.cos(a) * o * .35, h * .55, Math.sin(a) * o * .35], [Math.cos(a) * o, h, Math.sin(a) * o]], .0065, ['#ff7a3c', '#ffa24a', '#f4e35a'][i % 3])); }
  const knot = new THREE.SphereGeometry(.016, 8, 6); L.push(tint(knot, '#3a2a1a')); const g = new THREE.Group(); g.add(new THREE.Mesh(merge(L), furry())); return g;
}
export function makeTackle(scene, camera) {
  const hold = new THREE.Group(); camera.add(hold);
  const only = o => o.traverse(c => c.layers.set(1));
  // blank: a tube that is re-bent every frame
  const g = new THREE.BufferGeometry(), pos = new Float32Array((SEG + 1) * (SIDES + 1) * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), idx = [], c = new THREE.Color();
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= SIDES; j++) { const s = i / SEG, k = (i * (SIDES + 1) + j) * 3; c.set(s < .2 ? '#b98d5c' : '#22302b'); if (s >= .2) for (const q of [.22, .4, .56, .7, .82, .92, 1]) if (Math.abs(s - q) < .012) c.set('#b8452c'); col.set([c.r, c.g, c.b], k); }
  for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) { const k = i * (SIDES + 1) + j; idx.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const blank = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors:true, roughness:.35, clearcoat:.6 })); blank.frustumCulled = false; hold.add(blank);
  const steel = new THREE.MeshStandardMaterial({ color:'#c9ced2', metalness:.9, roughness:.25 }), black = new THREE.MeshStandardMaterial({ color:'#1e2326', metalness:.5, roughness:.4 }), cork = new THREE.MeshStandardMaterial({ color:'#c49a66', roughness:.9 });
  const rings = [.26, .42, .57, .7, .82, .92, 1].map((s, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(.028 - i * .0028, .0028, 6, 16), steel); hold.add(r); return { s, r }; });
  const reel = new THREE.Group(), drum = new THREE.Mesh(new THREE.CylinderGeometry(.052, .052, .05, 24).rotateZ(Math.PI / 2), black), spool = new THREE.Mesh(new THREE.CylinderGeometry(.044, .044, .054, 24).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color:'#d6e0d0', roughness:.6 })), foot = new THREE.Mesh(new THREE.BoxGeometry(.014, .06, .05), steel); foot.position.y = .06;
  const crank = new THREE.Group(), arm = new THREE.Mesh(new THREE.BoxGeometry(.008, .085, .014), steel), knob = new THREE.Mesh(new THREE.CapsuleGeometry(.012, .022, 4, 8).rotateZ(Math.PI / 2), cork); arm.position.set(0, .034, 0); knob.position.set(-.022, .072, 0); crank.add(arm, knob); crank.position.x = -.036; reel.add(drum, spool, foot, crank); hold.add(reel);
  only(hold);
  const pts = [...Array(SEG + 1)].map(() => new THREE.Vector3()), d = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), pull = new THREE.Vector3(), v = new THREE.Vector3();
  const tip = new THREE.Vector3();
  // line: a thin ribbon that always faces you
  const LN = 32, lg = new THREE.BufferGeometry(), lp = new Float32Array((LN + 1) * 6), li = []; for (let i = 0; i < LN; i++) li.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setIndex(li);
  const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color:'#f4f6ee', transparent:true, opacity:.75, side:THREE.DoubleSide, depthWrite:false })); line.frustumCulled = false; line.layers.set(1); line.renderOrder = 4; scene.add(line);
  // bobber
  const bob = new THREE.Group(), R = .085, half = (col, a) => new THREE.Mesh(new THREE.SphereGeometry(R, 20, 10, 0, 6.3, a, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color:col, roughness:.3, clearcoat:1 })); bob.add(half('#e2392b', 0), half('#fbf7ee', Math.PI / 2)); const stem = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .13, 6), new THREE.MeshStandardMaterial({ color:'#e2392b' })); stem.position.y = .13; const band = new THREE.Mesh(new THREE.TorusGeometry(R, .008, 6, 24).rotateX(Math.PI / 2), black); bob.add(stem, band);
  const ball = new THREE.Group(); ball.add(...bob.children); bob.add(ball); const fly = floatFly(), yarn = floatYarn(); fly.visible = yarn.visible = false; bob.add(fly, yarn); bob.visible = false; scene.add(bob);
  // droplets
  const DN = 700, dp = new Float32Array(DN * 3).fill(-99), da = new Float32Array(DN), dv = [...Array(DN)].map(() => ({ x:0, y:0, z:0, l:0 })), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('a', new THREE.BufferAttribute(da, 1));
  const dropsM = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ col:{ value:new THREE.Color('#fff') }, px:{ value:1 } }, vertexShader:`attribute float a; varying float o; uniform float px; void main(){ o = a; vec4 m = viewMatrix*vec4(position,1.); gl_Position = projectionMatrix*m; gl_PointSize = clamp(px*(26.+20.*a)/-m.z, 1.2*px, 9.*px); }`, fragmentShader:`uniform vec3 col; varying float o; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q*vec2(1.9, 1.)); if (d > .5) discard; gl_FragColor = vec4(col*(.8 + .5*smoothstep(.3,0.,length(q + vec2(.05,.16)))), o*smoothstep(.5,.1,d)*.62); // a falling drop is a short soft streak
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
  const drops = new THREE.Points(dg, dropsM); drops.frustumCulled = false; drops.layers.set(1); drops.renderOrder = 5; scene.add(drops); let di = 0;
  const T = { tip, bob, hold, line, drops, dropsM, lean:0, lift:0, spin:0, bend:0, k:1, /* how big the rod is: a short one in the cabin */
    splash(x, z, power = 1, n = 40) { for (let i = 0; i < n * power * 1.6; i++) { const a = Math.random() * 6.28, s = (.4 + Math.random() * 1.5) * Math.sqrt(power), q = dv[di]; dp.set([x + Math.cos(a) * .12 * power, .03, z + Math.sin(a) * .12 * power], di * 3); q.x = Math.cos(a) * s * .55; q.z = Math.sin(a) * s * .55; q.y = (1.3 + Math.random() * 2.3) * Math.sqrt(power); q.l = 1; di = (di + 1) % DN; } },
    drip(p, n = 1) { for (let i = 0; i < n; i++) { const q = dv[di]; dp.set([p.x + (Math.random() - .5) * .3, p.y + (Math.random() - .5) * .1, p.z], di * 3); q.x = q.z = 0; q.y = -.2; q.l = .8; di = (di + 1) % DN; } },
    // what rides on the water: 'ball' (a bobber), 'fly' (the fly itself), 'yarn' (a tuft that marks a fly fished deep). toRod: which way the line leaves
    float(kind, toRod = 0) { ball.visible = kind === 'ball'; fly.visible = kind === 'fly'; yarn.visible = kind === 'yarn'; fly.rotation.y = toRod + .95; },
    accent(c2) { for (let i = 0; i <= SEG; i++) { const s = i / SEG; if (s >= .2 && [.22, .4, .56, .7, .82, .92, 1].some(q => Math.abs(s - q) < .012)) for (let j = 0; j <= SIDES; j++) col.set([c.set(c2).r, c.g, c.b], (i * (SIDES + 1) + j) * 3); } g.attributes.color.needsUpdate = true; },
    // target in world space (or null), bend 0..1, lean -1..1, lift 0..1
    update(dt, target, bend, lean, lift, sag) {
      const k = 1 - Math.exp(-dt * 11); T.lean = lerp(T.lean, lean, k); T.lift = lerp(T.lift, lift, k); T.bend = lerp(T.bend, bend, 1 - Math.exp(-dt * 16));
      const narrow = clamp(camera.aspect / 1.5, .42, 1), base = v.set(.36 * narrow, -.5, -.62); d.set(-.1 * narrow + T.lean * .5, .62 + T.lift * .55, -1 + T.lift * .28).normalize();
      if (target) pull.copy(target).applyMatrix4(camera.matrixWorldInverse).multiplyScalar(1 / T.k).sub(base).normalize(); else pull.set(0, -1, 0);
      pull.addScaledVector(d, -pull.dot(d)); pull.normalize();
      for (let i = 0; i <= SEG; i++) { const s = i / SEG; pts[i].copy(base).addScaledVector(d, LEN * s * (1 - T.bend * .3 * s * s)).addScaledVector(pull, LEN * (.34 + .34 * narrow) * T.bend * Math.pow(s, 2.5)); }
      for (let i = 0; i <= SEG; i++) { const s = i / SEG; t.subVectors(pts[Math.min(SEG, i + 1)], pts[Math.max(0, i - 1)]).normalize(); n1.crossVectors(t, up).normalize(); n2.crossVectors(t, n1); const r = s < .19 ? .0165 : lerp(.009, .0022, (s - .19) / .81); for (let j = 0; j <= SIDES; j++) { const a = j / SIDES * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), o = (i * (SIDES + 1) + j) * 3; nor[o] = n1.x * x + n2.x * y; nor[o + 1] = n1.y * x + n2.y * y; nor[o + 2] = n1.z * x + n2.z * y; pos[o] = pts[i].x + nor[o] * r; pos[o + 1] = pts[i].y + nor[o + 1] * r; pos[o + 2] = pts[i].z + nor[o + 2] * r; } }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
      for (const o of rings) { const i = Math.round(o.s * SEG); o.r.position.copy(pts[i]); t.subVectors(pts[Math.min(SEG, i + 1)], pts[Math.max(0, i - 1)]).normalize(); o.r.quaternion.setFromUnitVectors(up, t); o.r.position.y -= .018; }
      reel.position.copy(pts[4]); reel.position.y -= .085; reel.rotation.x = .9; T.spin += 0; crank.rotation.x = T.spin;
      hold.scale.setScalar(T.k); tip.copy(pts[SEG]).multiplyScalar(T.k); camera.updateMatrixWorld(); tip.applyMatrix4(camera.matrixWorld);
      line.visible = !!target; if (target) { const cp = camera.position, px = 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight; for (let i = 0; i <= LN; i++) { const s = i / LN, x = lerp(tip.x, target.x, s), z = lerp(tip.z, target.z, s); let y = lerp(tip.y, target.y, s) - Math.sin(Math.PI * s) * sag + (T.hum ? Math.sin(s * 40 + Math.random() * 6) * .02 * Math.sin(Math.PI * s) : 0); if (target.y < y) y = Math.max(y, .02);
          t.subVectors(target, tip); d.set(x, y, z).sub(cp); const far = d.length(), w = Math.max(.0006 + .0009 * far, px * far * .8); n1.crossVectors(t, d).normalize().multiplyScalar(w); if (y < .1) y += w; /* always square to the eye, never thinner than a pixel and a half, and never under the water */ lp.set([x - n1.x, y - n1.y, z - n1.z, x + n1.x, y + n1.y, z + n1.z], i * 6); } lg.attributes.position.needsUpdate = true; }
      for (let i = 0; i < DN; i++) { const q = dv[i]; if (q.l <= 0) continue; q.y -= 9 * dt; dp[i * 3] += q.x * dt; dp[i * 3 + 1] += q.y * dt; dp[i * 3 + 2] += q.z * dt; q.l -= dt * .7; if (dp[i * 3 + 1] < 0) { q.l = 0; dp[i * 3 + 1] = -99; } da[i] = Math.max(0, q.l); } dg.attributes.position.needsUpdate = dg.attributes.a.needsUpdate = true;
    } };
  return T;
}
