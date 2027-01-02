// Wild animals at Farwater: who turns up, where, when, and what they do. Pure rules, no drawing (beasts.mjs draws them).
// They are rare on purpose: one visit every ten minutes or so on the lake, one at a time, and never announced by name until you have really seen it.
import { HULL, BAY, ISLES, bigOut } from './data.mjs';
import { JETTY } from './voyage.mjs';
const TAU = Math.PI * 2, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// when: dawn, day, dusk, night. shy: how close the boat may come (metres)
export const ANIMALS = [
  { id:'deer', name:'Red deer', place:'shore', when:[44, 22, 44, 5], shy:13, pace:.95, run:7.5, hint:'Something is moving on the shore', seen:'A deer has come down to drink', note:'Comes to the water early and late. Go slowly and it will stay' },
  { id:'beaver', name:'Beaver', place:'water', when:[20, 6, 26, 26], shy:10, pace:1.15, run:0, hint:'Something is swimming', seen:'A beaver, taking a branch home', note:'Slaps its tail on the water when you come too close' },
  { id:'otter', name:'River otters', place:'water', when:[16, 16, 14, 8], shy:6, pace:1.7, run:0, hint:'Something is playing in the water', seen:'Otters! They look as curious as you are', note:'Always in company, and never in a hurry' },
  { id:'eagle', name:'Bald eagle', place:'sky', when:[14, 22, 12, 0], shy:0, pace:9, run:0, hint:'A big bird is circling', seen:'A bald eagle, hunting for its dinner', note:'Circles high, then comes down for a fish of its own' },
  { id:'bear', name:'Grizzly bear', place:'shore', when:[9, 7, 10, 2], shy:16, pace:.9, run:6, hint:'Something big is moving on the shore', seen:'A grizzly bear is fishing too', note:'Sometimes brings a cub. Stay in the boat' },
  { id:'moose', name:'Moose', place:'bay', when:[30, 16, 28, 6], shy:12, pace:.8, run:3.2, hint:'Something very big is standing in the reeds', seen:'A moose, up to its knees in Reed Bay', note:'Only in Reed Bay, where the water plants are' },
  { id:'stag', name:'The white stag', place:'shore', when:[1, 0, .4, .8], shy:15, pace:.8, run:8, hint:'Something pale is standing by the water', seen:'The white stag. Hardly anyone has ever seen it', note:'Only in the half dark, and more often in fog' },
  { id:'wolf', name:'Silver wolf', place:'ice', when:[0, 0, 0, 0], shy:0, pace:3, run:3, hint:'Something is out on the ice', seen:'A wolf has come out of the trees to look at you', note:'Only at Lantern Lake, only in the dark. Sometimes it sings' }, // wolf.mjs has its rules
];
export const animal = Object.fromEntries(ANIMALS.map(a => [a.id, a]));
const part = h => h >= 4.5 && h < 8 ? 0 : h >= 8 && h < 17 ? 1 : h >= 17 && h < 20.5 ? 2 : 3;
export const odds = (a, hour, fog = 0) => a.when[part(hour)] * (a.id === 'stag' ? 1 + 7 * fog : 1);
export class Wild {
  constructor(rnd = Math.random, seen = {}) { this.rnd = rnd; this.seen = seen; this.open = () => true; /* (x, z): nothing in the way there; the scene tells us */ this.now = null; this.last = ''; this.wait = Object.keys(seen).length ? 180 + rnd() * 300 : 75 + rnd() * 75; } // the very first one comes sooner
  rest(short) { this.now = null; this.wait = short ? 50 + this.rnd() * 50 : 330 + this.rnd() * 420; }
  pick(hour, fog) { const l = ANIMALS.map(a => [a, odds(a, hour, fog) * (a.id === this.last ? .25 : 1) * (this.seen[a.id] ? 1 : 1.5) * (a.place === 'bay' && Math.hypot(HULL.x - BAY.x, HULL.z - BAY.z) > 105 ? 0 : 1)]); let n = this.rnd() * l.reduce((s, x) => s + x[1], 0); for (const [a, w] of l) { n -= w; if (n <= 0 && w) return a; } return ANIMALS[0]; }
  // a place ahead of the boat where this animal could be
  spot(a) { const r = this.rnd; for (let i = 0; i < 160; i++) { const k = HULL.h + (r() - .5) * (1.3 + i * .012), dx = -Math.sin(k), dz = -Math.cos(k);
      if (a.place === 'shore') { let d = 16; while (d < 74 && bigOut(HULL.x + dx * d, HULL.z + dz * d) < .6) d += 1; if (d < 24 || d >= 74) continue; const x = HULL.x + dx * d, z = HULL.z + dz * d, [nx, nz] = inland(x, z); if (bigOut(x + nx * 15, z + nz * 15) < 11 || Math.hypot(x - JETTY.x, z - JETTY.z) < 34 || ISLES.slice(1).some(i => Math.hypot(x - i.x, z - i.z) < i.r * 1.6)) continue; const at = { x:x + nx * 13, z:z + nz * 13, h:Math.atan2(nx, nz) }; if (i < 140) { let free = true; for (let q = 0; q < 13 && free; q += 1.5) free = this.open(x + nx * q, z + nz * q, 2.2); for (let q = 1; q < 9 && free; q += 2) free = this.open(x - dx * q, z - dz * q, 1.2); if (!free) continue; } return at; }
      if (a.place === 'bay') { const x = BAY.x + (r() - .5) * 110, z = BAY.z + (r() - .5) * 110, o = bigOut(x, z), d = Math.hypot(x - HULL.x, z - HULL.z); if (o > -1.5 || o < -11 || d < 26 || d > 85 || Math.abs(wrap(Math.atan2(HULL.x - x, HULL.z - z) - HULL.h)) > .8 + i * .012) continue; if (i < 140) { let free = true; for (let q = 0; q < d - 8 && free; q += 2) free = this.open(x + (HULL.x - x) / d * q, z + (HULL.z - z) / d * q, 1); if (!free) continue; } return { x, z, h:r() * TAU }; }
      if (a.place === 'sky') { const d = 42; return { x:HULL.x + dx * d, z:HULL.z + dz * d, h:0 }; }
      const d = 26 + r() * 16, x = HULL.x + dx * d, z = HULL.z + dz * d; if (bigOut(x, z) < -7) return { x, z, h:HULL.h + (r() < .5 ? 1 : -1) * (1.25 + r() * .4) }; } return null; }
  call(id) { const a = animal[id], p = this.spot(a); if (!p) return false; const r = this.rnd; this.last = id; this.now = { a, ...p, v:0, act:a.place === 'shore' ? 'come' : a.place === 'sky' ? 'circle' : a.place === 'bay' ? 'dunk' : 'swim', t:0, age:0, look:0, told:false, met:false, cx:p.x, cz:p.z, y:0, with:id === 'deer' ? r() < .45 ? 'fawn' : r() < .4 ? 'buck' : '' : id === 'bear' && r() < .4 ? 'cub' : '', turn:r() < .5 ? -1 : 1, stay:70 + r() * 50, fish:false }; return true; }
  /** look: the way the player faces (world heading); busy: a fight or a card is up. Returns events. */
  step(dt, { hour = 9, fog = 0, v = 0, look = HULL.h, busy = false } = {}) {
    const out = [], W = this.now; if (!W) { if (!busy && (this.wait -= dt) < 0) { const a = this.pick(hour, fog); if (!this.call(a.id)) this.wait = 6; } return out; }
    const a = W.a, d = Math.hypot(W.x - HULL.x, W.z - HULL.z), to = Math.atan2(HULL.x - W.x, HULL.z - W.z), ahead = Math.abs(wrap(to - look)), near = d < a.shy + Math.max(0, Math.abs(v) - 2) * 1.3; W.t += dt; W.age += dt; const go = act => { W.act = act; W.t = 0; };
    if (!W.told && W.age > 5 && !busy && d < 90) { W.told = true; out.push({ type:'hint', a, side:wrap(to - look) }); }
    if (!W.met && !busy) { W.look = d < 46 && ahead < .6 && W.act !== 'gone' && !(a.place === 'shore' && W.act === 'come' && bigOut(W.x, W.z) > 9) ? W.look + dt : 0; if (W.look > 1.1) { W.met = W.told = true; const first = !this.seen[a.id]; this.seen[a.id] = (this.seen[a.id] || 0) + 1; out.push({ type:'seen', a, first }); } }
    const face = (h, k) => { W.h += wrap(h - W.h) * (1 - Math.exp(-dt * k)); }, walk = s => { W.v += (s - W.v) * (1 - Math.exp(-dt * 3)); W.x -= Math.sin(W.h) * W.v * dt; W.z -= Math.cos(W.h) * W.v * dt; }, end = () => { this.rest(!W.met); out.push({ type:'gone', a }); };
    if (d > 125 || W.age > 300) { end(); return out; }
    if (a.place === 'shore') { const [nx, nz] = inland(W.x, W.z), o = bigOut(W.x, W.z), up = Math.atan2(-nx, -nz), down = Math.atan2(nx, nz);
      if (near && W.act !== 'flee' && o < 14) { go('flee'); out.push({ type:'flee', a }); }
      if (W.act === 'come') { face(down, 2); walk(a.pace); if (o < 1.1) go('look'); } else if (W.act === 'flee') { face(up, 6); walk(a.run); if (o > 19) end(); } else if (W.act === 'leave') { face(up, 1.6); walk(a.pace); if (o > 16) end(); }
      else { walk(0); if (W.act === 'drink') { face(down, 1); if (W.t > 9) go('look'); } else { if (d < a.shy + 14) face(to + Math.PI, .8); if (W.t > 4.5) go(W.age > W.stay ? 'leave' : 'drink'); } } }
    else if (a.place === 'bay') { if (near && W.act !== 'flee') { go('flee'); W.up = null; } if (W.act === 'flee' || W.act === 'leave') { const [nx, nz] = inland(W.x, W.z); face(Math.atan2(-nx, -nz), 2); walk(W.act === 'flee' ? a.run : a.pace); if (bigOut(W.x, W.z) > 17) end(); } else { walk(0); if (W.act === 'dunk' && W.t > 7) go('look'); else if (W.act === 'look') { if (d < 40) face(to + Math.PI, .5); if (W.t > 6) go(W.age > W.stay * 1.4 ? 'leave' : 'dunk'); } } }
    else if (a.place === 'water') { if (W.act === 'dive') { walk(.6); W.y -= dt * .9; if (W.t > 1.6) end(); } else { if (near || W.age > W.stay) { go('dive'); out.push({ type:a.id === 'beaver' && near ? 'slap' : 'dive', a, x:W.x, z:W.z }); } else { const o = bigOut(W.x, W.z); if (o > -5) { const [nx, nz] = inland(W.x, W.z); face(Math.atan2(nx, nz), 1.5); } else if (a.id === 'otter') W.h += Math.sin(W.age * .5) * .45 * dt * W.turn; walk(a.pace * (a.id === 'otter' && d < 20 ? .5 : 1)); } } }
    else { // the eagle: round and round, then down, and away with a fish
      if (W.act === 'circle') { const k = W.age * .42 * W.turn, R = 15, y = 13 + Math.sin(W.age * .3) * 1.5; W.x = W.cx + Math.cos(k) * R; W.z = W.cz + Math.sin(k) * R; W.y = y; W.h = Math.atan2(Math.sin(k) * W.turn, -Math.cos(k) * W.turn); if (W.age > 17 && bigOut(W.cx, W.cz) < -4 && Math.hypot(W.cx - HULL.x, W.cz - HULL.z) > 14) { go('stoop'); W.x0 = W.x; W.z0 = W.z; W.y0 = W.y; } else if (W.age > 60) { go('away'); } }
      else if (W.act === 'stoop') { const k = clamp(W.t / 3.2, 0, 1); W.x = W.x0 + (W.cx - W.x0) * k; W.z = W.z0 + (W.cz - W.z0) * k; W.y = W.y0 + (.55 - W.y0) * k * k * (3 - 2 * k); W.h += wrap(Math.atan2(W.x0 - W.cx, W.z0 - W.cz) - W.h) * (1 - Math.exp(-dt * 5)); if (k === 1) { W.fish = true; W.v = 6; out.push({ type:'catch', a, x:W.x, z:W.z }); go('away'); } }
      else { W.v = Math.max(W.v, 6); W.h += wrap(Math.atan2(HULL.x - W.cx, HULL.z - W.cz) + .5 * W.turn - W.h) * (1 - Math.exp(-dt * .5)); walk(a.pace); W.y += dt * 1.9; if (W.t > 13) end(); } }
    return out; }
}
// the way away from the water
export function inland(x, z) { const e = 1.2, a = bigOut(x + e, z) - bigOut(x - e, z), b = bigOut(x, z + e) - bigOut(x, z - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; }
