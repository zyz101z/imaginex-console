// The lake surface: a real mirror of the scene, bent by waves, with depth, rings, fish shapes and sun glitter.
import * as THREE from 'three';
import { RAIN, FOG } from './sky.mjs';
import { fbm, noise } from './util.mjs';
import { SPECIES } from './data.mjs';
import { shadowShapes, SHAPE_W } from './fishmodel.mjs';
const KINDS = SPECIES.map(s => s.id); let shapeT = null;
export const shapeOf = id => Math.max(0, KINDS.indexOf(id));
const shapes = () => { if (!shapeT) { shapeT = new THREE.DataTexture(shadowShapes(KINDS), SHAPE_W, KINDS.length); shapeT.magFilter = shapeT.minFilter = THREE.LinearFilter; shapeT.needsUpdate = true; } return shapeT; };
export const FISH = 12, RINGS = 20;
function waveTexture(n = 256) { // slope in r,g and height in b, tiling
  const H = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = fbm(x / n * 8, y / n * 8, 3, 8);
  const d = new Uint8Array(n * n * 4), at = (x, y) => H[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = 128 + 900 * (at(x + 1, y) - at(x - 1, y)); d[i + 1] = 128 + 900 * (at(x, y + 1) - at(x, y - 1)); d[i + 2] = 255 * at(x, y); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function makeWater(scene, sky, heightAt, { size = 200, cz = -31, res = .5, clear = 0, flow = 0, ice = null, stones = [], n = 256, plane:wide = size } = {}) { // wide: how far the drawn water reaches, when that is more than the chart of depths
  const dep = new Uint8Array(n * n * 4);
  const sound = heightAt => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = heightAt((x / (n - 1) - .5) * size, cz + (y / (n - 1) - .5) * size), i = (y * n + x) * 4; dep[i] = Math.max(0, Math.min(255, 128 - h * 20)); dep[i + 3] = 255; } }; sound(heightAt);
  const depth = new THREE.DataTexture(dep, n, n); depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const rt = new THREE.WebGLRenderTarget(512, 512, { type:THREE.HalfFloatType, samples:0 });
  const U = { refl:{ value:rt.texture }, M:{ value:new THREE.Matrix4() }, waves:{ value:waveTexture() }, depthT:{ value:depth }, time:{ value:0 }, size:{ value:size }, cz:{ value:cz },
    sun:{ value:sky.lightDir }, sunC:{ value:new THREE.Color() }, deep:{ value:new THREE.Color() }, shal:{ value:new THREE.Color() }, hor:{ value:sky.hor }, fogD:{ value:.004 }, frame:{ value:new THREE.Vector4(0, 0, 1, 0) } /* where 0,0 lies in the lake, and cos and sin of its turn */, bow:{ value:0 }, rain:RAIN, mist:FOG, wind:{ value:1 }, clear:{ value:clear }, flow:{ value:flow }, ice:{ value:ice ? 1 : 0 }, warm:{ value:0 }, holes:{ value:[...Array(5)].map((_, i) => { const h = ice?.holes[i]; return new THREE.Vector3(h?.x || 0, h?.z || 999, h?.r || 0); }) }, lamps:{ value:[...Array(4)].map((_, i) => new THREE.Vector2(...(ice?.lamps[i] || [0, 999]))) }, stones:{ value:[...Array(8)].map((_, i) => new THREE.Vector3(...(stones[i] || [0, 0, 0]))) },
    shapeT:{ value:shapes() }, fish:{ value:[...Array(FISH)].map(() => new THREE.Vector4(0, 999, 0, 0)) }, fishA:{ value:[...Array(FISH)].map(() => new THREE.Vector4()) }, rings:{ value:[...Array(RINGS)].map(() => new THREE.Vector4(0, 0, -99, 0)) } };
  const mat = new THREE.ShaderMaterial({ transparent:true, uniforms:U,
    vertexShader:`uniform mat4 M; varying vec4 rp; varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; rp = M * p; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader:`uniform sampler2D refl, waves, depthT, shapeT; uniform float time, size, cz, fogD, wind, clear, flow, rain, mist; uniform vec3 stones[8]; uniform float ice, warm; uniform vec3 holes[5]; uniform vec2 lamps[4]; uniform vec4 frame; uniform float bow; uniform vec3 sun, sunC, deep, shal, hor;
      uniform vec4 fish[${FISH}]; uniform vec4 fishA[${FISH}]; uniform vec4 rings[${RINGS}]; varying vec4 rp; varying vec3 w;
      vec3 W(vec2 p){ vec3 t = texture2D(waves, p).xyz; return vec3((t.xy - .502) * 2., t.z); }
      vec2 hh(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))))*43758.5); }
      float plates(vec2 x){ vec2 n = floor(x), f = fract(x), mr = vec2(0.); float md = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = vec2(float(i), float(j)), r = c + hh(n + c) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; } } md = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = vec2(float(i), float(j)), r = c + hh(n + c) - f; if (dot(mr - r, mr - r) > .0001) md = min(md, dot(.5*(mr + r), normalize(r - mr))); } return md; } // how far to the nearest crack
      // one drop in each square of the surface, over and over, each time somewhere else
      vec2 drops(vec2 p, float size, float o){ vec2 g = p/size + o, i = floor(g), q = fract(g) - .5; float h = fract(sin(dot(i, vec2(127.1, 311.7)))*43758.5), u = time*1.15 + h*7., n = floor(u), a = u - n;
        vec2 at = vec2(fract(h*91.7 + n*.618), fract(h*47.3 + n*.367)) - .5; vec2 v = (q - at*.5)*size; float d = length(v), e = d - a*size*.3; return v/max(d, .01) * sin(e*42.) * exp(-e*e*420.) * (1. - a)*(1. - a); }
      void main(){
        vec2 p = w.xz; float dist = length(w - cameraPosition);
        vec2 mine = p; p = frame.xy + vec2(p.x*frame.z + p.y*frame.w, p.y*frame.z - p.x*frame.w); vec2 wp = p, g = p; p.x -= flow*time; // the surface runs with the current
        vec3 a = W(p*.021 + vec2(.006, .009)*time), b = W(p*.067 + vec2(-.013, .008)*time), c = W(p*.23 + vec2(.02, -.027)*time);
        float gust = smoothstep(.35, .7, W(p*.006 + vec2(.004, .002)*time).z);
        vec2 s = (a.xy*.035 + b.xy*.035*smoothstep(90., 10., dist) + c.xy*.02*smoothstep(28., 3., dist)) * (.3 + .9*gust) * wind;
        vec3 rush = flow > 0. ? W(p*vec2(.045, .21)) * .55 + W(p*vec2(.13, .5) + 4.) * .45 : vec3(0.); s = vec2(s.x*frame.z - s.y*frame.w, s.x*frame.w + s.y*frame.z); p = mine;
        float crest = 0.;
        for (int i = 0; i < ${RINGS}; i++) { vec4 r = rings[i]; float age = time - r.z; if (age > 0. && age < 4.5) { vec2 v = p - r.xy; float d = length(v), e = d - age*1.15;
          float k = sin(e*9.) * exp(-e*e*2.2) * exp(-age*.95) * r.w * smoothstep(0., .25, age + d); s += v/max(d, .05) * k * .5; crest += max(k, 0.); } }
        if (rain > .01) s += (drops(g, .62, 0.) + drops(g, .83, 3.7)) * rain * .34 * smoothstep(26., 5., dist);
        float open = 0., rim = 0., drift = 0., crack = 0., haze = 0.; if (ice > .5) { // frozen: only the holes are water
          for (int i = 0; i < 5; i++) { float d = length(p - holes[i].xy) - holes[i].z + (b.z - .5)*.05; open = max(open, 1. - smoothstep(-.02, .015, d)); rim = max(rim, smoothstep(.5, 0., d)); }
          vec3 n1 = W(g*.011 + .3), n2 = W(g*.043 + .7), n3 = W(g*.19); float far = length(p - vec2(0., -6.)); drift = smoothstep(.5, .62, n1.z*.62 + n2.z*.38 + smoothstep(9., 30., far)*.17 - smoothstep(9.5, 4., far)*.3 + (n3.z - .5)*.12); drift = max(drift, rim*rim*.7)*(1. - open);
          vec2 warp = g + (n2.xy*1.1 + n3.xy*.5); float thin = .35 + .65*n2.z; float w1 = plates(warp*.13 + 4.)/.13, w2 = plates(warp*.31 + 9.)/.31; float px = .008 + dist*.0011; crack = smoothstep(px*2.6, 0., w1)*thin + .5*smoothstep(px*1.6, 0., w2)*smoothstep(.5, .64, n1.z*.5 + n2.z*.5); vec2 under = normalize(p - cameraPosition.xz)*.2; haze = exp(-plates((warp - under)*.13 + 4.)/.13*7.)*.55*thin; // the crack, and its wall going down into the ice
          haze += smoothstep(.62, .8, W(g*.09 + .2).z)*.5; s = s*open*.8 + (n3.xy*.006 + n2.xy*.004)*(1. - open); }
        vec3 N = normalize(vec3(-s.x, 1., -s.y)), V = normalize(cameraPosition - w);
        float depth = (texture2D(depthT, vec2(g.x/size + .5, (g.y - cz)/size + .5)).r*255. - 128.) / 20.;
        // fish seen from above, wobbling with the surface
        float m = 0.; vec2 q = p + s*1.6; vec2 away = normalize(p - cameraPosition.xz); float fat = 1. - 1./(1. + dist*.07); // seen this low a fish would be a sliver, so it is drawn rounder with distance
        for (int i = 0; i < ${FISH}; i++) { vec4 f = fish[i]; vec2 v = q - f.xy; v -= away*dot(v, away)*fat; if (f.w > 0. && dot(v, v) < f.w*f.w*1.3) {
          float co = cos(f.z), si = sin(f.z); vec2 l = vec2(co*v.x + si*v.y, -si*v.x + co*v.y) / f.w; // nose at +x
          l.y += sin(l.x*5. + fishA[i].y) * .06 * (.55 - l.x);
          float low = fishA[i].w; /* how deep it swims: fainter and softer */ vec2 k = texture2D(shapeT, vec2(.5 - l.x, (fishA[i].z + .5)/float(${KINDS.length}))).rg * .4; // the real outline of its kind
          float dd = max(abs(l.y) - k.x + .09*(1. - smoothstep(.002, .022, k.x)), /* no body here, so no soft edge either: it drew a spike on the nose */ k.y > .004 ? k.y - abs(l.y) : -1.); m = max(m, fishA[i].x * (1. - .62*low) * (1. - smoothstep(-.035 - .045*low, .05 + .05*low, dd)) * step(-.52, l.x) * step(l.x, .52)); } }
        float ndv = max(dot(N, V), 0.); float F = .025 + .9 * pow(1. - ndv, 4.2); F = min(F, .74) * mix(.72, 1., smoothstep(8., 40., dist));
        vec2 uv = rp.xy/rp.w; vec3 R = texture2D(refl, clamp(uv + s*vec2(.55, .9) * (1. + 2./max(1., dist*.1)), .002, .998)).rgb;
        float dd = 1. - exp(-max(depth, 0.)*.62); vec3 body = mix(shal, deep, dd);
        float lam = .55 + .45*max(dot(N, sun), 0.); if (ice > .5) body = mix(mix(body, shal*1.5, clamp(haze, 0., 1.)*.5), deep*.22, open); body *= lam;
        body = mix(body, deep*.1, m*.95); F *= 1. - .72*m;
        vec3 col = mix(body, R, F);
        vec3 H = normalize(sun + V); vec3 Ns = normalize(vec3(-s.x*2.2 - c.x*.1, 1., -s.y*2.2 - c.y*.1));
        float sp = pow(max(dot(Ns, H), 0.), 420.) * (1. - .75*ice); col += sunC * sp * 1.3; col += sunC * pow(max(dot(N, H), 0.), 60.) * .025;
        col += hor * crest * .12;
        if (flow > 0.) { // white water: in the shallows, and trailing off every boulder
          float foam = smoothstep(1.25, .35, depth) * smoothstep(.5, .66, rush.z) * .75;
          for (int i = 0; i < 8; i++) { vec3 o = stones[i]; if (o.z > 0.) { vec2 v = (p - o.xy)/o.z; float ring = exp(-pow(length(v) - 1.05, 2.)*14.); float tail = smoothstep(.4, 1.2, v.x) * smoothstep(7., 1., v.x) * exp(-pow(abs(v.y) - .55 - v.x*.09, 2.)*9.); foam = max(foam, max(ring*.8, tail) * smoothstep(.38, .62, rush.z)); } }
          col = mix(col, hor*.8 + sunC*.1 + .05, clamp(foam, 0., .85)); }
        if (bow > .02) { /* the water she pushes aside: a white lip along each side, spreading as it goes */ float run = p.y + 3.2, side = abs(p.x) - .25 - 1.15*(1. - exp(-max(run, 0.)*.9)) - max(run, 0.)*.13*bow; float froth = W(vec2(g.x*.5, g.y*.5) + time*.02).z*.6 + W(g*1.3 - time*.05).z*.4; float lip = exp(-side*side*(side > 0. ? 7./(1. + run*.5) : 30.)) * smoothstep(-.4, .8, run) * exp(-max(run, 0.)*.1); col = mix(col, hor*.8 + sunC*.12 + .06, clamp(lip * smoothstep(.34, .62, froth) * bow * 1.1, 0., .85)); }
        if (ice > .5) { vec3 white = hor*.5 + sunC*(.1 + .16*max(sun.y, 0.)); col = mix(col, white, clamp(crack, 0., 1.)*.5*(1. - open)*(1. - .5*m)*smoothstep(60., 8., dist)); col = mix(col, white*(.9 + .2*c.z), drift*.93);
          float lit = 0.; for (int i = 0; i < 4; i++) { float d = length(p - lamps[i]); lit += exp(-d*d*.13) + .25*exp(-d*.45); } col += (mix(body*1.5, vec3(.5), drift*.8 + crack*.3) + .012)*vec3(1., .56, .22)*lit*warm*(1. - .8*m); }
        float edge = smoothstep(.34, .0, depth + (c.z - .5)*.35 + .05*sin(time*.8 + a.z*9.)); col = mix(col, hor*.95 + .04, edge*.4);
        float al = mix(mix(.42, 1., smoothstep(0., 2.3, depth)), mix(.08, .36, smoothstep(0., 2.4, depth)), clear); al = max(al, F); al = max(al, m); if (ice > .5) al = 1.;
        float fog = 1. - exp(-fogD*fogD*dist*dist); if (mist > .01) { /* banks of it drifting over the water, thinner over a fish */ float bank = W(wp*.011 + vec2(.006, .0022)*time).z*.6 + W(wp*.031 + vec2(.011, -.003)*time).z*.4; fog = max(fog, fog + (1. - fog) * mist * smoothstep(.36, .66, bank) * smoothstep(3., 15., dist) * .42); fog *= 1. - .5*m; al = max(al, fog*.7); } col = mix(col, hor, fog);
        gl_FragColor = vec4(col, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide, 1, 1).rotateX(-Math.PI / 2), mat); mesh.position.set(0, 0, cz); mesh.renderOrder = 1; scene.add(mesh);
  // the mirror picture
  const vc = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), cp = new THREE.Vector4(), q = new THREE.Vector4(), pos = new THREE.Vector3(), tgt = new THREE.Vector3(), up = new THREE.Vector3(), rot = new THREE.Matrix4();
  let ri = 0;
  const api = { mesh, U, rt, res, resound(f) { sound(f); depth.needsUpdate = true; },
    resize(w, h) { rt.setSize(Math.max(64, Math.floor(w * api.res)), Math.max(64, Math.floor(h * api.res))); },
    ring(x, z, amp = 1) { U.rings.value[ri].set(x, z, U.time.value, amp); ri = (ri + 1) % RINGS; },
    slide(x, z, turn) { const c = Math.cos(turn), s = Math.sin(turn); for (const r of U.rings.value) { const a = r.x - x, b = r.y - z; r.x = a * c - b * s; r.y = a * s + b * c; } }, // the boat moved: rings stay where they were on the lake
    mirror(renderer, cam) {
      pos.setFromMatrixPosition(cam.matrixWorld); rot.extractRotation(cam.matrixWorld);
      tgt.set(0, 0, -1).applyMatrix4(rot).add(pos); up.set(0, 1, 0).applyMatrix4(rot);
      vc.position.set(pos.x, -pos.y, pos.z); vc.up.set(up.x, -up.y, up.z); vc.lookAt(tgt.x, -tgt.y, tgt.z); vc.near = cam.near; vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
      U.M.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
      plane.set(new THREE.Vector3(0, 1, 0), .03).applyMatrix4(vc.matrixWorldInverse); cp.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = vc.projectionMatrix.elements; q.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q));
      e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
      mesh.visible = false; const sh = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vc); renderer.setRenderTarget(null); renderer.shadowMap.needsUpdate = sh; mesh.visible = true;
    } };
  return api;
}
