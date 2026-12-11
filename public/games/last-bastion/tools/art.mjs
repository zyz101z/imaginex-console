// Last Bastion art pipeline: Meshy text-to-image -> chroma cutout -> trimmed, downscaled PNG sprite.
//   MESHY_API_KEY=... node tools/art.mjs gen [id ...]     generate missing raws (or the named ids, forced) then cut
//   node tools/art.mjs cut [id ...]                        re-cut from raws only (no credits)
//   node tools/art.mjs list                                show manifest + what exists
// Raws live OUTSIDE the public folder (RAW dir) so originals are never shipped.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST, STYLE } from './manifest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'sprites');
const RAW = process.env.BASTION_RAW || '/mnt/d/ImagineX/last_bastion_art_raw';
const KEY = process.env.MESHY_API_KEY || '';
const BASE_T2I = 'https://api.meshy.ai/openapi/v1/text-to-image';
const BG = { magenta: [255, 0, 255], green: [0, 255, 0], blue: [0, 0, 255] };
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(RAW, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function promptFor(m) {
  if (m.full) return `${m.prompt}. ${STYLE.full}`;
  const bg = m.bg || 'magenta';
  const view = STYLE.view[m.kind] || '';
  return `${m.prompt}. ${view} ${STYLE.anchor} Isolated on a perfectly flat, uniform, solid pure ${bg} (${bg === 'magenta' ? '#FF00FF' : bg === 'green' ? '#00FF00' : '#0000FF'}) background that fills the whole frame, no gradient, no floor, no cast shadow, no vignette.`;
}

async function api(method, url, body) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(url, { method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429 || r.status >= 500) { await sleep(8000 * (attempt + 1)); continue; }
    const t = await r.text();
    if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`);
    return JSON.parse(t);
  }
  throw new Error('rate limited / server errors, gave up');
}

async function generate(m) {
  const body = { ai_model: m.model || 'nano-banana-pro', prompt: promptFor(m) };
  if (m.aspect) body.aspect_ratio = m.aspect;
  let BASE = BASE_T2I;
  if (m.ref) { // image-to-image: restyle an existing raw (keeps angle, scale and style consistent)
    BASE = BASE_T2I.replace('text-to-image', 'image-to-image');
    const small = await sharp(path.join(RAW, m.ref + '.png')).resize(768, 768, { fit: 'inside' }).jpeg({ quality: 88 }).toBuffer();
    body.reference_image_urls = ['data:image/jpeg;base64,' + small.toString('base64')];
  }
  const { result: id } = await api('POST', BASE, body);
  for (let i = 0; i < 120; i++) {
    await sleep(5000);
    const t = await api('GET', `${BASE}/${id}`);
    if (t.status === 'SUCCEEDED') {
      const url = t.image_url || (t.image_urls && t.image_urls[0]);
      if (!url) throw new Error('no image url in ' + JSON.stringify(t).slice(0, 300));
      const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
      fs.writeFileSync(path.join(RAW, m.id + '.png'), buf);
      return;
    }
    if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error(`${t.status}: ${JSON.stringify(t.task_error || {})}`);
  }
  throw new Error('timeout');
}

// Chroma cutout: border flood fill (loose) + global strict key + despill + edge feather.
async function cut(m) {
  const rawPath = path.join(RAW, m.id + '.png');
  if (!fs.existsSync(rawPath)) return false;
  if (m.full) {
    let im = sharp(rawPath);
    if (m.crop) { const md = await im.metadata(); const [x0, y0, x1, y1] = m.crop; im = im.extract({ left: Math.round(md.width * x0), top: Math.round(md.height * y0), width: Math.round(md.width * (x1 - x0)), height: Math.round(md.height * (y1 - y0)) }); }
    await im.resize(m.size[0], m.size[1], { fit: 'cover' }).jpeg({ quality: m.quality || 84 }).toFile(path.join(OUT, m.id + '.jpg'));
    return true;
  }
  const { data, info } = await sharp(rawPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  // estimate the real background colour from the border (models rarely hit the exact hex)
  // median of the border pixels (models rarely hit the exact hex, and sometimes drift a long way from it)
  const bR = [], bG = [], bB = [];
  const border = (x, y) => { const i = (y * W + x) * 4; bR.push(data[i]); bG.push(data[i + 1]); bB.push(data[i + 2]); };
  for (let x = 0; x < W; x += 2) { border(x, 0); border(x, H - 1); border(x, 2); border(x, H - 3); }
  for (let y = 0; y < H; y += 2) { border(0, y); border(W - 1, y); border(2, y); border(W - 3, y); }
  const med = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  const bg = [med(bR), med(bG), med(bB)];
  const dist = new Float32Array(N);
  for (let p = 0; p < N; p++) { const i = p * 4; const dr = data[i] - bg[0], dg = data[i + 1] - bg[1], db = data[i + 2] - bg[2]; dist[p] = Math.sqrt(dr * dr + dg * dg + db * db); }
  const LOOSE = m.loose || 105, STRICT = m.strict || 60;
  const mask = new Uint8Array(N); // 1 = background
  const stack = [];
  const push = (p) => { if (!mask[p] && dist[p] < LOOSE) { mask[p] = 1; stack.push(p); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) { const p = stack.pop(); const x = p % W; if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < N - W) push(p + W); }
  if (m.fillKey) { for (let p = 0; p < N; p++) if (!mask[p] && dist[p] < LOOSE) { data[p * 4] = m.fillKey[0]; data[p * 4 + 1] = m.fillKey[1]; data[p * 4 + 2] = m.fillKey[2]; } }
  else for (let p = 0; p < N; p++) if (dist[p] < STRICT) mask[p] = 1; // enclosed holes (between legs, arches)
  // despeckle: drop tiny opaque islands (keep the biggest components)
  const comp = new Int32Array(N); let nc = 0; const sizes = [0];
  for (let s = 0; s < N; s++) {
    if (mask[s] || comp[s]) continue; nc++; let size = 0; const st = [s]; comp[s] = nc;
    while (st.length) { const p = st.pop(); size++; const x = p % W; const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p >= W ? p - W : -1, p < N - W ? p + W : -1]; for (const q of nb) if (q >= 0 && !mask[q] && !comp[q]) { comp[q] = nc; st.push(q); } }
    sizes.push(size);
  }
  const biggest = Math.max(...sizes); const minKeep = Math.max(60, biggest * (m.keepFrac || 0.004));
  for (let p = 0; p < N; p++) if (!mask[p] && sizes[comp[p]] < minKeep) mask[p] = 1;
  // alpha + despill on edge pixels (pull the key colour out of fringe pixels)
  const key = m.bg || 'magenta';
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (mask[p]) { data[i + 3] = 0; continue; }
    const x = p % W; let nearBg = 0;
    for (let dy = -2; dy <= 2 && !nearBg; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, q = p + dy * W + dx; if (xx < 0 || xx >= W || q < 0 || q >= N) continue; if (mask[q]) { nearBg = Math.max(Math.abs(dx), Math.abs(dy)); break; } }
    if (nearBg) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (key === 'magenta') { const lim = g + 18; if (r > lim && b > lim) { const ex = Math.min(r - lim, b - lim); data[i] = r - ex * 0.9; data[i + 2] = b - ex * 0.9; } }
      else if (key === 'green') { const lim = Math.max(r, b) + 12; if (g > lim) data[i + 1] = lim; }
      else { const lim = Math.max(r, g) + 12; if (b > lim) data[i + 2] = lim; }
      if (nearBg === 1) data[i + 3] = Math.min(data[i + 3], dist[p] < LOOSE * 1.25 ? 90 : 215);
    }
  }
  let img = sharp(data, { raw: { width: W, height: H, channels: 4 } }).trim({ threshold: 1 });
  const tb = await img.png().toBuffer();
  const meta = await sharp(tb).metadata();
  const maxDim = m.px || 256; const scale = maxDim / Math.max(meta.width, meta.height);
  await sharp(tb).resize(Math.round(meta.width * scale), Math.round(meta.height * scale), { kernel: 'lanczos3' }).png({ compressionLevel: 9, palette: false }).toFile(path.join(OUT, m.id + '.png'));
  return true;
}

const [cmd, ...ids] = process.argv.slice(2);
const pick = ids.length ? MANIFEST.filter((m) => ids.includes(m.id)) : MANIFEST;
if (cmd === 'list') {
  for (const m of MANIFEST) console.log(m.id.padEnd(22), m.kind.padEnd(8), fs.existsSync(path.join(RAW, m.id + '.png')) ? 'raw' : '---', fs.existsSync(path.join(OUT, m.id + (m.full ? '.jpg' : '.png'))) ? 'sprite' : '------');
} else if (cmd === 'cut') {
  for (const m of pick) console.log(m.id, (await cut(m)) ? 'cut' : 'NO RAW');
} else if (cmd === 'gen') {
  if (!KEY) { console.error('MESHY_API_KEY not set'); process.exit(1); }
  const todo = pick.filter((m) => ids.length || !fs.existsSync(path.join(RAW, m.id + '.png')));
  console.log(`generating ${todo.length} image(s)`);
  let fail = 0; const running = new Set();
  for (const m of todo) {
    const job = (async () => { try { await generate(m); await cut(m); console.log('OK  ', m.id); } catch (e) { fail++; console.log('FAIL', m.id, String(e.message).slice(0, 200)); } })();
    running.add(job); job.finally(() => running.delete(job));
    await sleep(6000); // pace creates (Meshy 429s on bursts)
    while (running.size >= 4) await Promise.race(running);
  }
  await Promise.all(running);
  console.log(`done, ${fail} failed`);
} else console.log('usage: art.mjs gen|cut|list [ids]');
