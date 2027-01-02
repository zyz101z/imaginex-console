// The fish living in the lake: wandering, noticing a bait, nibbling, biting. Pure rules, no drawing.
import { LUCK } from './weather.mjs';
import { SPOTS, speciesAt, byId, inHours, makeFish, keen, adores, tempted } from './data.mjs';
export const COUNT = 11, MIN_CAST = 5, MAX_CAST = 31;
export const SINK = 1.3, REACH = 2; // metres a second, and how far above or below itself a fish bothers to look
const TAU = Math.PI * 2;
const turn = (a, b, m) => { let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + Math.max(-m, Math.min(m, d)); };

// There is only one of each legend. Kept in your lake, it is not out in the wild; sold, it slips away and swims home, and shows itself again some fish later.
export const HOME = 12; // fish to land first
export const sold = (save, f) => { if (byId[f?.sp]?.legend) (save.left ||= {})[f.sp] = save.landed || 0; };
export const absent = (save, id) => save.hand?.sp === id || save.lake.fish.some(f => f.sp === id) || Number.isFinite(save.left?.[id]) && save.landed >= save.left[id] && save.landed - save.left[id] < HOME;
export class Lake {
  static absent = () => false; // the game tells us which legends are not in the wild
  constructor(rnd = Math.random, hour = 6.5, spot = 'lake', star = '', local = null) { // local: the water round an anchored boat (voyage.mjs)
    this.spot = SPOTS[spot]; this.zones = this.spot.zones; this.kinds = speciesAt(spot);
    this.rnd = rnd; this.hour = hour; this.star = star; // the fish of the day: more of them, hungry at any hour
    this.rain = this.fog = 0; /* how strong each is, 0 to 1 */ this.fish = []; this.events = []; this.bait = null; this.n = 0;
    this.local = local; if (local) { const Z = local.zone; this.kinds = this.kinds.filter(s => s.zones.includes(Z)); this.zones = { [Z]:{ x:0, z:-17, r:9 } }; for (const g of local.groups) for (const f of g.fish) this.join(f, g); for (let i = 0; i < 3; i++) this.add(true); } else for (let i = 0; i < COUNT; i++) this.add(true);
  }
  say(type, extra) { this.events.push({ type, ...extra }); }
  drain() { const e = this.events; this.events = []; return e; }
  feeds(sp) { return sp.id === this.star || inHours(sp.hours, this.hour); }
  pickSpecies() {
    const list = this.kinds.map(s => {
      let w = (s.id === this.star ? Math.max(s.rarity, 14) * 2 : s.rarity) * (this.feeds(s) ? 1 : s.legend ? 0 : .18);
      if (s.legend && (Lake.absent(s.id) || this.fish.some(f => byId[f.data.sp].legend))) w = 0;
      return [s, w * Math.pow(.6, this.fish.filter(f => f.data.sp === s.id).length)];
    });
    let n = this.rnd() * list.reduce((a, b) => a + b[1], 0);
    for (const [s, w] of list) { n -= w; if (n <= 0) return s; }
    return this.kinds[0];
  }
  join(f, g) { const q = { id:++this.n, data:f.data, zone:'', group:g, x:f.x, z:f.z, head:this.rnd() * TAU, v:.3, goal:null, state:'swim', t:0, show:1, rise:4 + this.rnd() * 14, wary:0, looked:0 }; q.y = q.home = this.level(q, f.y); this.fish.push(q); return q; }
  add(seen = false, sp = null) {
    const r = this.rnd; if (this.local && !sp) { const g = this.local.groups.find(g => g.left > 0 && this.fish.filter(f => f.group === g).length < 6); if (g) { g.left--; const a = r() * TAU, q = this.join({ data:makeFish(byId[g.kind], r, 1 + (LUCK - 1) * this.fog), x:g.x + Math.cos(a) * g.r, z:g.z + Math.sin(a) * g.r, y:byId[g.kind].deep[0] + r() * (byId[g.kind].deep[1] - byId[g.kind].deep[0]) }, g); q.show = 0; return q; } if (this.fish.filter(f => !f.group).length >= 3) return null; }
    sp ||= this.pickSpecies();
    const zone = this.local ? this.local.zone : sp.zones[Math.floor(r() * sp.zones.length)], z = this.zones[zone], a = r() * TAU, d = Math.sqrt(r()) * z.r;
    const f = { id:++this.n, data:makeFish(sp, r, 1 + (LUCK - 1) * this.fog), zone, x:z.x + Math.cos(a) * d, z:z.z + Math.sin(a) * d, head:r() * TAU,
      v:.3, goal:null, state:'swim', t:0, show:seen ? 1 : 0, rise:4 + r() * 14, wary:0, looked:0 };
    if (this.spot.deep) f.y = f.home = this.level(f, sp.deep[0] + r() * (sp.deep[1] - sp.deep[0]));
    this.fish.push(f); return f;
  }
  // ---- deep water: fish keep to their own depth, and the bait sinks until you stop it
  level(f, y) { return Math.max(.5, Math.min(y, this.spot.deep(f.x, f.z) - .3)); }
  floor() { return Math.max(.5, this.spot.deep(this.bait.x, this.bait.z) - .25); }
  hold() { const b = this.bait; if (!b?.sink) return false; b.sink = false; b.t = Math.min(b.t, 1); this.say('held', { y:b.y }); return true; }
  raise(m) { const b = this.bait; if (b && this.spot.deep) { b.sink = false; b.y = Math.max(.5, b.y - m); } }
  near(f, b, by = REACH) { return !this.spot.deep || Math.abs(f.y - b.y) < by; }
  remove(f) { const i = this.fish.indexOf(f); if (i >= 0) this.fish.splice(i, 1); if (this.bait?.by === f) this.bait.by = null; }
  cast(x, z, kind) {
    this.bait = { x, z, kind, by:null, move:0, t:0, ...(this.spot.deep ? { y:.4, sink:true } : {}) };
    let good = null;
    for (const f of this.fish) {
      const d = Math.hypot(f.x - x, f.z - z), L = f.data.len / 100;
      if (d < (.75 + L * .35) * (1 - .35 * this.rain) /* rain hides the splash */ && !(f.y > 2.5) && !this.spot.ice /* a line let down quietly */) { this.flee(f); this.say('scared', { fish:f }); }
      else if (d < 2.6 + L * .5) { f.looked = -1; good = f; } // landed right in front of it
    }
    if (good) { this.say('goodcast', { fish:good }); this.bait.good = good; }
    return this.bait;
  }
  flee(f) {
    f.state = 'flee'; f.t = 1.6; f.wary = 9; f.head = this.bait ? Math.atan2(f.z - this.bait.z, f.x - this.bait.x) : f.head + Math.PI;
    if (this.bait?.by === f) this.bait.by = null; this.say('flee', { fish:f });
  }
  clear() { const b = this.bait; if (b?.by) { b.by.state = 'swim'; b.by.goal = null; } this.bait = null; }
  twitch() { if (this.bait) { this.bait.move = 1; this.say('twitch'); } }
  // the player pulls. Returns what happened.
  strike() {
    const f = this.bait?.by;
    if (!f) return { type:'nothing' };
    if (f.state === 'bite') { const q = 1 - (f.t0 - f.t) / f.t0; this.remove(f); return { type:'hooked', fish:f, quality:Math.max(0, Math.min(1, q * 1.25 - .05)) }; }
    if (f.state === 'nibble') { this.flee(f); return { type:'early', fish:f }; }
    return { type:'nothing' };
  }
  step(dt) {
    const r = this.rnd, b = this.bait;
    if (b && this.spot.flow) { // the current carries the bait, and whoever is busy with it
      const [fx, fz] = this.spot.flow(b.x, b.z), busy = b.by && b.by.state !== 'come', k = dt * (busy ? .35 : 1);
      b.x += fx * k; b.z += fz * k; if (busy || (b.by && Math.hypot(b.by.x - b.x, b.by.z - b.z) < 1.5)) { b.by.x += fx * k; b.by.z += fz * k; } // close in, the fish rides the same water, or it could never catch up
    }
    if (b && this.spot.deep) { const lo = this.floor(); if (b.sink && !b.by) { b.y += SINK * dt; if (b.y >= lo) { b.y = lo; b.sink = false; b.t = Math.min(b.t, 1); this.say('floor'); } } else if (b.y > lo) b.y = lo; }
    if (b?.good && !b.by && !b.sink && b.t > 4.5) { // it saw the bait and did not want it: say why
      const f = b.good, sp = byId[f.data.sp]; b.good = null;
      if (this.fish.includes(f) && f.state === 'swim' && !f.wary) { const why = !this.near(f, b) ? (f.y > b.y ? 'below' : 'above') : f.mind === b && !f.wants && tempted(sp, f.data.size, b.kind) < .7 ? (b.kind === 'worm' && sp.bait.worm >= .3 ? 'big' : 'bait') : !this.feeds(sp) ? 'hours' : 'left'; b.refused = true; this.say('refuse', { fish:f, why }); }
    }
    if (b) { b.t += dt; b.move = Math.max(0, b.move - dt * .9); }
    for (const f of [...this.fish]) {
      const sp = byId[f.data.sp]; f.show = Math.min(1, f.show + dt * .4); f.wary = Math.max(0, f.wary - dt);
      if ((f.rise -= dt) < 0) { f.rise = 9 + r() * 16; if (f.state === 'swim') this.say('rise', { fish:f }); }
      if (this.spot.deep) { const to = this.level(f, b && b.by === f ? b.y : f.home), m = (b?.by === f ? 1.9 : .5) * dt; f.y += Math.max(-m, Math.min(m, to - f.y)); }
      if (f.state === 'swim') {
        const z = f.group || this.zones[f.zone];
        if (!f.goal || Math.hypot(f.goal.x - f.x, f.goal.z - f.z) < .8) { const a = r() * TAU, d = Math.sqrt(r()) * z.r; f.goal = { x:z.x + Math.cos(a) * d, z:z.z + Math.sin(a) * d }; f.pace = .25 + r() * .45; }
        if (this.spot.flow && (f.rest = (f.rest ?? 0) - dt) > 0) { f.head = turn(f.head, Math.PI, 2 * dt); f.v *= 1 - Math.min(1, dt * 2); } // holding still, nose into the current
        else { this.swim(f, f.goal.x, f.goal.z, f.pace, 1.3, dt); if (this.spot.flow && Math.hypot(f.goal.x - f.x, f.goal.z - f.z) < .9) f.rest = 4 + r() * 8; }
        // does it notice the bait?
        if (b && !b.by && !f.wary && b.t > .6 && this.near(f, b)) {
          const love = keen(sp, f.data.size, b.kind), dear = adores(sp, b.kind), d = Math.hypot(b.x - f.x, b.z - f.z);
          const lure = b.kind === 'minnow' ? .5 + 1.3 * b.move : b.kind === 'fly' ? (b.move < .1 ? 1.2 : .2) : 1 - .55 * b.move; // hunters want it moving, the rest want it still
          const see = (3.4 + 2.2 * (b.kind === 'minnow' ? b.move : 0)) * (f.looked < 0 ? 1.35 : 1) * (dear ? 1.4 : 1);
          const hungry = (this.feeds(sp) ? 1 : .45) * (b.sink ? .1 : 1) * (1 + 1.1 * this.rain); // going past, hardly anyone bothers
          if (d < see && f.mind !== b) { f.mind = b; f.wants = r() < tempted(sp, f.data.size, b.kind); }
          if (d < see && f.wants && r() < love * lure * hungry * (dear ? 1.5 : 1) * (f.looked < 0 ? 1.1 : .42) * dt) { b.by = f; f.state = 'come'; f.looked = 0; this.say('notice', { fish:f }); }
        }
      } else if (f.state === 'come') {
        if (!b) { f.state = 'swim'; continue; }
        const stop = f.data.len / 200 + .12, d = Math.hypot(b.x - f.x, b.z - f.z);
        this.swim(f, b.x, b.z, d > 1.3 ? (sp.nibbles[1] ? .9 : 2.1) : .4, 3, dt, stop);
        if (d < stop + .12 && this.near(f, b, .5)) { f.state = 'look'; f.t = .5 + r() * 1.3; f.left = sp.nibbles[0] + Math.floor(r() * (sp.nibbles[1] - sp.nibbles[0] + 1)); }
      } else if (f.state === 'look' || f.state === 'nibble') {
        if (!b) { f.state = 'swim'; continue; }
        const stop = f.data.len / 200 + .12, d = Math.hypot(b.x - f.x, b.z - f.z); // it stays with a bait that moves, and cannot bite one it is not beside
        if (d > stop + 2) { f.state = 'come'; continue; }
        if (d > stop + .2) this.swim(f, b.x, b.z, d > stop + .6 ? 2.6 : 1.1, 4, dt, stop); else f.v *= .9;
        if ((f.t -= dt) > 0) continue; if (d > stop + .7) { f.t = .2; continue; }
        if (f.left > 0) { f.left--; f.state = 'nibble'; f.t = .45 + r() * .95; this.say('nibble', { fish:f }); }
        else { f.state = 'bite'; f.t = f.t0 = sp.window; this.say('bite', { fish:f }); }
      } else if (f.state === 'bite') {
        if ((f.t -= dt) <= 0) { this.say('missed', { fish:f }); this.flee(f); }
      } else if (f.state === 'flee') {
        f.v = 3.4; f.x += Math.cos(f.head) * f.v * dt; f.z = Math.min(this.spot.ice ? -1.5 : -5, f.z + Math.sin(f.head) * f.v * dt);
        if ((f.t -= dt) <= 0) { f.state = 'swim'; f.goal = null; }
      }
    }
    if (this.fish.length < COUNT && r() < dt * (this.local ? .1 : .25)) this.add();
  }
  swim(f, x, z, pace, rate, dt, stop = 0) {
    const d = Math.hypot(x - f.x, z - f.z);
    f.head = turn(f.head, Math.atan2(z - f.z, x - f.x), rate * dt);
    f.v += ((d < stop ? 0 : pace) - f.v) * Math.min(1, dt * 3);
    f.x += Math.cos(f.head) * f.v * dt; f.z += Math.sin(f.head) * f.v * dt;
  }
  // swap tired-hours fish for the ones that feed now, out at the edges, a little at a time
  turnover() {
    if (this.local) return; const off = this.fish.filter(f => f.state === 'swim' && !this.feeds(byId[f.data.sp]));
    if (off.length) { this.remove(off[Math.floor(this.rnd() * off.length)]); this.add(); }
  }
}
