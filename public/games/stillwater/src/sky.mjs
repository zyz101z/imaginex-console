// Time of day: one table of colours, a painted sky, the sun and the moon.
import * as THREE from 'three';
import { lerp, clamp } from './util.mjs';
// the weather over every place at once: how strong, 0 to 1 (weather.mjs says when)
export const WX = { rain:0, fog:0 }, RAIN = { value:0 }, FOG = { value:0 };
const Y = new THREE.Vector3(0, 1, 0), grey = new THREE.Color(), lum = c => c.r * .3 + c.g * .55 + c.b * .15;
// hour, top of sky, horizon, glow round the sun, sun light, its strength, ambient sky, ambient ground, its strength, mist, cloud colour
const K = [
  [0,   '#050b1f','#132443','#2a3f66','#8fb0e8',1.15,'#48659e','#1a2838',1.25,.35,'#1a2745'],
  [4.6, '#0b1636','#33406a','#7a5f7e','#8fb0e8',.6, '#3d5080','#14181f',.8,.7,'#37406a'],
  [5.8, '#3a5c9c','#ffb59a','#ff9a5c','#ffb27a',1.5,'#8a93bb','#3a3530',1.1,1,'#e79c92'],
  [7.2, '#4a8ad0','#ffe3c4','#ffcb90','#ffd9a0',3.0,'#a9c3e6','#54503e',1.25,.5,'#ffe6cc'],
  [10,  '#2f78cb','#a9d4ef','#fff1d2','#fff0d6',3.7,'#a8cdf0','#5c6045',1.3,.12,'#ffffff'],
  [15,  '#2c72c6','#add5ee','#ffeecb','#ffedcc',3.7,'#a8cdf0','#5c6045',1.3,.08,'#ffffff'],
  [17.6,'#38679f','#ffd091','#ffb25a','#ffc27a',3.1,'#a7b4d2','#5d4f3a',1.2,.18,'#ffe0b8'],
  [19,  '#3a3f7e','#ff8f5c','#ff6a3a','#ff8f55',1.9,'#8d84ae','#40323a',1.05,.35,'#ff9d86'],
  [20.2,'#161e49','#7a4a72','#a2506a','#a08ad0',.7, '#4d5690','#1a1a28',.9,.3,'#5a4470'],
  [21.5,'#070f28','#1a2c50','#2d4470','#8fb0e8',1.15,'#4a66a0','#1b2a3a',1.25,.3,'#1e2b4b'],
  [24,  '#050b1f','#132443','#2a3f66','#8fb0e8',1.15,'#48659e','#1a2838',1.25,.35,'#1a2745'],
].map(r => r.map(v => typeof v === 'string' ? new THREE.Color(v) : v));
const pick = (i, a, b, t) => typeof a[i] === 'number' ? lerp(a[i], b[i], t) : new THREE.Color().lerpColors(a[i], b[i], t);

export function makeSky(scene) {
  const U = { top:{ value:new THREE.Color() }, hor:{ value:new THREE.Color() }, glow:{ value:new THREE.Color() }, cloud:{ value:new THREE.Color() },
    sun:{ value:new THREE.Vector3(0, 1, 0) }, moon:{ value:new THREE.Vector3(0, -1, 0) }, night:{ value:0 }, time:{ value:0 }, over:{ value:0 }, aurora:{ value:0 } };
  const mat = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:U,
    vertexShader:`varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragmentShader:`uniform vec3 top, hor, glow, cloud, sun, moon; uniform float night, time, over, aurora; varying vec3 d;
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float f(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.);
        float s = max(dot(v, sun), 0.);
        vec3 c = mix(hor, top, pow(smoothstep(-.02, .62, y), .62));
        float low = 1. - smoothstep(0., .55, y);
        c = mix(c, glow, pow(s, 5.) * .55 * low + pow(s, 40.) * .35);
        if (v.y > .015) {
          vec2 q = v.xz / (v.y + .16) * 1.15 + vec2(time*.0045, time*.0012);
          float a = f(q), b = f(q + sun.xz * .16);
          float m = smoothstep(.47 - .32*over, .78 - .2*over, a) * smoothstep(.015, .2, v.y);
          vec3 lit = cloud * (1. + .5*pow(s, 6.)) , sh = mix(hor, top, .5) * .82;
          c = mix(c, mix(sh, lit, clamp(.62 + (a - b) * 3.2, 0., 1.)), m * .86 * (1. - .35*over));
          vec2 g = v.xz / (v.y + .35) * 130.; float st = h(floor(g)); vec2 o = fract(g) - .5;
          c += night * (1. - m) * (1. - over) * step(.9915, st) * smoothstep(.34, 0., length(o)) * (.55 + .45*sin(time*2. + st*900.)) * smoothstep(.03, .3, v.y);
        }
        if (aurora > .01 && v.y > .02) { // northern lights: curtains that fold and drift
          vec2 q = v.xz / (v.y + .35); float al = 0.; for (int i = 0; i < 3; i++) { float k = float(i), bend = (n(vec2(q.x*.8 + k*5., time*.018 + k)) - .5)*1.5 + (n(vec2(q.x*3.1 + time*.05, k*3.)) - .5)*.3, e = q.y + 1.2 + k*.36 + bend; al += exp(-e*e*(e > 0. ? 26. : 3.2)) * (.45 + .55*n(vec2(q.x*9. + bend*4., time*.11 + k))) * (1. - k*.25); }
          c += mix(vec3(.08, .85, .46), vec3(.42, .22, .8), smoothstep(.25, .8, v.y)) * al * aurora * smoothstep(.02, .2, v.y) * .62; }
        c += vec3(1., .82, .58) * smoothstep(.99935, .9997, dot(v, sun)) * 9. * step(-.02, v.y) * (1. - over);
        float mo = dot(v, moon); vec3 mc = vec3(.9, .94, 1.);
        c += mc * smoothstep(.99955, .99968, mo) * 1.9 * night * (1. - .93*over) + mc * pow(max(mo, 0.), 260.) * .2 * night;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const light = new THREE.DirectionalLight('#fff', 3); light.castShadow = true; light.shadow.mapSize.set(2048, 2048);
  const c = light.shadow.camera; c.left = -34; c.right = 34; c.top = 34; c.bottom = -34; c.near = 1; c.far = 190; light.shadow.bias = -.0006; light.shadow.normalBias = .05; light.shadow.radius = 3;
  const hemi = new THREE.HemisphereLight('#fff', '#333', 1); scene.add(light, light.target, hemi);
  light.target.position.set(0, 0, -12);
  const S = { U, dome, light, hemi, turn:0 /* which way the boat points: the sky turns with the lake */, hour:6.5, mist:0, night:0, hor:U.hor.value, sunDir:new THREE.Vector3(), lightDir:new THREE.Vector3() };
  S.set = (hour) => {
    hour = ((hour % 24) + 24) % 24; S.hour = hour;
    let i = 0; while (K[i + 1][0] < hour) i++;
    const a = K[i], b = K[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
    U.top.value.copy(pick(1, a, b, t)); U.hor.value.copy(pick(2, a, b, t)); U.glow.value.copy(pick(3, a, b, t)); U.cloud.value.copy(pick(10, a, b, t));
    light.color.copy(pick(4, a, b, t)); hemi.color.copy(pick(6, a, b, t)); hemi.groundColor.copy(pick(7, a, b, t)); hemi.intensity = pick(8, a, b, t); S.mist = pick(9, a, b, t);
    // the sun comes up over the right shore and goes down behind the left one, always in front of you
    const ang = (hour - 5.6) / (19.5 - 5.6) * Math.PI;
    S.sunDir.set(Math.cos(ang) * .62, Math.sin(ang) * .72, -.78).normalize(); if (S.turn || dome.rotation.y) { S.sunDir.applyAxisAngle(Y, -S.turn); dome.rotation.y = -S.turn; } U.sun.value.copy(S.sunDir);
    const ma = (((hour + 24 - 19.4) % 24) / 11) * Math.PI;
    U.moon.value.set(Math.cos(ma) * .7, Math.sin(ma) * .5, -.85).normalize(); if (S.turn) U.moon.value.applyAxisAngle(Y, -S.turn);
    S.night = U.night.value = clamp(-S.sunDir.y * 5 + .1);
    const useMoon = S.sunDir.y < -.03; S.lightDir.copy(useMoon ? U.moon.value : S.sunDir); S.lightDir.y = Math.max(.13, S.lightDir.y); S.lightDir.normalize();
    light.intensity = pick(5, a, b, t) * (useMoon ? clamp((-S.sunDir.y - .03) * 12) : clamp((S.sunDir.y + .03) * 12));
    const r = WX.rain, f = WX.fog, o = U.over.value = Math.max(r, f * .9); // grey, soft light under rain and fog, keeping a little of the hour's own color
    if (o > 0) { const H = U.hor.value, g = lum(H); grey.setRGB(g * .93, g * .99, g * 1.05); H.lerp(grey, o * .62).multiplyScalar(1 - .2 * r); /* night fog holds the moonlight, or it would only be darkness */ H.lerp(grey.setRGB(.062, .085, .125), f * S.night * .85); U.top.value.lerp(grey.copy(H).multiplyScalar(.72 + .2 * f), o * .86); U.glow.value.lerp(H, o * .8); U.cloud.value.lerp(grey.copy(H).multiplyScalar(1.06), o * .8); light.intensity *= 1 - Math.min(.82, .64 * r + .8 * f) * (1 - .5 * S.night); const w = lum(light.color); light.color.lerp(grey.setRGB(w, w, w * 1.05), o * .6); hemi.intensity *= 1 + (.16 + .5 * S.night) * o; S.mist = Math.min(1 + .8 * f, S.mist + f * 1.5 + r * .15); }
    S.haze = f * .0215 + r * .0035; RAIN.value = r; FOG.value = f;
    light.position.copy(light.target.position).addScaledVector(S.lightDir, 95);
  };
  return S;
}
