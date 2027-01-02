// All sound is made on the spot: water, reel clicks, splashes, line strain.
import { Nature } from './nature.mjs';
import { FOLEY, MIX } from './foley.mjs';
let wild = null, C = null, out, noiseB, bed, falls, where = 'lake', fallsOn = false, water, sing, fibre = 0, creakG, on = true;
export const audio = {
  get on() { return on; },
  set(v) { on = v; if (out) out.gain.setTargetAtTime(v ? .8 : 0, C.currentTime, .05); },
  start() {
    if (C) { C.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; C = new AC(); out = C.createGain(); out.gain.value = on ? .8 : 0; const cmp = C.createDynamicsCompressor(); out.connect(cmp); cmp.connect(C.destination);
    noiseB = C.createBuffer(1, C.sampleRate * 3, C.sampleRate); const d = noiseB.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = .97 * b + .03 * w; d[i] = w * .35 + b * 3; }
    bed = C.createGain(); bed.connect(out); { const s = C.createBufferSource(), q = C.createBiquadFilter(); s.buffer = noiseB; s.loop = true; q.type = 'bandpass'; q.frequency.value = 1500; q.Q.value = .5; falls = C.createGain(); falls.gain.value = 0; s.connect(q); q.connect(falls); falls.connect(out); s.start(); }
    const lap = (f, g, rate) => { const s = C.createBufferSource(); s.buffer = noiseB; s.loop = true; s.playbackRate.value = .6; const q = C.createBiquadFilter(); q.type = 'bandpass'; q.frequency.value = f; q.Q.value = .8; const v = C.createGain(); v.gain.value = g; const l = C.createOscillator(), lg = C.createGain(); l.frequency.value = rate; lg.gain.value = g * .7; l.connect(lg); lg.connect(v.gain); l.start(); s.connect(q); q.connect(v); v.connect(bed); s.start(Math.random()); return v; };
    water = [lap(420, .05, .19), lap(900, .018, .31), lap(190, .07, .11)];
creakG = C.createGain(); creakG.gain.value = 0; creakG.connect(out); sing = [[1, 1], [2.02, .35]].map(([m, g]) => { const s = C.createBufferSource(), q = C.createBiquadFilter(), v = C.createGain(); s.buffer = noiseB; s.loop = true; q.type = 'bandpass'; q.Q.value = 38; q.frequency.value = 820 * m; v.gain.value = g; s.connect(q); q.connect(v); v.connect(creakG); s.start(0, m); return [q, m]; }); wild = new Nature(C, out, noiseB); this.place(where, fallsOn);
  },
  // steady waves are only for a big lake, for when there is one ('big'): Stillwater has soft laps (nature.mjs). Your own lake is a pond: only its waterfall once there is one; the river has water of its own (nature.mjs)
  place(w, f = false) { where = w; fallsOn = f; if (!C) return; bed.gain.setTargetAtTime(w === 'big' ? .45 : 0, C.currentTime, .5); falls.gain.setTargetAtTime(w === 'pond' && f ? .03 : 0, C.currentTime, .5); },
  // water running along the hull: louder as she goes faster, gone when she stops
  hull(v) { if (!C) return; if (!this.run) { const s = C.createBufferSource(), k = C.createBiquadFilter(), g = C.createGain(); s.buffer = noiseB; s.loop = true; k.type = 'bandpass'; k.frequency.value = 900; k.Q.value = .45; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(out); s.start(); this.run = [k, g]; } const t = C.currentTime; this.run[1].gain.setTargetAtTime(.055 * v, t, .5); this.run[0].frequency.setTargetAtTime(650 + 750 * v, t, .6); },
  burst(f, dur, g, q = 1, f2 = f, type = 'bandpass', at = 0) { if (!C) return; const t = C.currentTime + at, s = C.createBufferSource(); s.buffer = noiseB; const k = C.createBiquadFilter(); k.type = type; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur); k.Q.value = q; const v = C.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0005, t + dur); s.connect(k); k.connect(v); v.connect(out); s.start(t, Math.random() * 2); s.stop(t + dur + .02); },
  tone(f, dur, g, type = 'sine', f2 = f, at = 0) { if (!C) return; const t = C.currentTime + at, o = C.createOscillator(), v = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .012); v.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(v); v.connect(out); o.start(t); o.stop(t + dur + .02); },
  play(name, arg, loud = 1) { if (!C) return; const [g, back] = MIX[name], v = C.createGain(), send = C.createGain(); v.gain.value = g * loud; send.gain.value = back; v.connect(out); v.connect(send); send.connect(wild.room); FOLEY[name](C, v, C.currentTime + .005, { noise:noiseB }, arg); setTimeout(() => { v.disconnect(); send.disconnect(); }, 5000); },
  shutter() { this.burst(2400, .035, .05, 1.1, 1500); this.burst(1500, .05, .035, 1, 900, 'bandpass', .075); },
  cast() { this.play('cast'); }, whoosh() { this.play('swish'); }, plop() { this.play('plop'); }, touch(v) { this.play('touch', 0, v); }, splash(p = 1) { this.play('splash', p, .35 + .65 * p); }, nibble() { this.play('nibble'); }, bite() { this.play('bite'); }, zing() { this.play('takes'); },
  snap() { this.play('snap'); }, hook() { this.play('hook'); }, dive() { this.play('dive'); }, pull(far) { this.click(); this.play('pull', far); }, chance() { this.play('chance'); }, clean() { this.splash(1); this.play('true_'); }, heave(p) { this.play('heave', p); },
  win(big) { this.play(big ? 'trophy' : 'caught'); }, lose() { this.play('away'); }, coin(p = 1) { this.play('coin', 0, p); }, ui() { this.play('tap'); }, no() { this.play('no'); },
  click() { this.burst(3600, .022, .16, 3); this.tone(1700, .015, .025, 'square'); },
  // the line sings as it stretches: higher and louder the closer it is to snapping, with the odd fibre giving way
  strain(T) { if (!C) return; const k = Math.max(0, Math.min(1.15, (T - .6) / .45)), t = C.currentTime; creakG.gain.setTargetAtTime(k ** 1.2 * .95, t, .06); for (const [q, m] of sing) q.frequency.setTargetAtTime((820 + 1150 * k + Math.sin(t * 23) * 22 * k) * m, t, .05); if (k > .35 && t > fibre) { fibre = t + .1 + Math.random() * (.5 - .32 * k); this.burst(2600 + Math.random() * 2200, .02, .05 + .1 * k, 2.5); } },
  // place, hour, quiet (a fight is on), busy (waiting for a bite too); answers with who was heard
  ambient(dt, o) { return wild ? wild.update(Math.min(dt, .2), { ...o, place:where === 'pond' ? 'pond' : o.spot }) : []; },
  cry(name, pan = 0, far = .5, at = 0) { if (wild) wild.call(name, pan, far, C.currentTime + .03 + at); },
  rest(v) { if (C) v ? C.suspend() : C.resume(); },
};
