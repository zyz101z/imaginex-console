// Full-game flow with an in-page bot.  node test/browser.flow.mjs <outdir> [games]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.', games = +(process.argv[3] || 2);
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const check = (ok, msg) => { ok ? pass++ : (fail++, console.log('FAIL', msg)); };
await page.goto('http://127.0.0.1:8098/index.html?fresh=1', { waitUntil: 'networkidle0' }); await sleep(300);
await page.click('#t-new'); await sleep(100); await page.click('#n-go'); await sleep(200); await page.click('#modalbox .btn'); await sleep(100);
// train something
const m0 = await page.evaluate(() => window.__dd.S.money);
await page.click('[data-up]'); await sleep(100);
const m1 = await page.evaluate(() => window.__dd.S.money); check(m1 < m0, 'training spends money');
const seen = new Set();
for (let gi = 0; gi < games; gi++) {
  await page.click('#go'); await sleep(300); await page.evaluate(() => { const b = [...document.querySelectorAll('#modalbox .btn')].find((x) => x.textContent === 'Play hurt'); if (b && document.getElementById('modal').style.display !== 'none') b.click(); }); await sleep(150);   // an injury can ask first
  await page.evaluate(() => {
    window.__dd.fast = 8; window.__seen = window.__seen || {}; window.__kinds = window.__kinds || {};
    const tick = () => {
      const m = window.__dd.match; if (!m || m.dead) return;
      window.__seen[m.phase + (m.userBatting ? ':bat' : ':pit')] = 1;
      if (m.out && m.out.play) window.__kinds[m.out.play.kind] = 1; if (m.P && m.P.humanDefense && m.P.fielder) window.__fielded = (window.__fielded || 0) + (m.P.done && !m._cnt ? (m._cnt = 1) : 0); if (m.phase === 'ready') m._cnt = 0;
      const DU = window.__dd.DU, inp = m.input; inp.stick = { x: 0, y: 0 };
      if (m.phase === 'ready' && !m.userBatting) { m.px0 = (Math.random() - 0.5) * 14; inp.edges.a = true; }
      else if (m.phase === 'windup' && !m.userBatting) { const r = Math.random(); inp.stick = { x: 0, y: r < 0.02 ? 1 : r < 0.04 ? -1 : inp.stick.y }; if (!m._cls) m._cls = Math.random() < 0.4 ? -1 : Math.random() < 0.5 ? 1 : 0; inp.stick.y = m._cls; }
      else if (m.phase === 'flight' && !m.userBatting) { m._cls = null; const p = m.pitch, want = 160 + (m._tx ?? (m._tx = (Math.random() - 0.5) * 16)); inp.stick = { x: Math.sign(want - (p.x + p.vx * (p.T - p.t))), y: 0 }; }
      else if (m.phase === 'flight' && m.userBatting && m.swingStart == null && !m.crossed) { m._tx = null; const p = m.pitch, rem = p.T - p.t, pred = p.x + p.vx * rem; m.ox = Math.max(-7, Math.min(7, pred - DU.sweetX(m.curBatter, 0))); if (rem <= DU.CONTACT_T + 0.012 + (Math.random() - 0.5) * 0.05 && Math.abs(pred - 160) < 11) m.swing(); }
      else if (m.phase === 'field' && m.P && m.P.humanDefense) {
        m._tx = null; const P = m.P, f = P.fielders[P.ctrl], b = P.ball;
        if (b.mode === 'held' && b.holder === f) inp.edges.a = true;
        else if (b.mode === 'hit' || b.mode === 'loose') { let tx = b.x, ty = b.y; if (b.mode === 'hit' && !P.landed && P.path.air) { const e = P.path.posAt(P.path.landT); tx = e.x; ty = e.y; } const dx = tx - f.x, dy = ty - f.y, l = Math.hypot(dx, dy) || 1; if (l > 1.5) inp.stick = { x: dx / l, y: dy / l }; }
      } else m._tx = null;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  let shots = 0, lastPhase = '';
  for (let i = 0; i < 3000; i++) {
    const st = await page.evaluate(() => { const m = window.__dd.match; return m ? { phase: m.phase, ub: m.userBatting, kind: m.out?.play?.kind } : null; });
    if (!st) break;
    const key = st.phase + (st.ub ? 'B' : 'P') + (st.phase === 'playresult' ? st.kind : '');
    if (!seen.has(key) && shots < 40) { seen.add(key); await shot(`g${gi}_${key}`); shots++; }
    await sleep(120);
  }
  const post = await page.evaluate(() => document.getElementById('s-post').classList.contains('on'));
  check(post, 'game ' + gi + ' reached the post-game screen'); await shot(`g${gi}_post`);
  await page.click('#p-go'); await sleep(200);
  for (let k = 0; k < 4; k++) { const open = await page.evaluate(() => document.getElementById('modal').style.display === 'flex'); if (!open) break; await page.click('#modalbox .btn:last-child'); await sleep(150); }
  const hub = await page.evaluate(() => document.getElementById('s-hub').classList.contains('on')); check(hub, 'back in the clubhouse after game ' + gi);
}
const fin = await page.evaluate(() => ({ S: { money: window.__dd.S.money, games: window.__dd.S.career.games, round: window.__dd.S.season.round }, seen: Object.keys(window.__seen), kinds: Object.keys(window.__kinds), fieldedByHand: window.__fielded || 0 }));
check(fin.S.games === games, 'career games counted'); check(fin.S.money > m1, 'money earned');
console.log(JSON.stringify(fin));
await shot('hub_after');
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS\n' + [...new Set(errors)].join('\n') : 'no page errors');
await browser.close(); process.exit(fail || errors.length ? 1 : 0);
