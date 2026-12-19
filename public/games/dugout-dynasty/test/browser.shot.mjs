// Headless screenshots + smoke.  Needs a static server on :8098 and puppeteer-core (PPT_DIR), libasound on LD_LIBRARY_PATH (WSL).
// node test/browser.shot.mjs <outdir>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.';
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto('http://127.0.0.1:8098/index.html?fresh=1', { waitUntil: 'networkidle0' }); await sleep(600); await shot('01_title');
await page.click('#t-new'); await sleep(200); await shot('02_new');
await page.click('#n-go'); await sleep(300); await shot('03_welcome');
await page.click('#modalbox .btn'); await sleep(200); await shot('04_hub');
await page.click('#tabs [data-k=market]'); await sleep(100); await shot('05_market');
await page.click('#tabs [data-k=table]'); await sleep(100); await shot('06_table');
await page.click('#tabs [data-k=cups]'); await sleep(100); await shot('07_cups');
await page.click('#go'); await sleep(2600); await shot('08_match_start');
const info = await page.evaluate(() => ({ phase: window.__dd.match.phase, userBatting: window.__dd.match.userBatting }));
console.log('match', JSON.stringify(info));
// play a few pitches whichever side we are on
for (let i = 0; i < 40; i++) {
  const st = await page.evaluate(() => { const m = window.__dd.match; return m ? { phase: m.phase, ub: m.userBatting, pt: m.pitchT, fm: m.pitch?.flightMs } : null; });
  if (!st) break;
  if (st.phase === 'aim') { await page.mouse.click(640 + (i % 3 - 1) * 40, 400); await sleep(250); if (i === 0) await shot('09_meter'); await page.mouse.click(640, 300); await sleep(500); if (i === 0) await shot('10_windup'); }
  else if (st.phase === 'flight' && st.ub && st.pt > st.fm - 120) { await page.mouse.click(640, 380); await sleep(60); await shot('11_swing_' + i); }
  else if (st.phase === 'flight' && i % 5 === 0) await shot('12_flight_' + i);
  else if (st.phase === 'field') { await shot('13_field_' + i); await sleep(700); await shot('13_field_b_' + i); }
  await sleep(120);
}
await shot('14_later');
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
await browser.close();
