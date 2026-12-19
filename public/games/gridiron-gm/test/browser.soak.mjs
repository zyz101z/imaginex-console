// Soak: a bot plays whole seasons through the real screens (ticker fast-forwarded 15x), making random Coach's Calls,
// proposing trades, taking counters and trade-block bids, using the DC's read, drafting, and touring every screen.
// Fails on any page error, a stuck game, or a league that no longer adds up (wins = losses = games, no duplicate players).
//   python3 -m http.server 8098 --bind 127.0.0.1      (from the game folder)
//   PPT_DIR=<dir with node_modules/puppeteer-core> node test/browser.soak.mjs [legend,rookie,pro] [seasons]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR + '/'); const puppeteer = require('puppeteer-core');
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DIFFS = (process.argv[2] || 'legend,rookie,pro').split(','); const SEASONS = +process.argv[3] || 2;
let bad = 0;
for (const diff of DIFFS) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 900 });
  const errors = [], alerts = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => { alerts.push(d.message().slice(0, 90)); d.accept(); });
  await page.evaluateOnNewDocument(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / 15, ...a); });   // fast-forward the ticker
  await page.goto('http://127.0.0.1:8098/index.html', { waitUntil: 'networkidle2' }); await wait(400);
  await page.evaluate((diff) => { document.querySelector(`input[name=diffmode][value=${diff}]`).click(); const t = document.querySelectorAll('.tpick'); t[Math.floor(Math.random() * t.length)].click(); }, diff); await wait(400);
  const st = () => page.evaluate(() => { const g = JSON.parse(localStorage.getItem('gridiron_gm_save_v1')); return { season: g.seasonNum, week: g.week, phase: g.phase, team: g.teamId, n: g.league[g.teamId].length, hist: g.history, diff: g.diff, sec: g.security, block: g.block, focus: g.strategy.focus }; });
  const stats = { half: 0, calls: 0, counters: 0, counterDeals: 0, bids: 0, bidDeals: 0, focusUsed: 0, views: 0, stuck: 0 };
  let last = '', same = 0, s = await st();
  for (let it = 0; it < 6000 && s.season <= SEASONS && s.phase !== 'fired'; it++) {
    const act = await page.evaluate(() => {
      const vis = (el) => el && el.offsetParent !== null;
      const dec = document.querySelector('#decisionBox:not(.reveal)');
      if (dec) { const half = /HALFTIME/.test(dec.textContent); const bs = dec.querySelectorAll('button'); bs[Math.floor(Math.random() * bs.length)].click(); return half ? 'half' : 'call'; }
      if (document.querySelector('#decisionBox.reveal')) return 'wait';
      const tk = document.querySelector('#ticker'); if (tk && !tk.classList.contains('hidden')) { const sk = document.querySelector('#tickerSkip'); if (/CONTINUE/.test(sk.textContent) || Math.random() < 0.004) { sk.click(); return 'skip'; } return 'wait'; }
      for (const sel of ['#awardsNight .revealbtn', '#moment .revealbtn', '#pickReveal .revealbtn', '.revealcard .revealbtn']) { const b = document.querySelector(sel); if (vis(b)) { b.click(); return 'moment'; } }
      if (document.querySelector('#pcard')) { window.__gm.closePcard(); return 'pcard'; }
      const pg = [...document.querySelectorAll('button')].find((b) => vis(b) && /GOT IT|CONTINUE|DISMISS|CLOSE/.test(b.textContent) && !b.closest('nav') && b.id !== 'tickerSkip'); if (pg && Math.random() < 0.5) { pg.click(); return 'dismiss'; }
      return 'idle'; });
    if (act === 'half') stats.half++; if (act === 'call') stats.calls++;
    if (act === 'wait') { await wait(40); continue; }
    if (act !== 'idle') { await wait(150); continue; }
    s = await st();
    // use the new features now and then
    if (s.phase === 'season' && s.week <= 8 || s.phase === 'freeagency' || s.phase === 'draft') {
      const r = Math.random();
      if (r < 0.35) { const out = await page.evaluate(() => { document.querySelector('nav button[data-view=trades]').click();
          const res = { counter: false, deal: false, bids: 0, bidDeal: false };
          const mine = document.querySelectorAll('.divgrid > div')[0]; if (!mine) return res;
          const sel = document.querySelector('#content select'); const opts = [...sel.options]; sel.value = opts[Math.floor(Math.random() * opts.length)].value; sel.dispatchEvent(new Event('change'));
          const theirs = () => document.querySelectorAll('.divgrid > div')[1].querySelectorAll('input[type=checkbox]');
          const k = 1 + Math.floor(Math.random() * 2); for (let i = 0; i < k; i++) { const c = theirs(); c[Math.floor(Math.random() * c.length)].click(); }
          if (Math.random() < 0.5) { const c = document.querySelectorAll('.divgrid > div')[0].querySelectorAll('input[type=checkbox]'); c[Math.floor(Math.random() * c.length)].click(); }
          [...document.querySelectorAll('button.advance')].find((b) => /PROPOSE/.test(b.textContent)).click();
          const cb = document.querySelector('#counterBox'); if (cb) { res.counter = true; if (Math.random() < 0.6) { cb.querySelector('button').click(); res.deal = /ACCEPTED/.test(document.querySelector('#content').textContent); res.txt = document.querySelector('#content').textContent.match(/(ACCEPTED|REJECTED)[^.]*\./)?.[0]; } }
          const bl = document.querySelectorAll('.divgrid > div')[0].querySelectorAll('button.blk:not(.on)'); if (bl.length && Math.random() < 0.6) bl[Math.floor(Math.random() * Math.min(25, bl.length))].click();
          const bb = document.querySelectorAll('#blockBox button[onclick*=acceptBlockOffer]'); res.bids = bb.length; if (bb.length && Math.random() < 0.5) { bb[Math.floor(Math.random() * bb.length)].click(); res.bidDeal = true; }
          return res; });
        if (out.counter) stats.counters++; if (out.deal) stats.counterDeals++; if (out.counter && out.txt && !out.deal && /REJECTED/.test(out.txt) && !alerts.length) stats.counterRefused = (stats.counterRefused || 0) + 1;
        stats.bids += out.bids; if (out.bidDeal) stats.bidDeals++; await wait(120); }
      else if (r < 0.6 && s.phase === 'season') { await page.evaluate(() => { document.querySelector('nav button[data-view=schedule]').click(); const b = [...document.querySelectorAll('#content .coachcard button.mini')].filter((x) => /USE/.test(x.textContent)); b.forEach((x) => { const y = [...document.querySelectorAll('#content .coachcard button.mini')].find((z) => /USE/.test(z.textContent)); if (y) y.click(); }); }); stats.focusUsed++; await wait(100); }
    }
    if (Math.random() < 0.3) { const v = ['schedule', 'roster', 'standings', 'leaders', 'boxscore', 'news', 'finances', 'coach', 'trades', 'freeagency', 'draft', 'playoffs'][Math.floor(Math.random() * 12)]; await page.evaluate((v) => { const b = document.querySelector(`nav button[data-view=${v}]`); if (b) b.click(); }, v); stats.views++; await wait(60); }
    if (s.phase === 'draft') { const picked = await page.evaluate(() => { document.querySelector('nav button[data-view=draft]').click(); const b = document.querySelector('#content button[onclick*=userDraftPickById]'); if (b) { b.click(); return true; } const o = [...document.querySelectorAll('#content button')].find((x) => /DECLINE|ACCEPT/.test(x.textContent)); if (o) { o.click(); return true; } return false; }); if (picked) { await wait(120); continue; } }
    await page.evaluate(() => document.querySelector('#advanceBtn').click()); await wait(200);
    s = await st(); const sig = [s.season, s.week, s.phase, s.n].join('|');
    if (sig === last) { if (++same > 40) { stats.stuck++; break; } } else { same = 0; last = sig; }
  }
  s = await st();
  const scoreOk = await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('gridiron_gm_save_v1')); return g.history.every((h) => ['rookie', 'pro', 'legend'].includes(h.diff)); });
  const integ = await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('gridiron_gm_save_v1')); const st = Object.values(g.standings); const w = st.reduce((x, t) => x + t.w, 0), l = st.reduce((x, t) => x + t.l, 0), pf = st.reduce((x, t) => x + t.pf, 0), pa = st.reduce((x, t) => x + t.pa, 0);
    const played = g.schedule.flat().filter((x) => x.played).length; const ids = new Set(); let dup = 0; for (const r of Object.values(g.league)) for (const p of r) { if (ids.has(p.id)) dup++; ids.add(p.id); }
    const sizes = Object.values(g.league).map((r) => r.length); return { ok: w === l && w === played && pf === pa && dup === 0 && Math.max(...sizes) <= 60, w, l, played, pf, pa, dup, max: Math.max(...sizes), min: Math.min(...sizes) }; });
  if (!integ.ok) errors.push('integrity: ' + JSON.stringify(integ));
  const fail = errors.length || stats.stuck || !(s.season > SEASONS || s.phase === 'fired') || !scoreOk;
  if (fail) bad++;
  console.log(`${fail ? 'FAIL' : 'ok  '} ${diff} ${s.team}: reached season ${s.season} (${s.phase}), history ${s.hist.map((h) => h.record + ' ' + h.diff).join(', ')}, job ${s.sec}%, roster ${s.n}`);
  console.log('     ', JSON.stringify(stats), '| alerts:', [...new Set(alerts)].slice(0, 8).join(' / ') || 'none');
  if (errors.length) console.log('      ERRORS:', [...new Set(errors)].slice(0, 6).join('\n        '));
  await ctx.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
