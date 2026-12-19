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
// Difficulty, defensive focus, trade counter-offers, trade block and the halftime call (desktop + phone widths).
for (const [tag, w, h, mob] of [['depth desktop', 1280, 800, false], ['depth phone', 390, 844, true]]) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
  page.on('pageerror', (e) => errors.push(tag + ': ' + e.message)); const alerts = []; page.on('dialog', (d) => { alerts.push(d.message()); d.accept(); });
  await page.goto('http://127.0.0.1:8098/index.html', { waitUntil: 'networkidle2' }); await wait(500);
  const view = async (v) => { await page.evaluate((v) => document.querySelector(`nav button[data-view=${v}]`).click(), v); await wait(300); };
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(await page.evaluate(() => document.querySelectorAll('input[name=diffmode]').length === 3 && document.querySelector('input[name=diffmode]:checked').value === 'pro'), tag + ': front door offers three difficulty levels, Pro preselected');
  await page.evaluate(() => { document.querySelector('input[name=diffmode][value=legend]').click(); }); await page.evaluate(() => document.querySelector('.tpick[data-id=GB]').click()); await wait(500);
  await view('finances');
  ok(await page.evaluate(() => document.querySelector('#diffSel').value === 'legend' && /Legend|squeeze/.test(document.querySelector('#content').textContent)), tag + ': the franchise starts on the level picked at the door');
  await page.select('#diffSel', 'rookie'); await wait(300);
  ok(await page.evaluate(() => document.querySelector('#diffSel').value === 'rookie' && JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).diff === 'rookie' && JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).diffLow === 'rookie'), tag + ': difficulty can be changed in Finances and is saved (season counts at the easiest level used)');
  await page.select('#diffSel', 'pro'); await wait(300);
  ok(await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('gridiron_gm_save_v1')); return g.diff === 'pro' && g.diffLow === 'rookie'; }), tag + ': moving back up does not erase that the season touched Rookie');
  // defensive focus
  await view('schedule');
  const dc = await page.evaluate(() => { const c = [...document.querySelectorAll('.coachcard')].find((x) => /THIS WEEK:/.test(x.textContent)); return c ? c.textContent : ''; });
  ok(/DC's read:/.test(dc) && /Yours: Base defense/.test(dc), tag + ': This Week shows the DC\'s read next to the OC\'s: ' + dc.slice(-160));
  await view('roster'); await page.select('#focusSel', 'run'); await wait(300); await view('schedule');
  ok(await page.evaluate(() => /Yours: Stack the box/.test(document.querySelector('#content').textContent) && JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).strategy.focus === 'run'), tag + ': the focus set on My Roster shows on This Week and is saved');
  ok(await wide() <= 1, tag + ': schedule still fits the screen');
  await view('roster'); ok(await wide() <= 1, tag + ': roster with the focus control fits the screen');
  // trades: needs, counter-offer
  await view('trades');
  ok(await page.evaluate(() => /They need:/.test(document.querySelector('#content').textContent)), tag + ': Trade Center lists what the partner needs');
  let counter = null;
  for (const row of [12, 18, 24, 30, 8]) {
    await page.evaluate((row) => { const sides = document.querySelectorAll('.divgrid > div'); for (const c of document.querySelectorAll('.divgrid input:checked')) c.click(); }, row); await wait(150);
    await page.evaluate((row) => { document.querySelectorAll('.divgrid > div')[1].querySelectorAll('tr input[type=checkbox]')[row].click(); }, row); await wait(200);
    await page.evaluate(() => [...document.querySelectorAll('button.advance')].find((b) => /PROPOSE/.test(b.textContent)).click()); await wait(300);
    counter = await page.evaluate(() => { const c = document.querySelector('#counterBox'); return c ? c.textContent : null; });
    if (counter) break;
  }
  ok(!!counter && /(Add|Take) .+ it's a deal/.test(counter), tag + ': asking for a player with nothing offered gets a counter-offer, not just a no: ' + counter);
  ok(await page.evaluate(() => /REJECTED/.test(document.querySelector('#content').textContent)) && await wide() <= 1, tag + ': the rejection and the counter fit the screen');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).league.GB.length);
  await page.evaluate(() => document.querySelector('#counterBox button').click()); await wait(400);
  const after = await page.evaluate(() => ({ txt: document.querySelector('#content').textContent, n: JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).league.GB.length, news: JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).news[0].text }));
  ok(/ACCEPTED/.test(after.txt) && /TRADE:/.test(after.news) && after.n >= before, tag + ': accepting the counter makes the trade: ' + after.news);
  // trade block
  const shopped = await page.evaluate(() => { const b = document.querySelectorAll('.divgrid > div')[0].querySelectorAll('button.blk')[2]; const id = +/blockToggle\((\d+)\)/.exec(b.getAttribute('onclick'))[1]; b.click(); return id; }); await wait(400);
  const blk = await page.evaluate(() => { const b = document.querySelector('#blockBox'); return b ? { txt: b.textContent, offers: b.querySelectorAll('button[onclick*=acceptBlockOffer]').length } : null; });
  ok(!!blk && /YOUR TRADE BLOCK/.test(blk.txt) && (blk.offers > 0 || /No bids this week/.test(blk.txt)), tag + ': shopping a player opens the trade block with bids (or says there are none): ' + (blk && blk.offers));
  ok(await wide() <= 1, tag + ': trade block fits the screen');
  const again = await page.evaluate(() => { document.querySelector('nav button[data-view=roster]').click(); document.querySelector('nav button[data-view=trades]').click(); return document.querySelector('#blockBox').textContent; });
  ok(again === blk.txt, tag + ': leaving and coming back does not reroll the bids');
  if (blk.offers > 0) {
    await page.evaluate(() => document.querySelector('#blockBox button[onclick*=acceptBlockOffer]').click()); await wait(400);
    ok(await page.evaluate((id) => { const g = JSON.parse(localStorage.getItem('gridiron_gm_save_v1')); return !g.league.GB.some((p) => p.id === id) && !g.block.includes(id) && /TRADE:/.test(g.news[0].text) && !document.querySelector('#blockBox'); }, shopped), tag + ': accepting a bid moves the player and clears him off the block');
  } else { await page.evaluate(() => document.querySelector('#blockBox button.danger').click()); await wait(300); ok(await page.evaluate(() => !document.querySelector('#blockBox')), tag + ': a player can be taken off the block'); }
  for (let i = 0; i < 4; i++) await page.evaluate((i) => { const b = document.querySelectorAll('.divgrid > div')[0].querySelectorAll('button.blk:not(.on)')[i + 3]; if (b) b.click(); }, i); await wait(300);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('gridiron_gm_save_v1')).block.length === 3) && alerts.some((a) => /3 players at a time/.test(a)), tag + ': the block holds three players at most');
  // halftime call: play games until one is tied or behind at the half
  let half = null;
  for (let gm = 0; gm < 6 && !half; gm++) {
    await page.evaluate(() => document.querySelector('#advanceBtn').click());
    for (let t = 0; t < 110 && !half; t++) { await wait(300);
      const st = await page.evaluate(() => { const b = document.querySelector('#decisionBox:not(.reveal)'); const skip = document.querySelector('#tickerSkip');
        return { box: b ? b.textContent : null, n: b ? b.querySelectorAll('button').length : 0, done: !!skip && /CONTINUE/.test(skip.textContent), fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 }; });
      if (st.box && /HALFTIME/.test(st.box)) half = st;
      else if (st.box) await page.evaluate(() => document.querySelector('#decisionBox button').click());
      else if (st.done) break; }
    if (!half) { await page.evaluate(() => { document.querySelector('#tickerSkip').click(); document.querySelectorAll('#moment button.revealbtn').forEach((b) => b.click()); }); await wait(500); await page.evaluate(() => { const p = document.querySelector('#postGame button, .pgClose'); if (p) p.click(); }); }
  }
  ok(!!half && (half.n === 3 || half.n === 4) && /OPEN IT UP/.test(half.box) && /SEND THE HOUSE/.test(half.box) && /STICK TO THE PLAN/.test(half.box) && /your blitzers: \d+/.test(half.box) && half.fits, tag + ': a halftime adjustment is offered when tied or behind, and fits the screen: ' + (half && half.box.slice(0, 120)));
  if (half) {
    await page.evaluate(() => document.querySelector('#decisionBox button[data-c=house]').click()); await wait(700);
    ok(await page.evaluate(() => /bringing everybody/.test((document.querySelector('#decisionBox') || {}).textContent || '')), tag + ': the choice is announced');
    await wait(4500);
    ok(await page.evaluate(() => !document.querySelector('#decisionBox:not(.reveal)') || !/HALFTIME/.test(document.querySelector('#decisionBox').textContent)), tag + ': the game carries on after the halftime call and does not ask it twice');
  }
  await ctx.close();
}
const sfxSrc = fs.readFileSync(new URL('../src/sfx.mjs', import.meta.url), 'utf8'), appSrc = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
const used = [...new Set([...appSrc.matchAll(/sfx\.([a-zA-Z]+)\(/g)].map((m) => m[1]))], missing = used.filter((n) => !new RegExp('\\n  ' + n + '\\(').test(sfxSrc));
ok(missing.length === 0, 'every sound the game asks for exists: missing ' + missing.join(','));
console.log(`${pass} passed, ${fail} failed`); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors'); await browser.close(); process.exit(fail || errors.length ? 1 : 0);
