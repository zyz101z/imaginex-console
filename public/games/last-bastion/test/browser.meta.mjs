// Real-click test of the replay systems: map sidebar, Daily Challenge, boon draft, hero picker, medals.
//   node test/browser.meta.mjs <outdir>     (server on :8097, PPT_DIR + LD_LIBRARY_PATH as in browser.flow.mjs)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.'; const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
const BASE = 'http://127.0.0.1:8097/index.html';
await page.goto(BASE + '?fresh=1', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh);
await page.click('#b-play'); await wait(250);
ok(await page.evaluate(() => document.querySelector('#b-daily').disabled), 'daily is locked on a brand-new save');
ok(await page.evaluate(() => document.querySelector('#b-ach').textContent.includes('0 / 20')), 'medals button shows 0 / 20');
// give the save one cleared level + enough stars for the ranger, then rebuild the map
await page.evaluate(() => { const s = window.__eh.save; for (let i = 0; i < 4; i++) s.levels[i] = { stars: 3, heroic: false, best: 0 }; window.__eh.show('title'); window.__eh.show('map'); });
await wait(200); await shot('m1_map_side');
ok(await page.evaluate(() => !document.querySelector('#b-daily').disabled && document.querySelectorAll('#side .rules div').length === 2), 'daily card shows the map and two rules');
// medals
await page.click('#b-ach'); await wait(200); await shot('m2_medals');
ok(await page.evaluate(() => document.querySelectorAll('.achgrid .ach').length === 20), 'medals list has 20 entries'); await page.click('#modal .x'); await wait(100);
// leaderboards (the static test server has no API, so both boards must fall back to the 'unavailable' line)
await page.click('#b-lb'); await wait(700); await shot('m2b_leaderboards');
ok(await page.evaluate(() => document.querySelectorAll('#modal .lb').length === 3 && /unavailable/.test(document.querySelector('#lb-stars').textContent) && /unavailable/.test(document.querySelector('#lb-daily').textContent) && /unavailable/.test(document.querySelector('#lb-endless').textContent)), 'leaderboard screen shows all three boards and survives a missing server');
await page.click('#modal .x'); await wait(100);
// veteran rank shows in the tower popup and on the map
await page.evaluate(() => window.__eh.startLevel(0, 'normal')); await wait(300);
await page.evaluate(() => { const w = window.__eh.world; w.gold = 9999; w.build(4, 'archer'); w.build(5, 'cannon'); w.build(3, 'mage'); const k = [12, 35, 80]; [4, 5, 3].forEach((pi, n) => { const t = w.plots[pi].tower; for (let i = 0; i < k[n]; i++) { const e = w.spawn('goblin', 0, 100); w.src = t; w.damage(e, 1e6, 'true'); w.src = null; } }); });
await wait(300); await shot('m2c_veterans');
ok(await page.evaluate(() => { const w = window.__eh.world; return w.plots[4].tower.vet === 1 && w.plots[5].tower.vet === 2 && w.plots[3].tower.vet === 3; }), 'towers earn bronze, silver and gold in a live level');
{ const pt = await page.evaluate(() => { const w = window.__eh.world, t = w.plots[3].tower, r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left + t.x * r.width / 1280, y: r.top + (t.y - 20) * r.height / 720 }; }); await page.mouse.click(pt.x, pt.y); await wait(300); await shot('m2d_vet_popup'); }
ok(await page.evaluate(() => /Gold veteran · \+12% damage/.test(document.querySelector('.vet')?.textContent || '')), 'tower popup shows the veteran rank and bonus');
await page.evaluate(() => { window.__eh.show('title'); window.__eh.show('map'); }); await wait(200);
// hero picker: ranger locked until the Marksman medal is recorded
await page.click('#b-hero'); await wait(200);
ok(await page.evaluate(() => document.querySelectorAll('.heropick').length === 3 && document.querySelectorAll('.heropick.locked').length === 2), 'two heroes start locked'); await page.click('#modal .x'); await wait(100);
// win a quick level so achievements are evaluated (12 stars -> Marksman -> Wren)
await page.evaluate(() => window.__eh.startLevel(0, 'normal')); await wait(300);
await page.evaluate(() => { const w = window.__eh.world; w.gold = 99999; w.plots.forEach((p, i) => { w.build(i, i % 2 ? 'archer' : 'cannon'); w.upgrade(i); w.upgrade(i); }); for (let k = 0; k < 60 * 400 && w.state !== 'won' && w.state !== 'lost'; k++) { w.step(1 / 60); if (w.canCallWave()) w.callWave(); if (k % 20 === 0) w.events.length = 0; } });
await wait(2600); await shot('m3_medal_earned');
ok(await page.evaluate(() => !!window.__eh.save.ach.marksman && !!window.__eh.save.ach.first && !!window.__eh.save.ach.greenwood), 'medals recorded at level end');
ok(await page.evaluate(() => [...document.querySelectorAll('#modal .unlock b')].some((b) => b.textContent.includes('Medal earned'))), 'victory card lists the medals earned');
ok(await page.evaluate(() => window.__eh.save.life.kills > 0 && window.__eh.save.life.wins === 1), 'lifetime counters saved');
await page.click('#e-map'); await wait(300);
await page.click('#b-hero'); await wait(200); await shot('m4_heroes');
ok(await page.evaluate(() => document.querySelectorAll('.heropick.locked').length === 1), 'Wren unlocked by the Marksman medal');
await page.evaluate(() => document.querySelector('.heropick[data-id="ranger"] .btn').click()); await wait(200);
ok(await page.evaluate(() => window.__eh.save.hero === 'ranger' && document.querySelector('#side .herocard h3').textContent === 'Wren'), 'hero choice saved and shown');
// daily challenge
await page.click('#b-daily'); await wait(400);
let st = await page.evaluate(() => ({ mode: window.__eh.state.mode, total: window.__eh.world.totalWaves, hero: window.__eh.world.heroType, unlock: window.__eh.world.unlock, rules: document.querySelectorAll('#boons .rule').length, name: document.querySelector('#lvlname').textContent }));
ok(st.mode === 'daily' && st.total === 15 && st.hero === 'ranger' && st.unlock === 99 && st.rules === 2 && st.name.startsWith('Daily Challenge'), 'daily starts with its rules: ' + JSON.stringify(st));
ok(await page.evaluate(() => document.querySelectorAll('.tc.lock').length === 0), 'every tower is available in the daily') || 0;
// play until the first boon draft appears, pick with a real click
await page.evaluate(() => { const w = window.__eh.world; w.gold = 99999; w.plots.forEach((p, i) => { w.build(i, ['archer', 'mage', 'cannon', 'storm'][i % 4]); w.upgrade(i); w.upgrade(i); }); w.callWave(); for (let k = 0; k < 60 * 300 && !w.draft && w.state === 'run'; k++) { w.step(1 / 60); if (w.canCallWave()) w.callWave(); if (k % 20 === 0) w.events.length = 0; } });
await wait(500); await shot('m5_boon_draft');
ok(await page.evaluate(() => document.querySelectorAll('#modal .boon').length === 3 && window.__eh.state.paused), 'boon draft opens with 3 choices and pauses the game');
await page.click('#modal .boon'); await wait(250);
ok(await page.evaluate(() => window.__eh.world.boons.length === 1 && !window.__eh.state.paused && !window.__eh.world.draft && document.querySelectorAll('#boons span').length === 3), 'picking a boon applies it, resumes and shows it in the HUD');
// finish the daily
for (let i = 0; i < 60; i++) { const s2 = await page.evaluate(() => { const w = window.__eh.world; for (let k = 0; k < 60 * 20 && w.state === 'run'; k++) { w.step(1 / 60); if (w.draft) w.takeBoon(0); if (w.canCallWave()) w.callWave(); if (k % 20 === 0) w.events.length = 0; } return w.state; }); if (s2 !== 'run') break; }
await wait(2800); await shot('m6_daily_result');
ok(await page.evaluate(() => /Daily Challenge/.test(document.querySelector('#modal h2')?.textContent || '')), 'daily result card');
ok(await page.evaluate(() => { const d = window.__eh.save.daily; return d.streak === 1 && Object.values(d.best)[0] > 0 && window.__eh.save.life.dailies === 1; }), 'daily best + streak recorded');
ok(await page.evaluate(() => !!window.__eh.save.ach.daily1), 'Challenger medal earned');
ok(await page.evaluate(() => !!document.querySelector('#dboard')), 'daily leaderboard box present');
await page.click('#e-map'); await wait(300);
ok(await page.evaluate(() => /Play Again/.test(document.querySelector('#b-daily').textContent) && /streak/.test(document.querySelector('#side').textContent)), 'map shows the daily as played with a streak');
// endless also drafts
await page.evaluate(() => window.__eh.startLevel(0, 'endless')); await wait(300);
ok(await page.evaluate(() => window.__eh.world.draftEvery === 3 && window.__eh.world.heroType === 'ranger'), 'endless uses boon drafts and the chosen hero');
// campaign stars board, with a stand-in score server: posts the star total once per new total and shows the rows
const posts = []; let rows = []; await page.setRequestInterception(true);
page.on('request', (r) => { if (!r.url().includes('/api/leaderboard')) return r.continue(); if (r.method() === 'POST') { const b = JSON.parse(r.postData()); posts.push(b); if (b.gameId === 'last-bastion-stars') rows = [{ nickname: 'Zed', score: 40 }, { nickname: b.nickname, score: b.score }]; return r.respond({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); } r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(r.url().includes('last-bastion-stars') ? rows : []) }); });
await page.evaluate(() => { localStorage.setItem('imaginex_profile', JSON.stringify({ nickname: 'Tester' })); const s = window.__eh.save; s.levels = {}; for (let i = 0; i < 4; i++) s.levels[i] = { stars: 3, heroic: i === 0, best: 0 }; window.__eh.show('title'); window.__eh.show('map'); }); await wait(300);
let sp = posts.filter((p) => p.gameId === 'last-bastion-stars');
ok(sp.length === 1 && sp[0].score === 13 && sp[0].nickname === 'Tester', 'opening the map posts existing stars (12 + 1 Hard Mode): ' + JSON.stringify(sp));
await page.evaluate(() => { window.__eh.show('title'); window.__eh.show('map'); }); await wait(300);
ok(posts.filter((p) => p.gameId === 'last-bastion-stars').length === 1, 'the same total is not posted twice');
await page.evaluate(() => { window.__eh.startLevel(4, 'normal'); const w = window.__eh.world; w.state = 'won'; w.ev({ k: 'won' }); }); await wait(2500);
sp = posts.filter((p) => p.gameId === 'last-bastion-stars');
ok(sp.length === 2 && sp[1].score > 13, 'winning a campaign level posts the new total: ' + JSON.stringify(sp.map((p) => p.score)));
await page.evaluate(() => { document.querySelector('#modal').classList.remove('on'); window.__eh.show('map'); }); await wait(300); await page.click('#b-lb'); await wait(700); await shot('m6_stars_board');
ok(await page.evaluate(() => { const b = document.querySelector('#lb-stars'); return b.querySelectorAll('div').length === 2 && /Zed/.test(b.textContent) && b.querySelector('.me') && /Tester/.test(b.querySelector('.me').textContent); }), 'the campaign board lists the rows and highlights me');
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
