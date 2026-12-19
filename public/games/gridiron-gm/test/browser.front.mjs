// Front door + phone layout check (headless Chrome via puppeteer-core).
//   python3 -m http.server 8098 --bind 127.0.0.1      (from the game folder)
//   PPT_DIR=<dir with node_modules/puppeteer-core> node test/browser.front.mjs
// Checks: the front door hides the menu, every team name is fully visible, Quick Start kicks off a game, the Coach's Call
// sound exists, and at phone width no screen scrolls sideways and the bottom tab bar + More sheet work.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let pass = 0, fail = 0; const errors = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const VIEWS = ['schedule', 'roster', 'standings', 'leaders', 'boxscore', 'news', 'finances', 'coach', 'trades', 'freeagency', 'draft', 'playoffs'];
for (const [tag, w, h, mob] of [['phone', 390, 844, true], ['small phone', 320, 640, true], ['desktop', 1280, 720, false]]) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
  page.on('pageerror', (e) => errors.push(tag + ': ' + e.message)); page.on('dialog', (d) => d.accept());
  await page.goto('http://127.0.0.1:8098/index.html', { waitUntil: 'networkidle2' }); await wait(600);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const d = await page.evaluate(() => ({ nav: getComputedStyle(document.querySelector('nav')).display, mnav: getComputedStyle(document.querySelector('#mnav')).display, teams: document.querySelectorAll('.tpick').length,
    cut: [...document.querySelectorAll('.tpick b')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent), h1: !!document.querySelector('.hero h1'), quickTop: document.querySelector('#quickBtn').getBoundingClientRect().bottom }));
  ok(d.nav === 'none' && d.mnav === 'none' && d.h1, tag + ': front door shows the title and no menu');
  ok(d.teams === 32 && d.cut.length === 0, tag + ': 32 teams, no name cut off: ' + d.cut.join(','));
  ok(d.quickTop < h, tag + ': Quick Start is visible without scrolling'); ok(await wide() <= 1, tag + ': front door does not scroll sideways');
  await page.click('#quickBtn'); await wait(2500);
  ok(await page.evaluate(() => !document.querySelector('#ticker').classList.contains('hidden') && !document.body.classList.contains('door')), tag + ': Quick Start kicks off the first game');
  ok(await page.evaluate(() => { const m = document.querySelector('#mnav'); return getComputedStyle(m).display === 'none' || document.elementFromPoint(innerWidth / 2, innerHeight - 10).closest('#ticker'); }), tag + ': the tab bar is not on top of the live game');
  ok(await wide() <= 1, tag + ': live game does not scroll sideways');
  for (let i = 0; i < 14; i++) { await page.evaluate(() => { const b = document.querySelector('#decisionBox button'); if (b) b.click(); else { const s = document.querySelector('#tickerSkip'); if (s && s.offsetParent) s.click(); } }); await wait(500); }
  await page.evaluate(() => { document.querySelectorAll('#moment button').forEach((b) => b.click()); document.querySelector('#ticker').classList.add('hidden'); }); await wait(400);
  for (const v of VIEWS) { await page.evaluate((v) => document.querySelector(`nav button[data-view=${v}]`).click(), v); await wait(250); const o = await wide(); ok(o <= 1, tag + ': ' + v + ' scrolls sideways by ' + o); }
  if (mob) {
    const t = await page.evaluate(() => { const a = document.querySelector('#advanceBtn').getBoundingClientRect(); return { adv: a.left >= 0 && a.right <= innerWidth && a.height >= 40, bar: getComputedStyle(document.querySelector('#mnav')).display, nav: getComputedStyle(document.querySelector('nav')).display }; });
    ok(t.adv && t.bar === 'flex' && t.nav === 'none', tag + ': Advance button fits, tab bar shown, menu closed: ' + JSON.stringify(t));
    await page.click('#moreBtn'); await wait(200); ok(await page.evaluate(() => getComputedStyle(document.querySelector('nav')).display === 'grid'), tag + ': More opens the full menu');
    await page.evaluate(() => document.querySelector('nav button[data-view=trades]').click()); await wait(200);
    ok(await page.evaluate(() => getComputedStyle(document.querySelector('nav')).display === 'none' && /Trade/.test(document.querySelector('#content h2').textContent) && document.querySelector('#moreBtn').classList.contains('active')), tag + ': choosing a screen closes the menu and opens it');
    await page.click('#mnav button[data-view=roster]'); await wait(200); ok(await page.evaluate(() => document.querySelector('#mnav button[data-view=roster]').classList.contains('active')), tag + ': tab bar switches screens');
  } else ok(await page.evaluate(() => getComputedStyle(document.querySelector('#mnav')).display === 'none' && getComputedStyle(document.querySelector('nav')).display === 'flex'), tag + ': desktop keeps the side menu and has no tab bar');
  await ctx.close();
}
// Feedback form, with a stand-in server: what is sent, what the player sees, and that typed text is never run as HTML.
{ const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  page.on('pageerror', (e) => errors.push('feedback: ' + e.message)); const sent = []; let reply = 200; let dialogs = 0; page.on('dialog', (d) => { dialogs++; d.accept(); });
  await page.setRequestInterception(true); page.on('request', (r) => { if (r.url().includes('/api/feedback')) { sent.push({ method: r.method(), type: r.headers()['content-type'], body: JSON.parse(r.postData()) }); return r.respond({ status: reply, contentType: 'application/json', body: '{"ok":true}' }); } r.continue(); });
  await page.goto('http://127.0.0.1:8098/index.html', { waitUntil: 'networkidle2' }); await wait(400);
  await page.click('#pickFeedback'); await wait(200); ok(await page.evaluate(() => !!document.querySelector('#fbText') && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'feedback form opens from the front door and fits a phone');
  await page.click('#fbSend'); await wait(150); ok(sent.length === 0 && /little more/.test(await page.$eval('#fbMsg', (e) => e.textContent)), 'an empty message is not sent');
  const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script> the punt button did nothing';
  await page.click('.fbKinds label:nth-child(2)'); await page.type('#fbText', evil); await page.click('#fbSend'); await wait(400);
  const b = sent[0] && sent[0].body;
  ok(sent.length === 1 && sent[0].method === 'POST' && /application\/json/.test(sent[0].type) && b.gameId === 'gridiron-gm' && b.kind === 'idea' && b.message === evil && b.website === '' && /^\d+x\d+$/.test(b.ctx.screen) && b.ctx.where === 'front door' && /^[\w.\-]{1,24}$/.test(b.ctx.version), 'the message is sent once, as JSON, with kind and context: ' + JSON.stringify(b));
  ok(dialogs === 0 && await page.evaluate(() => !document.querySelector('#pcard img') && !document.querySelector('#pcard script')), 'typed markup is never turned into page elements or run');
  ok(/Thanks/.test(await page.evaluate(() => document.querySelector('#fbMsg')?.textContent || 'Thanks (closed)')), 'the player is thanked');
  await wait(2000); ok(await page.evaluate(() => !document.querySelector('#pcard')), 'the form closes itself after sending');
  await page.click('#pickFeedback'); await wait(200); await page.type('#fbText', 'second message right away'); await page.click('#fbSend'); await wait(300);
  ok(sent.length === 1 && /few seconds/.test(await page.$eval('#fbMsg', (e) => e.textContent)), 'a second message straight away is held back');
  await page.evaluate(() => window.__gm.closePcard()); await page.click('.tpick'); await wait(400); reply = 429;
  await page.evaluate(() => { document.querySelector('#moreBtn').click(); document.querySelector('#feedbackBtn').click(); }); await wait(200);
  ok(await page.evaluate(() => !!document.querySelector('#fbText') && !document.body.classList.contains('navopen')), 'Send feedback is in the phone menu and opens the form');
  // Season card asks "what would you change?": give the save one finished season, reopen the card, and send from it.
  await page.evaluate(() => { window.__gm.closePcard(); for (const k of Object.keys(localStorage)) { try { const g = JSON.parse(localStorage.getItem(k)); if (g && g.teamId && Array.isArray(g.history)) {
    g.history.push({ season: 1, record: '10-7', champ: 'x', awards: [], security: 60, playoffs: true, teamId: g.teamId, finish: 'Lost in the Wild Card' }); localStorage.setItem(k, JSON.stringify(g)); } } catch (_) {} } });
  await page.reload({ waitUntil: 'networkidle2' }); await wait(600); reply = 200; const before = sent.length;
  await page.evaluate(() => window.__gm.seasonCard()); await wait(300);
  ok(await page.evaluate(() => { const b = document.querySelector('#moment [data-act=ask]'); return !!b && /change/.test(b.textContent) && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1; }), 'season card asks what the player would change, and fits a phone');
  await page.click('#moment [data-act=ask]'); await wait(250);
  ok(await page.evaluate(() => { const t = document.querySelector('#fbText'); const top = document.elementFromPoint(innerWidth / 2, t.getBoundingClientRect().top + 5); return document.querySelector('input[name=fbKind]:checked').value === 'idea' && top === t && !!document.querySelector('#moment'); }), 'the ask opens the form on top of the card, set to Idea');
  await page.type('#fbText', 'more trades please'); await page.click('#fbSend'); await wait(400);
  const last = sent[sent.length - 1]; ok(sent.length === before + 1 && last.body.kind === 'idea' && /season card/.test(last.body.ctx.where) && last.body.message === 'more trades please', 'the season-card message is sent as an idea, marked as coming from the season card: ' + JSON.stringify(last && last.body));
  await wait(2000); ok(await page.evaluate(() => !document.querySelector('#pcard') && !!document.querySelector('#moment .revealbtn')), 'after sending, the form closes and the season card is still there');
  await ctx.close(); }
const sfxSrc = fs.readFileSync(new URL('../src/sfx.mjs', import.meta.url), 'utf8'), appSrc = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
const used = [...new Set([...appSrc.matchAll(/sfx\.([a-zA-Z]+)\(/g)].map((m) => m[1]))], missing = used.filter((n) => !new RegExp('\\n  ' + n + '\\(').test(sfxSrc));
ok(missing.length === 0, 'every sound the game asks for exists: missing ' + missing.join(','));
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
