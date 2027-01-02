// The wolf of Lantern Lake: when it comes, where it walks, when it howls. Pure rules, no drawing (beasts.mjs draws it).
// It only comes in the dark, and seldom: it should be a small event. You sit still at 0, 0 here (HULL is 0, 0, 0 on the ice).
import { animal } from './wildlife.mjs';
const TAU = Math.PI * 2, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
export const dark = h => h >= 19.5 || h < 6;
export class Wolf {
  constructor(rnd = Math.random, seen = {}) { this.rnd = rnd; this.seen = seen; this.now = null; this.wait = seen.wolf ? 420 + rnd() * 420 : 80 + rnd() * 60; } // seconds of night on the ice
  rest() { this.now = null; this.wait = 900 + this.rnd() * 900; }
  /** x0: where you sit, so that it stops in front of you (and of the middle pane of your window). look: which way the player faces. It starts out of sight, on the other side */
  call(look = 0, x0 = 0) { const r = this.rnd, side = Math.abs(look) > .15 ? Math.sign(look) : r() < .5 ? -1 : 1; /* facing left (+) it comes from the right */
    const a = animal.wolf, stage = { x:x0 + (r() - .5) * 2.4, z:-17.5 - r() * 2.5 }; this.now = { a, x:side * 46, z:-25, h:0, v:0, act:'come', t:0, age:0, look:0, told:false, met:false, y:0, side, turn:side, howls:0, want:r() < .25 ? 1 : 2, with:r() < .3 ? 'mate' : '', path:[{ x:side * 16, z:-27.5 }, stage], off:[{ x:-side * 16, z:-27.5 }, { x:-side * 50, z:-25 }] }; return true; }
  step(dt, { hour = 22, look = 0, busy = false, x = 0 } = {}) {
    const out = [], W = this.now; if (!W) { if (!busy && dark(hour) && (this.wait -= dt) < 0) this.call(look, x); return out; }
    const d = Math.hypot(W.x, W.z), to = Math.atan2(x - W.x, -W.z), ahead = Math.abs(wrap(to - look)); W.t += dt; W.age += dt; const go = act => { W.act = act; W.t = 0; };
    if (!W.told && d < 34 && !busy) { W.told = true; out.push({ type:'hint', a:W.a, side:wrap(to - look) }); }
    if (!W.met && !busy) { W.look = d < 34 && ahead < .6 ? W.look + dt : 0; if (W.look > 1.1) { W.met = W.told = true; const first = !this.seen.wolf; this.seen.wolf = (this.seen.wolf || 0) + 1; out.push({ type:'seen', a:W.a, first }); } }
    const walk = (p, pace) => { const k = wrap(Math.atan2(W.x - p.x, W.z - p.z) - W.h); W.h += k * (1 - Math.exp(-dt * 1.8)); W.v += (pace - W.v) * (1 - Math.exp(-dt * 2.2)); W.x -= Math.sin(W.h) * W.v * dt; W.z -= Math.cos(W.h) * W.v * dt; return Math.hypot(W.x - p.x, W.z - p.z); }, stand = () => { W.v += (0 - W.v) * (1 - Math.exp(-dt * 3)); W.x -= Math.sin(W.h) * W.v * dt; W.z -= Math.cos(W.h) * W.v * dt; };
    if (W.age < dt * 1.5) W.h = Math.atan2(W.x - W.path[0].x, W.z - W.path[0].z);
    if (W.act === 'come') { const last = W.path.length < 2, l = walk(W.path[0], last && Math.hypot(W.x - W.path[0].x, W.z - W.path[0].z) < 6 ? 1.3 : 3); if (l < (last ? 1 : 2.5)) { W.path.shift(); if (!W.path.length) go('look'); } }
    else if (W.act === 'look') { stand(); if (W.t > (W.howls ? 7 : 5)) W.howls < W.want ? (W.howls++, go('howl'), out.push({ type:'howl', a:W.a, x:W.x, z:W.z, n:W.howls })) : go('leave'); }
    else if (W.act === 'howl') { stand(); if (W.t > 5.2) go('look'); }
    else { const l = walk(W.off[0], W.t < 3 ? 1.3 : 3.1); if (l < 3) W.off.shift(); if (!W.off.length) { const a = W.a; this.rest(); out.push({ type:'gone', a }); } }
    return out; }
}
