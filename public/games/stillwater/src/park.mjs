// My lake: what the fish draw, who comes, what they pay, how the fish grow. Pure rules, no drawing.
import { SPECIES, COLORS, byId, worth, makeFish, medal } from './data.mjs';
export const UPGRADES = [
  { id:'size',    name:'Bigger lake',   costs:[150, 700, 4500, 22000], now:l => `Room for ${ROOM[l]} fish`,             next:l => `Room for ${ROOM[l + 1]} fish` },
  { id:'docks',   name:'Fishing docks', costs:[100, 500, 3500, 18000], now:l => `${SPOTS[l]} visitors at a time`,        next:l => `${SPOTS[l + 1]} visitors at a time` },
  { id:'comfort', name:'Nice things',   costs:[120, 600, 4000, 20000], now:l => l ? `Visitors pay ${NICE[l]}% more` : 'Just grass so far', next:l => `${['Benches', 'Lanterns', 'A snack stand', 'A gazebo'][l]}: visitors pay ${NICE[l + 1]}% more` },
  { id:'sign',    name:'Road sign',     costs:[80, 400, 3000, 15000],  now:l => l ? `Brings ${l} more visitor${l > 1 ? 's' : ''}` : 'Nobody knows about this place', next:l => `Brings ${l + 1} more visitor${l ? 's' : ''}` },
];
export const NICE = [0, 20, 40, 65, 95];
export const ROOM = [6, 10, 15, 22, 30], SPOTS = [2, 3, 4, 6, 8];
export const AWAY_HOURS = 4, AWAY_RATE = .12;
export const newLake = () => ({ fish:[], up:{ size:0, docks:0, comfort:0, sign:0 }, earned:0, last:0, opened:false, built:{}, decor:[], ask:null, askT:4, asked:0, name:'', keeps:[], wall:[] });
export const room = l => ROOM[l.up.size];

// How much the fish make people want to come. More of the same kind counts for less and less; every new kind lifts the whole lake.
export function appeal(l) {
  const seen = {}, kinds = new Set(); let a = 0, rare = 0;
  for (const f of [...l.fish].sort((p, q) => q.value - p.value)) { const n = seen[f.sp] = (seen[f.sp] || 0) + 1; a += Math.pow(f.value, .85) * Math.pow(.84, n - 1); kinds.add(f.sp); if (f.color !== 'normal') rare++; }
  return a * (1 + .07 * Math.max(0, kinds.size - 1) + .05 * rare);
}
export const visitors = l => l.fish.length ? Math.min(SPOTS[l.up.docks], 1 + l.up.sign + appeal(l) / 70) : 0;
export const fee = l => (1.2 + .27 * Math.pow(appeal(l), .7)) * (1 + NICE[l.up.comfort] / 100 + charm(l.decor) + honors(l)) * BUILDS.reduce((a, b) => l.built?.[b.id] ? a * (1 + b.pays / 100) : a, 1); // dollars a minute from each visitor
export const rate = l => l.fish.length ? visitors(l) * fee(l) : 0;
export const cost = (l, id) => UPGRADES.find(u => u.id === id).costs[l.up[id]] ?? null;
// what would it earn with something changed?
export function lift(l, change) { const c = { ...l, up:{ ...l.up }, built:{ ...l.built }, decor:[...(l.decor || [])], fish:[...l.fish] }; change(c); return rate(c) - rate(l); }
// the fish the lake would miss least (once f is in), so the only one of its kind is not the first to go
export function weakest(l, f = null) { let best = null, top = -1; const spare = l.fish.filter(x => !x.name); /* a fish with a name is the last to go */ for (const w of spare.length ? spare : l.fish) { const fish = l.fish.filter(x => x !== w); if (f) fish.push(f); const r = rate({ ...l, fish }); if (r > top + 1e-9 || (best && Math.abs(r - top) <= 1e-9 && w.value < best.value)) { best = w; top = r; } } return best; }
export function gain(l, f) { const fish = [...l.fish]; if (fish.length >= room(l)) fish.splice(fish.indexOf(weakest(l, f)), 1); return rate({ ...l, fish:[...fish, f] }) - rate(l); }
export function away(l, now) { if (!l.last || now <= l.last) return 0; const min = Math.min(AWAY_HOURS * 60, (now - l.last) / 60000); return min < 3 ? 0 : Math.floor(rate(l) * min * AWAY_RATE); }

// ---- big things, bought once
export const BUILDS = [
  { id:'falls',  name:'Waterfall', cost:8000, pays:15, text:'Tumbles down the rocks at the back' },
  { id:'island', name:'Island',    cost:14000, pays:20, text:'With a crooked old maple on it', size:2 },
  { id:'bridge', name:'Footbridge', cost:22000, pays:25, text:'Out to the island', needs:'island' },
  { id:'lodge',  name:'Lodge',     cost:45000, pays:40, text:'A log lodge where guests stay the night' },
];
export const buildBlock = (l, b) => l.built[b.id] ? 'Built' : b.needs && !l.built[b.needs] ? 'Needs the island first' : b.size && l.up.size < b.size ? 'Needs a bigger lake first' : '';
// ---- small things you place yourself
export const DECOR = [
  { id:'flowers', name:'Flower bed', cost:40, pays:2 }, { id:'birdhouse', name:'Birdhouse', cost:90, pays:2.5 }, { id:'table', name:'Picnic table', cost:140, pays:3 }, { id:'maple', name:'Young maple', cost:220, pays:3.5 },
  { id:'fire', name:'Campfire', cost:300, pays:4 }, { id:'boat', name:'Rowing boat', cost:450, pays:5, water:true }, { id:'heron', name:'Stone heron', cost:700, pays:6 }, { id:'well', name:'Wishing well', cost:1100, pays:8 },
];
// keepsakes: not for sale, one comes with each day whose three goals are all done (daily.mjs)
export const KEEPS = [
  { id:'gnome', name:'Fishing gnome', pays:4 }, { id:'owl', name:'Carved owl', pays:4 }, { id:'sundial', name:'Sundial', pays:4 }, { id:'hare', name:'Hedge hare', pays:4 },
  { id:'vane', name:'Weather vane', pays:4 }, { id:'lantern', name:'Stone lantern', pays:4 }, { id:'lights', name:'Floating lights', pays:4, water:true }, { id:'decoys', name:'Painted ducks', pays:4, water:true },
];
// presents from the regulars, one at the end of each story (regulars.mjs)
export const GIFTS = [{ id:'chair', name:'Hobb’s old chair', pays:5 }, { id:'easel', name:'Juniper’s easel', pays:5 }, { id:'boot', name:'Wendell’s boots', pays:5 }, { id:'birdbath', name:'Mr. Pell’s birdbath', pays:5 }, { id:'wheel', name:'Captain Rusk’s wheel', pays:5 }];
// golden statues: one for each kind whose three rare colors you have all found
export const PHOTOS = { id:'photos', name:'Picture board', pays:6 }; // your own pictures of wild animals, there once you have taken one
export const FINDS = { id:'finds', name:'Table of finds', pays:7 }; // what you have pulled up from Farwater (finds.mjs)
export const RARE = ['golden', 'pearl', 'midnight'], PAIRS = SPECIES.filter(s => !s.legend);
export const found = (book, sp) => RARE.filter(c => Object.hasOwn(book, sp) && book[sp].colors?.includes(c));
export const rareCount = book => PAIRS.reduce((a, s) => a + found(book, s.id).length, 0);
export const statues = book => PAIRS.filter(s => found(book, s.id).length === 3).map(s => 'gold_' + s.id);
// fish born in your lake count too. Returns what was new, as [kind, color]
export function tally(book, fish) { const out = []; for (const f of fish) if (RARE.includes(f.color) && Object.hasOwn(book, f.sp) && !found(book, f.sp).includes(f.color)) { (book[f.sp].colors ||= []).push(f.color); out.push([f.sp, f.color]); } return out; }
const statue = id => { const s = typeof id === 'string' && id.startsWith('gold_') && PAIRS.find(s => s.id === id.slice(5)); return s ? { id, name:`Golden ${s.name}`, pays:4, sp:s.id } : undefined; };
export const bitOf = id => DECOR.find(x => x.id === id) || KEEPS.find(x => x.id === id) || GIFTS.find(x => x.id === id) || (id === 'photos' ? PHOTOS : id === 'finds' ? FINDS : statue(id));
// ---- the trophy wall: your biggest of a kind, hung for guests to admire. The fish itself is not used up.
export const slots = l => l.built?.lodge ? 6 : 3;
const sizeOf = w => { const [lo, , hi] = byId[w.sp].len; return Math.max(0, Math.min(1, (w.len - lo) / (hi - lo))); };
export const honor = w => byId[w.sp].legend ? 8 : +(1 + 4 * sizeOf(w)).toFixed(1); // percent more from each visitor
export const honors = l => (l.wall || []).reduce((a, w) => a + honor(w), 0) / 100;
export const mount = (sp, b) => ({ sp, kg:b.kg, len:b.len, color:COLORS[b.color] ? b.color : 'normal' });
export function hang(l, sp, b) { if (l.wall.length >= slots(l) || l.wall.some(w => w.sp === sp)) return false; l.wall.push(mount(sp, b)); return true; }
export const better = (l, sp, b) => { const i = l.wall.findIndex(w => w.sp === sp); if (i < 0 || b.kg <= l.wall[i].kg) return false; l.wall[i] = mount(sp, b); return true; }; // a new record replaces the old one by itself
export const DECOR_MAX = 40;
// each kind adds its share; the second of a kind half of that, the third a quarter
export const charm = list => { const n = {}; let a = 0; for (const d of list || []) { const q = bitOf(d.id); if (q) { a += q.pays / 100 * Math.pow(.5, n[d.id] || 0); n[d.id] = (n[d.id] || 0) + 1; } } return a; };
// ---- growing and having young
const GROW = 150; // minutes to cover about two thirds of what is left to grow
// every fish in the lake remembers how it started. Fish from before this was kept only know when the notes began (late)
export function enroll(l, late = false, now = Date.now()) { for (const f of l.fish) { if (!Number.isFinite(f.kg0)) { f.kg0 = f.kg; f.since = now; if (late) f.late = true; else delete f.late; } if (!Number.isFinite(f.since)) f.since = now; if (!(f.kids > 0) || !Number.isFinite(f.kids)) f.kids = 0; f.kids = Math.floor(f.kids); const n = cleanName(f.name); if (n) f.name = n; else delete f.name; } }
export const cleanName = n => typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, 18).trim() : '';
export function grow(l, min) {
  enroll(l); const news = [];
  for (const f of l.fish) { const sp = byId[f.sp]; if (!sp || f.size === undefined) continue;
    if (f.cap === undefined) f.cap = f.size + (1 - f.size) * (.3 + .4 * ((f.seed || 0) % 997) / 997);
    const was = medal(f), len0 = f.len; f.size = +(f.size + (f.cap - f.size) * (1 - Math.exp(-min / GROW))).toFixed(5); f.len = +(sp.len[0] + (sp.len[2] - sp.len[0]) * f.size).toFixed(2); f.kg = +(f.kg * Math.pow(f.len / len0, 3)).toFixed(4); f.value = worth(sp, f.size, f.color);
    if (medal(f) !== was && !sp.legend) news.push({ type:'grew', fish:f, medal:medal(f) }); }
  return news;
}
// a meal: a little growing at once, for each fish at most every 20 minutes
export const MEAL = 20 * 60e3;
export function feed(l, f, now = Date.now()) { if (!l.fish.includes(f) || now - (Number.isFinite(f.fed) && f.fed <= now ? f.fed : 0) < MEAL) return []; f.fed = now; return grow({ fish:[f] }, 5); }
export const pairs = l => { const n = {}; for (const f of l.fish) if (!byId[f.sp]?.legend) n[f.sp] = (n[f.sp] || 0) + 1; return Object.keys(n).filter(k => n[k] > 1); };
export function breed(l, min, rnd = Math.random) {
  const p = pairs(l); if (!p.length || l.fish.length >= room(l) || rnd() > 1 - Math.exp(-min / 28 * Math.sqrt(p.length))) return null;
  const sp = byId[p[Math.floor(rnd() * p.length)]], all = l.fish.filter(f => f.sp === sp.id), a = all.splice(Math.floor(rnd() * all.length), 1)[0], b = all[Math.floor(rnd() * all.length)];
  const f = makeFish(sp, rnd), size = .02 + .07 * rnd(), from = [a, b].find(q => q.color !== 'normal' && rnd() < .22); // a rare parent may pass its color on
  f.color = from ? from.color : rnd() < 1 / 40 ? ['golden', 'pearl', 'midnight'][Math.floor(rnd() * 3)] : 'normal'; f.size = size; const len = sp.len[0] + (sp.len[2] - sp.len[0]) * size;
  f.kg = +(f.kg * Math.pow(len / f.len, 3)).toFixed(4); f.len = +len.toFixed(2); f.cap = Math.min(1, .25 + .45 * Math.max(a.size, b.size) + .35 * rnd()); f.value = worth(sp, size, f.color); f.born = true; l.fish.push(f); enroll(l); a.kids++; b.kids++; return f;
}
// ---- guests who ask for something
export const WHO = ['Marta', 'Mr. Pell', 'Odessa', 'Big Tam', 'Juniper', 'Captain Rusk', 'Ines', 'Old Hobb', 'Priya', 'The twins', 'Dr. Lund', 'Wendell'];
export function makeAsk(l, spots, rnd = Math.random) {
  const who = WHO[Math.floor(rnd() * WHO.length)], r = rate(l), n = rnd(), kinds = new Set(l.fish.map(f => f.sp)).size, can = SPECIES.filter(s => !s.legend && spots.includes(s.at));
  if (rnd() < .4) { const of = l.fish.reduce((a, f) => (a[f.sp] = (a[f.sp] || 0) + 1, a), {}), two = Object.keys(of).filter(k => of[k] === 2 && !byId[k].legend), new1 = DECOR.filter(d => !l.decor.some(x => x.id === d.id) && d.cost <= Math.max(150, r * 8)), list = [];
    if (l.fish.length > 3 && !l.fish.some(f => medal(f) === 'Trophy')) list.push({ type:'trophy', pay:Math.round(250 + r * 4) });
    if (two.length) list.push({ type:'trio', sp:two[Math.floor(rnd() * two.length)], pay:Math.round(90 + r * 3) });
    if (new1.length) { const d = new1[Math.floor(rnd() * new1.length)]; list.push({ type:'decor', id:d.id, pay:Math.round(d.cost * .75 + r * 3) }); }
    if ((l.wall || []).length < slots(l)) list.push({ type:'wall', n:(l.wall || []).length + 1, pay:Math.round(80 + r * 2.5) });
    if (list.length) return { ...list[Math.floor(rnd() * list.length)], who }; }
  if (n < .16 && l.fish.length > 3) return { type:'color', who, pay:Math.round(350 + r * 5) };
  if (n < .36 && kinds < can.length) { const k = Math.min(can.length, kinds + 1 + Math.floor(rnd() * 2)); return { type:'kinds', n:k, who, pay:Math.round(40 * k + r * 3) }; }
  const sp = can[Math.floor(rnd() * can.length)], size = .22 + .5 * rnd() * rnd() + .08 * rnd(), len = sp.len[0] + (sp.len[2] - sp.len[0]) * size, lb = sp.kgMax * Math.pow(len / sp.len[2], 3) * 2.2046, kg = (lb < 3 ? Math.max(.1, Math.round(lb * 10) / 10) : Math.round(lb)) / 2.2046;
  return { type:'big', sp:sp.id, kg, who, pay:Math.round(worth(sp, size, 'normal') * 2 + r * 2.5 + 20) };
}
export const goodAsk = a => !!a && typeof a === 'object' && !!a.who && Number.isFinite(a.pay) && ({ __proto__:null, color:true, trophy:true, kinds:Number.isFinite(a.n), wall:Number.isFinite(a.n), trio:!!byId[a.sp], decor:!!bitOf(a.id), big:!!byId[a.sp] && Number.isFinite(a.kg) }[a.type] || false);
export const answers = (l, a) => !!a && (a.type === 'trophy' ? l.fish.some(f => medal(f) === 'Trophy') : a.type === 'trio' ? l.fish.filter(f => f.sp === a.sp).length > 2 : a.type === 'decor' ? l.decor.some(d => d.id === a.id) : a.type === 'wall' ? l.wall.length >= a.n : a.type === 'color' ? l.fish.some(f => f.color !== 'normal') : a.type === 'kinds' ? new Set(l.fish.map(f => f.sp)).size >= a.n : l.fish.some(f => f.sp === a.sp && f.kg >= a.kg - .0005));
export function closeAsk(l, paid) { const a = l.ask; l.ask = null; l.askT = paid ? 5 : 3; if (paid) l.asked++; return a && paid ? a.pay : 0; }
// one stretch of time passing at the lake
export function tick(l, min, spots, rnd = Math.random) {
  const news = grow(l, min), y = breed(l, min, rnd); if (y) news.push({ type:'young', fish:y });
  if (!l.ask && l.fish.length && (l.askT -= min) <= 0) { l.ask = makeAsk(l, spots, rnd); news.push({ type:'ask', ask:l.ask }); }
  return news;
}
