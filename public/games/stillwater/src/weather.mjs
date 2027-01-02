// Light rain and fog. When each comes and goes (pure, tested), and the falling drops.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const PER_HOUR = .617; // minutes of play in one hour on the game clock, so skipping ahead moves the weather along too
export const KINDS = { clear:{}, rain:{ name:'Light rain', start:'Light rain is coming in. Fish bite sooner, and a splash scares them less', end:'The rain has passed' }, fog:{ name:'Fog', start:'Fog is rolling in. Fish with rare colors are more likely to turn up', end:'The fog has lifted' } };
export const SNOW = { name:'Light snow', start:'Light snow is coming in. Fish bite sooner while it falls', end:'The snow has stopped' };
export const words = (kind, ice) => kind === 'rain' && ice ? SNOW : KINDS[kind];
export const LUCK = 3; // in fog a new fish is this many times as likely to have a rare color
export const newWeather = () => ({ kind:'clear', left:3.5, last:'' });
const SPELL = { clear:[7, 12], rain:[3.5, 6], fog:[3.5, 5.5] };
const foggy = h => h < 9 || h >= 19 ? .62 : .3; // fog likes the night and the morning
/** Time passes. Returns the new kind when the weather changes. */
export function tick(w, min, hour, rnd = Math.random) {
  if ((w.left -= min) > 0) return null; const was = w.kind;
  if (was === 'clear') { let fog = foggy(hour); if (w.last === 'fog') fog *= .5; if (w.last === 'rain') fog = Math.min(.9, fog * 1.5); w.kind = rnd() < fog ? 'fog' : 'rain'; w.last = w.kind; } else w.kind = 'clear';
  const [a, b] = SPELL[w.kind]; w.left = a + (b - a) * rnd(); return w.kind;
}
export function mend(w) { return w && typeof w === 'object' && Object.hasOwn(KINDS, w.kind) && Number.isFinite(w.left) ? { kind:w.kind, left:clamp(w.left, 0, 12), last:w.last === 'rain' || w.last === 'fog' ? w.last : '' } : newWeather(); }
/** How strong each is right now, easing in and out over about six seconds. */
export function ease(now, w, dt) { for (const k of ['rain', 'fog']) { const to = w.kind === k ? 1 : 0, d = to - now[k]; now[k] = Math.abs(d) < .002 ? to : now[k] + d * (1 - Math.exp(-dt / 2.5)); } }
export function makeRain(THREE, n) {
  const box = [26, 13, 26], p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random() * box[0], Math.random() * box[1], Math.random() * box[2]]; p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
  const U = { t:{ value:0 }, on:{ value:0 }, tint:{ value:new THREE.Color() } }, m = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:U,
    vertexShader:`uniform float t; attribute float end; varying float a; const vec3 B = vec3(${box.map(v => v.toFixed(1)).join(', ')});
      void main(){ vec3 q = position; float v = 7.5 + fract(q.x*7.31)*2.5; q.y -= t*v; q.x += t*.5; vec3 o = cameraPosition - B*.5; q = mod(q - o, B) + o; /* the box of drops goes where you go */
        float near = length(q - cameraPosition); a = smoothstep(1.2, 4., near) * smoothstep(13., 7., near) * step(0., q.y) * (1. - end*.75); q.y += end*.34; q.x -= end*.022; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader:`uniform float on; uniform vec3 tint; varying float a; void main(){ gl_FragColor = vec4(tint, a*on*.34);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 6; o.layers.set(1); o.visible = false;
  return { o, update(scene, t, rain, hor, night) { o.visible = rain > .02; if (!o.visible) return; if (o.parent !== scene) scene.add(o); U.t.value = t % 2000; U.on.value = rain; U.tint.value.copy(hor).lerp(new THREE.Color('#fff'), .45).multiplyScalar(1 - night * .55); } };
}

// the same weather on the ice: big slow flakes
export function makeSnow(THREE, n) {
  const B = [24, 11, 24], p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set(B.map(b => Math.random() * b), i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const U = { t:{ value:0 }, on:{ value:0 }, px:{ value:1 }, room:{ value:new THREE.Vector4(0, 0, 0, 0) } /* no snow in here: middle x, z and half the size */, tint:{ value:new THREE.Color() } }, m = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:U,
    vertexShader:`uniform float t, px; uniform vec4 room; varying float a; const vec3 B = vec3(${B.map(v => v.toFixed(1)).join(', ')});
      void main(){ vec3 q = position; float h = fract(q.x*7.31 + q.z*3.7); q.y -= t*(.55 + h*.5); q.x += t*.25 + sin(t*.7 + h*40.)*.35; q.z += cos(t*.5 + h*60.)*.3; vec3 o = cameraPosition - B*.5; q = mod(q - o, B) + o;
        float near = length(q - cameraPosition); a = smoothstep(.8, 2.5, near)*smoothstep(12., room.z > 0. ? 10.5 : 7., near)*step(0., q.y); if (all(lessThan(abs(q.xz - room.xy), room.zw))) a = 0.; vec4 e = viewMatrix*vec4(q, 1.); gl_Position = projectionMatrix*e; gl_PointSize = clamp(px*(13. + 12.*h)*(room.z > 0. ? 2.1 : 1.)/-e.z, 1.5*px, 7.*px); /* bigger behind the glass, or you would hardly see it snow */ }`,
    fragmentShader:`uniform float on; uniform vec3 tint; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(tint, a*on*.85*smoothstep(.5, .15, d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.layers.set(1); o.visible = false;
  return { o, U, update(scene, t, rain, hor, night) { o.visible = rain > .02; if (!o.visible) return; if (o.parent !== scene) scene.add(o); U.t.value = t % 4000; U.on.value = rain; U.tint.value.copy(hor).lerp(new THREE.Color('#fff'), .6).multiplyScalar(1.05 - night * .6); } };
}
