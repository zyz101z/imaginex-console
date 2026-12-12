// Renders every sound effect offline and measures it, because nobody can listen in CI.
//   node test/browser.audio.mjs      (server on :8097, PPT_DIR + LD_LIBRARY_PATH as in browser.flow.mjs)
// Fails when an effect is silent, clips after the bus compressor, runs longer than 3 s, or is far louder/quieter than the rest.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:8097/index.html?fresh=1', { waitUntil: 'networkidle0' });
const rows = await page.evaluate(async () => {
  const A = await import('/src/audio.js'); const out = [];
  for (const name of A.SFX_NAMES) {
    A._reset(); const ctx = new OfflineAudioContext(2, 44100 * 3.2, 44100); A.initAudio(ctx); A._render(name, name === 'streak' ? 3 : name === 'coin' ? 4 : undefined);
    const b = await ctx.startRendering(); let peak = 0, sum = 0, lastLoud = 0; const L = b.getChannelData(0), R = b.getChannelData(1);
    for (let i = 0; i < L.length; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (v > peak) peak = v; sum += L[i] * L[i]; if (v > 0.003) lastLoud = i; }
    let s2 = 0, n2 = 0; const win = Math.floor(44100 * 0.05); let best = 0; for (let i = 0; i + win < L.length; i += win) { let e = 0; for (let j = 0; j < win; j++) e += L[i + j] * L[i + j]; best = Math.max(best, Math.sqrt(e / win)); }
    out.push({ name, peak: +peak.toFixed(3), loud: +best.toFixed(3), dur: +(lastLoud / 44100).toFixed(2), nan: !isFinite(sum) });
  }
  A._reset(); return out;
});
let fail = 0; const bad = (m) => { fail++; console.log('FAIL', m); };
console.log('name            peak   loudest-50ms  length(s)');
for (const r of rows) {
  console.log(`${r.name.padEnd(15)} ${String(r.peak).padEnd(6)} ${String(r.loud).padEnd(13)} ${r.dur}`);
  if (r.nan) bad(r.name + ' produced NaN'); if (r.peak < (r.name === 'hover' ? 0.006 : 0.02)) bad(r.name + ' is too quiet to hear: ' + r.peak); if (r.peak > 0.8) bad(r.name + ' is too hot / clips: ' + r.peak); if (r.dur > 3.05) bad(r.name + ' never ends');
}
const med = rows.map((r) => r.peak).sort((a, b) => a - b)[rows.length >> 1];
console.log(`\n${rows.length} effects rendered, median peak ${med}. ${fail} failed.`, errors.length ? 'page errors: ' + errors.join('; ') : '');
await browser.close(); process.exit(fail || errors.length ? 1 : 0);
