// Farwater by boat: how she drives, and the schools of fish that wander the big lake. Pure rules, no drawing.
// The player never moves. The boat is always at 0,0 looking toward -z, and the lake turns and slides under her (HULL in data.mjs).
import { SPOTS, HULL, bigOut, bigDepth, toLocal, toWorld, speciesAt, inHours, makeFish, byId } from './data.mjs';
import { LUCK } from './weather.mjs';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
export const TOP = 11, KEEL = 5, FINDER = 65, NEAR = 34; // metres a second, metres kept from the shore, how far the fish finder sees, how close a school must be to fish it
const ashore = (a => { let r = 20; while (bigOut(Math.cos(a) * r, Math.sin(a) * r) < 0) r += .25; return { x:Math.cos(a) * r, z:Math.sin(a) * r, a }; })(1.02); // where the jetty stands
export const JETTY = ashore, HOME = { x:ashore.x - Math.cos(ashore.a) * 19, z:ashore.z - Math.sin(ashore.a) * 19, h:Math.PI / 2 - ashore.a };
const slope = (x, z) => { const e = .6, a = bigOut(x + e, z) - bigOut(x - e, z), b = bigOut(x, z + e) - bigOut(x, z - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
export const gullsOver = s => byId[s.kind].deep[0] < 2 && s.n > 2;

export class Voyage {
  constructor(rnd = Math.random, hour = 9, star = '') { this.rnd = rnd; this.hour = hour; this.star = star; this.fog = 0; this.v = 0; this.w = 0; this.bump = 0; this.schools = []; this.id = 0; Object.assign(HULL, HOME); const Z = Object.keys(SPOTS.big.zones); for (let i = 0; i < 11; i++) this.spawn(Z[i % Z.length], true); }
  feeds(sp) { return sp.id === this.star || inHours(sp.hours, this.hour); }
  spawn(zone, first = false) {
    const r = this.rnd, Z = SPOTS.big.zones[zone], list = speciesAt('big').filter(s => !s.legend && s.zones.includes(zone)).map(s => [s, (s.id === this.star ? 30 : s.rarity) * (this.feeds(s) ? 1 : .15) * .5 ** this.schools.filter(q => q.kind === s.id).length]); let n = r() * list.reduce((a, b) => a + b[1], 0), sp = list[0][0]; for (const [s, w] of list) { n -= w; if (n <= 0) { sp = s; break; } }
    let x = 0, z = 0; for (let i = 0; i < 200; i++) { const a = r() * TAU, d = Math.sqrt(r()) * Z.r, px = Z.x + Math.cos(a) * d, pz = Z.z + Math.sin(a) * d; if (bigOut(px, pz) > -11) continue; x = px; z = pz; if (this.schools.every(s => Math.hypot(s.x - x, s.z - z) > 30) && (first || Math.hypot(x - HULL.x, z - HULL.z) > 70)) break; }
    const s = { id:++this.id, zone, kind:sp.id, x, z, a:r() * TAU, n:6 + Math.floor(r() * 4), life:(5 + r() * 6) * 60, y:sp.deep[0] + (.25 + r() * .5) * (sp.deep[1] - sp.deep[0]), leap:r() * 20, fish:null }; s.y = Math.max(.5, Math.min(s.y, bigDepth(x, z) - .4)); this.schools.push(s); return s;
  }
  drop(s) { this.schools.splice(this.schools.indexOf(s), 1); const count = z => this.schools.filter(q => q.zone === z).length; this.spawn(Object.keys(SPOTS.big.zones).sort((a, b) => count(a) - count(b))[0]); }
  away(s) { return Math.hypot(s.x - HULL.x, s.z - HULL.z); }
  /** gas -1 to 1, steer -1 (left) to 1 (right). Returns what happened: { type:'leap' | 'bump', x, z } */
  step(dt, { gas = 0, steer = 0, hold = false } = {}) {
    const out = [], want = gas > 0 ? TOP * gas : gas < 0 ? 3 * gas : 0; this.v += (want - this.v) * (1 - Math.exp(-dt / (gas ? 1.3 : 1.9))); if (!gas && Math.abs(this.v) < .05) this.v = 0;
    const turn = steer * (.3 + .42 * clamp(Math.abs(this.v) / 4, 0, 1)) * (this.v < -.3 ? -1 : 1); this.w += (turn - this.w) * (1 - Math.exp(-dt * 3.2)); HULL.h = wrap(HULL.h - this.w * dt);
    HULL.x -= Math.sin(HULL.h) * this.v * dt; HULL.z -= Math.cos(HULL.h) * this.v * dt; this.bump = Math.max(0, this.bump - dt);
    for (let i = 0; i < 4; i++) { const o = bigOut(HULL.x, HULL.z) + KEEL; if (o <= 0) break; const [a, b] = slope(HULL.x, HULL.z); HULL.x -= a * o; HULL.z -= b * o; const into = -(a * Math.sin(HULL.h) + b * Math.cos(HULL.h)) * Math.sign(this.v); if (into > .2) { if (Math.abs(this.v) > 3 && !this.bump) { this.bump = 2; out.push({ type:'bump' }); } this.v *= Math.max(0, 1 - dt * 3.5 * into); } } // she slides along the shore, never onto it
    for (const s of [...this.schools]) { const d = this.away(s);
      if (!hold || d > NEAR + 15) { s.life -= dt; s.a += (this.rnd() - .5) * dt; const nx = s.x + Math.cos(s.a) * .22 * dt, nz = s.z + Math.sin(s.a) * .22 * dt, Z = SPOTS.big.zones[s.zone]; if (bigOut(nx, nz) < -10 && Math.hypot(nx - Z.x, nz - Z.z) < Z.r + 6) { s.x = nx; s.z = nz; } else s.a += 2.4; }
      if ((s.life < 0 && d > FINDER + 25) || (s.n < 3 && d > NEAR)) { this.drop(s); continue; }
      if (d < 80 && !s.fish) s.fish = [...Array(Math.min(6, s.n))].map(() => this.member(s)); if (d > 130) s.fish = null;
      if (s.fish) for (const f of s.fish) { f.ph += dt * f.pace; f.x = s.x + Math.cos(f.ph) * f.r; f.z = s.z + Math.sin(f.ph) * f.r; }
      if (gullsOver(s) && (s.leap -= dt) < 0) { s.leap = 3 + this.rnd() * 8; const a = this.rnd() * TAU, r = this.rnd() * 4; out.push({ type:'leap', x:s.x + Math.cos(a) * r, z:s.z + Math.sin(a) * r, far:d }); } }
    return out;
  }
  member(s) { const r = this.rnd, sp = byId[s.kind]; return { data:makeFish(sp, r, 1 + (LUCK - 1) * this.fog), ph:r() * TAU, pace:(.12 + r() * .14) * (r() < .5 ? -1 : 1), r:1.2 + r() * 3.6, y:s.y, x:s.x, z:s.z }; }
  /** Shapes to draw near the boat, in the boat's own frame, closest school first. */
  shapes(max) { const o = []; for (const s of this.schools.filter(s => s.fish && this.away(s) < 60).sort((a, b) => this.away(a) - this.away(b))) for (const f of s.fish) { if (o.length >= max) return o; const [x, z] = toLocal(f.x, f.z); o.push({ x, z, head:f.ph + Math.sign(f.pace) * Math.PI / 2 + HULL.h, data:f.data, v:.4, id:s.id * 7 + o.length, show:1, y:f.y, state:'swim' }); } return o; }
  /** Where she will lie to fish: facing the closest school, or else the most open water. Null when there is no room. */
  berth() {
    const s = this.schools.filter(s => this.away(s) < NEAR).sort((a, b) => this.away(a) - this.away(b))[0]; const open = (x, z, h) => { let n = 0; for (const a of [-.5, 0, .5]) for (const d of [8, 14, 20, 26]) if (bigOut(x - Math.sin(h + a) * d, z - Math.cos(h + a) * d) < -2) n++; return n; };
    if (s) { const d = this.away(s), h = d < 1 ? HULL.h : Math.atan2(HULL.x - s.x, HULL.z - s.z); for (const want of [clamp(d, 12, 24), 12, 15, 18, 21]) for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) { const k = h + turn, x = s.x + Math.sin(k) * want, z = s.z + Math.cos(k) * want; if (bigOut(x, z) < -KEEL) return { x, z, h:wrap(k), school:s }; } }
    let best = null; for (let i = 0; i < 16; i++) { const k = wrap(HULL.h + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 16), n = open(HULL.x, HULL.z, k); if (!best || n > best.n) best = { x:HULL.x, z:HULL.z, h:k, n }; if (n === 12) break; } return best.n >= 6 ? best : null;
  }
  /** The water round the anchored boat, for Lake: who is here, and who may still come. */
  around() {
    const groups = []; for (const s of this.schools) { const [x, z] = toLocal(s.x, s.z); if (this.away(s) > NEAR + 2 || z > -6) continue; s.fish ||= [...Array(Math.min(6, s.n))].map(() => this.member(s)); groups.push({ x, z, r:4.6, kind:s.kind, left:Math.max(0, s.n - s.fish.length), school:s, fish:s.fish.map(f => { const [fx, fz] = toLocal(f.x, f.z); return { data:f.data, x:fx, z:fz, y:f.y }; }) }); }
    let zone = 'deep', d0 = 1e9; for (const [k, Z] of Object.entries(SPOTS.big.zones)) { const d = Math.hypot(Z.x - HULL.x, Z.z - HULL.z) / Z.r; if (d < d0) { d0 = d; zone = k; } } return { groups, zone };
  }
  /** Under way again: what is left of each school swims on. */
  leave(lake) { for (const g of lake.local?.groups || []) { const s = g.school, here = lake.fish.filter(f => f.group === g); if (!this.schools.includes(s)) continue; s.n = g.left + here.length; s.fish = here.map(f => { const [x, z] = toWorld(f.x, f.z), dx = x - s.x, dz = z - s.z; return { ...this.member(s), data:f.data, y:f.y, x, z, ph:Math.atan2(dz, dx), r:clamp(Math.hypot(dx, dz), 1, 6) }; }); if (s.n < 3) s.life = -1; } }
}
