// Pass 9 checks: a death animation per damage type, floating damage numbers on big hits only, tower banners / veteran pennants,
// and the world map filling in (flags, region shrouds, the one-time reveal).
//   node test/browser.deaths.mjs <outdir>     (server on :8097, PPT_DIR + LD_LIBRARY_PATH as in browser.flow.mjs)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.'; const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const shot = (n, clip) => page.screenshot({ path: path.join(out, n + '.png'), clip });
await page.goto('http://127.0.0.1:8097/index.html?fresh=1&level=12', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world); await wait(300);

// --- towers: every type at rank 1, 2, 3 and mastery, with veteran ranks 0-3
await page.evaluate(() => { const w = window.__eh.world; w.unlock = 99; w.gold = 1e6; const ids = Object.keys(window.__eh.TOWERS);
  w.plots.forEach((p, i) => { const t = w.build(i, ids[i % ids.length]) || p.tower; for (let k = 0; k < i % 4 && k < 2; k++) w.upgrade(i); if (i % 4 === 3) { w.upgrade(i); w.upgrade(i); w.specialize(i, 0); } w.plots[i].tower.vet = (i >> 1) % 4; }); w.events.length = 0; });
await wait(700); await shot('d1_towers', { x: 60, y: 0, width: 620, height: 340 });
ok(await page.evaluate(() => window.__eh.world.towers.every((t) => t._gl === (t.spec >= 0 ? 3 : t.lvl))), 'every tower drew its rank dressing');
await page.evaluate(() => { const w = window.__eh.world; const t = w.towers.find((x) => x.lvl === 0 && x.spec < 0); w.upgrade(t.plot); window.__up = t; });
await wait(120); ok(await page.evaluate(() => window.__up._glT > 0), 'upgrading starts the banner unroll');

// --- one death per cause; the renderer must pick the matching animation
const res = await page.evaluate(async () => {
  const w = window.__eh.world, R = window.__eh.R, p = w.paths[0], got = {};
  const kill = (by, i, st) => { const e = w.spawn(i % 2 ? 'orc' : 'goblin', 0, 260 + i * 46); if (st === 'frozen') e.frozenT = 1; if (st === 'burn') e.burnT = 1; if (st === 'poison') e.poisonT = 1;
    w.src = by ? { id: by, x: e.x - 60, y: e.y - 30, kills: 0, vet: 3, dmgDone: 0 } : null; w.damage(e, e.hp + 1, 'true'); w.src = null; return e; };
  const cases = [['archer', 'fall'], ['cannon', 'knock'], ['ballista', 'knock'], ['storm', 'zap'], ['mage', 'arcane'], ['frost', 'shatter'], ['poison', 'dissolve'], ['flame', 'ash'], ['', 'fall']];
  cases.forEach(([by], i) => kill(by, i));
  kill('archer', 9, 'frozen'); kill('archer', 10, 'burn'); kill('archer', 11, 'poison');
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const cs = R.fx.filter((f) => f.k === 'corpse').map((f) => f.mode);
  return { cs, want: [...cases.map((c) => c[1]), 'shatter', 'ash', 'dissolve'], nums: R.nums.length };
});
ok(JSON.stringify(res.cs) === JSON.stringify(res.want), 'death modes ' + JSON.stringify(res.cs) + ' want ' + JSON.stringify(res.want));
const clip = { x: 150, y: 40, width: 520, height: 290 }; await wait(60); await shot('d2_deaths_a', clip); await wait(150); await shot('d2_deaths_b', clip); await wait(200); await shot('d3_deaths_c', clip);
await wait(1200); ok(await page.evaluate(() => window.__eh.R.fx.every((f) => f.k !== 'corpse')), 'corpses clear themselves');

// --- damage numbers: small hits silent, big hits and crits numbered, count capped
const nm = await page.evaluate(async () => {
  const w = window.__eh.world, R = window.__eh.R; R.nums.length = 0; w.events.length = 0;
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const e = w.spawn('ogre', 0, 300); e.hp = e.maxhp = 1e7; e.armor = 0; e.mres = 0;
  w.damage(e, 20, 'phys'); await frame(); const small = R.nums.length;
  w.damage(e, 80, 'magic'); await frame(); const big = R.nums.length, col = R.nums[0] && R.nums[0].col, txt = R.nums[0] && R.nums[0].s;
  w.damage(e, 15, 'phys', { crit: true }); await frame(); const crit = R.nums.find((n) => n.crit);
  for (let i = 0; i < 200; i++) w.damage(e, 60, 'phys'); await frame(); const many = R.nums.length; e.hp = 0; w.kill(e);
  return { small, big, col, txt, crit: crit && crit.s, many };
});
ok(nm.small === 0, 'a 20-point hit shows no number'); ok(nm.big === 1 && nm.txt === '80', 'an 80-point hit shows "80": ' + nm.txt); ok(nm.col === '#dcc0ff', 'magic numbers are violet');
ok(nm.crit === '15!', 'a crit always shows, with "!": ' + nm.crit); ok(nm.many <= 26, 'numbers on screen are capped: ' + nm.many);

// --- a real fight: mixed towers, three waves fast-forwarded then watched live; no errors, numbers and corpses appear
await page.evaluate(() => { const w = window.__eh.world; w.towers.forEach((t) => { while (w.upgradeCost(t) != null) w.upgrade(t.plot); }); w.callWave(); for (let i = 0; i < 60 * 14; i++) { w.step(1 / 60); w.events.length = 0; } });
let seenC = 0, seenN = 0; for (let i = 0; i < 12; i++) { await wait(250); const s = await page.evaluate(() => { const R = window.__eh.R, w = window.__eh.world; if (w.canCallWave()) w.callWave(); return [R.fx.filter((f) => f.k === 'corpse').length, R.nums.length]; }); seenC += s[0]; seenN += s[1]; if (i === 5) await shot('d4_battle'); }
ok(seenC > 0, 'corpses appear in a live fight'); ok(seenN > 0, 'damage numbers appear in a live fight');
// --- the world map fills in: flags on cleared levels, shrouds lift when a region's boss falls
const mp = async (k, seen) => { await page.evaluate((k, seen) => { const s = window.__eh.save; s.levels = {}; for (let i = 0; i < k; i++) s.levels[i] = { stars: 1 + (i % 3), heroic: false, best: 0 }; if (seen) { s.mapFreed = 99; s.mapFlags = 99; } window.__eh.show('title'); window.__eh.show('map'); }, k, seen); await wait(150);
  return page.evaluate(() => ({ flags: document.querySelectorAll('.node .flag').length, fresh: document.querySelectorAll('.node .flag.new').length, sh: [...document.querySelectorAll('#mapfx .shroud')].map((p) => +p.getAttribute('opacity')), lab: [...document.querySelectorAll('.rlabel')].map((l) => l.textContent), freed: window.__eh.save.mapFreed, toast: document.querySelector('#toasts').textContent })); };
let m = await mp(0, true); ok(m.flags === 0 && m.sh.join() === '0.32,0.6,0.6,0.6,0.6', 'new save: no flags, first region dim, the rest dark: ' + m.sh.join());
m = await mp(3, true); ok(m.flags === 3 && m.fresh === 0 && m.lab[0] === 'Greenwood 3/4', 'three cleared levels fly three flags: ' + m.flags + ' ' + m.lab[0]);
m = await mp(4, false); ok(m.fresh === 1 && m.sh[0] === 0.32, 'the boss level gets a fresh flag and the shroud starts in place'); await wait(700);
m = await page.evaluate(() => ({ sh: +document.querySelector('#mapfx .shroud').getAttribute('opacity'), gl: +document.querySelector('#mapfx .glow').getAttribute('opacity'), toast: document.querySelector('#toasts').textContent, freed: window.__eh.save.mapFreed, lab: document.querySelector('.rlabel').textContent, boss: document.querySelectorAll('.node.boss.freed').length }));
ok(m.sh === 0 && m.gl > 0 && /Greenwood is free/.test(m.toast) && m.freed === 1 && /freed/.test(m.lab) && m.boss === 1, 'beating the boss lifts the shroud, announces it once and marks the region freed: ' + JSON.stringify(m)); await wait(2400); await shot('d5_map');
m = await mp(4, false); ok(m.fresh === 0 && m.sh[0] === 0 && m.freed === 1, 'coming back to the map does not replay the reveal');
// the map is wider than the screen: it opens centred on the next level, drags sideways, and a drag never opens a level
m = await mp(9, true); let sc = await page.evaluate(() => { const v = document.querySelector('#mapscroll'), n = document.querySelector('.node.next').getBoundingClientRect(); return { left: v.scrollLeft, max: v.scrollWidth - v.clientWidth, nx: n.left + n.width / 2 }; });
ok(sc.max > 1500 && sc.nx > 300 && sc.nx < 1250, 'the map scrolls and opens with the next level in view: ' + JSON.stringify(sc));
await page.mouse.move(sc.nx, 300); await page.mouse.down(); await page.mouse.move(sc.nx - 150, 300, { steps: 6 }); await page.mouse.move(sc.nx - 300, 305, { steps: 6 }); await page.mouse.up(); await wait(100);
let sc2 = await page.evaluate(() => ({ left: document.querySelector('#mapscroll').scrollLeft, modal: document.querySelector('#modal').classList.contains('on') }));
ok(Math.abs(sc2.left - sc.left - 300) < 12 && !sc2.modal, 'dragging left moves the map 300px and opens nothing: ' + (sc2.left - sc.left));
const np = await page.evaluate(() => { const n = document.querySelector('.node.next').getBoundingClientRect(); return { x: n.left + n.width / 2, y: n.top + n.height / 2 }; });
await page.mouse.move(np.x, np.y); await page.mouse.down(); await page.mouse.move(np.x + 200, np.y, { steps: 8 }); await page.mouse.up(); await wait(100);
ok(await page.evaluate(() => !document.querySelector('#modal').classList.contains('on')), 'a drag that starts on a level does not open it');
const np2 = await page.evaluate(() => { const n = document.querySelector('.node.next').getBoundingClientRect(); return { x: n.left + n.width / 2, y: n.top + n.height / 2 }; });
await page.mouse.click(np2.x, np2.y); await wait(200); ok(await page.evaluate(() => document.querySelector('#modal').classList.contains('on')), 'a plain tap on a level still opens it');
await page.evaluate(() => document.querySelector('#modal').classList.remove('on')); await page.evaluate(() => document.querySelectorAll('#rstrip .rtab')[4].click()); await wait(900);
ok(await page.evaluate(() => { const v = document.querySelector('#mapscroll'); return v.scrollLeft > v.scrollWidth - v.clientWidth - 40; }), 'the Dreadmarch tab scrolls to the far end'); await shot('d6_map_end');
ok(await page.evaluate(() => document.querySelectorAll('#rstrip .rtab.free').length === 2 && document.querySelectorAll('#rstrip .rtab').length === 5), 'five region tabs, two marked freed');
m = await mp(20, true); ok(m.flags === 20 && m.sh.every((o) => o === 0), 'a finished campaign is fully bright with 20 flags');
ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
console.log(`${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
