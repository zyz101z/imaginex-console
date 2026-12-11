// iPad-style touch test: tap a site, tap a tower card (selects), tap again (builds); tap spell then tap road; layout at 1024x768.
//   node test/browser.touch.mjs <outdir>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.'; const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1024, height: 768, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto('http://127.0.0.1:8097/index.html?fresh=1&level=0', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world);
// stage -> screen coordinates (the stage is letterboxed + scaled)
const toScreen = (x, y) => page.evaluate((x, y) => { const r = document.querySelector('#stage').getBoundingClientRect(); const s = r.width / 1280; return { x: r.left + x * s, y: r.top + y * s }; }, x, y);
const plot = await page.evaluate(() => { const p = window.__eh.world.plots[4]; return { x: p.x, y: p.y }; });
let p = await toScreen(plot.x, plot.y); await page.touchscreen.tap(p.x, p.y); await wait(250);
ok(await page.evaluate(() => document.querySelector('#popup').classList.contains('on')), 'tap opens build popup');
const card = await (await page.$('.tc[data-id="cannon"]')).boundingBox();
await page.touchscreen.tap(card.x + card.width / 2, card.y + card.height / 2); await wait(200);
ok(await page.evaluate(() => window.__eh.world.towers.length === 0 && document.querySelector('.tc.sel')?.dataset.id === 'cannon'), 'first tap selects (shows info), does not build');
await page.screenshot({ path: path.join(out, 't1_touch_popup.png') });
await page.touchscreen.tap(card.x + card.width / 2, card.y + card.height / 2); await wait(200);
ok(await page.evaluate(() => window.__eh.world.towers.length === 1 && window.__eh.world.towers[0].id === 'cannon'), 'second tap builds');
const wb = await (await page.$('#wavebtn')).boundingBox(); await page.touchscreen.tap(wb.x + 30, wb.y + 20); await wait(200);
ok(await page.evaluate(() => window.__eh.world.state === 'run'), 'tap starts the wave');
await page.evaluate(() => { const w = window.__eh.world; for (let i = 0; i < 600; i++) w.step(1 / 60); w.events.length = 0; });
const sp = await (await page.$('.spell[data-id="meteor"]')).boundingBox(); await page.touchscreen.tap(sp.x + 20, sp.y + 20); await wait(150);
const e = await page.evaluate(() => { const e = window.__eh.world.enemies[0]; return { x: e.x, y: e.y }; }); p = await toScreen(e.x, e.y); await page.touchscreen.tap(p.x, p.y); await wait(150);
ok(await page.evaluate(() => window.__eh.world.spellCd.meteor > 0), 'tap-to-aim meteor');
const boxes = await page.evaluate(() => ['#wavebtn', '.spell', '#b-pause', '#b-speed'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return Math.min(r.width, r.height); }));
ok(boxes.every((b) => b >= 30), 'touch targets >= 30 css px: ' + boxes.map((b) => Math.round(b)));
await page.screenshot({ path: path.join(out, 't2_touch_battle.png') });
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? errors.join('\n') : 'no page errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
