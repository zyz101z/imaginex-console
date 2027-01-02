// The Stillwater Gazette: how popular your lake is, and a small paper about what really happened there.
// One issue a day, plus an extra when the lake earns a new title. Pure rules, no drawing.
import { SPECIES, BAITS, SPOTS as PLACES, COLORS, byId, medal } from './data.mjs';
import { ROOM, SPOTS, UPGRADES, BUILDS, appeal, charm, slots, WHO } from './park.mjs';
import { animal } from './wildlife.mjs';
const LB = 2.2046, num = Number.isFinite, str = (v, n = 160) => typeof v === 'string' ? v.slice(0, n) : '', obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const TITLES = [
  { name:'Quiet Pond', at:0, prize:0 }, { name:'Local Secret', at:90, prize:150, say:'Word is getting around. People who know their fishing have started to whisper about it.' },
  { name:'Town Favorite', at:240, prize:500, say:'Ask anyone in town where to spend a free afternoon, and this is the answer.' }, { name:'Talk of the Valley', at:480, prize:1500, say:'They talk about it at the café, at the mill and on the bus. Some have come from three towns over.' },
  { name:'Famous Lake', at:780, prize:5000, say:'It is in the guidebooks now. Anglers plan their whole summer around it.' },
];
/** Only what is in and around the lake counts, so staying away never costs anything. */
export function popularity(l) {
  const kinds = new Set(l.fish.map(f => f.sp)); let p = kinds.size * 11;
  for (const f of l.fish) p += 3 + 6 * (f.size || 0) + (f.color !== 'normal' ? 12 : 0) + (byId[f.sp].legend ? 25 : 0);
  p += 9 * UPGRADES.reduce((a, u) => a + l.up[u.id], 0) + 28 * BUILDS.filter(b => l.built?.[b.id]).length + Math.min(110, charm(l.decor) * 220) + 7 * (l.wall || []).length + 13 * Math.sqrt(Math.min(100, l.asked || 0));
  return Math.round(p);
}
export const rank = p => TITLES.reduce((a, t, i) => p >= t.at ? i : a, 0);
// ---- what happened. w: how much it deserves the front page
const lbs = kg => { const v = kg * LB; return v < 1 ? `${(v * 16).toFixed(0)} oz` : `${v.toFixed(1)} lb`; }, a = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s, kind = f => (COLORS[f.color].name ? COLORS[f.color].name + ' ' : '') + byId[f.sp].name, pic = f => ({ sp:f.sp, color:f.color }), place = l => l.name || 'the lake';
const Lake = l => l.name || 'The Lake', title = s => s[0].toUpperCase() + s.slice(1);
export const newNews = () => ({ issues:[], hist:[], box:[], read:0, no:0, landed:0 });
export function report(n, e) { if (!e) return; const same = n.box.findIndex(q => q.k === e.k && q.id === e.id); if (same >= 0) { if (n.box[same].w > e.w) return; n.box.splice(same, 1); } n.box.push(e); n.box.sort((p, q) => q.w - p.w); n.box.length = Math.min(n.box.length, 10); }
export const caught = (f, first, record) => { const sp = byId[f.sp], at = PLACES[sp.at].name, base = { k:'catch', id:f.sp, pic:pic(f) };
  if (sp.legend && !first) return { ...base, w:70, h:`${sp.name} Seen Again`, s:`The old legend came up once more at ${at}, at ${lbs(f.kg)}. It did not look surprised.` };
  if (sp.legend) return { ...base, w:100, h:`${sp.name} Is Real!`, s:`After years of stories, someone has landed ${sp.name} at ${at}. The scales said ${lbs(f.kg)}, and nobody spoke for a while.` };
  if (f.color !== 'normal') return { ...base, w:80, h:`${title(a(kind(f)))} at ${at}`, s:`A fish of a color most people never see came out of the water, weighing ${lbs(f.kg)}.` };
  if (medal(f) === 'Trophy') return { ...base, w:62, h:`Trophy ${sp.name} Landed`, s:`It weighed ${lbs(f.kg)}, about as big as the kind ever gets.` };
  if (first) return { ...base, w:46, h:`First ${sp.name} for a Local Angler`, s:`It was caught at ${at} and weighed ${lbs(f.kg)}.` };
  return record ? { ...base, w:36 + 20 * f.size, h:`A New Best: ${lbs(f.kg)} ${sp.name}`, s:`The angler’s biggest ${sp.name} yet, taken at ${at}.` } : null; };
export const grew = (f, l) => { const m = medal(f); if (m !== 'Trophy' && m !== 'Big one') return null; const who = f.name || title(a(kind(f))); return { k:'grew', id:f.name || f.sp, w:(m === 'Trophy' ? 60 : 32) + (f.name ? 12 : 0), pic:pic(f), h:m === 'Trophy' ? `${who} Is Now a Trophy` : `${who} Is Getting Big`, s:`${f.name ? `The ${kind(f)} at ${place(l)}` : `The fish at ${place(l)}`} now weighs ${lbs(f.kg)}.` }; };
export const born = (f, l) => { const rare = f.color !== 'normal'; return { k:'born', id:f.sp, w:rare ? 78 : 26, pic:pic(f), h:rare ? `Rare ${kind(f)} Born` : `${title(a(`young ${byId[f.sp].name}`))} Arrives`, s:`It was born at ${place(l)}${rare ? ', and people are already asking to see it' : '. Parents and little one are doing well'}.` }; };
export const wish = (who, l) => ({ k:'wish', id:who, w:30, h:`${who} ${who === 'The twins' ? 'Get Their' : 'Gets a'} Wish`, s:`Asked about the visit to ${place(l)}, the answer was one word: “Perfect.”` });
export const built = (id, l) => { const b = BUILDS.find(b => b.id === id); if (b) return { k:'built', id, w:74, h:`${title(b.name)} Opens at ${Lake(l)}`, s:'Visitors lined the path for a first look.' };
  const e = { size:{ h:'More Water, More Fish', s:`There is now room for ${ROOM[l.up.size]} fish at ${place(l)}.` }, docks:{ h:'New Dock Ready for Anglers', s:`${SPOTS[l.up.docks]} people can now fish at ${place(l)} at the same time.` },
    comfort:{ h:`A Nicer Stay at ${Lake(l)}`, s:`${['', 'Benches', 'Lanterns', 'A snack stand', 'A gazebo'][l.up.comfort]} can now be found by the water.` }, sign:{ h:'New Sign Points the Way', s:`It is easier than ever to find ${place(l)}.` } }[id]; return e ? { k:'built', id, w:38, ...e } : null; };
export const colors = (sp) => ({ k:'colors', id:sp, w:88, pic:{ sp, color:'golden' }, h:`All Three Colors of ${byId[sp].name}`, s:'Golden, pearl and midnight, all seen by one angler. A golden statue marks the day.' });
export const photo = (id, stars) => stars < 4 ? null : { k:'photo', id, w:(stars > 4 ? 82 : 50) + (id === 'stag' ? 16 : 0), pic:{ wild:id }, h:id === 'stag' ? 'The White Stag Is Real' : `${title(animal[id].name)} at ${id === 'wolf' ? 'Lantern Lake' : 'Farwater'}`, s:id === 'stag' ? 'Old-timers always said so. Now there is a picture, and the whole town wants to see it.' : stars > 4 ? 'This picture came from a very quiet angler. It may be the best anyone has taken of one.' : 'Taken from the water by someone who knew when to keep still.' };
export const story = (n, last) => last ? { k:'story', id:'log', w:120, h:'The Marigold’s Last Night, Told at Last', s:'The captain’s own logbook has come up from Farwater. All 43 aboard got home, and so did the dog. Nobody can say what became of the fish.' } : n === 1 ? { k:'story', id:'bell', w:72, h:'Old Steamer Gets Her Name Back', s:'A bell from the bottom of Farwater says MARIGOLD. People are asking what else is down there.' } : null;
export const guest = (id, [h, s]) => ({ k:'guest', id, w:76, h, s });
export const treasure = t => ({ k:'treasure', id:t.id, w:64, h:`${title(t.name.replace(/^An? /, ''))} Found in Farwater`, s:'It came up over the side of a small boat, dripping and very surprised.' });
export const titled = (r, l) => ({ k:'title', id:'title', w:200 + r, h:`${Lake(l)} Is Now ${a(TITLES[r].name).replace(/^an? /, m => r === 3 ? 'the ' : m)}`, s:TITLES[r].say });
/** Named fish are followed by weight. */
const STEPS = [2, 5, 10, 15, 20, 30, 40, 50, 75, 100];
export function milestones(n, l) { for (const f of l.fish) { if (!f.name) { delete f.mark; continue; } const m = STEPS.filter(s => f.kg * LB >= s).pop() || 0; if (num(f.mark) && m > f.mark) report(n, { k:'mark', id:f.name, w:66, pic:pic(f), h:`${f.name} Tops ${m} Pounds`, s:`The ${kind(f)} at ${place(l)} keeps growing, and has a small following by now.` }); if (!num(f.mark) || m > f.mark) f.mark = m; } }
// ---- what a visitor says: praise, and the thing that would help most just now
export function letters(l, book) {
  const out = [], up = l.up, free = id => UPGRADES.find(u => u.id === id).costs[up[id]] !== undefined, kinds = new Set(l.fish.map(f => f.sp)).size, want = 1 + up.sign + appeal(l) / 70;
  if (!l.fish.length) return [['I walked all the way round and did not see one fish.', 'Put a catch in your lake']];
  if (want > SPOTS[up.docks] + .3 && free('docks')) out.push(['Lovely spot, but I waited ages for a dock.', 'Fishing docks, under Build']);
  if (l.fish.length >= ROOM[up.size] && free('size')) out.push(['So many fish that they were bumping into each other!', 'A bigger lake, under Build']);
  if (kinds < 5) out.push(['I had a nice time. I would come more often if there were more kinds of fish.', 'Put a new kind of fish in your lake']);
  if (want < SPOTS[up.docks] - .5 && free('sign')) out.push(['I only found the place because I was lost.', 'A road sign, under Build']);
  if (up.comfort < 2 && free('comfort')) out.push([up.comfort ? 'A bench is good. A lantern or two for the evening would be better.' : 'Good fishing, but I had to sit on a rock.', 'Nice things, under Build']);
  if ((l.wall || []).length < slots(l) && Object.keys(book).length > (l.wall || []).length) out.push(['You hear about the big ones. I would love to see one on the trophy board.', 'Hang a fish, under Trophies']);
  if (l.decor.length < 4) out.push(['Pretty water, but it could use a few flowers.', 'Decorations, under Build']);
  if (!l.fish.some(f => f.color !== 'normal')) out.push(['My cousin swears there are golden fish around here. I have yet to see one.', 'Keep a fish with a rare color']);
  return out;
}
const PRAISE = ['I came for an hour and stayed until dark.', 'I did not catch a thing, and it was the best day of my week.', 'Please do not tell too many people about this place.'];
const dice = key => { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return n => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n; }; };
const hour = h => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
export function tip(r, book, spots) { const mine = SPECIES.filter(s => !s.legend && spots.includes(s.at)), fresh = mine.filter(s => !book[s.id]), q = fresh.length ? fresh : mine, s = q[r(q.length)], best = BAITS.filter(b => PLACES[s.at].baits.includes(b.id)).sort((p, t) => (s.bait[t.id] || 0) - (s.bait[p.id] || 0))[0]; return `${s.name} feeds from ${hour(s.hours[0])} to ${hour(s.hours[1])} at ${PLACES[s.at].name}. Try ${best.id === 'bread' ? 'bread' : a(best.name.toLowerCase())}.`; }
/** Prints an issue from everything reported since the last one. */
export function print(n, { lake:l, book, landed, spots, day, rate, extra = false }) {
  const last = n.issues.at(-1), r = dice(day + n.no), pop = popularity(l), best = [...l.fish].sort((p, q) => q.value - p.value)[0], seen = new Set(), news = [];
  for (const e of n.box) { const key = e.pic?.sp ? e.pic.sp : e.k + e.id; if (seen.has(key)) continue; seen.add(key); news.push(e); }
  const top = news.shift() || (!last ? { h:`${l.name || 'A New Lake'} Opens to Anglers`, s:`There ${l.fish.length === 1 ? 'is one fish' : `are ${l.fish.length} fish`} in the water, and the first visitors have found the path. This paper will be keeping an eye on it.` } : { h:'A Quiet Day on the Water', s:['The water was flat, the kettle was on, and nobody was in a hurry.', 'Nothing to report, and that is just how some people like it.', 'The herons had the place to themselves.'][r(3)] });
  const L = letters(l, book).slice(0, 4), pick = L.length ? L[r(L.length)] : [PRAISE[r(PRAISE.length)], ''];
  const out = { no:++n.no, day, extra, pop, was:last ? last.pop : null, rank:Math.max(l.fame || 0, rank(pop)), top:{ k:top.k || '', h:top.h, s:top.s, pic:top.pic || (best ? pic(best) : null) }, more:news.slice(0, 3).map(e => ({ h:e.h, s:e.s })), quote:{ who:WHO[r(WHO.length)], t:pick[0], act:pick[1] }, tip:tip(r, book, spots), fish:Math.max(0, landed - n.landed), rate:Math.round(rate) };
  n.issues.push(out); if (n.issues.length > 12) n.issues.shift(); n.box = []; n.landed = landed; const h = n.hist.at(-1); if (h?.d === day) h.p = pop; else n.hist.push({ d:day, p:pop }); if (n.hist.length > 14) n.hist.shift(); return out;
}
export const due = (n, day) => !n.issues.length || n.issues.at(-1).day < day;
/** Anything damaged is left out, so the game always opens. */
export function mend(n) { const o = newNews(); if (!obj(n)) return o; const P = p => obj(p) && typeof p.wild === 'string' && Object.hasOwn(animal, p.wild) ? { wild:p.wild } : obj(p) && byId[p.sp] && Object.hasOwn(COLORS, p.color) ? { sp:p.sp, color:p.color } : null, D = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d), E = e => obj(e) && str(e.h) && typeof e.s === 'string', arr = v => Array.isArray(v) ? v : [];
  o.issues = arr(n.issues).filter(i => obj(i) && num(i.no) && D(i.day) && num(i.pop) && E(i.top) && obj(i.quote)).slice(-12).map(i => ({ no:i.no, day:i.day, extra:!!i.extra, pop:i.pop, was:num(i.was) ? i.was : null, rank:TITLES[i.rank] ? i.rank : 0, top:{ k:str(i.top.k), h:str(i.top.h), s:str(i.top.s, 300), pic:P(i.top.pic) }, more:arr(i.more).filter(E).slice(0, 3), quote:{ who:str(i.quote.who), t:str(i.quote.t), act:str(i.quote.act) }, tip:str(i.tip), fish:num(i.fish) ? i.fish : 0, rate:num(i.rate) ? i.rate : 0 }));
  o.hist = arr(n.hist).filter(h => obj(h) && D(h.d) && num(h.p)).slice(-14); o.box = arr(n.box).filter(e => E(e) && num(e.w)).slice(0, 10).map(e => ({ ...e, pic:P(e.pic) })); for (const k of ['read', 'no', 'landed']) if (num(n[k]) && n[k] >= 0) o[k] = n[k]; o.no = Math.max(o.no, o.issues.at(-1)?.no || 0); return o; }
