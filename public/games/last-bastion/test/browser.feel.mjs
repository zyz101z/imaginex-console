// Feel and polish checks: kill streak callout, flawless-wave callout, danger vignette, rolling gold counter, slow motion on a
// boss kill, hit-stop on a meteor, interpolation leaves the simulation untouched, upgrade arrows, and a frame-time measurement.
//   node test/browser.feel.mjs <outdir>     (server on :8097, PPT_DIR + LD_LIBRARY_PATH as in browser.flow.mjs)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.'; const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
await page.goto('http://127.0.0.1:8097/index.html?fresh=1&level=3', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world); await wait(300);
// a click anywhere on the map must reach the canvas (the overlays added for polish once swallowed it)
ok(await page.evaluate(() => { const p = window.__eh.world.plots[3]; return document.elementFromPoint(p.x, p.y).tagName === 'CANVAS'; }), 'overlays do not block the map');
// rolling gold counter reaches the real value
await page.evaluate(() => { window.__eh.world.gold = 4321; }); await wait(700);
ok(await page.evaluate(() => document.querySelector('#c-gold span').textContent.trim() === '4321'), 'gold counter rolls to the real value');
// towers + upgrade arrows
await page.evaluate(() => { const w = window.__eh.world; w.gold = 99999; w.plots.forEach((p, i) => { if (i < 6) w.build(i, ['archer', 'cannon', 'mage'][i % 3]); }); w.callWave(); }); await wait(900); await shot('f1_arrows');
// kill streak: six quick kills through the normal damage path
await page.evaluate(() => { const w = window.__eh.world; for (let i = 0; i < 6; i++) { const e = w.spawn('goblin', 0, 150 + i * 10); w.damage(e, 1e6, 'true'); } }); await wait(250);
let f = await page.evaluate(() => ({ ...window.__eh.feel, text: document.querySelector('#streak').textContent, go: document.querySelector('#streak').classList.contains('go') }));
ok(f.best >= 5 && /5 KILL STREAK/.test(f.text) && f.go, 'kill streak callout: ' + JSON.stringify(f)); await shot('f2_streak');
// interpolation never leaves a drawn position behind
ok(await page.evaluate(() => { const w = window.__eh.world; return [...w.enemies, ...w.soldiers, ...w.projs].every((e) => e._x === undefined); }), 'interpolated positions are restored after each frame');
// danger vignette at low lives with monsters on the road
await page.evaluate(() => { const w = window.__eh.world; w.lives = 2; for (let i = 0; i < 4; i++) w.spawn('orc', 0, 100 + i * 20); }); await wait(300);
ok(await page.evaluate(() => document.querySelector('#danger').classList.contains('on')), 'danger vignette shows at low lives'); await shot('f3_danger');
await page.evaluate(() => { window.__eh.world.lives = 20; }); await wait(200);
ok(await page.evaluate(() => !document.querySelector('#danger').classList.contains('on')), 'danger vignette clears');
// slow motion on a boss kill, hit-stop on a meteor
await page.evaluate(() => { const w = window.__eh.world; const b = w.spawn('warlord', 0, 300); w.damage(b, 1e7, 'true'); }); await wait(120);
f = await page.evaluate(() => window.__eh.feel); ok(f.slowT > 0.5, 'boss kill starts slow motion: ' + f.slowT); await wait(1400);
ok((await page.evaluate(() => window.__eh.feel)).slowT === 0, 'slow motion ends');
await page.evaluate(() => { const w = window.__eh.world; w.spellCd.meteor = 0; w.cast('meteor', 400, 300); });
let froze = false; for (let i = 0; i < 80 && !froze; i++) { await wait(25); froze = (await page.evaluate(() => window.__eh.feel.freezeT)) > 0; }
ok(froze, 'meteor impact causes a brief hit-stop');
// flawless wave: let the real loop finish the wave with overwhelming towers
await page.evaluate(() => { const w = window.__eh.world; w.lives = w.maxLives; w.plots.forEach((p, i) => { if (!p.tower) w.build(i, 'cannon'); w.upgrade(i); w.upgrade(i); }); for (const e of w.enemies.slice()) w.damage(e, 1e7, 'true'); w.pending.length = 0; });
await page.waitForFunction(() => window.__eh.feel.flawless >= 1, { timeout: 15000 }).catch(() => {});
f = await page.evaluate(() => ({ ...window.__eh.feel, text: document.querySelector('#streak').textContent })); ok(f.flawless >= 1 && /FLAWLESS/.test(f.text), 'flawless wave callout: ' + JSON.stringify(f)); await shot('f4_flawless');
// frame time under load: 160 monsters, every tower firing
await page.evaluate(() => { const w = window.__eh.world; for (let i = 0; i < 160; i++) w.spawn(['goblin', 'orc', 'wolf'][i % 3], i % w.paths.length, 60 + i * 9); });
const perf = await page.evaluate(() => new Promise((res) => { const ts = []; let last = performance.now(); const tick = (now) => { ts.push(now - last); last = now; if (ts.length < 150) requestAnimationFrame(tick); else { ts.sort((a, b) => a - b); res({ median: ts[75], p95: ts[142], worst: ts[149] }); } }; requestAnimationFrame(tick); }));
console.log('frame time under load (ms):', JSON.stringify(perf)); ok(perf.median < 34, 'median frame under 34 ms in headless software rendering: ' + perf.median.toFixed(1));
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
