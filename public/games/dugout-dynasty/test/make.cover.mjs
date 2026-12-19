// Renders a stand-in cover from the title screen (replace cover.jpg with real art any time).   node test/make.cover.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(process.env.PPT_DIR ? process.env.PPT_DIR + '/' : import.meta.url);
const puppeteer = require('puppeteer-core');
const root = path.join(os.homedir(), '.cache/puppeteer/chrome'); const ver = fs.readdirSync(root)[0];
const browser = await puppeteer.launch({ executablePath: path.join(root, ver, 'chrome-linux64', 'chrome'), headless: 'new', args: ['--no-sandbox', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
await page.goto('http://127.0.0.1:8098/index.html', { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 1900));
await page.evaluate(() => { for (const id of ['title-btns', 'title-foot']) document.getElementById(id).style.display = 'none'; document.querySelector('.corner').style.display = 'none'; document.querySelector('.logo').style.top = '150px'; });
await page.screenshot({ path: process.argv[2] || 'cover.jpg', type: 'jpeg', quality: 88 });
await browser.close();
