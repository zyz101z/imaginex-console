// Procedural WebAudio SFX + optional music tracks (drop mp3s in music/ and list them in music/tracks.json).
let ac = null, master = null, sfxGain = null, noiseBuf = null;
const last = {};
export const settings = { sfx: true, music: true };
let tracks = { title: [], map: [], battle: [], battle_dark: [], boss: [], victory: [], defeat: [] };
let cur = null, curList = null, curKind = null, unlocked = false, wantKind = null;

export function initAudio() {
  if (ac) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    sfxGain = ac.createGain(); sfxGain.gain.value = 0.5; sfxGain.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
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

function tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.3, f0 = 2000, f1 = 300, type = 'lowpass', delay = 0, q = 0.8) {
  const t = ac.currentTime + delay, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(sfxGain); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
const S = {
  shot_archer: [45, () => { noise(0.07, 0.16, 5000, 1500, 'bandpass'); tone('triangle', 520, 300, 0.07, 0.07); }],
  shot_mage: [70, () => { tone('sine', 700, 1300, 0.16, 0.1); tone('triangle', 1400, 900, 0.12, 0.05); }],
  shot_cannon: [90, () => { noise(0.22, 0.4, 900, 90); tone('sine', 130, 45, 0.22, 0.35); }],
  shot_frost: [90, () => { tone('sine', 1500, 2300, 0.14, 0.07); noise(0.12, 0.08, 7000, 4000, 'highpass'); }],
  shot_poison: [120, () => { tone('sine', 300, 520, 0.14, 0.1); }],
  shot_ballista: [90, () => { noise(0.12, 0.3, 3000, 400, 'bandpass'); tone('square', 180, 70, 0.14, 0.12); }],
  zap: [70, () => { noise(0.13, 0.26, 6000, 1200, 'bandpass', 0, 3); tone('sawtooth', 1700, 200, 0.12, 0.08); }],
  beam: [110, () => { tone('sine', 900, 1100, 0.13, 0.06); }],
  flame: [260, () => { noise(0.3, 0.12, 1200, 500, 'bandpass'); }],
  smite: [100, () => { tone('sine', 1300, 500, 0.3, 0.16); noise(0.2, 0.12, 5000, 1000, 'highpass'); }],
  boom_cannon: [70, () => { noise(0.3, 0.42, 700, 60); tone('sine', 100, 38, 0.3, 0.4); }],
  boom_frost: [80, () => { noise(0.22, 0.14, 8000, 2500, 'highpass'); tone('sine', 1900, 900, 0.2, 0.07); }],
  boom_poison: [100, () => { noise(0.3, 0.16, 900, 300, 'bandpass', 0, 4); tone('sine', 200, 120, 0.25, 0.1); }],
  boom_fire: [90, () => { noise(0.35, 0.3, 1500, 120); }],
  boom_meteor: [100, () => { noise(0.9, 0.7, 1800, 40); tone('sine', 90, 28, 0.9, 0.6); tone('sawtooth', 60, 30, 0.6, 0.2); }],
  die: [50, () => { tone('square', 300 + Math.random() * 120, 90, 0.11, 0.07); noise(0.08, 0.08, 1500, 400); }],
  bossdie: [500, () => { noise(1.4, 0.6, 1400, 40); tone('sawtooth', 220, 30, 1.3, 0.35); [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.5, 0.16, 0.5 + i * 0.12)); }],
  sdie: [120, () => { tone('square', 220, 80, 0.2, 0.08); }],
  clang: [110, () => { tone('square', 1900 + Math.random() * 500, 1300, 0.05, 0.035); noise(0.04, 0.05, 6000, 3000, 'highpass'); }],
  heal: [300, () => { tone('sine', 620, 930, 0.25, 0.07); }],
  summon: [300, () => { tone('sawtooth', 110, 220, 0.35, 0.09); noise(0.3, 0.07, 500, 1500, 'bandpass'); }],
  warcry: [600, () => { tone('sawtooth', 140, 95, 0.7, 0.22); tone('sawtooth', 210, 140, 0.7, 0.12); }],
  disable: [300, () => { tone('sawtooth', 500, 110, 0.4, 0.14); }],
  leak: [200, () => { tone('square', 200, 130, 0.3, 0.2); tone('square', 150, 90, 0.4, 0.2, 0.12); }],
  coin: [60, () => { tone('triangle', 1250, 1250, 0.06, 0.1); tone('triangle', 1880, 1880, 0.14, 0.1, 0.06); }],
  build: [80, () => { noise(0.1, 0.25, 900, 250); tone('square', 170, 120, 0.09, 0.12); tone('square', 230, 170, 0.09, 0.1, 0.1); }],
  upgrade: [80, () => { [520, 660, 780].forEach((f, i) => tone('triangle', f, f, 0.12, 0.12, i * 0.07)); }],
  spec: [80, () => { [520, 660, 780, 1040, 1320].forEach((f, i) => tone('triangle', f, f, 0.16, 0.13, i * 0.07)); noise(0.5, 0.08, 9000, 4000, 'highpass', 0.2); }],
  wave: [300, () => { tone('sawtooth', 196, 196, 0.35, 0.16); tone('sawtooth', 294, 294, 0.6, 0.16, 0.3); }],
  bosshorn: [600, () => { tone('sawtooth', 98, 98, 0.6, 0.26); tone('sawtooth', 147, 147, 0.9, 0.24, 0.5); tone('sawtooth', 73, 73, 1.4, 0.2, 0.5); }],
  reinforce: [200, () => { tone('triangle', 392, 392, 0.12, 0.14); tone('triangle', 523, 523, 0.12, 0.14, 0.1); tone('triangle', 659, 659, 0.22, 0.14, 0.2); }],
  click: [40, () => { tone('triangle', 900, 700, 0.05, 0.1); }],
  deny: [150, () => { tone('square', 160, 110, 0.14, 0.12); }],
  star: [100, () => { tone('triangle', 880, 1320, 0.25, 0.16); noise(0.25, 0.06, 9000, 5000, 'highpass'); }],
  victory: [1000, () => { [392, 523, 659, 784, 1047].forEach((f, i) => { tone('triangle', f, f, 0.32, 0.2, i * 0.15); tone('sawtooth', f / 2, f / 2, 0.32, 0.06, i * 0.15); }); }],
  defeat: [1000, () => { [392, 349, 311, 233].forEach((f, i) => tone('sawtooth', f, f * 0.97, 0.5, 0.13, i * 0.3)); }],
};
export function sfx(name) {
  if (!ac || !settings.sfx || ac.state !== 'running') return;
  const d = S[name]; if (!d) return;
  const now = performance.now(); if (now - (last[name] || 0) < d[0]) return; last[name] = now;
  try { d[1](); } catch (e) { /* ignore */ }
}

// ---- music: files are optional. music/tracks.json slots: title, map, battle (bright biomes), battle_dark (swamp + ash), boss, victory, defeat
export async function loadTracks() { try { const r = await fetch('music/tracks.json', { cache: 'no-cache' }); if (r.ok) tracks = { ...tracks, ...(await r.json()) }; } catch (e) { /* no music yet */ } }
export function playMusic(kind) {
  wantKind = kind;
  if (curKind === kind && cur) { cur.volume = settings.music ? 0.45 : 0; return; }
  // same track list as what is already playing (e.g. title -> map share one theme): keep it running, do not restart
  const keep = cur ? { audio: cur, list: curList } : null; cur = null;
  curKind = kind;
  const list = (tracks[kind] && tracks[kind].length ? tracks[kind] : kind === 'boss' || kind === 'battle_dark' ? tracks.battle : kind === 'map' ? tracks.title : []) || [];
  if (!list.length || !unlocked) { if (keep) keep.audio.pause(); return; }
  if (keep && keep.list === list && !keep.audio.ended) { cur = keep.audio; cur.volume = settings.music ? 0.45 : 0; if (cur.paused) cur.play().catch(() => {}); return; }
  if (keep) keep.audio.pause();
  const a = new Audio('music/' + list[(Math.random() * list.length) | 0]);
  a.loop = kind !== 'victory' && kind !== 'defeat'; a.volume = settings.music ? 0.45 : 0; a.play().catch(() => {}); cur = a; curList = list;
}
export const hasTrack = (kind) => !!(tracks[kind] && tracks[kind].length);
export function setMusicOn(on) { settings.music = on; if (cur) cur.volume = on ? 0.45 : 0; }
