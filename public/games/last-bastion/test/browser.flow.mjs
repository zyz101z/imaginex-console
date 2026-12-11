// Real-click flow test: title -> map -> level 1 -> build/upgrade/sell/spell via the UI -> victory -> unlocks -> upgrades/bestiary.
//   node test/browser.flow.mjs <outdir>     (server on :8097, PPT_DIR + LD_LIBRARY_PATH as in browser.shot.mjs)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.'; const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push('console: ' + m.text()); });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
const W = () => page.evaluate(() => { const w = window.__eh.world; return w ? { state: w.state, gold: w.gold, lives: w.lives, wave: w.wave, towers: w.towers.map((t) => ({ id: t.id, lvl: t.lvl, plot: t.plot, mode: t.mode })), soldiers: w.soldiers.length, cd: { ...w.spellCd }, meteors: w.meteors.length } : null; });
const ff = (secs) => page.evaluate((secs) => { const w = window.__eh.world; for (let i = 0; i < secs * 60 && w.state !== 'won' && w.state !== 'lost'; i++) { w.step(1 / 60); if (i % 20 === 0) w.events.length = 0; } }, secs);
const BASE = 'http://127.0.0.1:8097/index.html';
await page.goto(BASE + '?fresh=1', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh);
ok(await page.evaluate(() => window.__eh.state.screen === 'title'), 'title screen');
await page.click('#b-play'); await wait(200); ok(await page.evaluate(() => document.querySelectorAll('.node').length === 20 && document.querySelectorAll('.node.locked').length === 19), 'map: 20 nodes, 19 locked');
await page.evaluate(() => document.querySelector('.node.locked').click()); ok(!(await page.evaluate(() => document.querySelector('#modal').classList.contains('on'))), 'locked node does nothing');
await page.click('.node.next'); await wait(200); await page.click('#go'); await wait(400);
let w = await W(); ok(w && w.state === 'prep' && w.gold === 260, 'level started: ' + JSON.stringify(w));
const plots = await page.evaluate(() => window.__eh.world.plots.map((p) => ({ x: p.x, y: p.y })));
// build an archer with real clicks
await page.mouse.click(plots[3].x, plots[3].y); await wait(200); ok(await page.evaluate(() => document.querySelector('#popup').classList.contains('on')), 'build popup opens');
ok(await page.evaluate(() => document.querySelectorAll('.tc.lock').length === 8), 'only 2 towers unlocked on level 1');
const card = await page.$('.tc[data-id="archer"]'); const bb = await card.boundingBox(); await page.mouse.move(bb.x + 20, bb.y + 20); await page.mouse.click(bb.x + 20, bb.y + 20); await wait(200);
w = await W(); ok(w.towers.length === 1 && w.towers[0].id === 'archer' && w.gold === 190, 'archer built: ' + JSON.stringify(w.towers));
// second tower: cannon
await page.mouse.click(plots[5].x, plots[5].y); await wait(150); const c2 = await (await page.$('.tc[data-id="cannon"]')).boundingBox(); await page.mouse.move(c2.x + 20, c2.y + 20); await page.mouse.click(c2.x + 20, c2.y + 20); await wait(150);
w = await W(); ok(w.towers.length === 2 && w.gold === 70, 'cannon built');
// locked card does not build
await page.mouse.click(plots[6].x, plots[6].y); await wait(150); await page.evaluate(() => document.querySelector('.tc.lock').click()); w = await W(); ok(w.towers.length === 2, 'locked tower not buildable');
await page.keyboard.press('Escape'); await wait(100); ok(!(await page.evaluate(() => document.querySelector('#popup').classList.contains('on'))), 'Esc closes popup');
// start wave with the button
await page.click('#wavebtn'); await wait(200); w = await W(); ok(w.state === 'run' && w.wave === 0, 'wave started');
await ff(14); await wait(300); await shot('f1_wave1');
// meteor: arm via button then click the road
const tgt = await page.evaluate(() => { const w = window.__eh.world; const e = w.enemies[0] || { x: 400, y: 300 }; return { x: e.x, y: e.y }; });
await page.click('.spell[data-id="meteor"]'); await wait(100); await page.mouse.move(tgt.x, tgt.y); await page.mouse.click(tgt.x, tgt.y); await wait(150);
w = await W(); ok(w.cd.meteor > 0, 'meteor cast via UI');
// Commander: portrait arms the move, clicking the road sends him there
const hs = await page.evaluate(() => { const w = window.__eh.world, p = w.paths[0]; return { x: p.xs[120], y: p.ys[120], ok: !!w.hero }; }); ok(hs.ok, 'hero present in a real level');
await page.click('.spell.hero'); await wait(100); await page.mouse.move(hs.x, hs.y); await page.mouse.click(hs.x, hs.y); await wait(150);
ok(await page.evaluate((hs) => Math.hypot(window.__eh.world.heroHome.x - hs.x, window.__eh.world.heroHome.y - hs.y) < 14, hs), 'hero sent to the clicked road spot');
// tower popup: target mode, upgrade, sell (two-click)
await page.evaluate(() => { window.__eh.world.gold = 500; });
await page.mouse.click(plots[3].x, plots[3].y - 25); await wait(200); await shot('f2_tower_popup');
const acts = await page.$$('#popup .acts .btn'); ok(acts.length === 3, 'tower popup has 3 actions: ' + acts.length);
await acts[0].click(); await wait(150); w = await W(); ok(w.towers.find((t) => t.plot === 3).lvl === 1, 'upgrade via UI');
await (await page.$$('#popup .acts .btn'))[1].click(); await wait(100); w = await W(); ok(w.towers.find((t) => t.plot === 3).mode === 'strong', 'target mode cycles');
await (await page.$$('#popup .acts .btn'))[2].click(); await wait(100); w = await W(); ok(w.towers.length === 2, 'first sell click only arms');
await (await page.$$('#popup .acts .btn'))[2].click(); await wait(100); w = await W(); ok(w.towers.length === 1, 'second sell click sells');
// pause menu
await page.click('#b-quit'); await wait(150); ok(await page.evaluate(() => window.__eh.state.paused), 'menu pauses'); await page.click('#p-r'); await wait(100); ok(!(await page.evaluate(() => window.__eh.state.paused)), 'resume');
await page.keyboard.press('f'); ok(await page.evaluate(() => window.__eh.state.speed === 2), 'speed toggle');
// win the level: fill plots then fast-forward
await page.evaluate(() => { const w = window.__eh.world; w.gold = 99999; w.plots.forEach((p, i) => { if (!p.tower) w.build(i, i % 2 ? 'archer' : 'cannon'); w.upgrade(i); w.upgrade(i); }); });
for (let i = 0; i < 40; i++) { await page.evaluate(() => { const w = window.__eh.world; if (w.canCallWave()) w.callWave(); }); await ff(8); if ((await W()).state !== 'run') break; }
w = await W(); ok(w.state === 'won', 'level won: ' + w.state + ' wave ' + w.wave);
await wait(2600); await shot('f3_victory');
ok(await page.evaluate(() => document.querySelector('#modal h2')?.textContent.includes('Victory')), 'victory modal');
ok(await page.evaluate(() => document.querySelectorAll('.unlock').length >= 1), 'unlock card shown (barracks/mage/militia)');
ok(await page.evaluate(() => window.__eh.save.levels[0]?.stars === 3), 'stars saved');
await page.click('#e-map'); await wait(300); await shot('f4_map_after');
ok(await page.evaluate(() => document.querySelectorAll('.node.locked').length === 18), 'level 2 unlocked');
await page.click('#b-up'); await wait(200); await shot('f5_upgrades');
await page.evaluate(() => document.querySelector('#upgrid .btn:not([disabled])').click()); await wait(100);
ok(await page.evaluate(() => Object.keys(window.__eh.save.up).length === 1), 'upgrade bought');
await page.click('#s-up [data-back]'); await wait(150); await page.click('#b-best2'); await wait(200); await shot('f6_bestiary_towers'); await page.click('#tab-e'); await wait(200); await shot('f7_bestiary_monsters');
ok(await page.evaluate(() => document.querySelectorAll('#bestgrid .be').length > 15), 'bestiary monsters listed');
// defeat path (save persists across the reload)
await page.goto(BASE + '?level=1', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world);
ok(await page.evaluate(() => Object.values(window.__eh.world.mods).some((v) => v > 0)), 'upgrade applied to the next level');
await page.evaluate(() => window.__eh.world.callWave()); for (let i = 0; i < 30; i++) { await ff(10); if ((await W()).state !== 'run') break; }
w = await W(); ok(w.state === 'lost', 'undefended level 2 is lost'); await wait(1800); await shot('f8_defeat');
ok(await page.evaluate(() => document.querySelector('#modal h2')?.textContent.includes('Defeat')), 'defeat modal');
// rally flag + monster inspect + mastery art (all towers unlocked on the last level)
await page.goto(BASE + '?level=19', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world);
const bp = await page.evaluate(() => { const w = window.__eh.world; w.gold = 99999; w.unlock = 99; w.build(2, 'barracks'); w.build(3, 'mage'); w.upgrade(3); w.upgrade(3); const t = w.plots[2].tower; return { x: t.x, y: t.y, rx: t.rally.x, ry: t.rally.y, range: w.range(t) }; });
await page.mouse.click(bp.x, bp.y - 25); await wait(200);
const rb = await page.evaluateHandle(() => [...document.querySelectorAll('#popup .acts .btn')].find((b) => b.textContent.includes('Rally'))); ok(!!rb.asElement(), 'barracks popup has a Rally button');
await rb.asElement().click(); await wait(100);
const spot = await page.evaluate((bp) => { const w = window.__eh.world; let best = null; for (const p of w.paths) for (let i = 0; i < p.n; i += 4) { const d = Math.hypot(p.xs[i] - bp.x, p.ys[i] - bp.y), far = Math.hypot(p.xs[i] - bp.rx, p.ys[i] - bp.ry); if (d < bp.range - 8 && (!best || far > best.far)) best = { x: p.xs[i], y: p.ys[i], far }; } return best; }, bp);
await page.mouse.move(spot.x, spot.y); await page.mouse.click(spot.x, spot.y); await wait(150);
ok(await page.evaluate((spot) => { const t = window.__eh.world.plots[2].tower; return Math.hypot(t.rally.x - spot.x, t.rally.y - spot.y) < 12; }, spot), 'rally flag moved by clicking the road');
const en = await page.evaluate(() => { const w = window.__eh.world; w.state = 'run'; w.wave = 0; let e = null; for (let d = 300; d < 2000 && !e; d += 40) { const c = w.spawn('ogre', 0, d); if (w.plots.every((p) => Math.hypot(p.x - c.x, p.y - 30 - (c.y - 40)) > 110)) e = c; else c.dead = true; } w.enemies = w.enemies.filter((x) => !x.dead); w.state = 'prep'; return { x: e.x, y: e.y - 40 }; });
await wait(150); await page.mouse.click(en.x, en.y); await wait(200);
ok(await page.evaluate(() => document.querySelector('#inspect').classList.contains('on') && document.querySelector('#inspect h3').textContent === 'Ogre'), 'tapping a monster opens its info card');
const mp = await page.evaluate(() => { const t = window.__eh.world.plots[3].tower; return { x: t.x, y: t.y }; }); await page.mouse.click(mp.x, mp.y - 25); await wait(200);
ok(await page.evaluate(() => document.querySelectorAll('#popup .specs .btn').length === 2), 'rank-3 tower offers two masteries'); await shot('f9_mastery_popup');
await page.evaluate(() => document.querySelectorAll('#popup .specs .btn')[1].click()); await wait(200);
ok(await page.evaluate(() => window.__eh.world.plots[3].tower.spec === 1), 'mastery chosen via UI'); await page.keyboard.press('Escape'); await wait(300); await shot('f10_mastery_built');
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
