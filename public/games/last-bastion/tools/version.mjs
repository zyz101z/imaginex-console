// Stamp a release version on EVERY module, not just main.js.
//   node tools/version.mjs 15        (run from the game folder before each release; with no number it bumps by one)
// Why: index.html used to load src/main.js?v=N but main.js's own imports (audio.js, render.js, ...) had no version. A browser
// holding an older cached audio.js then failed with "does not provide an export named ..." and the game sat on the loading
// screen forever (seen 2026-12-12 on the local server, which sends no Cache-Control). An import map rewrites every module URL
// to ?v=N, so one number busts them all, and the source files keep plain imports that Node tests can load.
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); const file = path.join(root, 'index.html'); let html = fs.readFileSync(file, 'utf8');
const cur = +(html.match(/src\/main\.js\?v=(\d+)/) || [0, 0])[1]; const v = +process.argv[2] || cur + 1;
const mods = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) mods.push('./' + path.relative(root, p).split(path.sep).join('/')); } })(path.join(root, 'src'));
mods.sort(); const map = `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(mods.map((m) => [m, `${m}?v=${v}`])) })}</script>`;
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '');
html = html.replace(/<script type="module" src="src\/main\.js\?v=\d+"><\/script>/, `${map}\n<script type="module" src="src/main.js?v=${v}"></script>`);
fs.writeFileSync(file, html); console.log(`version ${cur} -> ${v}; ${mods.length} modules mapped`);
