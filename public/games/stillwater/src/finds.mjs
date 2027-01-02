// What lies on the bottom of Farwater: the six pieces that tell the old steamer's story, and, seldom, a treasure. Pure rules, no drawing (findsview.mjs draws).
import { HULL, ISLES, BAY, bigOut } from './data.mjs';
const TAU = Math.PI * 2, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, [PINE, ROCK, WRECK] = ISLES;
// a place to stop the boat beside: deep enough, as near as can be to where the story says
const by = (c, r0, a0) => { for (let r = r0; r < r0 + 70; r += 1) for (let i = 0; i < 24; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 24, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, o = bigOut(x, z); if (o < -9 && o > -40) return { x, z }; } return { x:c.x, z:c.z }; };
export const STORY = [
  { id:'bell', name:'The ship’s bell', at:by(WRECK, 15, 2.6), where:'by the old steamer', text:'MARIGOLD, it says, once you rub off the green. So that was her name. She carried people, letters and at least one piano across Farwater, and she rang this bell at every landing.', next:'One of the landings was on Pine Island.' },
  { id:'lantern', name:'A lantern for the fair', at:by(PINE, PINE.r + 9, .4), where:'by Pine Island', text:'It was packed in straw, with a label: “200 lanterns, for the winter fair on the ice.” She was bringing them over on her last trip of the autumn. You know the lake they were meant for.', next:'The straw has a ticket in it: Reed Bay, one child, one small dog.' },
  { id:'box', name:'A music box', at:by(BAY, 4, .2), where:'in Reed Bay', text:'The name inside the lid is Elsie, age 7. There were 43 people aboard that night, and a dog called Biscuit. Elsie told the newspaper that the fog came down “like a blanket over a birdcage”.', next:'She also said: “And then the big light went out.”' },
  { id:'oil', name:'The keeper’s oil can', at:by(ROCK, 17, .9), where:'by the lighthouse', text:'Empty. The keeper was in bed with a fever, and the lamp burned dry. For eleven minutes there was no light on Farwater, and the Marigold was out in the middle of it.', next:'Only the captain knew how deep the water was there.' },
  { id:'watch', name:'The captain’s watch', at:by({ x:0, z:6 }, 3, 2), where:'in the deep middle', text:'It stopped at 9:40. Captain Ada Whitlow heard water on rocks, and a hole in the hull. Out here she would have sunk. So she turned hard and ran for the shoal on purpose, where the water is only up to your knees.', next:'The last piece must be where the story ended.' },
  { id:'log', name:'The Marigold’s logbook', at:by(WRECK, 17, 4.4), where:'by the old steamer', text:'The last page: “All 43 ashore, and Biscuit. I rang the bell until the last boat was in. Lost: one ship, and one large fish the cook was keeping in the bath, which went over the side looking pleased.” The lanterns floated. People fished them out, hung them over the ice, and called it Lantern Lake.', next:'' },
];
export const GAP = 3; // fish to land between one piece and the next: the lake gives things up slowly
export const TREASURES = [
  { id:'float', name:'A glass fishing float', text:'Blown by hand, with a bubble still inside. It has been bobbing about down there for a very long time.' },
  { id:'bottle', name:'A message in a bottle', text:'“To whoever finds this: the best spot is wherever you are not in a hurry.” It is signed, but the water got to the name.' },
  { id:'spyglass', name:'A brass spyglass', text:'It still works. Everything looks a little greener through it, and a good deal older.' },
  { id:'anchor', name:'An old anchor', text:'Somebody’s boat drifted off without it. They must have been surprised.' },
  { id:'helmet', name:'A diver’s helmet', text:'Copper, and heavy as a stove. A small crab had moved in. It has been given a new home.' },
  { id:'chest', name:'A captain’s strongbox', text:'Locked, and the key is long gone. It rattles. You decide that not knowing is better.' },
];
export const thing = Object.fromEntries([...STORY, ...TREASURES].map(t => [t.id, t]));
export const fresh = () => ({ ch:0, at:0, tr:[], wait:0 });
export function mend(f) { const o = fresh(); if (!f || typeof f !== 'object' || Array.isArray(f)) return o; const n = v => Number.isFinite(v) && v >= 0 ? v : 0; o.ch = Math.min(STORY.length, Math.floor(n(f.ch))); o.at = n(f.at); o.wait = Math.min(3600, n(f.wait)); o.tr = Array.isArray(f.tr) ? TREASURES.filter(t => f.tr.includes(t.id)).map(t => t.id) : []; return o; }
export const count = f => f ? f.ch + f.tr.length : 0;
/** fish still to land before the next piece turns up; 0 when it is there */
export const left = (f, landed) => f.ch >= STORY.length ? Infinity : f.ch === 0 ? 0 : Math.max(0, GAP - (landed - f.at));
export const REACH = 9.5, SIGHT = 62;
export class Finds {
  constructor(save, rnd = Math.random) { this.f = save; this.rnd = rnd; this.now = null; if (!save.wait) save.wait = this.pause(true); }
  pause(first) { return first ? 720 + this.rnd() * 480 : 1800 + this.rnd() * 1500; } // seconds on Farwater between treasures
  /** what can be pulled up now: { id, x, z, d, told } */
  step(dt, { landed = 0, driving = true, busy = false } = {}) {
    const out = [], f = this.f, far = (x, z) => Math.hypot(x - HULL.x, z - HULL.z), side = (x, z) => wrap(Math.atan2(HULL.x - x, HULL.z - z) - HULL.h); let N = this.now;
    if (N?.story && (f.ch >= STORY.length || STORY[f.ch].id !== N.id)) N = this.now = null;
    if (!busy && f.tr.length < TREASURES.length && !(N && !N.story)) { f.wait = Math.max(.01, f.wait - dt); if (f.wait < .1 && driving) { const p = this.spot(); if (p) { const l = TREASURES.filter(t => !f.tr.includes(t.id)); N = this.now = { id:l[Math.floor(this.rnd() * l.length)].id, ...p, age:0, told:false, story:false }; } } }
    if (!N && !left(f, landed)) { const s = STORY[f.ch]; N = this.now = { id:s.id, ...s.at, age:0, told:false, story:true }; }
    if (!N) return out; N.age += dt; N.d = far(N.x, N.z);
    if (!N.told && N.d < SIGHT && !busy && driving) { N.told = true; out.push({ type:'glint', side:side(N.x, N.z), story:N.story }); }
    if (!N.story && (N.d > 135 || N.age > 420)) { this.now = null; f.wait = 300 + this.rnd() * 300; } // you went another way: it will turn up again before very long
    return out; }
  near() { return this.now && Math.hypot(this.now.x - HULL.x, this.now.z - HULL.z) < REACH ? this.now : null; }
  spot() { const r = this.rnd; for (let i = 0; i < 80; i++) { const k = HULL.h + (r() - .5) * 1.7, d = 34 + r() * 22, x = HULL.x - Math.sin(k) * d, z = HULL.z - Math.cos(k) * d; if (bigOut(x, z) < -8 && STORY.every(s => Math.hypot(s.at.x - x, s.at.z - z) > 14)) return { x, z }; } return null; }
  /** out of the water and yours */
  take(landed) { const N = this.near(); if (!N) return null; const f = this.f, t = thing[N.id]; if (N.story) { f.ch++; f.at = landed; } else { f.tr.push(N.id); f.wait = this.pause(); } this.now = null; return { ...t, story:N.story, n:N.story ? f.ch : f.tr.length, last:N.story && f.ch === STORY.length }; }
}
