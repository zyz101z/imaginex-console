// The record boards: the site's fish list matches the game, ties and weeks work.  node test/records.test.mjs
import { SPECIES, makeFish } from '../src/data.mjs';
import { queue, backfill } from '../src/records.mjs';
import { FISH, pack, unpack, weekOf } from '../../../../src/lib/stillwaterRecords.ts';
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
ok(SPECIES.length === FISH.length && SPECIES.every((s, i) => s.id === FISH[i].id && s.name === FISH[i].name && (s.at || 'lake') === FISH[i].at && !!s.legend === !!FISH[i].legend), 'the site knows the same fish as the game');
ok(SPECIES.every((s, i) => { const top = +(s.kgMax * 1.06).toFixed(2); return Math.abs(FISH[i].max - top) < .011 && FISH[i].max >= top - 1e-9; }), 'limits are the heaviest fish the game can make');
ok(SPECIES.every((s, i) => { for (let k = 0; k < 20000; k++) { const f = makeFish(s, Math.random); if (!(f.kg >= .01 && f.kg <= FISH[i].max)) return false; } return true; }), 'no real fish is ever refused');
const t = Date.parse('2027-01-01T18:00:00Z'); ok(FISH.every(f => { const u = unpack(pack(f.max, t)); return u.kg === f.max && u.date === t; }), 'weight and date survive packing');
ok(pack(5.01, t + 9e9) > pack(5, t) && pack(5, t) > pack(5, t + 1000), 'heavier wins, then earlier');
ok(weekOf(Date.parse('2027-01-04T04:59:00Z')) + 1 === weekOf(Date.parse('2027-01-04T05:01:00Z')) && weekOf(Date.parse('2027-01-10T23:00:00Z')) === weekOf(Date.parse('2027-01-04T06:00:00Z')), 'a week starts on Monday at midnight Eastern');
const s = { book:{ trout:{ n:3, kg:4 }, pike:{ n:1, kg:9 } }, catches:[{ sp:'trout', kg:4, d:77 }] }; backfill(s); ok(s.out.trout.kg === 4 && s.out.trout.t === 77 && s.out.pike.t === 0, 'earlier bests are counted'); s.out = {}; backfill(s); ok(!Object.keys(s.out).length, 'but only once');
queue(s, { sp:'trout', kg:2 }, 1); queue(s, { sp:'trout', kg:3 }, 2); queue(s, { sp:'trout', kg:1 }, 3); ok(s.out.trout.kg === 3, 'the biggest waiting fish is the one sent');
process.exit(bad ? 1 : 0);
