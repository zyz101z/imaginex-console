// The fight: one fish, one line. Pure rules, fixed steps, no drawing.
// Every move of the fish has its own answer, and a good answer opens the fish up for a heave:
//   run   pull the rod the other way until it turns (and do not reel)
//   dive  pump: short pulls, not one long one
//   jump  let go while it is in the air, pull the moment it lands
//   rest  reel
// input = { reel:bool, steer:-1..1 }   (steer -1 = rod to the left)
import { byId, SNAGS } from './data.mjs';
export const STEP = 1 / 60;
export const RED = .84, SLACK = .11, LAND = 3.2, SPOOL = 50, PERFECT = .42;
export const ROD = { strength:1, reel:1.9, turn:1, tough:1, heave:1 }; // better gear raises these, see gear.mjs

export class Fight {
  constructor(fish, { dist = 15, ang = 0, hook = .5, rod = ROD, rnd = Math.random, snags = SNAGS } = {}) {
    const sp = byId[fish.sp];
    this.fish = fish; this.sp = sp; this.rod = rod; this.rnd = rnd; this.snags = snags;
    const k = .84 + .32 * fish.size;
    this.str = sp.fight.str * k; this.stam = sp.fight.stam * (.75 + .5 * fish.size); this.speed = sp.fight.speed * (.9 + .2 * fish.size);
    this.dist = dist; this.ang = ang; this.energy = 1 - .14 * hook; // a quick strike starts you ahead
    this.tension = .35; this.wear = 0; this.slack = 0; this.grip = 1; this.haul = 0; this.held = false;
    this.mode = 'rest'; this.t = this.t0 = .6; this.dir = 0; this.time = 0; this.height = 0; this.bursts = 0; this.prog = 0; this.snag = null;
    this.result = null; this.events = []; this.heaves = 0; this.perfects = 0;
    this.maxBursts = sp.legend ? 3 : 1;
  }
  say(type, extra) { this.events.push({ type, ...extra }); }
  get x() { return Math.sin(this.ang) * this.dist; } get z() { return .2 - Math.cos(this.ang) * this.dist; }
  pick() {
    const r = this.rnd, e = this.energy;
    if (this.mode !== 'rest') { this.set('rest', (.8 + 1 * r()) * (1.45 - .7 * e)); return; }
    const m = this.sp.fight.moves; let sum = 0;
    for (const k in m) sum += k === this.last ? m[k] * .45 : m[k]; // it mixes its moves
    let n = r() * sum, k; for (k in m) { n -= k === this.last ? m[k] * .45 : m[k]; if (n <= 0) break; }
    if (k === 'jump' && e < .12) k = 'run';
    this.last = k;
    if (k === 'run') this.run();
    else if (k === 'dive') this.set('dive', 3.2 + 1.2 * r());
    else if (k === 'jump') this.set('jump', .55);
    else this.set('shake', .8 + .6 * r());
  }
  run() {
    const r = this.rnd; this.snag = null;
    if (r() < (this.sp.fight.cover || 0)) { let best = 11; for (const s of this.snags) { const d = Math.hypot(s.x - this.x, s.z - this.z); if (d < best && d > 2.2) { best = d; this.snag = s; } } }
    this.feint = r() < (this.sp.fight.feint || 0) ? .5 + .5 * r() : 0;
    this.set('run', this.snag ? 4.5 : 2.4 + 1.3 * r());
    if (this.snag) { this.dir = Math.atan2(this.snag.x, .2 - this.snag.z) > this.ang ? 1 : -1; this.events.at(-1).dir = this.dir; this.say('tosnag'); }
  }
  set(mode, t) {
    this.mode = mode; this.t = t; this.t0 = t; this.prog = 0;
    if (mode === 'run' || mode === 'jump') {
      const bias = Math.max(-1, Math.min(1, this.ang / .7)); // turns back toward the middle when far to one side
      this.dir = this.rnd() < .5 + .5 * bias ? -1 : 1;
    } else if (mode !== 'air') this.dir = 0;
    this.say(mode, { dir:this.dir });
  }
  open(why, t) { this.set('open', t); this.say(why); }
  heave(q) {
    this.heaves++; if (q > .99) this.perfects++; this.haul = .5; this.pullBy = 1.3 + 1.2 * q + .8 * (1 - this.energy); if (q > .99) this.wear = Math.max(0, this.wear - .12); // a perfect heave lets the line recover
    this.energy = Math.max(0, this.energy - (.62 + .38 * q) * (this.rod.heave || 1) / this.stam); this.tension = Math.max(this.tension, .6);
    this.mode = 'rest'; this.t = this.t0 = 1.15; this.dir = 0; this.say('heave', { perfect:q > .99 });
  }
  step(inp, dt = STEP) {
    if (this.result) return;
    this.time += dt; this.t -= dt;
    const reel = inp.reel ? 1 : 0, steer = Math.max(-1, Math.min(1, inp.steer || 0)), press = reel && !this.held; this.held = !!reel;
    if (this.t <= 0) {
      if (this.mode === 'jump') this.set('air', .85);      // it comes up first, so there is time to see it
      else if (this.mode === 'air') this.open('splash', .7);
      else this.pick();
    }
    const m = this.mode, e = .42 + .58 * this.energy, moving = m === 'run' || m === 'jump', deep = m === 'dive' || m === 'snag';
    const ramp = m === 'run' || m === 'dive' ? Math.min(1, .15 + (this.t0 - this.t) / .5) : 1; // a run builds up: watch the fish and let go in time
    const pull = ramp * (m === 'run' ? 1 : m === 'dive' ? .8 : m === 'snag' ? .7 : m === 'jump' ? .6 : m === 'air' ? .2 : m === 'open' ? .12 :
      m === 'shake' ? .58 + .3 * Math.sin(this.time * 17) : .2) * e * this.str / this.rod.strength;
    const counter = moving ? -steer * this.dir : 0, c = Math.max(0, counter);
    // --- answers
    if (m === 'run') {
      if (this.feint && this.t0 - this.t > this.feint) { this.feint = 0; this.dir *= -1; this.prog *= .4; this.snag = null; this.say('feint', { dir:this.dir }); }
      this.prog = Math.max(0, this.prog + (counter > .2 ? c * (reel ? .45 : 1) / (.65 + 1.3 * this.str * e) * this.rod.turn : -.35) * dt);
      if (this.prog >= 1) return this.open('turned', 1.15);
    }
    if (deep) {
      this.prog = Math.max(0, this.prog - .1 * dt);
      if (press) { if (this.tension < .66) { this.prog += .36 * this.rod.turn / (.55 + .6 * this.str * e); this.say('pump'); } this.tension += .2; } // a pull on a tight line does nothing but strain it
      if (this.prog >= 1) return this.open(m === 'snag' ? 'free' : 'lifted', 1.15);
    }
    if (m === 'open' && press) { const late = this.t0 - this.t; return this.heave(late <= PERFECT ? 1 : Math.max(0, 1 - (late - PERFECT) / .8) * .8); }
    // --- line tension
    let want = .03 + pull * .56 + reel * (.29 + .56 * pull) + Math.abs(steer) * .06 + c * pull * .14;
    if (moving && counter < 0) want += reel * .1;
    if (this.haul > 0) want = Math.max(want, .62);
    this.tension += (want - this.tension) * Math.min(1, dt * 8);
    // --- where the fish goes
    let along = (m === 'run' ? .95 : m === 'dive' ? .18 : m === 'jump' ? .35 : 0) * this.speed * e * (1 - .55 * c);
    const gain = reel * this.rod.reel * Math.max(.04, 1 - pull * 1.35) * (m === 'air' ? 0 : 1);
    let side = this.dir * (m === 'run' ? .85 : m === 'jump' ? .5 : .1) * this.speed * e * (1 - .6 * c);
    if (m === 'run' && this.snag) { // straight for the dead tree
      const dx = this.snag.x - this.x, dz = this.snag.z - this.z, d = Math.hypot(dx, dz) || 1, v = this.speed * .8 * e * (1 - .6 * c);
      const ux = Math.sin(this.ang), uz = -Math.cos(this.ang); along = (dx * ux + dz * uz) / d * v; side = (dx * -uz + dz * ux) / d * v;
      if (d < .9) { this.set('snag', 99); return; }
    }
    this.dist += (along * (1 - .55 * reel) - gain) * dt;
    if (this.haul > 0) { this.haul -= dt; this.dist -= this.pullBy / .5 * dt; }
    if (m !== 'snag') { this.ang += side / Math.max(6, this.dist) * dt - (moving ? 0 : this.ang * .05 * dt) + steer * .03 * dt; this.ang = Math.max(-1, Math.min(1, this.ang)); }
    this.height = m === 'air' ? Math.sin(Math.PI * (1 - Math.max(0, this.t) / .85)) * (.7 + .5 * this.fish.size) : 0;
    // --- tiring it: steady pull helps a little, heaves do the real work
    const good = this.tension > .36 && this.tension < RED;
    if (good && !(moving && counter < .2)) this.energy = Math.max(0, this.energy - (this.sp.fight.str < .55 ? .22 : .08) / this.stam * dt);
    if ((m === 'run' && counter < .2) || (m === 'rest' && !reel && this.haul <= 0)) this.energy = Math.min(1, this.energy + .016 * dt); // left alone it gets its breath back
    // --- ways to lose it
    if (this.tension > RED) this.wear += (.16 + (this.tension - RED) * 1.9) * dt / this.rod.tough; else if (this.tension < .7 && m !== 'snag') this.wear = Math.max(0, this.wear - .045 * dt);
    if (m === 'snag') this.wear += .11 * dt / this.rod.tough;
    if (this.wear >= 1) return this.end('snap');
    if (this.tension < SLACK && m !== 'air' && m !== 'open') this.slack += dt; else this.slack = Math.max(0, this.slack - 2 * dt);
    if (this.slack > 1.9) return this.end('slack');
    if (m === 'air' && reel && this.t0 - this.t > .22) this.grip -= 1.45 * dt;
    else this.grip = Math.min(1, this.grip + .05 * dt);
    if (this.grip <= 0) return this.end('thrown');
    if (this.dist > SPOOL) return this.end('spooled');
    if (this.dist <= LAND) {
      if (this.energy > .25 && !(this.sp.fight.str < .55 && this.bursts >= this.maxBursts)) { this.dist = LAND + .05; if (this.haul <= 0 && !moving && m !== 'air' && m !== 'open') { this.bursts++; this.run(); this.say('lastrun'); } } // too strong to lift out
      else if (this.bursts < this.maxBursts && this.sp.fight.stam > 3) { this.bursts++; this.dist = LAND + .05; this.run(); this.say('lastrun'); }
      else if (moving || m === 'air') this.dist = LAND;
      else this.end('landed');
    }
  }
  end(r) { this.result = r; this.say(r); }
  drain() { const e = this.events; this.events = []; return e; }
}
