// A whole season through the real UI (games are quick-simmed from the pause menu path), plus roster moves and a cup.
// node test/browser.season.mjs <outdir>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.';
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') }); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : (fail++, console.log('FAIL', m)); };
const S = (f) => page.evaluate(f); const on = (id) => page.evaluate((id) => document.getElementById(id).classList.contains('on'), id);
const modalOpen = () => page.evaluate(() => document.getElementById('modal').style.display === 'flex');
await page.goto('http://127.0.0.1:8098/index.html?fresh=1', { waitUntil: 'networkidle0' });
await page.click('#t-new'); await sleep(100); await page.click('#n-go'); await sleep(200); await page.click('#modalbox .btn'); await sleep(100);
await S(() => { window.__dd.S.money = 60000; window.__dd.hub(); }); await sleep(100);
// --- roster moves ---
await page.click('#tabs [data-k=market]'); await sleep(80);
const n0 = await S(() => window.__dd.S.team.players.length);
await page.evaluate(() => { const b = [...document.querySelectorAll('[data-sign]')].find((x) => !x.disabled); b.click(); }); await sleep(120);
const n1 = await S(() => window.__dd.S.team.players.length); check(n1 === n0 + 1, 'signed a free agent through the UI');
await page.click('#tabs [data-k=team]'); await sleep(80);
const benchBefore = await S(() => window.__dd.S.team.bench.slice());
await page.click('[data-sub]'); await sleep(80); check(await S(() => document.querySelectorAll('.prow.pick').length === 9), 'sub-in highlights the nine starters'); await shot('season_subpick');
await page.evaluate(() => document.querySelector('.prow.pick .id').click()); await sleep(100);
const benchAfter = await S(() => window.__dd.S.team.bench.slice()); check(JSON.stringify(benchBefore) !== JSON.stringify(benchAfter), 'substitution happened');
check(await S(() => new Set(window.__dd.S.team.lineup.map((id) => window.__dd.S.team.players.find((p) => p.id === id).pos)).size === 9), 'still nine positions');
const order0 = await S(() => window.__dd.S.team.lineup.slice()); await page.click('[data-mv$=":1"]'); await sleep(60); check(JSON.stringify(order0) !== JSON.stringify(await S(() => window.__dd.S.team.lineup)), 'batting order changed');
const m0 = await S(() => window.__dd.S.money); await page.evaluate(() => document.querySelector("#tab [data-rel]").click()); await sleep(100); await page.click('#modalbox .btn.red'); await sleep(120); check((await S(() => window.__dd.S.money)) > m0, 'released a bench player for a refund');
// train everything we can for a while: a strong team should get promoted
for (let i = 0; i < 260; i++) { const ok = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-up]')].filter((x) => !x.disabled); if (!b.length) return false; b[Math.floor(Math.random() * b.length)].click(); return true; }); if (!ok) break; }
await shot('season_trained');
// --- cup ---
await S(() => { window.__dd.S.money += 2000; window.__dd.hub(); }); await sleep(80);
await page.click('#tabs [data-k=cups]'); await sleep(80); await page.evaluate(() => [...document.querySelectorAll('[data-cup]')].find((b) => !b.disabled).click()); await sleep(100); await page.click('#modalbox .btn:last-child'); await sleep(120);
check(await S(() => !!window.__dd.S.cup), 'entered a cup'); await shot('season_cup');
// --- play until season 2 ---
const heads = []; let games = 0;
while ((await S(() => window.__dd.S.seasonNo)) === 1 && games < 40) {
  check(await on('s-hub'), 'in the clubhouse before game ' + games);
  await page.click('#go'); await sleep(150); await page.evaluate(() => { const b = [...document.querySelectorAll('#modalbox .btn')].find((x) => x.textContent === 'Play hurt'); if (b && document.getElementById('modal').style.display !== 'none') b.click(); }); await sleep(150); await S(() => { window.__dd.fast = 8; window.__dd.match.simToEnd(); });
  for (let i = 0; i < 80 && !(await on('s-post')); i++) await sleep(100);
  check(await on('s-post'), 'post-game after game ' + games); if (games === 0) await shot('season_post');
  await page.click('#p-go'); await sleep(150);
  for (let k = 0; k < 12 && (await modalOpen()); k++) { heads.push(await page.evaluate(() => document.querySelector('#modalbox h2').textContent)); if (heads.length <= 6) await shot('season_modal' + heads.length); await page.click('#modalbox .btn:last-child'); await sleep(150); }
  games++;
}
console.log('games', games, 'dialogs', JSON.stringify(heads));
const fin = await S(() => ({ season: window.__dd.S.seasonNo, tier: window.__dd.S.tier, career: window.__dd.S.career, money: window.__dd.S.money }));
check(fin.season === 2, 'season two started'); check(games >= 10, 'played at least ten games'); check(fin.career.games === games, 'all games counted'); console.log(JSON.stringify(fin));
await page.click('#tabs [data-k=table]'); await sleep(80); await shot('season_table2'); await page.click('#tabs [data-k=trophy]'); await sleep(80); await shot('season_trophies');
// save survives a reload
await page.goto('http://127.0.0.1:8098/index.html', { waitUntil: 'networkidle0' }); await sleep(300); check(await page.evaluate(() => !!document.getElementById('t-cont')), 'continue button after reload'); await page.click('#t-cont'); await sleep(200);
check((await S(() => window.__dd.S.career.games)) === games, 'career restored from the save'); await shot('season_reload');
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS\n' + [...new Set(errors)].join('\n') : 'no page errors');
await browser.close(); process.exit(fail || errors.length ? 1 : 0);
