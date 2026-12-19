// Procedural sound effects (Web Audio) plus optional music files listed in music/tracks.json.
let ac = null, master = null, noiseBuf = null, crowdGain = null, enabled = true, musicOn = true;
let tracks = {}, musicEl = null, musicSlot = '';
function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = 0.7;
    const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
export function unlock() { ctx(); }
export function setEnabled(v) { enabled = v; if (crowdGain) crowdGain.gain.value = bedGain(); }
export function setMusic(v) { musicOn = v; if (musicEl) { if (v) musicEl.play().catch(() => {}); else musicEl.pause(); } }
function tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, slide = 0, attack = 0.005 } = {}) {
  const a = ctx(); if (!a || !enabled) return; const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, { vol = 0.3, at = 0, freq = 1200, q = 1, type = 'bandpass', slide = 0, attack = 0.004 } = {}) {
  const a = ctx(); if (!a || !enabled) return; const t = a.currentTime + at;
  const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  const g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
export const sfx = {
  click: () => tone(660, 0.06, { type: 'triangle', vol: 0.12 }),
  crack: (q = 1) => { noise(0.07, { vol: 0.5 + q * 0.3, freq: 2600, q: 0.7 }); tone(880 + q * 500, 0.09, { type: 'square', vol: 0.12 + q * 0.1, slide: -500 }); tone(180, 0.12, { vol: 0.3 * q, slide: -90 }); },
  foul: () => { noise(0.05, { vol: 0.35, freq: 3200, q: 1 }); tone(1500, 0.05, { type: 'square', vol: 0.06, slide: -600 }); },
  whoosh: () => noise(0.2, { vol: 0.22, freq: 500, slide: 1800, q: 1.4, attack: 0.05 }),
  pop: () => { noise(0.06, { vol: 0.5, freq: 900, q: 0.8 }); tone(140, 0.1, { vol: 0.3, slide: -60 }); },
  throwBall: () => noise(0.12, { vol: 0.1, freq: 900, slide: 1200, q: 2, attack: 0.03 }),
  strike: () => { tone(220, 0.16, { type: 'sawtooth', vol: 0.16, slide: 80 }); tone(330, 0.22, { type: 'sawtooth', vol: 0.14, at: 0.12, slide: -60 }); },
  ball: () => tone(180, 0.18, { type: 'sawtooth', vol: 0.1, slide: -30 }),
  out: () => { tone(300, 0.12, { type: 'square', vol: 0.12 }); tone(200, 0.25, { type: 'square', vol: 0.12, at: 0.12 }); },
  safe: () => { tone(400, 0.1, { type: 'square', vol: 0.1 }); tone(600, 0.2, { type: 'square', vol: 0.1, at: 0.1 }); },
  cheer: (big = 1) => { const k = 0.45 + 0.55 * crowdLevel; noise(1.6 + big, { vol: (0.16 + big * 0.1) * k, freq: 1100, q: 0.4, attack: 0.25 }); noise(1.2 + big, { vol: (0.08 + big * 0.05) * k, freq: 2600, q: 0.6, attack: 0.4 }); },   // a handful of people at the sandlot, a full house in the Legends League
  groan: () => noise(1.1, { vol: 0.12, freq: 380, q: 0.7, attack: 0.2, slide: -150 }),
  thud: () => { tone(90, 0.2, { vol: 0.4, slide: -40 }); noise(0.08, { vol: 0.2, freq: 300 }); },
  cash: () => { for (let i = 0; i < 4; i++) tone(1300 + i * 260, 0.12, { type: 'triangle', vol: 0.12, at: i * 0.045 }); },
  upgrade: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.15, at: i * 0.06 })); },
  deny: () => tone(150, 0.18, { type: 'square', vol: 0.1 }),
  meter: (good) => tone(good ? 990 : 420, 0.08, { type: 'triangle', vol: 0.14 }),
  // the old ballpark organ
  charge: () => { [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, i === 5 ? 0.4 : 0.13, { type: 'square', vol: 0.07, at: [0, 0.14, 0.28, 0.42, 0.62, 0.76][i] })); },
  organ: (n = 0) => { const riffs = [[262, 330, 392, 523], [392, 349, 330, 294, 262], [330, 392, 440, 392, 523], [523, 494, 523, 587, 523]]; riffs[n % riffs.length].forEach((f, i) => { tone(f, 0.16, { type: 'square', vol: 0.05, at: i * 0.17 }); tone(f * 2, 0.16, { type: 'sine', vol: 0.03, at: i * 0.17 }); }); },
  homer: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, { type: 'square', vol: 0.08, at: i * 0.11 })); },
  firework: () => { noise(0.5, { vol: 0.25, freq: 500, q: 0.5, slide: -300 }); tone(1800, 0.3, { vol: 0.05, slide: -1200 }); },
  win: () => { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.14, at: i * 0.12 })); },
  lose: () => { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.12, at: i * 0.2 })); },
};
// A low murmur under the game, only where there is a crowd (level 0..1 from the ballpark; the sandlot has none).
// It used to be a steady band of hiss, which the user heard as running water (2026-12-19): now it is dark (low-passed),
// far quieter, and it swells and fades slowly so it never sits there as a constant tone.
let crowdLevel = 0;
const bedGain = () => (enabled ? 0.016 * crowdLevel : 0);
export function crowd(level) {
  const a = ctx(); if (!a) return;
  if (crowdGain) { for (const n of crowdGain._nodes) { try { n.stop(); } catch (e) { /* already stopped */ } } crowdGain.disconnect(); crowdGain = null; }
  crowdLevel = Math.max(0, Math.min(1, +level || 0)); if (!crowdLevel) return;
  const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = 0.6;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 0.2;
  const swell = a.createGain(); swell.gain.value = 0.6; crowdGain = a.createGain(); crowdGain.gain.value = bedGain();
  const nodes = [s];
  for (const [hz, depth] of [[0.11, 0.25], [0.29, 0.15]]) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g); g.connect(swell.gain); o.start(); nodes.push(o); }
  s.connect(f); f.connect(swell); swell.connect(crowdGain); crowdGain.connect(master); s.start(); crowdGain._nodes = nodes;
}
export async function loadTracks() { try { const r = await fetch('music/tracks.json', { cache: 'no-cache' }); if (r.ok) tracks = await r.json(); } catch (e) { tracks = {}; } }
export function music(slot) {
  if (slot === musicSlot) return; musicSlot = slot;
  if (musicEl) { musicEl.pause(); musicEl = null; }
  const list = tracks[slot] || []; if (!list.length) return;
  musicEl = new Audio('music/' + list[Math.floor(Math.random() * list.length)]); musicEl.loop = true; musicEl.volume = slot === 'game' ? 0.25 : 0.45;
  if (musicOn) musicEl.play().catch(() => {});
}
