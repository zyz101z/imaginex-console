// Screenshot a level with every mastery built (art + scale review).  node test/browser.masteries.mjs <out.png> [level]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 }); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
await page.goto('http://127.0.0.1:8097/index.html?level=' + (process.argv[3] || 10), { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world);
await page.evaluate(() => { const w = window.__eh.world; w.unlock = 99; w.gold = 1e6; const ids = Object.keys(window.__eh.TOWERS); w.plots.forEach((p, i) => { const id = ids[(i >> 1) % ids.length]; w.build(i, id); w.upgrade(i); w.upgrade(i); if (i < 20) w.specialize(i, i & 1); }); w.callWave(); for (let i = 0; i < 60 * 25; i++) { w.step(1 / 60); if (i % 30 === 0) w.events.length = 0; } });
// soak: let the real render loop run every effect for a few seconds at 3x
await page.keyboard.press('f'); await page.keyboard.press('f'); await page.evaluate(() => { const w = window.__eh.world; setInterval(() => { if (w.canCallWave()) w.callWave(); }, 300); });
await new Promise((r) => setTimeout(r, 7000)); await page.screenshot({ path: process.argv[2] });
const st = await page.evaluate(() => { const w = window.__eh.world, R = window.__eh.R; return { wave: w.wave, enemies: w.enemies.length, parts: R.parts.length, fx: R.fx.length, decals: R.decals.length, hero: !!w.hero }; });
console.log(JSON.stringify(st), errors.length ? 'ERRORS: ' + errors.slice(0, 5).join(' | ') : 'no errors'); await browser.close(); process.exit(errors.length ? 1 : 0);
