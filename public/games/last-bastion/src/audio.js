// Procedural WebAudio SFX (v2) + optional music tracks (drop mp3s in music/ and list them in music/tracks.json).
// v2: every effect goes through a stereo panner (by where it happens on the map), a shared reverb send and a bus
// compressor; shots get small random pitch changes so they never sound machine-stamped; music cross-fades and ducks.
let ac = null, master = null, bus = null, comp = null, rev = null, revIn = null, noiseBuf = null, ambGain = null, ambNodes = null, ambTimer = 0, ambKind = null;
const last = {};
export const settings = { sfx: true, music: true };
let tracks = { title: [], map: [], battle: [], battle_dark: [], boss: [], victory: [], defeat: [] };
let cur = null, curList = null, curKind = null, unlocked = false, wantKind = null, duckT = 0;
const MUSIC_VOL = 0.45;
let voices = 0; const MAX_VOICES = 46;

function impulse(seconds, decay) {
  const n = Math.floor(ac.sampleRate * seconds), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const x = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); lp += (x - lp) * 0.35; d[i] = lp; } }
  return b;
}
// `ctx` lets a test pass an OfflineAudioContext to render effects to a buffer and measure them.
export function initAudio(ctx) {
  if (ac) return;
  try {
    ac = ctx || new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(master);
    bus = ac.createGain(); bus.gain.value = 1.3; bus.connect(comp);
    rev = ac.createConvolver(); rev.buffer = impulse(2.0, 2.6); const wet = ac.createGain(); wet.gain.value = 0.5; rev.connect(wet); wet.connect(comp);
    revIn = ac.createGain(); revIn.gain.value = 1; revIn.connect(rev);
    ambGain = ac.createGain(); ambGain.gain.value = 0; ambGain.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ac = null; }
}
// Called on every click. Only the FIRST call (or a track the browser refused to start) may (re)start music —
// restarting it on each click made the music cut out whenever anything was pressed.
export function unlockAudio() {
  initAudio(); if (ac && ac.state === 'suspended') ac.resume();
  const first = !unlocked; unlocked = true;
  if (wantKind && (first || !cur)) { const k = wantKind; curKind = null; playMusic(k); }
  else if (cur && cur.paused && cur.loop) cur.play().catch(() => {});
}

// ---- voice primitives. `o` = the output node for the sound being built (panner -> bus, plus a reverb send).
let o = null;
// per-effect trim, set from test/browser.audio.mjs measurements so everyday sounds sit together and the big moments stand out without clipping
const TRIM = { bosshorn: 0.55, wave: 0.6, victory: 0.65, defeat: 0.6, boom_meteor: 0.7, bossdie: 0.65, heartbeat: 0.55, hover: 4, open: 6, close: 6, swing: 5, clang: 3, click: 2.2, die: 2.2, beam: 2,
  page: 3.5, shot_archer: 1.7, shot_mage: 1.7, shot_frost: 1.8, speed: 2.5, pause: 2.5, sdie: 2, flame: 1.6, zap: 1.3, boom_poison: 1.5, coin: 1.3, star: 1.5, shot_poison: 1.3, boom_frost: 1.3 };
function out(pan, send, trim = 1) {
  const g = ac.createGain(); g.gain.value = trim; let head = g;
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(bus); head = p; } else g.connect(bus);
  if (send > 0) { const s = ac.createGain(); s.gain.value = send; head.connect(s); s.connect(revIn); }
  return g;
}
const rv = (c) => 1 + (Math.random() - 0.5) * c;
function env(g, t, dur, vol, attack = 0.006) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
function count(node, t, dur) { voices++; node.onended = () => { voices--; }; node.start(t); node.stop(t + dur + 0.03); }
function tone(type, f0, f1, dur, vol = 0.3, delay = 0, attack = 0.006) {
  const t = ac.currentTime + delay, osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(Math.max(20, f0), t); if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, dur, vol, attack); osc.connect(g); g.connect(o); count(osc, t, dur);
}
function noise(dur, vol = 0.3, f0 = 2000, f1 = 300, type = 'lowpass', delay = 0, q = 0.8, attack = 0.005) {
  const t = ac.currentTime + delay, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(Math.max(30, f0), t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  env(g, t, dur, vol, attack); s.connect(fl); fl.connect(g); g.connect(o); voices++; s.onended = () => { voices--; }; s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
}
// two-operator FM: bells, magic, glass
function fm(fc, ratio, index, dur, vol = 0.2, delay = 0) {
  const t = ac.currentTime + delay, c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  c.frequency.setValueAtTime(fc, t); m.frequency.setValueAtTime(fc * ratio, t); mg.gain.setValueAtTime(fc * index, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, fc * index * 0.05), t + dur);
  m.connect(mg); mg.connect(c.frequency); env(g, t, dur, vol, 0.004); c.connect(g); g.connect(o); count(c, t, dur); m.start(t); m.stop(t + dur + 0.03);
}
const thump = (f0, f1, dur, vol, delay = 0) => tone('sine', f0, f1, dur, vol, delay, 0.004);
// a brass-like note: two detuned saws and a low triangle with a slow attack
function horn(f, dur, vol, delay = 0) { tone('sawtooth', f, f, dur, vol, delay, 0.06); tone('sawtooth', f * 1.006, f * 1.006, dur, vol * 0.8, delay, 0.08); tone('triangle', f / 2, f / 2, dur, vol * 0.8, delay, 0.06); }
const arp = (notes, step, dur, vol, type = 'triangle', delay = 0) => notes.forEach((f, i) => tone(type, f, f, dur, vol, delay + i * step));
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

// name: [min ms between plays, reverb send, fn(arg)]
const S = {
  // ---- towers
  shot_archer: [45, 0.05, () => { const p = rv(0.14); noise(0.07, 0.15, 4200 * p, 900, 'bandpass', 0, 1.4); tone('triangle', 470 * p, 230 * p, 0.09, 0.08); tone('sine', 1900 * p, 1500 * p, 0.025, 0.03); }],
  shot_mage: [70, 0.3, () => { const p = rv(0.1); fm(620 * p, 2.01, 1.6, 0.22, 0.1); tone('sine', 1240 * p, 1860 * p, 0.14, 0.035); }],
  shot_cannon: [90, 0.25, () => { const p = rv(0.1); thump(150 * p, 42, 0.26, 0.5); noise(0.24, 0.36, 1300, 80); tone('square', 900, 180, 0.025, 0.1); }],
  shot_frost: [90, 0.3, () => { const p = rv(0.1); fm(1700 * p, 3.5, 0.9, 0.16, 0.06); noise(0.12, 0.06, 8000, 4500, 'highpass'); }],
  shot_poison: [120, 0.1, () => { const p = rv(0.16); tone('sine', 250 * p, 520 * p, 0.09, 0.11); tone('sine', 520 * p, 300 * p, 0.09, 0.08, 0.08); }],
  shot_ballista: [90, 0.15, () => { const p = rv(0.08); noise(0.14, 0.28, 2600, 300, 'bandpass', 0, 1.2); tone('triangle', 170 * p, 62, 0.18, 0.2); thump(95, 50, 0.12, 0.25); }],
  zap: [70, 0.25, () => { const p = rv(0.2); noise(0.14, 0.24, 5200 * p, 1400, 'bandpass', 0, 4); tone('sawtooth', 2200 * p, 160, 0.11, 0.07); noise(0.05, 0.14, 9000, 6000, 'highpass', 0.04); }],
  beam: [110, 0.2, () => { const p = rv(0.06); tone('sine', 880 * p, 1180 * p, 0.14, 0.05); tone('sine', 886 * p, 1190 * p, 0.14, 0.04); }],
  flame: [260, 0.1, () => { noise(0.32, 0.11, 1000 * rv(0.3), 420, 'bandpass', 0, 0.7, 0.05); }],
  smite: [100, 0.5, () => { fm(1320, 2, 1.2, 0.4, 0.12); arp([880, 1320, 1760], 0.03, 0.3, 0.05, 'sine'); noise(0.2, 0.08, 6000, 1500, 'highpass'); }],
  boom_cannon: [70, 0.35, () => { thump(115 * rv(0.12), 32, 0.38, 0.55); noise(0.36, 0.4, 950, 55); noise(0.16, 0.12, 3200, 900, 'bandpass', 0.05); }],
  boom_frost: [80, 0.35, () => { noise(0.26, 0.13, 9000, 3000, 'highpass'); [2100, 2800, 3350].forEach((f, i) => tone('sine', f * rv(0.05), f * 0.8, 0.14, 0.05, i * 0.025)); }],
  boom_poison: [100, 0.2, () => { noise(0.28, 0.16, 760, 280, 'bandpass', 0, 3.5); thump(190, 90, 0.24, 0.14); }],
  boom_fire: [90, 0.3, () => { noise(0.42, 0.3, 1900, 130, 'lowpass', 0, 0.8, 0.02); thump(90, 40, 0.3, 0.25); }],
  meteor_fall: [300, 0.4, () => { tone('sine', 1900, 260, 0.75, 0.09, 0, 0.2); noise(0.75, 0.1, 700, 5200, 'bandpass', 0, 1.2, 0.3); }],
  boom_meteor: [100, 0.7, () => { thump(85, 24, 1.1, 0.75); noise(1.0, 0.7, 2200, 40); tone('sawtooth', 58, 28, 0.7, 0.2); noise(0.5, 0.2, 3500, 600, 'bandpass', 0.08); thump(50, 28, 0.9, 0.3, 0.25); }],
  // ---- combat
  die: [45, 0.05, () => { const p = rv(0.5); tone('square', 330 * p, 85, 0.1, 0.055); noise(0.07, 0.07, 1700, 380); }],
  bossdie: [500, 0.8, () => { noise(1.5, 0.6, 1500, 40); tone('sawtooth', 220, 28, 1.4, 0.35); thump(70, 24, 1.2, 0.6); arp([523, 659, 784, 1047, 1319], 0.12, 0.6, 0.15, 'triangle', 0.55); arp([262, 330, 392], 0.0, 1.2, 0.07, 'sawtooth', 0.6); }],
  sdie: [120, 0.1, () => { tone('square', 220, 80, 0.2, 0.08); noise(0.1, 0.06, 900, 300); }],
  clang: [100, 0.15, () => { const f = 1900 + Math.random() * 600; tone('square', f, f * 0.72, 0.05, 0.03); tone('triangle', f * 1.5, f * 1.48, 0.09, 0.025); noise(0.04, 0.05, 7000, 3500, 'highpass'); }],
  swing: [140, 0.05, () => { noise(0.11, 0.1, 700, 3200, 'bandpass', 0, 1.6, 0.03); }],
  heal: [300, 0.4, () => { arp([620, 930], 0.09, 0.22, 0.06, 'sine'); }],
  summon: [300, 0.5, () => { tone('sawtooth', 110, 220, 0.4, 0.09, 0, 0.1); noise(0.35, 0.07, 500, 1700, 'bandpass'); }],
  warcry: [600, 0.5, () => { tone('sawtooth', 150, 92, 0.75, 0.2, 0, 0.05); tone('sawtooth', 224, 138, 0.75, 0.12, 0, 0.05); noise(0.6, 0.1, 900, 400, 'bandpass', 0, 2); }],
  disable: [300, 0.3, () => { tone('sawtooth', 520, 100, 0.42, 0.13); fm(180, 1.41, 3, 0.3, 0.07); }],
  leak: [200, 0.35, () => { thump(95, 42, 0.35, 0.5); noise(0.2, 0.2, 600, 120); tone('square', 233, 233, 0.16, 0.12, 0.05); tone('square', 175, 175, 0.26, 0.12, 0.2); }],
  heartbeat: [500, 0.1, () => { thump(62, 40, 0.16, 0.5); thump(56, 36, 0.2, 0.4, 0.2); }],
  // ---- economy and progress
  coin: [35, 0.1, (n = 0) => { const f = 525 * PENTA[n % 5] * Math.pow(2, Math.min(2, Math.floor(n / 5))); tone('triangle', f, f, 0.05, 0.085); tone('triangle', f * 1.5, f * 1.5, 0.12, 0.085, 0.045); }],
  buy: [60, 0.15, () => { noise(0.03, 0.12, 8000, 5000, 'highpass'); arp([1319, 1760], 0.06, 0.16, 0.1); }],
  build: [80, 0.2, () => { noise(0.09, 0.26, 900, 220); thump(170, 100, 0.1, 0.25); noise(0.08, 0.22, 800, 200, 'lowpass', 0.11); thump(190, 110, 0.1, 0.22, 0.11); fm(660, 2, 0.8, 0.25, 0.07, 0.2); }],
  upgrade: [80, 0.3, () => { arp([523, 659, 784], 0.065, 0.14, 0.12); noise(0.2, 0.04, 9000, 5000, 'highpass', 0.15); }],
  spec: [80, 0.6, () => { arp([523, 659, 784, 1047, 1319], 0.065, 0.2, 0.12); arp([262, 392], 0, 0.6, 0.05, 'sawtooth'); noise(0.6, 0.07, 9500, 4000, 'highpass', 0.2); }],
  vet: [150, 0.4, (r = 1) => { const b = [392, 440, 523][Math.min(2, r - 1)]; horn(b, 0.14, 0.09); horn(b * 1.25, 0.14, 0.09, 0.11); horn(b * 1.5, 0.3, 0.1, 0.22); }],
  streak: [250, 0.5, (lv = 1) => { const b = 523 * Math.pow(2, (lv - 1) / 6); arp([b, b * 1.25, b * 1.5, b * 2], 0.05, 0.18, 0.11); noise(0.3, 0.05, 9000, 4000, 'highpass', 0.15); if (lv >= 3) horn(b / 2, 0.4, 0.06, 0.05); }],
  waveclear: [600, 0.5, () => { arp([392, 523, 659], 0.09, 0.3, 0.11); noise(0.5, 0.05, 8000, 3000, 'highpass', 0.2, 0.8, 0.02); }],
  flawless: [600, 0.6, () => { arp([659, 784, 988, 1319, 1568], 0.06, 0.28, 0.1, 'sine'); arp([330, 494], 0, 0.7, 0.04, 'triangle'); noise(0.7, 0.05, 10000, 5000, 'highpass', 0.2); }],
  wave: [300, 0.5, () => { thump(100, 45, 0.3, 0.5); thump(100, 45, 0.3, 0.45, 0.22); horn(196, 0.4, 0.1, 0.1); horn(294, 0.7, 0.11, 0.42); }],
  bosshorn: [600, 0.8, () => { horn(73, 1.5, 0.2, 0.3); horn(98, 0.7, 0.2); horn(147, 1.0, 0.16, 0.5); thump(60, 30, 0.8, 0.55); thump(60, 30, 0.8, 0.5, 0.5); }],
  reinforce: [200, 0.4, () => { horn(392, 0.12, 0.09); horn(523, 0.12, 0.09, 0.1); horn(659, 0.26, 0.1, 0.2); }],
  herolevel: [500, 0.5, () => { arp([523, 659, 784, 1047], 0.08, 0.25, 0.1); horn(262, 0.6, 0.06); }],
  star: [100, 0.5, (i = 0) => { const f = 880 * [1, 1.25, 1.5][Math.min(2, i)]; fm(f, 2, 0.7, 0.4, 0.13); noise(0.3, 0.05, 9500, 5000, 'highpass'); }],
  victory: [1000, 0.7, () => { [392, 523, 659, 784, 1047].forEach((f, i) => { horn(f, 0.36, 0.1, i * 0.15); }); arp([1047, 1319, 1568], 0.08, 0.7, 0.08, 'sine', 0.75); thump(65, 30, 0.6, 0.4, 0.6); }],
  defeat: [1000, 0.6, () => { [392, 349, 311, 233].forEach((f, i) => horn(f, 0.55, 0.09, i * 0.32)); thump(55, 28, 1.2, 0.4, 1.0); }],
  // ---- interface
  click: [40, 0, () => { tone('sine', 1000, 760, 0.04, 0.09); noise(0.015, 0.05, 6000, 3000, 'highpass'); }],
  hover: [50, 0, () => { tone('sine', 1500, 1400, 0.02, 0.022); }],
  open: [90, 0.05, () => { noise(0.1, 0.05, 500, 2600, 'bandpass', 0, 1.2, 0.02); }],
  close: [90, 0.05, () => { noise(0.09, 0.04, 2400, 500, 'bandpass', 0, 1.2, 0.01); }],
  deny: [150, 0, () => { tone('square', 165, 150, 0.09, 0.09); tone('square', 124, 110, 0.14, 0.09, 0.09); }],
  speed: [80, 0, (s = 1) => { tone('triangle', 500 * s, 620 * s, 0.07, 0.08); }],
  pause: [150, 0.1, () => { tone('sine', 520, 390, 0.12, 0.07); }],
  page: [120, 0.1, () => { noise(0.16, 0.06, 900, 3500, 'bandpass', 0, 0.9, 0.04); }],
};
const UI = new Set(['click', 'hover', 'open', 'close', 'deny', 'speed', 'pause', 'page', 'buy', 'star', 'victory', 'defeat', 'streak', 'waveclear', 'flawless', 'heartbeat', 'coin', 'herolevel']);
// sfx(name, arg): arg is sound-specific (coin streak step, star index, veteran rank, streak level).
// Set sfx.x to a map x (0-1280) before calling to place the sound in stereo; it is cleared after each call.
export function sfx(name, arg) {
  const x = sfx.x; sfx.x = null;
  if (!ac || !settings.sfx || ac.state !== 'running') return;
  const d = S[name]; if (!d) return;
  const now = performance.now(); if (now - (last[name] || 0) < d[0]) return;
  if (voices > MAX_VOICES && (name.startsWith('shot_') || name === 'die' || name === 'clang' || name === 'hover')) return;   // shed the cheap ones under load
  last[name] = now;
  try { o = out(UI.has(name) || x == null ? 0 : (x / 1280 * 2 - 1) * 0.65, d[1], TRIM[name] || 1); d[2](arg); } catch (e) { /* ignore */ }
}
export const SFX_NAMES = Object.keys(S);
// test hook: play one effect on the current context with no rate limit
export function _render(name, arg) { o = out(0, S[name][1], TRIM[name] || 1); S[name][2](arg); }
export function _reset() { ac = null; voices = 0; }

// ---- ambience: a quiet bed per region so the battlefield is never dead silent. Follows the sound-effects toggle.
const AMB = {
  greenwood: { f: 900, q: 0.4, vol: 0.05, lfo: 0.13, chirp: [2600, 3400], every: [2.5, 7] },
  gloomfen: { f: 420, q: 0.6, vol: 0.06, lfo: 0.09, chirp: [190, 240], every: [3, 8] },
  frostpeak: { f: 1500, q: 1.2, vol: 0.07, lfo: 0.22, chirp: null, every: [9, 9] },
  ashlands: { f: 140, q: 0.7, vol: 0.1, lfo: 0.07, chirp: [70, 95], every: [4, 9] },
  dreadmarch: { f: 220, q: 2.5, vol: 0.07, lfo: 0.05, chirp: [110, 117], every: [5, 10] },
};
export function setAmbience(kind) {
  if (!ac || kind === ambKind) return; ambKind = kind;
  const t = ac.currentTime; ambGain.gain.cancelScheduledValues(t); ambGain.gain.setTargetAtTime(0, t, 0.3);
  if (ambNodes) { const old = ambNodes; setTimeout(() => { try { old.s.stop(); old.l.stop(); } catch (e) { /* already stopped */ } }, 1500); ambNodes = null; }
  clearTimeout(ambTimer);
  const a = AMB[kind]; if (!a || !settings.sfx) return;
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = a.f; fl.Q.value = a.q; g.gain.value = 0.6; l.frequency.value = a.lfo; lg.gain.value = 0.35;
  l.connect(lg); lg.connect(g.gain); s.connect(fl); fl.connect(g); g.connect(ambGain); s.start(); l.start(); ambNodes = { s, l };
  ambGain.gain.setTargetAtTime(a.vol, t + 0.3, 1.2);
  const chirp = () => {
    if (ambKind !== kind) return;
    if (a.chirp && settings.sfx && ac.state === 'running') {
      o = out((Math.random() * 2 - 1) * 0.8, 0.6); const f = a.chirp[0] + Math.random() * (a.chirp[1] - a.chirp[0]);
      if (kind === 'greenwood') { const n = 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) tone('sine', f, f * (1.1 + Math.random() * 0.2), 0.07, 0.012, i * 0.11); }   // bird
      else if (kind === 'gloomfen') { tone('square', f, f * 0.9, 0.12, 0.012); tone('square', f, f * 0.9, 0.12, 0.012, 0.2); }                                                      // frog
      else tone('sine', f, f * 0.8, 1.6, 0.03, 0, 0.5);                                                                                                                              // distant rumble / moan
    }
    ambTimer = setTimeout(chirp, (a.every[0] + Math.random() * (a.every[1] - a.every[0])) * 1000);
  };
  ambTimer = setTimeout(chirp, 2000);
}
export function setSfxOn(on) { settings.sfx = on; if (!on) setAmbience(null); }

// ---- music: files are optional. music/tracks.json slots: title, map, battle (bright biomes), battle_dark (swamp + ash), boss, victory, defeat
export async function loadTracks() { try { const r = await fetch('music/tracks.json', { cache: 'no-cache' }); if (r.ok) tracks = { ...tracks, ...(await r.json()) }; } catch (e) { /* no music yet */ } }
const target = () => (settings.music ? MUSIC_VOL * (performance.now() < duckT ? 0.35 : 1) : 0);
function fade(a, to, ms, then) {
  clearInterval(a._f); const from = a.volume, t0 = performance.now();
  a._f = setInterval(() => { const u = Math.min(1, (performance.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * u)); if (u >= 1) { clearInterval(a._f); if (then) then(); } }, 40);
}
export function playMusic(kind) {
  wantKind = kind;
  if (curKind === kind && cur) { fade(cur, target(), 300); return; }
  // same track list as what is already playing (e.g. title -> map share one theme): keep it running, do not restart
  const keep = cur ? { audio: cur, list: curList } : null; cur = null;
  curKind = kind;
  const list = (tracks[kind] && tracks[kind].length ? tracks[kind] : kind === 'boss' || kind === 'battle_dark' ? tracks.battle : kind === 'map' ? tracks.title : []) || [];
  const drop = (k) => fade(k.audio, 0, 600, () => k.audio.pause());
  if (!list.length || !unlocked) { if (keep) drop(keep); return; }
  if (keep && keep.list === list && !keep.audio.ended) { cur = keep.audio; fade(cur, target(), 300); if (cur.paused) cur.play().catch(() => {}); return; }
  if (keep) drop(keep);
  const a = new Audio('music/' + list[(Math.random() * list.length) | 0]);
  a.loop = kind !== 'victory' && kind !== 'defeat'; a.volume = 0; a.play().catch(() => {}); cur = a; curList = list; fade(a, target(), kind === 'victory' || kind === 'defeat' ? 150 : 900);
}
// Pull the music down for a moment so a big sound (boss horn, fanfare) reads clearly.
export function duck(ms = 1200) { duckT = performance.now() + ms; if (cur) { fade(cur, target(), 120); setTimeout(() => { if (cur) fade(cur, target(), 500); }, ms + 20); } }
export const hasTrack = (kind) => !!(tracks[kind] && tracks[kind].length);
export function setMusicOn(on) { settings.music = on; if (cur) fade(cur, target(), 200); }
