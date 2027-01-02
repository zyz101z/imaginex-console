// Only one of each legend.  node test/legend.test.mjs
import { Lake, absent, sold, HOME } from '../src/lake.mjs'; import { SPECIES } from '../src/data.mjs';
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
for (const s of SPECIES.filter(s => s.legend)) { const save = { landed:30, lake:{ fish:[] } }, at = s.at || 'lake', local = at === 'big' ? { zone:s.zones[0], groups:[] } : null; Lake.absent = id => absent(save, id);
  const l = new Lake(Math.random, s.hours[0] + .5, at, '', local), n = () => { l.fish = []; let k = 0; for (let i = 0; i < 20000; i++) if (l.pickSpecies().id === s.id) k++; return k; };
  const wild = n(); save.hand = { sp:s.id }; const hand = n(); save.hand = null; save.lake.fish = [{ sp:s.id }, { sp:s.id }]; const kept = n(); save.lake.fish.pop(); const one = n(); const f = save.lake.fish.pop(); sold(save, f); const just = n(); save.landed += HOME - 1; const soon = n(); save.landed++; const back = n();
  ok(wild > 0 && back > 0 && !hand && !kept && !one && !just && !soon, `${s.name}: wild ${wild}, in hand ${hand}, kept ${one}, just sold ${just}, later ${back}`); }
{ const s = { landed:5, lake:{ fish:[] } }; sold(s, { sp:'bass' }); ok(!s.left, 'ordinary fish are not counted'); for (const v of [null, 5, 'x', { moonjaw:'x' }, { moonjaw:99 }]) ok(!absent({ ...s, left:v }, 'moonjaw'), 'damaged note ' + JSON.stringify(v) + ' does not lose it for good'); }
process.exit(bad ? 1 : 0);
