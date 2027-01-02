// Buyers: somebody in town wants a certain fish, freshly caught, and pays far more than the usual price. Pure rules.
import { SPECIES, byId, makeFish } from './data.mjs';
export const WAIT = 2.5, STAY = 20, FROM = 3; // minutes until the next buyer, minutes one stays, catches before the first one
export const BUYERS = ['The Copper Pan', 'Harbor Market', 'Alder Inn', 'Bell Smokehouse', 'The Lantern Café', 'Mill Street Kitchen'];
export const newMarket = () => ({ order:null, t:0, done:0 });
export function makeOrder(spots, rate, rnd = Math.random, last = '') {
  const can = SPECIES.filter(s => !s.legend && spots.includes(s.at) && s.id !== last); let n = rnd() * can.reduce((a, s) => a + Math.sqrt(s.rarity), 0), sp = can[0]; for (const s of can) { n -= Math.sqrt(s.rarity); if (n <= 0) { sp = s; break; } }
  return { who:BUYERS[Math.floor(rnd() * BUYERS.length)], sp:sp.id, n:sp.rarity >= 14 ? 2 + Math.floor(rnd() * 2) : 1, times:sp.rarity >= 14 ? 4 : 5, extra:Math.round(rate * 1.5), left:STAY };
}
export const wants = (m, f) => !!m.order && m.order.sp === f.sp;
export const price = (m, f) => (wants(m, f) ? f.value * m.order.times + (m.order.n > 1 ? 0 : m.order.extra) : f.value) + (m.star === f.sp ? f.value : 0); // the fish of the day is worth its price once more; // the extra, paid once with the last fish of the order, keeps it worth it once the lake earns a lot
export function sell(m, f) { const p = price(m, f), o = m.order; if (wants(m, f) && --o.n <= 0) { m.last = o.sp; m.order = null; m.t = 0; m.done++; } return p; }
export function tick(m, min, spots, rate, landed, rnd = Math.random) { // returns a new order, if one came in
  if (m.order) { if ((m.order.left -= min) <= 0) { m.last = m.order.sp; m.order = null; m.t = 0; } return null; }
  if (landed < FROM || (m.t += min) < WAIT) return null; return m.order = makeOrder(spots, rate, rnd, m.last);
}
export function mend(m) { const o = m && typeof m === 'object' ? m : {}, r = o.order, good = r && byId[r.sp] && typeof r.who === 'string' && [r.n, r.times, r.extra, r.left].every(Number.isFinite) && r.n > 0; return { ...newMarket(), ...(Number.isFinite(o.t) ? { t:o.t } : {}), ...(Number.isFinite(o.done) ? { done:o.done } : {}), ...(typeof o.last === 'string' ? { last:o.last } : {}), order:good ? r : null }; }
