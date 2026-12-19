// Frame-by-frame look at batting, pitching and a play in the field.   node test/browser.swing.mjs <outdir>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.';
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') }); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto('http://127.0.0.1:8098/index.html?fresh=1', { waitUntil: 'networkidle0' });
await page.click('#t-new'); await sleep(100); await page.click('#n-go'); await sleep(200); await page.click('#modalbox .btn'); await sleep(100);
await page.click('#go'); await sleep(200);
const step = (dt, n = 1) => page.evaluate((dt, n) => { const m = window.__dd.match; for (let i = 0; i < n; i++) m.update(dt); m.draw(); return { phase: m.phase, t: m.pitch?.t, T: m.pitch?.T, done: m.P?.done }; }, dt, n);
const side = (bat) => page.evaluate((bat) => { const m = window.__dd.match, g = m.g; m.paused = true; g.half = bat ? m.us : 1 - m.us; g.outs = 0; g.balls = 0; g.strikes = 0; m.view = m.snap(); m.startPA(true); document.getElementById('banner').className = ''; }, bat);
// ---- we bat ----
await side(true); let st;
do { st = await step(0.02); } while (st.phase !== 'windup'); await shot('a1_ready'); await step(0.02, 20); await shot('a2_windup');
do { st = await step(0.01); } while (st.phase !== 'flight'); await step(0.01, 25); await shot('a3_flight');
do { st = await step(0.004); } while (st.phase === 'flight' && st.t < st.T - 0.125);
await page.evaluate(() => { const m = window.__dd.match, p = m.pitch, DU = window.__dd.DU; const rem = p.T - p.t; m.ox = Math.max(-7, Math.min(7, p.x + p.vx * rem - DU.sweetX(m.curBatter, 0))); m.swing(); m.draw(); });
await shot('a4_swing0'); await step(0.03, 2); await shot('a5_swing1'); await step(0.03, 2); await shot('a6_contact'); st = await step(0.03, 3); await shot('a7_after');
for (let i = 0; i < 8 && st.phase !== 'ready'; i++) { st = await step(0.05, 12); await shot('a8_play' + i); if (st.phase === 'playresult') break; }
// ---- we pitch (computer fields for us so the play runs by itself) ----
await page.evaluate(() => { window.__dd.S.settings.autoField = true; }); await side(false);
await step(0.02, 20); await shot('b1_ready');
await page.evaluate(() => { const m = window.__dd.match; m.input.keys.arrowright = true; }); await step(0.02, 10); await page.evaluate(() => { const m = window.__dd.match; m.input.keys.arrowright = false; m.input.edges.a = true; });
do { st = await step(0.02); } while (st.phase !== 'flight'); await page.evaluate(() => { window.__dd.match.input.keys.arrowleft = true; }); await step(0.01, 30); await shot('b2_steer');
for (let k = 0; k < 12; k++) {
  do { st = await step(0.02); } while (['flight', 'call', 'contact'].includes(st.phase));
  if (st.phase === 'field') break;
  await page.evaluate(() => { const m = window.__dd.match; m.px0 = 0; m.input.keys.arrowleft = false; m.input.edges.a = true; }); await step(0.02, 15); await page.evaluate(() => { window.__dd.match.input.edges.a = true; });
  do { st = await step(0.02); } while (st.phase === 'ready' || st.phase === 'windup' || st.phase === 'change' || st.phase === 'playresult');
}
for (let i = 0; i < 8; i++) { st = await step(0.05, 10); await shot('b3_field' + i); if (st.phase !== 'field') break; }
console.log('end phase', st.phase); console.log(errors.length ? errors.join('\n') : 'no page errors'); await browser.close();
