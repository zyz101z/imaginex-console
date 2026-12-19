// iPad emulation: the on-screen stick and A button pitch, slide the batter and swing.   node test/browser.touch.mjs <outdir>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.';
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1024, height: 768, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : (fail++, console.log('FAIL', m)); };
const tapSel = async (sel) => { const b = await (await page.$(sel)).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const stageXY = (x, y) => page.evaluate((x, y) => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.left + (x * r.width) / 1280, r.top + (y * r.height) / 720]; }, x, y);
await page.goto('http://127.0.0.1:8098/index.html?fresh=1', { waitUntil: 'networkidle0' });
await tapSel('#t-new'); await sleep(150); await tapSel('#n-go'); await sleep(200); await tapSel('#modalbox .btn'); await sleep(150);
const fits = await page.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return r.width <= innerWidth + 1 && r.height <= innerHeight + 1; }); check(fits, 'stage fits an iPad screen');
const small = await page.evaluate(() => [...document.querySelectorAll('#tab .up')].slice(0, 5).map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
console.log('train button size on screen (px):', JSON.stringify(small[0]));
await tapSel('#tab [data-up]'); await sleep(100); check(await page.evaluate(() => window.__dd.S.money < 500), 'tap trains a player');
await tapSel('#go'); await sleep(300);
check(await page.evaluate(() => getComputedStyle(document.getElementById('touch')).display !== 'none'), 'touch pad shows on a touch screen');
const center = async (sel) => { const b = await (await page.$(sel)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b.width]; };
const force = (bat) => page.evaluate((bat) => { const m = window.__dd.match, g = m.g; g.half = bat ? m.us : 1 - m.us; g.outs = 0; g.balls = 0; g.strikes = 0; m.view = m.snap(); m.startPA(true); }, bat);
const ph = () => page.evaluate(() => { const m = window.__dd.match; return m && { phase: m.phase, ub: m.userBatting, swing: m.swingStart != null, px0: m.px0, ox: m.ox, t: m.pitch?.t, T: m.pitch?.T }; });
// pitching: stick moves the pitcher, A throws
await force(false); await sleep(350);
let [dx, dy, dw] = await center('#dpad');
await page.touchscreen.touchStart(dx + dw * 0.35, dy); await sleep(400); let s = await ph(); await page.touchscreen.touchEnd();
check(s.phase === 'ready' && s.px0 > 2, 'stick slides the pitcher along the rubber (' + s.px0.toFixed(1) + ')');
await tapSel('#btnA'); await sleep(120); s = await ph(); check(s.phase === 'windup' || s.phase === 'flight', 'A starts the pitch (' + s.phase + ')');
await page.screenshot({ path: path.join(out, 'touch_pitch.png') });
// batting: stick slides the batter, A swings
await force(true); await sleep(100);
await page.touchscreen.touchStart(dx - dw * 0.35, dy); await sleep(350); s = await ph(); await page.touchscreen.touchEnd();
check(s.ox < -2, 'stick slides the batter in the box (' + s.ox.toFixed(1) + ')');
for (let i = 0; i < 400; i++) { s = await ph(); if (s.phase === 'flight' && s.t > s.T - 0.3) break; await sleep(15); }
await tapSel('#btnA'); await sleep(40); s = await ph(); check(s.swing || s.phase !== 'flight', 'A swings');
await page.screenshot({ path: path.join(out, 'touch_bat.png') });
await tapSel('#pausebtn'); await sleep(100); check(await page.evaluate(() => document.getElementById('pause').style.display === 'flex'), 'pause opens'); await page.screenshot({ path: path.join(out, 'touch_pause.png') });
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? errors.join('\n') : 'no page errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
