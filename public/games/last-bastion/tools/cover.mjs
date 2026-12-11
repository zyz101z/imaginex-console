// Compose cover.jpg (1024x1536 console cartridge art) from the raw cover_art image + title lettering.
//   node tools/art.mjs cut cover_art && node tools/cover.mjs
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const src = path.join(HERE, '..', 'sprites', 'cover_art.jpg');
const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1024' height='1536'>
<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0.05' stop-color='#fff8d6'/><stop offset='0.5' stop-color='#ffcf5c'/><stop offset='0.95' stop-color='#e2731d'/></linearGradient>
<linearGradient id='sh' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1a0a04' stop-opacity='0.75'/><stop offset='1' stop-color='#1a0a04' stop-opacity='0'/></linearGradient></defs>
<rect width='1024' height='340' fill='url(#sh)'/>
<g font-family='DejaVu Serif, Georgia, serif' font-weight='bold' text-anchor='middle'>
<text x='512' y='166' font-size='104' textLength='940' lengthAdjust='spacingAndGlyphs' fill='#3a1705' stroke='#3a1705' stroke-width='20' stroke-linejoin='round'>LAST BASTION</text>
<text x='512' y='160' font-size='104' textLength='940' lengthAdjust='spacingAndGlyphs' fill='url(#g)' stroke='#5a2508' stroke-width='3'>LAST BASTION</text>
<text x='512' y='226' font-size='38' letter-spacing='14' fill='#ffe9b8' stroke='#3a1705' stroke-width='8' paint-order='stroke' stroke-linejoin='round'>TOWER DEFENSE</text></g></svg>`;
await sharp(src).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 88 }).toFile(path.join(HERE, '..', 'cover.jpg'));
fs.unlinkSync(src); // the un-lettered art stays in the raw folder only
console.log('cover.jpg written');
