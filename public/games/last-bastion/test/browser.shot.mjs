// Headless-Chrome smoke + screenshots.  Needs: a static server on :8097 serving this folder, puppeteer-core resolvable,
// LD_LIBRARY_PATH pointing at a dir with libasound.so.2 (WSL).   node test/browser.shot.mjs <outdir> [level] [seconds]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.', level = +(process.argv[3] || 0), secs = +(process.argv[4] || 45);
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const exe = path.join(root, ver, 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('reqfail: ' + r.url())); page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
const base = 'http://127.0.0.1:8097/index.html';
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
await page.goto(base, { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh); await new Promise((r) => setTimeout(r, 400)); await shot('01_title');
await page.click('#b-play'); await new Promise((r) => setTimeout(r, 300)); await shot('02_map');
await page.evaluate(() => document.querySelector('.node').click()); await new Promise((r) => setTimeout(r, 300)); await shot('03_card');
await page.goto(base + '?level=' + level, { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world); await new Promise((r) => setTimeout(r, 500)); await shot('04_level_start');
// open a build popup with a real click
const p0 = await page.evaluate(() => { const p = window.__eh.world.plots[3]; return { x: p.x, y: p.y }; });
await page.mouse.move(p0.x, p0.y); await page.mouse.click(p0.x, p0.y); await new Promise((r) => setTimeout(r, 300)); await shot('05_build_popup');
await page.evaluate(() => document.querySelector('.tc').click()); await new Promise((r) => setTimeout(r, 200));
// let the bot-ish script fill plots, then run the sim fast
await page.evaluate((secs) => {
  const w = window.__eh.world; w.gold = 99999; const ids = Object.keys(window.__eh.TOWERS).filter((id) => w.canBuild(id));
  w.plots.forEach((p, i) => { if (!p.tower) w.build(i, ids[i % ids.length]); if (i % 2) { w.upgrade(i); w.upgrade(i); if (i % 4 === 1) w.specialize(i, 0); } });
  w.gold = 300; w.callWave(); for (let i = 0; i < secs * 60; i++) { w.step(1 / 60); if (i % 30 === 0) w.events.length = 0; if (w.canCallWave() && w.enemies.length < 12) w.callWave(); }
}, secs);
await new Promise((r) => setTimeout(r, 900)); await shot('06_battle');
const tp = await page.evaluate(() => { const p = window.__eh.world.plots[1]; return { x: p.x, y: p.y - 20 }; });
await page.mouse.click(tp.x, tp.y); await new Promise((r) => setTimeout(r, 300)); await shot('07_tower_popup');
const info = await page.evaluate(() => { const w = window.__eh.world; return { state: w.state, wave: w.wave, lives: w.lives, enemies: w.enemies.length, towers: w.towers.length, kills: w.stats.kills }; });
console.log(JSON.stringify(info)); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
