// Does what you SEE at the plate match what the game JUDGED?   node test/browser.contact.mjs [swings]
// Throws a few thousand pitches at human-controlled batters of both hands, with the batter anywhere in the box, the ball
// anywhere near the plate and the swing anywhere from far too early to far too late. At the instant the ball is judged it
// measures the bat that is actually on screen (opaque pixels of the frame being drawn, at the ball's height) against the
// ball, and checks the call and the on-screen note against that picture.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const N = +(process.argv[2] || 3000);
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto('http://127.0.0.1:8098/index.html?fresh=1', { waitUntil: 'networkidle0' });
await page.click('#t-new'); await sleep(100); await page.click('#n-go'); await sleep(200); await page.click('#modalbox .btn'); await sleep(100); await page.click('#go'); await sleep(300);
const res = await page.evaluate(async (N) => {
  const m = window.__dd.match, DU = window.__dd.DU, g = m.g, K = 2, BALL_H = 17;
  m.paused = true; m.settings.assist = false;
  // the bat on screen: for each frame, the opaque span (px from the anchor) in the rows the ball crosses at
  const man = await (await fetch('art/manifest.json')).json(), M = man.sheets.bat;
  // the batter is drawn in one of three builds: the bat must reach exactly as far in every one of them
  const spans = {};
  for (const build of ['reg', 'slim', 'stocky']) {
    const im = new Image(); await new Promise((r) => { im.onload = r; im.src = 'art/' + build + '.png'; });
    const c = document.createElement('canvas'); c.width = M.w * M.frames; c.height = M.h; const x = c.getContext('2d'); x.drawImage(im, -M.x, -M.y);
    const sp = spans[build] = [];
    for (let f = 0; f < M.frames; f++) { const d = x.getImageData(f * M.w, 0, M.w, M.h).data; let lo = 1e9, hi = -1e9; for (let yy = M.ay - (BALL_H + 2) * K - 4; yy <= M.ay - (BALL_H + 2) * K + 4; yy++) for (let xx = 0; xx < M.w; xx++) if (d[(yy * M.w + xx) * 4 + 3] > 0) { lo = Math.min(lo, xx - M.ax); hi = Math.max(hi, xx - M.ax); } sp.push([lo, hi]); }
  }
  const span = spans.reg, buildDiff = []; for (const build of ['slim', 'stocky']) for (let f = 0; f < M.frames; f++) if ((span[f][1] >= 16 || spans[build][f][1] >= 16) && spans[build][f][1] !== span[f][1]) buildDiff.push(build + ' frame ' + f + ': ' + spans[build][f][1] + ' vs ' + span[f][1]);
  const bad = [], tally = {}; let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const say = (k) => { tally[k] = (tally[k] || 0) + 1; };
  for (let i = 0; i < N; i++) {
    g.half = m.us; g.outs = 0; g.balls = 0; g.strikes = 0; g.bases = [null, null, null]; m.view = m.snap(); m.startPA(true);
    let guard = 0; while (m.phase !== 'flight' && guard++ < 4000) m.update(0.02);
    const b = m.curBatter, p = m.pitch, hand = b.bats === 'L' ? -1 : 1;
    const W = DU.timingWindow(b) * DU.humanEase(m.info.tierIdx), te = (rnd() * 2 - 1) * W * 1.6, ox = (rnd() * 2 - 1) * DU.BOX, ballX = DU.PLATE_X + (rnd() * 2 - 1) * 20;
    p.vx = 0; p.wob = 0; p.accel = 0; p.x = ballX; m.ox = ox;
    const sw = p.T - DU.CONTACT_T - te;                      // when he has to press the button
    p.t = Math.max(0.01, Math.min(sw, p.T - 0.002)) - 0.001; m.update(0.001);
    if (sw < p.T) m.swing();
    while (!m.crossed) m.update(1 / 120);                    // ball reaches the plate, the game judges it
    m.draw();
    const L = m.lastSwing; if (!L || sw >= p.T) { say('no swing'); continue; }
    // the bat proper starts at his hands (HANDS px out from the anchor); nearer than that the ball is on his body, not the bat.
    // On an on-time swing the game shows frame 4 as the ball arrives and frame 5 a sixtieth of a second later: both count.
    const f = m.swingFrame(M.frames), ax = Math.round(m.batterDrawX() * K), r = Math.round(2.2 * K), bx = Math.round(p.x * K), HANDS = 16;
    const on = (fr, r) => { const hi = span[fr][1]; if (hi < HANDS) return false; const a = hand > 0 ? ax + HANDS : ax - hi, z = hand > 0 ? ax + hi : ax - HANDS; return bx + r >= a && bx - r <= z; };
    const touch = on(f, r + 1) || (f === 4 && on(5, r + 1)), clear = !(on(f, r - 1) || (f === 4 && on(5, r - 1))), tip = Math.max(span[4][1], span[5][1]);
    const beyond = hand > 0 ? bx - (r - 1) > ax + tip : bx + (r - 1) < ax - tip; // ball is past the end of the bat
    const k = L.contact, info = { i, bats: b.bats, con: b.con, te: +L.te.toFixed(3), off: +((p.x - DU.sweetX(b, ox)) * hand).toFixed(1), frame: f, kind: k.kind, note: L.note };
    if (k.kind !== 'miss') { say(k.mishit ? 'mishit' : 'contact'); if (!touch) bad.push({ why: 'CONTACT but the bat on screen is not on the ball', ...info }); }
    else if (k.timing) { say('miss: timing'); if (!/too early|too late/.test(L.note)) bad.push({ why: 'timing miss without an early/late note', ...info }); if (f === 4 && !clear) bad.push({ why: 'TIMING MISS but the bat is shown flat on the ball', ...info }); }
    else { say('miss: reach'); if (!clear) bad.push({ why: 'MISS but the bat on screen is on the ball', ...info });
      if (beyond !== /beyond the end/.test(L.note) || !beyond !== /in on your hands|the pitch hit you/.test(L.note)) bad.push({ why: 'note names the wrong side', beyond, ...info }); }
    if (/too early/.test(L.note) && L.te <= 0 || /too late/.test(L.note) && L.te >= 0) bad.push({ why: 'early/late note is backwards', ...info });
    while (m.phase !== 'ready' && m.phase !== 'windup' && guard++ < 40000) { if (m.P && m.phase === 'field') { m.P.done || (m.P.t = 99); } m.update(0.05); }
  }
  // a pitch nobody swings at that crosses where the batter is standing hits him: he takes first, forced runners move up
  for (let i = 0; i < 200; i++) {
    g.half = m.us; g.outs = 0; g.balls = 0; g.strikes = 0; g.bases = [null, null, null]; m.view = m.snap(); m.startPA(true);
    let guard = 0; while (m.phase !== 'flight' && guard++ < 4000) m.update(0.02);
    const b = m.curBatter, p = m.pitch, hand = b.bats === 'L' ? -1 : 1, ox = (rnd() * 2 - 1) * DU.BOX, off = -(10 + rnd() * 34);
    p.vx = 0; p.wob = 0; p.accel = 0; m.ox = ox; p.x = DU.sweetX(b, ox) + off * hand; p.t = p.T - 0.01;
    const before = g.batIdx[g.half]; while (!m.crossed) m.update(1 / 120);
    // on screen: is the ball inside the batter's body (the opaque span of the frame being drawn, short of his hands)?
    const f = m.swingFrame(M.frames), ax = Math.round(m.batterDrawX() * K), bx = Math.round(p.x * K), lo = span[f][0], a = hand > 0 ? ax + lo : ax - 11, z = hand > 0 ? ax + 11 : ax - lo;
    const inBody = bx + 3 >= a && bx - 3 <= z, clear = bx + 6 < a || bx - 6 > z, hbp = m.out && m.out.result === 'HBP';
    say(hbp ? 'hit by pitch' : 'taken');
    if (hbp && clear) bad.push({ why: 'HIT BY PITCH but the ball is nowhere near him on screen', i, bats: b.bats, off: +off.toFixed(1) });
    if (!hbp && inBody && off < -24) bad.push({ why: 'ball passes through his body and nothing is called', i, bats: b.bats, off: +off.toFixed(1), res: m.out && m.out.kind });
    if (hbp && (g.bases[0] !== b || g.batIdx[g.half] !== before + 1)) bad.push({ why: 'hit batter did not take first', i });
    while (m.phase !== 'ready' && m.phase !== 'windup' && guard++ < 40000) m.update(0.05);
  }
  for (const d of buildDiff) bad.push({ why: 'the bat reaches a different distance in another build', d });
  return { tally, bad: bad.slice(0, 25), nbad: bad.length, span };
}, N);
console.log('bat span by frame (px from anchor):', JSON.stringify(res.span));
console.log(JSON.stringify(res.tally));
for (const b of res.bad) console.log(JSON.stringify(b));
console.log(res.nbad ? res.nbad + ' MISMATCHES' : 'picture and call agree on every swing'); console.log(errors.length ? errors.join('\n') : 'no page errors');
await browser.close(); process.exit(res.nbad || errors.length ? 1 : 0);
