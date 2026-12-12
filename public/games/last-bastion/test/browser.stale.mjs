// A browser holding an OLD cached copy of a module must still start the game (import map versions every module),
// and if the modules truly cannot load the loading screen must say so and offer a reload.
//   node test/browser.stale.mjs <path to an old audio.js>   (git show HEAD~N:.../src/audio.js > old.js)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const old = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : 'export const settings = {}; export function sfx() {}';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const b = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox'] });
async function run(match) {
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.setRequestInterception(true);
  p.on('request', (r) => { if (match(r.url())) r.respond({ status: 200, contentType: 'text/javascript', body: old }); else r.continue(); });
  await p.goto('http://127.0.0.1:8097/index.html?fresh=1', { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 1500));
  const st = await p.evaluate(() => ({ booted: !!window.__eh, screen: window.__eh ? window.__eh.state.screen : null, failBtn: !!document.getElementById('bootfail') })); await p.close(); return { ...st, errs };
}
let r = await run((u) => u.endsWith('/src/audio.js'));            // only the un-versioned URL is stale, as in a real browser cache
ok(r.booted && r.screen === 'title' && !r.errs.length, 'stale un-versioned module does not stop the game: ' + JSON.stringify(r));
r = await run((u) => /\/src\/audio\.js(\?|$)/.test(u));          // every copy is broken
ok(!r.booted && r.failBtn, 'a real load failure shows the reload message: ' + JSON.stringify(r));
console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
