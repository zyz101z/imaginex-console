// Screenshot every level's backdrop with all plots visible (layout review).  node test/browser.levels.mjs <outdir> [ids...]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url); const puppeteer = require('puppeteer-core');
const out = process.argv[2] || '.'; const ids = process.argv.slice(3).map(Number);
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const exe = path.join(root, fs.readdirSync(root)[0], 'chrome-linux64', 'chrome');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 }); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
for (const id of ids.length ? ids : [...Array(20).keys()]) {
  await page.goto('http://127.0.0.1:8097/index.html?level=' + id, { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.__eh && window.__eh.world);
  await page.evaluate(() => { localStorage.clear(); const w = window.__eh.world; w.state = 'run'; w.wave = 3; const ts = Object.keys(window.__eh.ENEMIES); ts.forEach((t, i) => { for (const pi in w.paths) { const e = w.spawn(t, +pi, 120 + (i * (w.paths[pi].total - 300)) / ts.length); } }); w.state = 'prep'; });
  await new Promise((r) => setTimeout(r, 350)); await page.screenshot({ path: path.join(out, `L${String(id).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 80 });
}
console.log(errors.length ? errors.join('\n') : 'ok'); await browser.close();
