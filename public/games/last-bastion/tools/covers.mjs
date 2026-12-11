// Generate cover-art OPTIONS for the console cartridge (not shipped: output goes to D:\ImagineX\last_bastion_cover_art).
//   MESHY_API_KEY=... node tools/covers.mjs            generate any missing options, then build the crops
// Each option is saved as: <id>_original.png (as generated), <id>_1024x1536.jpg (cartridge size, no lettering),
// <id>_titled_1024x1536.jpg (with the LAST BASTION lettering).
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
const OUT = '/mnt/d/ImagineX/last_bastion_cover_art'; fs.mkdirSync(OUT, { recursive: true });
const KEY = process.env.MESHY_API_KEY || ''; const BASE = 'https://api.meshy.ai/openapi/v1/text-to-image';
const STYLE = 'Stylized hand-painted fantasy game key art, rich saturated colors, dramatic warm rim lighting, smooth painterly rendering, NOT pixel art, no text, no letters, no logo, no UI, no border. Vertical box-art composition; the top quarter of the image is open sky with no characters so a title can be placed there.';
const OPTIONS = [
  { id: 'A_commander', prompt: 'A heroic knight commander with short brown hair, ornate silver and red armor, a flowing red cape and a red lion-crest shield stands in the foreground on a stone rampart with his glowing golden sword raised, seen from a low angle. Behind him a blue-roofed stone castle gate with archer towers firing arrows. In the stormy sunset sky above looms the huge shadowy face of a horned demon king with a burning crown and glowing eyes. A horde of goblins and orcs with torches charges up the road below' },
  { id: 'B_dragon_siege', prompt: 'A colossal crimson dragon with golden horns swoops down breathing fire at a line of fantasy defence towers on a winding dirt road: a wooden archer tower, a stone cannon tower firing, a wizard spire with a glowing violet orb shooting a magic bolt, and an ice crystal obelisk. Armored soldiers with blue tabards hold the road against orcs and goblins. A blue-roofed castle on a hill in the background under a fiery orange and purple sunset' },
  { id: 'C_last_gate', prompt: 'A lone stone fortress gate with two blue-roofed towers and glowing windows stands on a rocky hill at the centre, banners flying, defended by glowing towers on both sides. An enormous dark army with hundreds of torches, trolls, a bone-armored orc warlord on a war boar and winged gargoyles converges on it along a winding road from the foreground. Purple lightning strikes a black spired citadel on the far horizon, with a volcano and snowy mountains in the distance' },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, url, body) { for (let i = 0; i < 6; i++) { const r = await fetch(url, { method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); if (r.status === 429 || r.status >= 500) { await sleep(8000 * (i + 1)); continue; } const t = await r.text(); if (!r.ok) throw new Error(r.status + ' ' + t.slice(0, 200)); return JSON.parse(t); } throw new Error('gave up'); }
const title = `<svg xmlns='http://www.w3.org/2000/svg' width='1024' height='1536'>
<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0.05' stop-color='#fff8d6'/><stop offset='0.5' stop-color='#ffcf5c'/><stop offset='0.95' stop-color='#e2731d'/></linearGradient>
<linearGradient id='sh' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1a0a04' stop-opacity='0.75'/><stop offset='1' stop-color='#1a0a04' stop-opacity='0'/></linearGradient></defs>
<rect width='1024' height='340' fill='url(#sh)'/>
<g font-family='DejaVu Serif, Georgia, serif' font-weight='bold' text-anchor='middle'>
<text x='512' y='166' font-size='104' textLength='940' lengthAdjust='spacingAndGlyphs' fill='#3a1705' stroke='#3a1705' stroke-width='20' stroke-linejoin='round'>LAST BASTION</text>
<text x='512' y='160' font-size='104' textLength='940' lengthAdjust='spacingAndGlyphs' fill='url(#g)' stroke='#5a2508' stroke-width='3'>LAST BASTION</text>
<text x='512' y='226' font-size='38' letter-spacing='14' fill='#ffe9b8' stroke='#3a1705' stroke-width='8' paint-order='stroke' stroke-linejoin='round'>TOWER DEFENSE</text></g></svg>`;
await Promise.all(OPTIONS.map(async (o, n) => {
  const raw = path.join(OUT, o.id + '_original.png');
  if (!fs.existsSync(raw)) {
    if (!KEY) throw new Error('MESHY_API_KEY not set');
    await sleep(n * 6000);
    const { result: id } = await api('POST', BASE, { ai_model: 'nano-banana-pro', prompt: o.prompt + '. ' + STYLE, aspect_ratio: '3:4' });
    for (let i = 0; i < 120; i++) { await sleep(5000); const t = await api('GET', `${BASE}/${id}`); if (t.status === 'SUCCEEDED') { const url = t.image_url || t.image_urls[0]; fs.writeFileSync(raw, Buffer.from(await (await fetch(url)).arrayBuffer())); break; } if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error(o.id + ' ' + t.status); }
  }
  const plain = path.join(OUT, o.id + '_1024x1536.jpg');
  await sharp(raw).resize(1024, 1536, { fit: 'cover', position: 'centre' }).jpeg({ quality: 92 }).toFile(plain);
  await sharp(plain).composite([{ input: Buffer.from(title) }]).jpeg({ quality: 90 }).toFile(path.join(OUT, o.id + '_titled_1024x1536.jpg'));
  console.log('OK', o.id);
}));
// contact sheet for a quick look
const tiles = await Promise.all(OPTIONS.map(async (o, i) => ({ input: await sharp(path.join(OUT, o.id + '_titled_1024x1536.jpg')).resize(400, 600).toBuffer(), left: i * 410, top: 0 })));
await sharp({ create: { width: 410 * OPTIONS.length - 10, height: 600, channels: 3, background: { r: 20, g: 14, b: 10 } } }).composite(tiles).jpeg({ quality: 86 }).toFile(path.join(OUT, '_contact_sheet.jpg'));
console.log('done ->', OUT);
