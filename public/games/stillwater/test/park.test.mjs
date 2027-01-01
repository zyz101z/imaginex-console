// Hours of pretend play: catch a fish about every 75 s, sell or stock it, buy improvements.  node test/park.test.mjs
import { SPECIES, makeFish } from '../src/data.mjs';
import * as P from '../src/park.mjs';
import * as M from '../src/market.mjs';
import { GEAR, newGear, gearCost } from '../src/gear.mjs';
const KINDS = ['flowers', 'birdhouse', 'table', 'maple', 'fire', 'boat', 'heron', 'well'];
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
const draw = (r, open = false) => { let n = r() * SPECIES.reduce((a, s) => a + (open || s.at === 'lake' ? s.rarity : 0), 0); for (const s of SPECIES) { if (!open && s.at !== 'lake') continue; n -= s.rarity; if (n <= 0) return makeFish(s, r); } return makeFish(SPECIES[0], r); };
function play(style, hours, seed) {
  const r = rng(seed), l = P.newLake(); let coins = 0, t = 0; const log = [], marks = {}, gear = newGear(), names = []; let river = false, asks = 0, young = 0, landed = 0, orders = 0, sold = 0; const m = M.newMarket();
  while (t < hours * 60) {
    t += 1.25; coins += P.rate(l) * 1.25; const f = draw(r, river); landed++; M.tick(m, 1.25, river ? ['lake', 'river'] : ['lake'], P.rate(l), landed, r); const buy = style !== 'sell' && M.wants(m, f) && (l.fish.length >= P.room(l) || M.price(m, f) > P.gain(l, f) * 15); if (buy) { orders += M.sell(m, f); sold++; } if (style !== 'sell') { for (const e of P.tick(l, 1.25, river ? ['lake', 'river'] : ['lake'], r)) if (e.type === 'young') young++; if (P.answers(l, l.ask)) { coins += P.closeAsk(l, true); asks++; } else if (l.ask && r() < .05) P.closeAsk(l, false); }
    if (style === 'sell') coins += f.value;
    else if (buy) { /* sold to a buyer */ }
    else if (style === 'hoard') { if (l.fish.length < P.room(l)) l.fish.push(f); else coins += f.value; }
    else if (l.fish.length < P.room(l)) l.fish.push(f); else { const w = P.weakest(l, f); if (P.gain(l, f) * 12 > f.value - w.value) { l.fish.splice(l.fish.indexOf(w), 1, f); coins += w.value; } else coins += f.value; }
    if (style !== 'sell') for (;;) { const c = [...P.UPGRADES.map(u => [u.id, P.cost(l, u.id), () => l.up[u.id]++]), ...GEAR.map(g => [g.id, gearCost(gear, g.id), () => gear[g.id]++]), ...P.BUILDS.filter(b => !P.buildBlock(l, b)).map(b => [b.id, b.cost, () => { l.built[b.id] = true; }]), ['river', river ? null : 600, () => { river = true; }], ['decor', l.decor.length < 12 ? [40, 90, 140, 220, 300, 450, 700, 1100][l.decor.length % 8] : null, () => l.decor.push({ id:KINDS[l.decor.length % 8] })]].filter(x => x[1]).sort((a, b) => a[1] - b[1])[0]; if (!c || c[1] > coins) break; coins -= c[1]; c[2](); log.push(t); names.push(c[0] + '@' + t); }
    for (const m of [10, 20, 40, 60, 120, 180, 300]) if (t >= m && !marks[m]) marks[m] = { rate:+P.rate(l).toFixed(1), coins:Math.round(coins), ups:log.length };
  }
  return { l, coins, marks, log, names, asks, young, orders:Math.round(orders), sold };
}
const s = play('smart', 9, 3), h = play('hoard', 9, 3), x = play('sell', 6, 3); console.log(s.names.join(' ')); console.log('buyers', s.sold, 'fish for', s.orders, 'guests paid', s.asks, 'young', s.young);
console.log('smart', s.marks); console.log('hoard', h.marks); console.log('only selling', x.marks); console.log('first improvements at minutes', s.log.slice(0, 6), 'all', s.log.length, 'by', s.log.at(-1));
ok(s.log[0] >= 5 && s.log[0] <= 25, 'the first improvement comes in the first quarter of an hour or so');
ok(s.log.length === 45 && s.log.at(-1) > 200 && s.log.at(-1) < 480, 'everything takes between three and eight hours: ' + s.log.length);
let gap = 0; s.log.slice(0, 12).reduce((a, b) => (gap = Math.max(gap, b - a), b), 0); ok(gap < 30, 'never more than half an hour without buying something early on: ' + gap);
ok(s.marks[120].rate > h.marks[120].rate * 1.05, 'swapping in better fish beats filling up once');
ok(x.marks[20].coins > s.marks[10].coins, 'selling gives money right now');
const f = (sp, value, color = 'normal') => ({ sp, value, color }), L = fish => ({ ...P.newLake(), fish });
ok(P.rate(L([])) === 0, 'an empty lake earns nothing');
ok(P.rate(L([f('bass', 30), f('pike', 30), f('carp', 30)])) > P.rate(L([f('bass', 30), f('bass', 30), f('bass', 30)])) * 1.1, 'variety pays');
ok(P.rate(L([f('moonjaw', 2000)])) > P.rate(L(Array(6).fill(f('bluegill', 8)))), 'one legend beats a lake full of small fish');
{ const r = rng(9); let down = 0; for (let i = 0; i < 400; i++) { const l = L([]); for (let k = 0; k < 5; k++) l.fish.push(draw(r)); if (P.gain(l, draw(r)) <= 0) down++; } ok(!down, 'adding a fish never lowers the income'); }
{ const l = L([f('bass', 30), f('bass', 29), f('bass', 28), f('brook', 17), f('pike', 60), f('carp', 40)]), w = P.weakest(l, f('catfish', 60)); ok(w.sp === 'bass', 'a full lake gives up a spare fish, not the only one of its kind: ' + w.sp); ok(P.lift({ ...l, up:{ ...l.up, sign:1 } }, c => c.up.sign++) < .01 && P.lift(l, c => c.decor.push({ id:'flowers' })) > 0, 'a sign does nothing while the docks are full, and the game can tell'); }
{ const l = L([f('bass', 30)]); l.last = 1e12; ok(P.away(l, 1e12 + 36e5 * 200) === P.away(l, 1e12 + 36e5 * 4) && P.away(l, 1e12 + 6e4) === 0 && P.away(l, 1e12 - 5e9) === 0, 'money earned while away is capped, and a wrong clock does no harm'); }
{ const l = L([f('bass', 30), f('pike', 60), f('carp', 40)]); l.up = { size:3, docks:3, comfort:3, sign:2 }; const per = b => b.cost / P.lift(l, c => { c.built[b.id] = true; }), bed = P.lift(l, c => c.decor.push({ id:'flowers' })); ok(P.DECOR.every((d, i, a) => !i || P.lift(l, c => c.decor.push({ id:d.id })) > P.lift(l, c => c.decor.push({ id:a[i - 1].id }))), 'a dearer decoration always adds more'); ok(P.BUILDS.every(b => P.lift(l, c => { c.built[b.id] = true; }) > bed * 10), 'a big build beats ten flower beds'); ok(P.lift({ ...l, decor:[{ id:'flowers' }] }, c => c.decor.push({ id:'flowers' })) < bed * .55, 'the second of a kind adds half'); }
{ const r = rng(4), m = M.newMarket(); ok(!M.tick(m, 99, ['lake'], 0, 2, r), 'no buyers before the third catch'); const o = M.tick(m, 99, ['lake'], 100, 9, r), fsh = makeFish(SPECIES.find(s => s.id === o.sp), r), other = { ...fsh, sp:'ironback' }, n = o.n; ok(M.price(m, fsh) >= fsh.value * 4 && M.price(m, other) === other.value, 'a buyer pays at least four times as much, for that fish only'); for (let i = 0; i < n; i++) M.sell(m, fsh); ok(!m.order && m.done === 1, 'the buyer leaves with a full basket'); let bad2 = 0; for (let i = 0; i < 500; i++) { const q = M.makeOrder(['lake'], 50, r, 'bass'); if (q.sp === 'bass' || SPECIES.find(s => s.id === q.sp).legend || SPECIES.find(s => s.id === q.sp).at !== 'lake') bad2++; } ok(!bad2, 'buyers only ask for fish you can catch, and not the same one twice'); const t = { ...M.newMarket(), order:{ ...o, n:2, left:1 } }; M.tick(t, 2, ['lake'], 0, 9, r); ok(!t.order, 'a buyer gives up after a while'); ok([null, 5, { order:{ sp:'nope' } }, { order:{ sp:'bass', who:'x', n:'a' } }].every(x => M.mend(x).order === null), 'a damaged order is dropped'); }
{ const r = rng(21), l = P.newLake(); l.up.size = 4; for (const id of ['bass', 'bass', 'pike']) l.fish.push(makeFish(SPECIES.find(s => s.id === id), r)); const v = l.fish.map(f => f.value), k = l.fish.map(f => f.kg); let big = 0; for (let i = 0; i < 600; i++) P.grow(l, 1); ok(l.fish.every((f, i) => f.value >= v[i] && f.kg >= k[i] && f.size <= 1 && f.len <= SPECIES.find(s => s.id === f.sp).len[2]), 'fish grow, and never past the limit of their kind'); const a = JSON.stringify(l.fish); P.grow(l, 0); ok(a === JSON.stringify(l.fish), 'no time, no growth');
  let y = 0; for (let i = 0; i < 600 && l.fish.length < 30; i++) if (P.breed(l, 1, r)) y++; ok(y > 8 && !l.fish.some(f => f.born && f.sp === 'pike'), 'two of a kind have young, one alone does not: ' + y); while (l.fish.length < 30) P.breed(l, 30, r); ok(!P.breed(l, 9999, r), 'a full lake has no young');
  let fair = 0, n = 0; for (let i = 0; i < 400; i++) { const q = P.makeAsk(l, ['lake'], r); if (q.type === 'big') { n++; const sp = SPECIES.find(s => s.id === q.sp); if (sp.at === 'lake' && q.kg < sp.kgMax * .75 && q.kg > 0 && q.pay > 0) fair++; } } ok(n > 100 && fair === n, 'guests only ask for fish you can catch'); }
process.exit(bad ? 1 : 0);
