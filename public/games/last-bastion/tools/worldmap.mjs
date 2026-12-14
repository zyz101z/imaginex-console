// The scrolling world map: five region paintings (Meshy), cross-faded side by side into sprites/bg_world.jpg.
//   MESHY_API_KEY=... node tools/worldmap.mjs gen [n ...]   paint missing panels (or the numbered ones, forced); 9 credits each
//   node tools/worldmap.mjs stitch                          rebuild sprites/bg_world.jpg from the raws (no credits)
// Every panel is plain text-to-image with one shared style line. (Image-to-image from the previous panel was tried and
// copied the old region's castle and lakes into the new one.)
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '..', 'sprites'), RAW = process.env.BASTION_RAW || '/mnt/d/ImagineX/last_bastion_art_raw';
const KEY = process.env.MESHY_API_KEY || '', T2I = 'https://api.meshy.ai/openapi/v1/text-to-image';
export const PANEL = 720, OVERLAP = 150, WORLD_W = PANEL * 5 - OVERLAP * 4; // 3000 x 720
const STYLE = 'Hand-painted fantasy strategy game world map terrain, seen from high above at a slight tilt like an illustrated campaign map, small stylized landmarks, rich saturated colors, smooth painterly rendering, soft even daylight. The landscape fills the whole square frame from edge to edge: no parchment, no border, no frame, no vignette, no sky, no horizon, no roads, no text, no labels, no compass, no characters, NOT pixel art.';
const LAND = [
  'A bright green woodland kingdom: rolling meadows, dense round-topped oak and pine forest, a winding blue river with a stone bridge, a watermill, a few thatched cottages, and one proud stone castle with blue roofs near the left side',
  'A gloomy purple-green swamp: murky pools, twisted dead trees, giant glowing mushrooms, drifting green witch-lights, sunken stone ruins and a rotten wooden causeway',
  'A frozen mountain realm: jagged snow-covered peaks, blue glaciers, a frozen lake, snowy pine woods and an ancient stone crypt entrance carved into a cliff',
  'A volcanic wasteland: black ash plains, cracked ground with glowing lava rivers, charred dead trees, basalt spires and one great smoking volcano',
  'A cursed dark realm: jagged black rock, violet glowing cracks and crystals, thorn thickets, bone piles, and a tall black spired citadel crackling with violet lightning near the right side',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, url, body) {
  for (let a = 0; a < 6; a++) {
    const r = await fetch(url, { method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429 || r.status >= 500) { await sleep(8000 * (a + 1)); continue; }
    const t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`); return JSON.parse(t);
  }
  throw new Error('rate limited / server errors, gave up');
}
const raw = (i) => path.join(RAW, `bg_wm_${i}.png`);
async function paint(i) {
  const base = T2I, body = { ai_model: 'nano-banana-pro', prompt: `A full-bleed close crop from the middle of a much larger painted map, the terrain running off all four edges of the image: ${LAND[i]}. The entire image shows only this one kind of land, touching every edge. ${STYLE} Not a diorama, not a floating tile, not an island, no blank background, no margin.`, aspect_ratio: '1:1' };
  const { result: id } = await api('POST', base, body);
  for (let k = 0; k < 120; k++) {
    await sleep(5000); const t = await api('GET', `${base}/${id}`);
    if (t.status === 'SUCCEEDED') { const url = t.image_url || (t.image_urls && t.image_urls[0]); fs.writeFileSync(raw(i), Buffer.from(await (await fetch(url)).arrayBuffer())); return; }
    if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error(`${t.status}: ${JSON.stringify(t.task_error || {})}`);
  }
  throw new Error('timeout');
}
// Each panel after the first fades in over OVERLAP px along a wavy line, so the join reads as terrain changing, not a seam.
async function stitch() {
  const layers = [];
  for (let i = 0; i < 5; i++) {
    const { data } = await sharp(raw(i)).resize(PANEL, PANEL, { fit: 'cover' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (i > 0) for (let y = 0; y < PANEL; y++) {
      const shift = Math.sin(y * 0.021 + i * 1.7) * 20 + Math.sin(y * 0.057 + i) * 8;
      for (let x = 0; x < OVERLAP + 30; x++) { const u = (x - 28 - shift) / (OVERLAP - 50), a = Math.max(0, Math.min(1, u)); data[(y * PANEL + x) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a)); }
    }
    layers.push({ input: await sharp(data, { raw: { width: PANEL, height: PANEL, channels: 4 } }).png().toBuffer(), left: i * (PANEL - OVERLAP), top: 0 });
  }
  await sharp({ create: { width: WORLD_W, height: PANEL, channels: 3, background: '#1a120a' } }).composite(layers).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(OUT, 'bg_world.jpg'));
  console.log('bg_world.jpg', WORLD_W + 'x' + PANEL, Math.round(fs.statSync(path.join(OUT, 'bg_world.jpg')).size / 1024) + ' KB');
}
const [cmd, ...ids] = process.argv.slice(2);
if (cmd === 'gen') { if (!KEY) throw new Error('MESHY_API_KEY not set'); for (let i = 0; i < 5; i++) if (ids.includes(String(i)) || (!ids.length && !fs.existsSync(raw(i)))) { console.log('painting panel', i); await paint(i); const md = await sharp(raw(i)).metadata(); console.log('  done', md.width + 'x' + md.height); } await stitch(); }
else if (cmd === 'stitch') await stitch();
