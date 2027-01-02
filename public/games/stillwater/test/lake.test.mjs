// A pretend player casts all day long.  node test/lake.test.mjs
import { Lake } from '../src/lake.mjs';
import { byId, makeFish, SPECIES } from '../src/data.mjs';
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
function day(hour, bait, aim, seed, mins = 60, twitch = false) {
  const l = new Lake(rng(seed), hour), r = rng(seed + 9); let t = 0, got = {}, waits = [], cast = 0, n = 0, misses = 0, idle = 0;
  l.cast(0, -12, bait);
  while (t < mins * 60) {
    l.step(1 / 30); t += 1 / 30; cast += 1 / 30;
    if (twitch && Math.floor(t) % 2 === 0) l.bait && (l.bait.move = 1);
    let again = false;
    for (const e of l.drain()) if (e.type === 'bite') { const h = l.strike(); if (h.type === 'hooked') { got[h.fish.data.sp] = (got[h.fish.data.sp] || 0) + 1; waits.push(cast); n++; again = true; } }
    if (cast > 30) { again = true; idle++; }
    if (again) { l.clear(); t += 20; cast = 0; for (let i = 0; i < 300; i++) l.step(1 / 30);
      let x = (r() - .5) * 30, z = -6 - r() * 20; if (aim) { const f = l.fish[Math.floor(r() * l.fish.length)]; x = f.x + 1.6; z = f.z; } l.cast(x, z, bait); }
  }
  waits.sort((a, b) => a - b); return { got, n, wait:waits[waits.length >> 1], idle };
}
const a = day(8, 'worm', true, 1), b = day(8, 'worm', false, 1);
console.log('aimed ', a); console.log('random', b);
ok(a.n > b.n * 1.4, 'aiming at fish pays'); ok(a.wait > 3 && a.wait < 14, 'the wait is short but not instant: ' + a.wait?.toFixed(1) + 's');
ok(b.n > 8, 'careless casts still catch something');
const c = day(13, 'bread', true, 3), m = day(13, 'minnow', true, 3, 60, true), s = day(13, 'minnow', true, 3);
console.log('bread ', c); console.log('minnow', m); console.log('still ', s);
ok((c.got.carp || 0) > (m.got.carp || 0), 'bread is the carp bait'); ok(!m.got.carp && ((m.got.pike || 0) + (m.got.bass || 0)) > 4, 'minnow brings hunters');
ok(m.n > s.n, 'a moving minnow beats a still one');
{ // each bait beside a hungry fish of every size, many times
  const come = (id, bait, big) => { const sp = byId[id]; let n = 0; for (let i = 0; i < 120; i++) { const l = new Lake(rng(900 + i * 7), sp.hours[0] + 1, sp.at || 'lake'); l.fish = []; const f = l.add(true, sp); l.add = () => {}; f.data.size = big ? .8 : .2; l.cast(f.x + 1.6, f.z, bait); for (let t = 0; t < 12; t += .05) { if (bait === 'minnow' && Math.floor(t / 1.2) !== Math.floor((t - .05) / 1.2)) l.twitch(); l.step(.05); if (l.drain().some(e => e.type === 'notice')) { n++; break; } } } return Math.round(n / 1.2); };
  const T = {}; for (const [id, b] of [['bluegill', 'worm'], ['bluegill', 'bread'], ['bluegill', 'minnow'], ['perch', 'worm'], ['carp', 'worm'], ['carp', 'bread'], ['carp', 'minnow'], ['bass', 'worm'], ['bass', 'bread'], ['bass', 'minnow'], ['pike', 'worm'], ['pike', 'minnow'], ['trout', 'worm'], ['trout', 'bread'], ['trout', 'minnow'], ['catfish', 'worm'], ['brook', 'worm'], ['brook', 'fly'], ['grayling', 'worm'], ['grayling', 'fly'], ['smallmouth', 'fly'], ['smallmouth', 'minnow'], ['walleye', 'minnow'], ['salmon', 'worm'], ['salmon', 'minnow']]) T[id + ' ' + b] = [come(id, b), come(id, b, true)];
  console.log('comes to the bait, % small / big:', Object.entries(T).map(([k, v]) => k + ' ' + v.join('/')).join(', '));
  ok(T['bass minnow'][1] > 85 && T['bass worm'][1] < 30 && T['carp bread'][1] > 85 && T['carp worm'][1] < 30 && T['pike minnow'][1] > 85, 'the big ones want their own bait');
  ok(T['bluegill minnow'][0] < 20 && T['trout bread'][0] < 30 && T['bass bread'][0] < 20 && T['smallmouth fly'][0] < 35, 'the wrong bait is mostly ignored');
  ok(T['bluegill worm'][0] > 85 && T['perch worm'][0] > 85 && T['trout worm'][0] > 50 && T['bass worm'][0] > 45, 'a worm still catches everyday fish'); }
let moon = 0, nightN = 0, noon = 0; for (let i = 0; i < 12; i++) { const d = day(22, 'minnow', true, 50 + i, 60, true); moon += d.got.moonjaw || 0; nightN += d.n; noon += day(12, 'minnow', true, 80 + i).got.moonjaw || 0; }
console.log('legend hooked in 12 h of night fishing:', moon, 'of', nightN); ok(moon >= 2 && moon < 60 && !noon, 'the legend is rare, and only at night');
const r = rng(4); let rare = 0, tro = 0; for (let i = 0; i < 2e4; i++) { const f = makeFish(SPECIES[i % 7], r); rare += f.color !== 'normal'; tro += f.size > .78; if (!(f.len >= byId[f.sp].len[0] && f.len <= byId[f.sp].len[2] && f.kg > 0)) bad++; }
console.log('rare colours 1 in', (2e4 / rare).toFixed(0), ' trophies 1 in', (2e4 / tro).toFixed(0));
const l = new Lake(rng(5), 8), f = l.fish[0]; l.cast(f.x, f.z, 'worm'); ok(f.state === 'flee', 'a cast on its head scares it');
// the river: bait drifts, fish still find it
{ const day2 = (hour, bait, seed) => { const l = new Lake(rng(seed), hour, 'river'), r = rng(seed + 3), got = {}; let n = 0, t = 0, drift = 0; while (t < 3600) { const f = l.fish[Math.floor(r() * l.fish.length)]; l.cast(f.x - 2.5 - r() * 2, f.z + (r() - .5), bait); const x0 = l.bait.x; let c = 0, hit = false; while (c < 25 && !hit && l.bait.x < 24) { l.step(1 / 30); c += 1 / 30; for (const e of l.drain()) if (e.type === 'bite') { const h = l.strike(); if (h.type === 'hooked') { got[h.fish.data.sp] = (got[h.fish.data.sp] || 0) + 1; n++; hit = true; } } } drift = Math.max(drift, l.bait.x - x0); l.clear(); t += c + 20; for (let i = 0; i < 300; i++) l.step(1 / 30); l.drain(); } return { n, got, drift:+drift.toFixed(1) }; };
  const A = day2(13, 'fly', 1), B = day2(21, 'minnow', 2), C = day2(7, 'worm', 3); console.log('river fly', A, 'night minnow', B, 'dawn worm', C);
  ok(A.drift > 4, 'the current carries the bait'); ok(A.n > 18 && B.n > 12, 'drifting past fish catches them'); { const sum = bait => { const g = {}; let n = 0; for (let i = 0; i < 12; i++) { const q = day2(13, bait, 200 + i); n += q.n; for (const k in q.got) g[k] = (g[k] || 0) + q.got[k]; } const pct = {}; for (const k in g) pct[k] = Math.round(g[k] / n * 100); return [(g.grayling || 0) / n + (g.brook || 0) / n + (g.brown || 0) / n, pct]; }, [fly, fp] = sum('fly'), [worm, wp] = sum('worm'), [min, mp] = sum('minnow'); console.log('12 h each, %: fly', fp, 'worm', wp, 'minnow', mp); ok(fly > .55 && fly > worm + .1 && fly > min + .1, 'the fly is for trout and grayling'); } ok((B.got.walleye || 0) > 0, 'walleye at night');
  ok([A, B, C].every(q => Object.keys(q.got).every(k => byId[k].at === 'river')), 'only river fish in the river'); { let n = 0, sum = 0, worst = 0; for (let s = 0; s < 120; s++) { const l = new Lake(rng(500 + s), 11, 'river'), f = l.fish.find(f => byId[f.data.sp].id !== 'ironback'); l.cast(f.x + 1.6, f.z, 'fly'); l.bait.by = f; f.state = 'come'; f.wary = 0; let t = 0; while (t < 12 && f.state === 'come') { l.step(1 / 30); t += 1 / 30; } if (f.state !== 'come') n++; sum += t; worst = Math.max(worst, t); } console.log('chasing from upstream', n, 'of 120, mean s', +(sum / 120).toFixed(1), 'worst', +worst.toFixed(1)); ok(n >= 118, 'a fish behind a drifting bait catches up with it'); }
  let iron = 0; for (let i = 0; i < 14; i++) iron += day2(6, 'worm', 70 + i).got.ironback || 0; console.log('Ironback in 14 h of dawns:', iron); ok(iron >= 2 && iron < 60, 'the river legend is rare'); }
{ // the quarry: the bait has to be at the fish's own depth
  const go = (stop, n = 150) => { let hit = 0, tot = 0; for (let i = 0; i < n; i++) { const l = new Lake(rng(3000 + i * 11), 12, 'quarry'), f = l.fish.find(f => l.feeds(byId[f.data.sp]) && !byId[f.data.sp].legend); if (!f) continue; l.fish = [f]; l.add = () => {}; tot++; const b = Object.entries(byId[f.data.sp].bait).sort((a, b) => b[1] - a[1])[0][0]; l.cast(f.x + 1.4, f.z, b); for (let t = 0; t < 26; t += 1 / 30) { const q = l.bait; if (q.sink && stop !== 'never' && q.y >= (stop === 'right' ? f.y : .6)) l.hold(); if (b === 'minnow' && !q.sink && Math.floor(t / 1.4) !== Math.floor((t - 1 / 30) / 1.4)) l.twitch(); l.step(1 / 30); if (l.drain().some(e => e.type === 'bite')) { hit++; break; } } } return Math.round(hit / tot * 100); };
  const A = go('right'), B = go('top'), C = go('never'); console.log('bites, stopped beside the fish', A, 'left near the top', B, 'let go to the floor', C); ok(A > 70 && A > B + 25 && A > C + 25, 'stopping beside the fish is what works');
  const l = new Lake(rng(8), 12, 'quarry'); for (let i = 0; i < 9000; i++) l.step(1 / 30); ok(l.fish.every(f => f.y >= .4 && f.y <= l.spot.deep(f.x, f.z) + .01 || l.spot.out(f.x, f.z) > -1), 'nobody swims under the floor'); l.cast(-3, -16, 'worm'); let low = 0; l.fish = []; l.add = () => {}; for (let i = 0; i < 600; i++) { l.step(1 / 30); low = l.bait.y; } ok(low > 13 && !l.bait.sink, 'left alone it goes to the floor: ' + low.toFixed(1) + ' m'); ok(Object.values(l.zones).every(z => l.spot.out(z.x, z.z) < -3), 'every zone is in the water'); }
process.exit(bad ? 1 : 0);
