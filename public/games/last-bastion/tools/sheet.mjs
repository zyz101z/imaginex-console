// contact sheet of cut sprites on a grass-ish background: node tools/sheet.mjs out.png [prefix|ids...]
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const DIR = path.join(HERE, '..', 'sprites');
const [out, ...sel] = process.argv.slice(2);
let files = fs.readdirSync(DIR).filter((f) => f.endsWith('.png')).sort();
if (sel.length) files = files.filter((f) => sel.some((s) => f.startsWith(s)));
const CELL = 240, COLS = Math.min(6, files.length), ROWS = Math.ceil(files.length / COLS);
const comps = [];
for (let i = 0; i < files.length; i++) {
  const b = await sharp(path.join(DIR, files[i])).resize(CELL - 20, CELL - 20, { fit: 'inside' }).toBuffer(); const m = await sharp(b).metadata();
  comps.push({ input: b, left: (i % COLS) * CELL + Math.round((CELL - m.width) / 2), top: Math.floor(i / COLS) * CELL + (CELL - 10 - m.height) });
}
await sharp({ create: { width: COLS * CELL, height: ROWS * CELL, channels: 3, background: { r: 96, g: 150, b: 70 } } }).composite(comps).png().toFile(out);
console.log(out, files.length);
