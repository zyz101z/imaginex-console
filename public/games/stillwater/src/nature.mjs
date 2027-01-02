// The sound of being outdoors. Who calls where and when (pure, tested in Node), the calls themselves, and the steady sounds under them.
const between = (h, a, b, soft = .8) => { h = (h + 24) % 24; if (b > 24 && h < b - 24 + soft) h += 24; return Math.max(0, Math.min(1, (h - a) / soft + .5, (b - h) / soft + .5)); };
export const dawn = h => between(h, 4.6, 8.6), day = h => between(h, 8, 17.5), dusk = h => between(h, 17.3, 20.6), night = h => between(h, 20.2, 28.9);
// calls a minute by place (lake, river, pond, quarry, big lake) and by time of day (dawn, day, dusk, night); far: how distant it sounds, 0 to 1
export const WHO = {
  robin:      { at:[1, .8, 1, 0.4, .5, 0], when:[5, 1.6, 2.4, 0], far:[.1, .6] },
  chickadee:  { at:[1, 1, 1, 0.5, .5, .9], when:[2.6, 2, .5, 0], far:[.1, .7] },
  sparrow:    { at:[1, .7, 1, 0.5, .5, .25], when:[3.4, 1.6, .8, 0], far:[.1, .7] },
  warbler:    { at:[.8, 1.2, .7, 0.5, .2, 0], when:[3, 1.2, .3, 0], far:[.3, .8] },
  thrush:     { at:[1, 1, .7, 0.9, .6, 0],  when:[2, 0, 3, 0], far:[.5, .9] },
  woodpecker: { at:[1, 1, .7, 0.7, .4, .9],  when:[.8, .55, .1, 0], far:[.6, 1] },
  geese:      { at:[1, .5, .8, 0.6, 1.2, .3], when:[.16, .1, .24, 0], far:[.5, .7] },
  loon:       { at:[1, 0, 0, 0, 1, 0],   when:[.3, 0, .4, .3], far:[.7, 1] },
  owl:        { at:[1, 1, 1, 1.2, .8, 2.2],   when:[.1, 0, .2, .8], far:[.6, 1] },
  peeper:     { at:[.8, .3, 1.1, 0.25, .3, 0], when:[.6, 0, 8.5, 12], far:[.2, .8] },
  drip:       { at:[0, 0, 1, 1.5, 0, 0],   when:[2.5, 2.5, 2.5, 2.5], far:[0, .3] },
  lap:        { at:[1, 0, 0, 0, 1.2, 0],   when:[7, 7, 7, 6], far:[0, .35] }, // water touching the shore, then quiet again
  jump:       { at:[1, .4, .6, 0.4, .8, 0], when:[1.3, .5, 1.5, .5], far:[.1, .6] },
};
const PLACE = { lake:0, river:1, pond:2, quarry:3, big:4, ice:5 };
export const rate = (n, place, hour) => { const w = WHO[n], p = [dawn(hour), day(hour), dusk(hour), night(hour)]; return w.at[PLACE[place]] * p.reduce((a, x, i) => a + x * w.when[i], 0); };
// who calls in the next dt seconds. busy: a bite or a fight is on, so nothing may sound like your own fish
export function callers(dt, place, hour, busy, rnd = Math.random) { const out = []; for (const n in WHO) { if (busy && (n === 'jump' || n === 'drip' || n === 'geese')) continue; if (rnd() < rate(n, place, hour) * dt / 60) { const f = WHO[n].far; out.push({ name:n, pan:(rnd() * 2 - 1) * .9, far:f[0] + rnd() * (f[1] - f[0]) }); } } return out; }

// the ones you notice never bunch up: at least this many seconds between two, and a while before the first
export const GAP = { loon:300, geese:300, owl:50, woodpecker:45 };
export function spaced(rnd = Math.random) { const free = {}; for (const n in GAP) free[n] = GAP[n] * (.3 + rnd() * .5); return (n, t) => { if (!GAP[n]) return true; if (t < free[n]) return false; free[n] = t + GAP[n]; return true; }; }

// ---- the calls. Each gets a context, where to play, when, and how loud
export const R = (a, b) => a + Math.random() * (b - a);
export function note(c, to, t, pts, g, { type = 'sine', up = .02, down = .05, vib = 0, vr = 28, over = 0 } = {}) { // pts: [seconds, pitch]...
  const end = pts[pts.length - 1][0], v = c.createGain(); v.gain.value = 0; v.gain.setValueAtTime(0, t); const bend = new Float32Array(Math.max(8, Math.min(64, Math.round(end * 120)))), wob = R(-.004, .004); /* round the corners: no throat turns on a point */ for (let i = 0, j = 0; i < bend.length; i++) { const x = end * i / (bend.length - 1); while (j < pts.length - 2 && x > pts[j + 1][0]) j++; const [a, f] = pts[j], [b, h] = pts[j + 1], k = Math.max(0, Math.min(1, (x - a) / (b - a))); bend[i] = (f + (h - f) * k * k * (3 - 2 * k)) * (1 + wob * Math.sin(x * 23)); } v.gain.linearRampToValueAtTime(g, t + Math.min(up, end * .4)); v.gain.setValueAtTime(g, t + Math.max(end * .45, end - down)); v.gain.linearRampToValueAtTime(0, t + end); v.connect(to);
  for (const [m, k] of over ? [[1, 1], [2, over], [3, over * .4]] : [[1, 1]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = bend[0] * m; o.frequency.setValueCurveAtTime(bend.map(f => f * m), t, end); const a = c.createGain(); a.gain.value = k; o.connect(a); a.connect(v);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vr; lg.gain.value = vib * m; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + end + .02); } o.start(t); o.stop(t + end + .02); }
  return t + end;
}
export function puff(c, to, t, B, f, dur, g, q = 1, up = .004) { const s = c.createBufferSource(), k = c.createBiquadFilter(), v = c.createGain(); v.gain.value = 0; s.buffer = B.noise; k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + up); v.gain.exponentialRampToValueAtTime(.0003, t + dur); s.connect(k); k.connect(v); v.connect(to); s.start(t, Math.random() * 2); s.stop(t + dur + .02); }
export const CALLS = {
  robin(c, to, t) { const n = 5 + Math.floor(R(0, 5)); for (let i = 0; i < n; i++) { const a = R(2000, 2500), b = a + (i % 2 ? -1 : 1) * R(250, 650), d = R(.17, .26); note(c, to, t, [[0, a], [d * .45, b], [d, a + R(-150, 150)]], R(.6, 1), { vib:R(10, 45), vr:R(18, 30) }); t += d + R(.06, .16); } },
  chickadee(c, to, t) { const f = R(3700, 4050); note(c, to, t, [[0, f * 1.01], [.38, f]], .8, { up:.05, down:.1 }); note(c, to, t + .46, [[0, f * .865], [.4, f * .855]], .75, { up:.04, down:.12 }); },
  sparrow(c, to, t) { const f = R(3200, 3900); for (let i = 0; i < 3; i++) { note(c, to, t, [[0, f * 1.05], [.07, f]], .8); t += .19; } t = note(c, to, t, [[0, f * .78], [.2, f * .76]], .8, { vib:120, vr:42 }) + .03; const k = R(4200, 4900), n = 8 + Math.floor(R(0, 7)); for (let i = 0; i < n; i++) { note(c, to, t, [[0, k], [.035, k * .78]], .7 * (1 - i / n * .6), { up:.006, down:.02 }); t += .058; } },
  warbler(c, to, t) { const f = R(4300, 5200), n = 9 + Math.floor(R(0, 8)), gap = R(.07, .1); for (let i = 0; i < n; i++) { const k = 1 - Math.abs(i / n - .55); note(c, to, t, [[0, f * (1 + i * .006)], [.03, f * 1.14], [.055, f * .9]], k * .8, { up:.008, down:.02 }); t += gap; } },
  thrush(c, to, t) { const n = 2 + Math.floor(R(0, 2)); for (let j = 0; j < n; j++) { const f = [1950, 2350, 2750, 3100][Math.floor(R(0, 4))]; t = note(c, to, t, [[0, f], [.42, f]], .7, { up:.08, down:.08 }); for (let i = 0; i < 5; i++) { const k = f * [1.25, 1.5, 1.68, 1.5, 1.33][i]; note(c, to, t, [[0, k], [.05, k * 1.08], [.1, k * .97]], .5 * (1 - i * .14), { vib:60, vr:36 }); t += .085; } t += R(1.1, 1.9); } },
  woodpecker(c, to, t, B) { const n = 15 + Math.floor(R(0, 6)); for (let i = 0; i < n; i++) { const g = Math.sin(Math.PI * Math.min(1, (i + 2) / n)) * .8 + .15; puff(c, to, t, B, 950, .05, g * 2.4, 3); note(c, to, t, [[0, 620], [.03, 420]], g * .6, { up:.002, down:.02 }); t += .058 - i * .0011; } },
  geese(c, to, t) { for (let i = 0; i < 17; i++) { const f = R(390, 520), k = Math.sin(Math.PI * (i + .7) / 18); note(c, to, t, [[0, f], [.07, f * 1.5], [.24, f * 1.3]], k * R(.25, .5), { type:'sawtooth', up:.02, down:.1, vib:12, vr:55 }); t += R(.2, .75); } },
  loon(c, to, t) { const f = R(560, 640), k = R(1.36, 1.5); note(c, to, t, [[0, f], [.35, f * 1.02], [.6, f * k], [1.7, f * k * 1.01], [2, f * 1.05], [2.5, f]], .8, { up:.25, down:.5, over:.14 }); if (Math.random() < .2) note(c, to, t + 3.3, [[0, f], [.3, f * 1.02], [.5, f * k], [1.2, f * k * 1.16], [2, f * k], [2.4, f * 1.06]], .7, { up:.2, down:.5, over:.14 }); },
  owl(c, to, t) { const f = R(300, 350); for (const [at, d, g] of [[0, .22, .6], [.36, .14, .5], [.62, .14, .5], [1.05, .5, 1], [1.85, .55, .8]]) note(c, to, t + at, [[0, f * .95], [d * .4, f * 1.04], [d, f * .92]], g, { up:.06, down:.12, over:.1 }); },
  // a wolf a good way off: up, hold, and slowly down again. Only when one is there to sing (wolf.mjs)
  wolf(c, to, t) { const f = R(415, 455); note(c, to, t, [[0, f * .62], [.45, f * .9], [.95, f], [2.3, f * 1.015], [3.1, f * .96], [3.7, f * .8], [4.3, f * .6]], .8, { up:.5, down:1.3, vib:3.5, vr:4.6, over:.16 }); },
  peeper(c, to, t) { const f = R(2650, 3050), n = 3 + Math.floor(R(0, 7)), gap = R(.75, 1.1); for (let i = 0; i < n; i++) { note(c, to, t, [[0, f], [.13, f * 1.07]], .5, { up:.03, down:.05 }); t += gap * R(.96, 1.04); } },
  drip(c, to, t) { const f = R(520, 940); note(c, to, t, [[0, f], [.03, f * .8], [.09, f * 1.35]], .8, { up:.004, down:.05 }); },
  lap(c, to, t, B) { const n = 1 + Math.floor(R(0, 2.6)); for (let i = 0; i < n; i++) { const k = 1 - i * .28, d = R(.7, 1.1); puff(c, to, t, B, R(380, 520), d, 1.3 * k, .8, R(.16, .26)); puff(c, to, t + .1, B, R(1100, 1500), d * .6, .35 * k, .7, .14); for (let j = 0; j < 3; j++) { const f = R(330, 620); note(c, to, t + R(.12, .5), [[0, f], [.07, f * R(1.15, 1.4)]], .16 * k, { up:.02, down:.04 }); } t += R(.75, 1.25); } },
  // a splash is bright ragged hiss, then droplets falling back and bubbles closing. No low note: that is a punch
  jump(c, to, t, B) { for (let i = 0; i < 4; i++) puff(c, to, t + i * .035, B, R(2600, 4200), .12, .22, .8, .02); t += R(.34, .46);
    for (const [at, f, d, g, up] of [[0, 3800, .34, .8, .018], [.03, 2100, .5, .75, .035], [.09, 5200, .6, .4, .05], [.14, 1500, .55, .4, .07], [.26, 3000, .7, .25, .09]]) puff(c, to, t + at * R(.8, 1.2), B, f * R(.9, 1.1), d, g, .6, up);
    for (let i = 0; i < 30; i++) { const k = (i / 30) ** 1.3, at = .1 + k * 1.15 + R(0, .05), f = R(750, 2600), d = R(.018, .05); note(c, to, t + at, [[0, f], [d, f * R(1.1, 1.5)]], R(.05, .24) * (1 - k * .75), { up:.003, down:d * .7 }); if (i % 3 === 0) puff(c, to, t + at, B, R(3500, 6500), .05, .2 * (1 - k * .7), 1.5, .003); } },
};
export const LOUD = { robin:.032, chickadee:.03, sparrow:.026, warbler:.02, thrush:.04, woodpecker:.05, geese:.04, loon:.012, owl:.06, wolf:.02, peeper:.02, drip:.026, lap:.04, jump:.12 };

// ---- the steady sounds, made once: each is a few seconds that loop without a seam
const buffer = (c, sec, make) => { const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) make(b.getChannelData(k), n, c.sampleRate, k); return b; };
const ring = (d, n, at, len, f) => { for (let i = 0; i < len; i++) d[(at + i) % n] += f(i); };
function brook(d, n, sr) { let a = 0, b = 0; const fade = Math.floor(sr * .5), x = new Float32Array(n + fade); for (let i = 0; i < x.length; i++) { const w = Math.random() * 2 - 1; a += (w - a) * .06; b += (w - b) * .3; x[i] = a * .5 + (b - a) * .22; } for (let i = 0; i < n; i++) d[i] = i < fade ? x[i] * Math.sqrt(i / fade) + x[n + i] * Math.sqrt(1 - i / fade) : x[i];
  for (let j = 0; j < n / sr * 55; j++) { const f = 350 + Math.random() ** 2 * 1300, len = Math.floor(sr * (.02 + Math.random() * .05)), g = .02 + Math.random() ** 3 * .13, up = 1 + Math.random() * .5; let p = 0; ring(d, n, Math.floor(Math.random() * n), len, i => { const k = i / len; p += 2 * Math.PI * f * (1 + (up - 1) * k) / sr; return Math.sin(p) * g * Math.sin(Math.PI * k) ** 2 * (1 - k); }); } }
const CRICKETS = [...Array(7)].map(() => ({ f:R(3900, 4700), per:R(.55, 1.05), g:R(.25, 1), pan:Math.random(), at:Math.random(), n:3 + Math.floor(R(0, 2)) }));
function crickets(d, n, sr, k) { for (const c of CRICKETS) { const times = Math.round(n / sr / c.per), g = c.g * .12 * (k ? c.pan : 1 - c.pan); for (let j = 0; j < times; j++) for (let q = 0; q < c.n; q++) { const len = Math.floor(sr * .021); ring(d, n, Math.floor(((j + c.at) / times * n + q * sr * .034) % n), len, i => Math.sin(2 * Math.PI * c.f * i / sr) * Math.sin(Math.PI * i / len) ** 2 * g * (.6 + q * .2)); } } }
// light rain: hundreds of small soft drops, each its own pitch and side, over the faintest hush. It never swells, or it would sound like waves
function patter(d, n, sr) { let a = 0, b = 0; const fade = Math.floor(sr * .5), x = new Float32Array(n + fade); for (let i = 0; i < x.length; i++) { const w = Math.random() * 2 - 1; a += (w - a) * .5; b += (w - b) * .12; x[i] = (a - b) * .035; } for (let i = 0; i < n; i++) d[i] = i < fade ? x[i] * Math.sqrt(i / fade) + x[n + i] * Math.sqrt(1 - i / fade) : x[i];
  for (let j = 0; j < n / sr * 240; j++) { const f = 900 + Math.random() ** 2 * 3200, len = Math.floor(sr * (.006 + Math.random() * .018)), g = .03 + Math.random() ** 3 * .11; let p = 0; ring(d, n, Math.floor(Math.random() * n), len, i => { const k = i / len; p += 2 * Math.PI * f * (1 + .25 * k) / sr; return (Math.sin(p) * .7 + (Math.random() * 2 - 1) * .3) * g * Math.sin(Math.PI * Math.sqrt(k)) * (1 - k); }); } }
function echo(c) { return buffer(c, 2.4, (d, n, sr) => { let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += ((Math.random() * 2 - 1) - a) * .35; d[i] = a * Math.exp(-t * 2.6) * Math.min(1, t * 12) * .5; } for (const [at, g] of [[.31, .5], [.62, .28], [1.02, .14]]) ring(d, n, Math.floor((at + Math.random() * .03) * sr), Math.floor(sr * .012), i => (Math.random() * 2 - 1) * g); }); }

// a wood stove across the room: small dry ticks at odd moments over the faintest breath of fire. Nothing in it repeats or hums
function hearth(d, n, sr) { let a = 0, b = 0; const fade = Math.floor(sr * .5), x = new Float32Array(n + fade); for (let i = 0; i < x.length; i++) { const w = Math.random() * 2 - 1; a += (w - a) * .16; b += (w - b) * .05; x[i] = (a - b) * .05; } for (let i = 0; i < n; i++) d[i] = i < fade ? x[i] * Math.sqrt(i / fade) + x[n + i] * Math.sqrt(1 - i / fade) : x[i];
  for (let j = 0; j < n / sr * 4; j++) { let at = Math.random() * n; for (let q = 0, m = 1 + Math.floor(Math.random() ** 3 * 5); q < m; q++) { const len = Math.floor(sr * R(.002, .009)), g = .05 + Math.random() ** 3 * .4, k = R(.25, .7); let y = 0; ring(d, n, Math.floor(at), len, i => { y += ((Math.random() * 2 - 1) - y) * k; return y * g * (1 - i / len) ** 2 * Math.min(1, i / 12); }); at += sr * R(.02, .16); } } }

export class Nature {
  constructor(c, out, noise) {
    this.c = c; this.B = { noise }; this.all = c.createGain(); this.all.connect(out); this.room = c.createConvolver(); this.room.buffer = echo(c); const wet = c.createGain(); wet.gain.value = .55; this.room.connect(wet); wet.connect(this.all);
    const loop = (b, f, type, q = .7) => { const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.loop = true; v.gain.value = 0; let k = s; if (f) { k = c.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q; s.connect(k); } k.connect(v); v.connect(this.all); s.start(0, Math.random() * 2); return v; };
    this.river = loop(buffer(c, 9, brook)); this.bugs = loop(buffer(c, 11, crickets)); this.wind = loop(noise, 260, 'lowpass'); this.leaves = loop(noise, 3400, 'bandpass', .5); this.rain = loop(buffer(c, 9, patter)); this.fire = null; this.out = out; this.hearth = () => { const s = c.createBufferSource(), v = c.createGain(); s.buffer = buffer(c, 17, hearth); s.loop = true; v.gain.value = 0; s.connect(v); v.connect(out); s.start(); return v; }; this.air = .3; this.airTo = .4; this.airT = 0; this.tick = 0; this.time = 0; this.may = spaced();
  }
  call(name, pan = 0, far = .3, at = this.c.currentTime + .03) { const c = this.c, v = c.createGain(), lp = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), send = c.createGain(); v.gain.value = LOUD[name] * (1 - far * .62); lp.type = 'lowpass'; lp.frequency.value = 13000 * (1 - far) ** 1.4 + 2600; send.gain.value = far * 1.1;
    if (p.pan) { p.pan.setValueAtTime(pan, at); if (name === 'geese') p.pan.linearRampToValueAtTime(-pan, at + 9); } v.connect(lp); lp.connect(p); p.connect(this.all); p.connect(send); send.connect(this.room); CALLS[name](c, v, at, this.B); setTimeout(() => { p.disconnect(); send.disconnect(); }, 20000); }
  // quiet: a fight is on. busy: also while waiting for a bite
  update(dt, { place, hour, quiet, busy, rain = 0, fog = 0, indoors = false }) {
    const c = this.c, to = (g, v, s = 1) => g.gain.setTargetAtTime(v, c.currentTime, s);
    if ((this.airT -= dt) < 0) { this.airT = R(4, 11); this.airTo = Math.random() < .3 ? R(.7, 1) : R(.08, .5); } this.air += (this.airTo - this.air) * (1 - Math.exp(-dt * .45));
    if ((this.tick -= dt) < 0) { this.tick = .25; to(this.all, (quiet ? .7 : 1.6) * (indoors ? .4 : 1), .6); if (indoors && !this.fire) this.fire = this.hearth(); if (this.fire) to(this.fire, indoors ? quiet ? .05 : .09 : 0, .5); to(this.river, place === 'river' ? .13 : 0, .5); to(this.bugs, (night(hour) + dusk(hour) * .35) * (place === 'ice' ? 0 : place === 'pond' ? .2 : .15) * (1 - .6 * rain), 1.5); to(this.rain, place === 'ice' ? 0 : rain * .16, 1.2); to(this.wind, (this.air * .045 + .006) * .28, .8) /* keep it low: a rumble that comes and goes sounds like waves */; to(this.leaves, this.air ** 2 * .04 + .003, .8); }
    this.time += dt; const heard = callers(dt, place, hour, busy).filter(e => Math.random() > .65 * rain + .25 * fog /* birds sit it out */ && this.may(e.name, this.time)); for (const e of heard) this.call(e.name, e.pan, e.far); return heard;
  }
}
