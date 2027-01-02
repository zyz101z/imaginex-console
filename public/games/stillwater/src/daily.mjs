// Something new each day: one kind of fish that bites at any hour and sells for double, and three small goals.
// Everyone with the same water gets the same day. Missing a day costs nothing. Pure rules, no drawing.
import { SPECIES, byId, medal } from './data.mjs';
import { KEEPS } from './park.mjs';
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dice = key => { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };
const LB = 2.2046, atSize = (sp, size) => { const lb = sp.kgMax * Math.pow((sp.len[0] + (sp.len[2] - sp.len[0]) * size) / sp.len[2], 3) * LB; return (lb < 3 ? Math.max(.1, Math.round(lb * 10) / 10) : Math.round(lb)) / LB; };
export function newDay(key, spots, landed = 99, last = '') {
  const r = dice(key), pick = a => a[Math.floor(r() * a.length)], all = SPECIES.filter(s => !s.legend), mine = all.filter(s => spots.includes(s.at));
  let star = pick(all); const second = pick(mine.filter(s => s.id !== last)); if (!spots.includes(star.at) || star.id === last) star = second;
  const common = mine.filter(s => s.rarity >= 14 && s.id !== star.id), sp = pick(common);
  const easy = pick([{ t:'any', n:4 }, { t:'kinds', n:3 }, { t:'strike', n:2 }, { t:'star', n:1 }]);
  const mid = pick([{ t:'sp', sp:sp.id, n:2 }, { t:'night', n:2 }, { t:'dawn', n:2 }, { t:'perfect', n:3 }, { t:'weigh', sp:sp.id, kg:atSize(sp, .32), n:1 }, landed >= 3 ? { t:'order', n:1 } : { t:'sp', sp:sp.id, n:2 }]);
  const hard = pick([{ t:'clean', n:1 }, { t:'weigh', sp:star.id, kg:atSize(star, .38), n:1 }, { t:'kinds', n:5 }, { t:'big', n:1 }]);
  if (hard.t === easy.t) Object.assign(easy, { t:'any', n:4 });
  return { day:key, star:star.id, goals:[easy, mid, hard].map(g => ({ ...g, have:0, seen:[] })), gift:Math.floor(r() * 997), given:null };
}
const isNight = h => h >= 20 || h < 5, isDawn = h => h >= 5 && h < 9;
/** What a landed fish (or a filled order) does for the goals. Returns the goals it finished. */
export function happen(d, type, e = {}) {
  const out = [];
  for (const g of d.goals) { if (g.have >= g.n) continue; const f = e.fish, was = g.have; let add = 0;
    if (type === 'order') add = g.t === 'order' ? 1 : 0;
    else if (type === 'land') { switch (g.t) {
      case 'any': add = 1; break; case 'sp': add = f.sp === g.sp ? 1 : 0; break; case 'star': add = f.sp === d.star ? 1 : 0; break;
      case 'kinds': if (!g.seen.includes(f.sp)) { g.seen.push(f.sp); add = 1; } break;
      case 'night': add = isNight(e.hour) ? 1 : 0; break; case 'dawn': add = isDawn(e.hour) ? 1 : 0; break;
      case 'weigh': add = f.sp === g.sp && f.kg >= g.kg - .0005 ? 1 : 0; break; case 'big': add = ['Big one', 'Trophy', 'Legend'].includes(medal(f)) ? 1 : 0; break;
      case 'clean': add = e.clean && f.size > .28 ? 1 : 0; break; case 'strike': add = e.strike > .72 ? 1 : 0; break; case 'perfect': add = e.perfects || 0; break; } }
    g.have = Math.min(g.n, g.have + add); if (g.have !== was && g.have >= g.n) out.push(g); }
  return out;
}
export const done = d => d.goals.filter(g => g.have >= g.n).length;
export const pay = (d, g, rate) => { const i = d.goals.indexOf(g); return Math.round([40, 90, 160][i] + rate * [1, 1.5, 2][i]); };
/** The present for finishing all three: a keepsake you do not have yet, or money once you have them all. */
export const gift = (d, keeps, rate) => { const left = KEEPS.filter(k => !keeps.includes(k.id)); return left.length ? { keep:left[d.gift % left.length] } : { money:Math.round(400 + rate * 5) }; };
export function say(g, weight) {
  const n = g.sp && byId[g.sp].name;
  return { any:`Land ${g.n} fish`, sp:`Land ${g.n} ${n}`, star:'Land the fish of the day', kinds:`Land ${g.n} different kinds of fish`, night:`Land ${g.n} fish at night`, dawn:`Land ${g.n} fish before 9 in the morning`, strike:`Get ${g.n} perfect strikes and land the fish`, perfect:`Make ${g.n} perfect pulls`, order:'Sell a fish to a buyer in town', weigh:n && `Land a ${n} of ${weight(g.kg)} or more`, big:'Land a big one or a trophy', clean:'Land a good-sized fish without the line ever going red' }[g.t];
}
export const hint = g => ({ night:'8 PM to 5 AM. The clock at the top skips ahead', dawn:'5 to 9 AM. The clock at the top skips ahead', strike:'Click the moment the bobber or fly goes under', perfect:'Pull the moment it says “Now!”, in fish you land', order:'Wait for a buyer to ask, then sell them that fish', clean:'Let go in time. Good size or better counts' })[g.t] || '';
const TYPES = ['any', 'sp', 'star', 'kinds', 'night', 'dawn', 'strike', 'perfect', 'order', 'weigh', 'big', 'clean'];
export function mend(d) { const num = Number.isFinite; return d && typeof d === 'object' && typeof d.day === 'string' && byId[d.star] && num(d.gift) && Array.isArray(d.goals) && d.goals.length === 3 && d.goals.every(g => g && TYPES.includes(g.t) && num(g.n) && num(g.have) && Array.isArray(g.seen) && (!['sp', 'weigh'].includes(g.t) || byId[g.sp]) && (g.t !== 'weigh' || num(g.kg))) ? d : null; }
