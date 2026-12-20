// The playable game, classic style: pitch and steer, slide and swing, run the fielder and throw.
import { LW, LH, K, theme, DUEL_BASES, buildLight, buildDuelBg, buildFieldBg, f2p, fieldW, fieldH, FS } from './pixscene.js';
import { pball, OUTLINE } from './sprites.js';
import { Input } from './input.js';
import { hasAtlas, teamArt, drawArt, frames } from './atlas.js';
import { sfx, crowd } from './audio.js';
import * as G from '../engine/game.js';
import * as DU from '../engine/duel.js';
import { createPlay, stepPlay, runnerXY, JUMP_T } from '../engine/fieldsim.js';
import { getPlayer } from '../engine/players.js';
import { BASES } from '../engine/play.js';
import { clamp } from '../engine/rng.js';
import { goalMet } from '../engine/league.js';

const $ = (id) => document.getElementById(id);
const ORD = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const WIND = 0.55;            // seconds of windup before the ball leaves the hand
const TROT = 3.4;              // seconds for the batter to circle the bases after a home run
const FIELD_PACE = 1.3;   // the ball in play runs this much faster than real time (a touch less when you field by hand)
const BALL_H = 17;   // how far above the ground the ball and the bat are drawn as they cross the plate
const SCALE = 4 / K;
// a soft oval of shade on the ground under a player, so he stands on the field instead of floating over it
function shadow(lx, x, y, w) { x = Math.round(x); y = Math.round(y); const h = Math.round(w / 2); lx.fillStyle = 'rgba(0,0,0,.22)'; lx.fillRect(x - h, y - K, 2 * h, 2 * K); lx.fillRect(x - h + K, y - 2 * K, 2 * h - 2 * K, 4 * K); }
const STEAL_HOLD = 0.12, STEAL_REST = 0.4, STEAL_SIDE = 0.35;   // seconds: hold up this long, having left rest this recently, and not having been sideways this recently
const hash01 = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class Match {
  constructor(opts) {
    Object.assign(this, opts); // canvas, g, us, info, settings, onEnd, onSettings
    this.ctx = this.canvas.getContext('2d');
    this.lo = document.createElement('canvas'); this.lo.width = LW; this.lo.height = LH; this.lx = this.lo.getContext('2d'); this.lx.imageSmoothingEnabled = false;
    const home = this.g.teams[1];
    const wx = this.wx = this.info.wx || {};
    this.bg = buildDuelBg(this.info.tierIdx, home.color, this.info.park, wx.sky);
    this.fbg = buildFieldBg(this.info.tierIdx, this.info.park, home.color, wx.sky);
    this.light = buildLight(this.info.tierIdx, LW * SCALE, LH * SCALE, wx);
    const wxEl = $('wx'); if (wxEl) { wxEl.style.display = wx.short ? 'block' : 'none'; wxEl.innerHTML = wx.short ? `<i class="${wx.wind > 0 ? 'out' : wx.wind < 0 ? 'in' : ''}">${wx.wind > 0 ? '▲' : wx.wind < 0 ? '▼' : '•'}</i> ${wx.short}` : ''; } this.snapCv = document.createElement('canvas'); this.snapCv.width = LW * SCALE; this.snapCv.height = LH * SCALE; this.xf = 0;
    if (!hasAtlas()) throw new Error('player art failed to load');
    this.art = hasAtlas() ? [teamArt({ color: this.g.teams[0].color, away: true }), teamArt({ color: this.g.teams[1].color, away: false })] : null;
    this.input = new Input(this.canvas);
    this.time = 0; this.fx = []; this.pops = []; this.cam = { x: 0, y: 0 }; this.organN = 0;
    this.paHalf = this.g.half; this.phase = 'intro'; this.t = 0; this.paused = false;
    this.view = this.snap();
    $('pausebtn').onclick = () => this.togglePause();
    this.banner('PLAY BALL!', this.info.label, 'gold', 2.2);
    crowd(theme(this.info.tierIdx).crowd); sfx.charge();
    this.startPA(true); this.phase = 'intro';
  }
  get userBatting() { return this.paHalf === this.us; } // whose plate appearance is on screen (the game state may already be a half ahead)
  snap() { const g = this.g; return { score: g.score.slice(), inning: g.inning, half: g.half, outs: g.outs, balls: g.balls, strikes: g.strikes, bases: g.bases.map((b) => !!b) }; }
  destroy() { this.input.destroy(); crowd(0); this.dead = true; }

  // ---------- flow ----------
  startPA(first) {
    const g = this.g; this.paHalf = g.half;
    if (this.userBatting) { const np = G.aiManage(g, 1 - g.half); if (np && !first) this.toast('Pitching change: ' + np.name); }
    this.curBatter = G.batter(g); this.curPitcher = G.pitcher(g);
    this.ox = 0; this.px0 = 0; this.lastCls = null;
    this.syncHud();
    if (!first && (this.organN++ % 3 === 0)) sfx.organ(this.organN);
    if (!first) { const sit = this.situation(); if (sit) this.toast(sit); else if (this.userBatting && !this.seenSteal && !this._stealTip && this.canSteal().length) { this._stealTip = true; this.toast('Runner on base: push ↑ to send him stealing'); } }
    this.nextPitch();
  }
  // the moments worth a shout
  situation() {
    const g = this.g, on = g.bases.filter(Boolean).length, behind = g.score[1 - g.half] - g.score[g.half], late = g.inning >= g.innings;
    if (late && behind > 0 && on + 1 === behind) return 'TYING RUN AT THE PLATE';
    if (late && behind > 0 && on + 1 > behind) return (g.half === 1 ? 'WINNING' : 'GO-AHEAD') + ' RUN AT THE PLATE';
    if (late && behind === 0 && g.half === 1 && g.bases[2]) return 'WINNING RUN ON THIRD';
    if (on === 3) return 'BASES LOADED';
    if (g.outs === 2 && (g.bases[1] || g.bases[2])) return 'TWO OUTS, RUNNER IN SCORING POSITION';
    return '';
  }
  nextPitch() {
    this.pitch = null; this.swingStart = null; this.swingT = null; this.plan = null; this.bp = null; this.mark = null; this.P = null; this.crossed = false; this.out = null; this.hitBall = false;
    this.phase = 'ready'; this.t = 0; this.wait = 0.7 + Math.random() * 0.6; this.input.flush(); this.trail = []; this.power = false; this.bunting = false; this.steal = null; this.aiSteal = null;
    if (this.g.balls === 3 && this.g.strikes === 2 && !this._full) { this._full = true; this.toast('FULL COUNT'); } else if (this.g.balls + this.g.strikes === 0) this._full = false;
    if (this.userBatting) { const g = this.g; this.plan = DU.aiPitchPlan(g.rng, this.curPitcher, { balls: g.balls, strikes: g.strikes }, this.info.aiSkill, this.curBatter); this.px0 = this.plan.x0; }
    if (!this.userBatting) {   // a quick runner on the other side may take off on this pitch
      const g = this.g, l = DU.stealers(g.bases), c = G.defense(g).C;
      if (l.length && g.rng.chance(0.16) && DU.stealMargin(l[0].p, this.curPitcher, c, l[0].from + 1, WIND) > 0) this.aiSteal = 0.12 + g.rng.range(0, 0.2);
    }
    this.setHint();
  }
  // ---------- stealing ----------
  canSteal() { return DU.stealers(this.g.bases); }
  // how the lead runner rates against this pitcher and catcher, in words
  stealOdds() { const l = this.canSteal()[0], m = DU.stealMargin(l.p, this.curPitcher, G.defense(this.g).C, l.from + 1, WIND); return m > 0.05 ? 'good chance' : m > -0.12 ? 'risky' : 'long shot'; }
  callSteal(now) {
    const list = this.canSteal(); if (!list.length || this.steal || this.crossed) return;
    this.steal = { list: list.map((x) => ({ ...x, tr: DU.stealRun(x.p) })), age: 0, el: 0, broke: !!now, mine: this.userBatting };
    this.toast(this.userBatting ? (list.length > 1 ? 'DOUBLE STEAL IS ON!' : 'THE RUNNER IS GOING!') : "HE'S STEALING! Throw a fastball!"); sfx.whoosh(); if (this.userBatting) this.seenSteal = true;
  }
  stepSteal(dt, ax) {
    const st = this.steal, duel = this.phase === 'ready' || this.phase === 'windup' || this.phase === 'flight';
    // Sending a runner has to be meant. Up must be pushed from a stick at rest (not drifted into while sliding the
    // batter, and not still held from pitching or fielding a moment ago) and held for a beat: STEAL_HOLD seconds.
    const up = ax.y > 0.75 && Math.abs(ax.x) < 0.35, can = this.userBatting && duel && !st && !this.crossed;
    if (Math.abs(ax.x) > 0.45) this._sideT = this.time;
    if (Math.abs(ax.x) < 0.3 && Math.abs(ax.y) < 0.3) this._restT = this.time;
    if (!up) { this._upFor = 0; this._upOk = false; }
    else {
      if (!this._upFor) this._upOk = can && this.time - (this._restT ?? -9) < STEAL_REST && this.time - (this._sideT ?? -9) > STEAL_SIDE;
      this._upFor = (this._upFor || 0) + dt;
      if (this._upOk && can && this._upFor >= STEAL_HOLD) { this._upOk = false; this.callSteal(false); }
    }
    if (!this.userBatting && this.aiSteal != null && this.phase === 'windup' && this.t >= this.aiSteal && !st) { this.aiSteal = null; this.callSteal(true); }
    if (!st) return;
    st.age += dt;
    if (!st.broke && st.age >= 0.08 && ((this.phase === 'windup' && this.t >= 0.1) || this.phase === 'flight')) st.broke = true;   // he cannot leave before the pitcher moves
    if (st.broke) st.el += dt;
    if (st.res && !st.done) {
      st.at += dt;
      if (st.at >= st.res.tc) this.endSteal();
    }
  }
  // the pitch was not put in play and somebody was running: the catcher comes up throwing
  throwOut(out) {
    const st = this.steal, g = this.g; if (!st || !st.broke) { this.steal = null; return; }
    if (out.kind === 'foul' || out.kind === 'hbp' || out.result === 'BB' || out.halfOver || out.gameOver) { this.steal = null; if (out.kind === 'foul') this.toast('Foul ball: the runner goes back'); return; }
    const lead = st.list[0], c = G.defense({ ...g, half: this.paHalf }).C;
    st.res = DU.resolveSteal(g.rng, lead.p, c, lead.from + 1, st.el); st.at = 0; st.done = false;
    this.callDur = Math.max(this.callDur, st.res.tc + 1.5);
  }
  endSteal() {
    const st = this.steal, g = this.g, lead = st.list[0], [bx, by] = DUEL_BASES[lead.from]; st.done = true;
    const so = G.applySteal(g, st.list.map((x, i) => ({ from: x.from, safe: i > 0 || st.res.safe })));
    this.view = so.halfOver || so.gameOver ? { ...this.view, outs: 3, bases: [false, false, false] } : this.snap(); this.syncHud();
    if (so.halfOver || so.gameOver) this.out = { ...this.out, halfOver: so.halfOver, gameOver: so.gameOver };
    const good = st.res.safe === st.mine;
    this.pops.push({ text: st.res.safe ? 'SAFE!' : 'OUT!', col: st.res.safe ? '#8dfc9a' : '#ff6b5a', x: bx, y: by, t: 0, duel: true });
    this.fx.push({ kind: 'ddust', t: 0, x: bx, y: by, life: 0.5 });
    this.banner(st.res.safe ? 'STOLEN BASE!' : 'CAUGHT STEALING!', lead.p.name + (st.res.safe ? ' swipes ' : ' is thrown out at ') + (lead.from === 1 ? 'second' : 'third'), good ? 'gold' : 'red', 1.4);
    st.res.safe ? sfx.safe() : sfx.out(); good ? sfx.cheer(0.5) : sfx.groan();
    this.steal = null;
  }
  setHint() {
    let h = '';
    const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches, A = touch ? 'A' : 'Space';
    if (this.phase === 'field') {
      if (!this.userBatting && !this.settings.autoField) h = this.seenField ? '' : `Run your fielder (yellow arrow) to the ball with the ${touch ? 'stick' : 'arrow keys'}. ${A} without the ball dives (or jumps for one overhead). With the ball: direction + ${A} throws (→ first, ↑ second, ← third, ↓ home).`;
      else if (this.userBatting) h = this.seenRun ? '' : `Runners go on their own. ${A} sends them for an extra base, ${touch ? 'B' : 'X'} calls them back.`;
    } else if (!this.userBatting) h = this.seenPitch ? '' : `${touch ? 'Stick' : '← →'} to set up, ${A} to pitch. Hold ↓ for a fastball or ↑ for a slow one, then steer it with ← →.`;
    else h = this.seenBat ? '' : this.settings.assist ? `${A} to swing as the ball reaches the plate. Let the wide ones go.` : `${touch ? 'Stick' : '← →'} to slide in the box, ${A} to swing as the ball reaches the plate. Let the wide ones go.`;
    const el = $('hint'); el.textContent = h; el.style.display = h ? 'block' : 'none';    this.setKeys();
  }
  // the controls for whatever you are doing right now, parked on the right edge clear of the play
  setKeys() {
    const el = $('keys'); if (!el) return;
    const k = (...c) => c.map((x) => `<kbd>${x}</kbd>`).join(''), row = (keys, what) => `<div><span>${keys}</span><em>${what}</em></div>`;
    let title, rows;
    if (this.phase === 'field' || this.phase === 'contact') {
      if (this.userBatting) { title = 'Running'; rows = row(k('Space'), 'Send runners') + row(k('X'), 'Call them back'); }
      else if (this.settings.autoField) { title = 'Fielding'; rows = '<p>Your team fields by itself.</p>'; }
      else { title = 'Fielding'; rows = row(k('←', '↑', '↓', '→'), 'Run') + row(k('Space'), 'Dive / jump for it') + row(k('X'), 'Switch fielder') + row(k('Space'), 'Throw (with the ball)') + row(k('→') + '+' + k('Space'), 'Throw to 1st') + row(k('↑') + '+' + k('Space'), 'Throw to 2nd') + row(k('←') + '+' + k('Space'), 'Throw to 3rd') + row(k('↓') + '+' + k('Space'), 'Throw home'); }
    } else if (this.userBatting) { title = 'Batting'; rows = (this.settings.assist ? '' : row(k('←', '→'), 'Move in the box')) + row(k('Space'), 'Swing') + row(k('X'), 'Power swing') + row(k('↓') + '+' + k('Space'), 'Bunt') + (this.canSteal().length ? row(k('↑'), 'Steal · ' + this.stealOdds()) : ''); }
    else { title = 'Pitching'; rows = row(k('←', '→'), 'Aim, then steer') + row(k('Space'), 'Pitch') + row('hold ' + k('↓'), 'Fastball') + row('hold ' + k('↑'), 'Slow ball'); }
    el.innerHTML = `<b>${title}</b>${rows}<div class="foot">${row(k('P'), 'Time out')}</div>`;
  }
  release(cls) {
    const g = this.g, side = 1 - g.half, p = this.curPitcher;
    this.count0 = { balls: g.balls, strikes: g.strikes };
    const sel = this.userBatting ? this.plan : { x0: this.px0, cls };
    this.pitch = DU.newPitch(g.rng, p, sel, G.pitcherFatigue(g, side));
    g.pitchCount[side]++; G.pstat(g, p).pitches++;
    if (!this.userBatting) this.bp = DU.aiBatPlan(g.rng, this.curBatter, this.count0, this.pitch, this.lastCls);
    else if (this.settings.assist) this.bp = DU.aiBatPlan(g.rng, this.curBatter, this.count0, this.pitch, null);
    this.phase = 'flight'; this.t = 0; sfx.throwBall();
  }
  // square round to bunt: the bat goes out over the plate (the contact frame) and stays there until the ball arrives
  bunt() { if (this.swingStart != null || !this.pitch || this.crossed) return; this.swingStart = this.pitch.t; this.swingT = DU.CONTACT_T; this.bunting = true; this.power = false; if (this.userBatting) this.seenBat = true; }
  // which frame of the baked swing is showing: frame 0 is the stance, the bat lies flat across the plate in frame 4 (u = 0.36)
  swingFrame(n) { if (this.swingT == null) return Math.floor(this.time * 2.2) % 2;   // waiting: a slow waggle between the first two frames
    let u = 0; if (this.swingT != null) { const sT = this.swingT; u = sT < DU.CONTACT_T ? 0.2 + 0.16 * (sT / DU.CONTACT_T) : Math.min(1, 0.36 + ((sT - DU.CONTACT_T) / 0.2) * 0.64); } return Math.round(u * (n - 1)); }
  batterDrawX() { const b = this.curBatter; return DU.batterHomeX(b) + this.ox + (b.bats === 'L' ? 1.5 : -1.5); }
  swing(power = false) { if (this.swingStart != null || !this.pitch || this.crossed) return; this.swingStart = this.pitch.t; this.swingT = 0; this.power = !!power; sfx.whoosh(); if (this.userBatting) this.seenBat = true; }
  cross() {
    // the ball is at the plate: what happened?
    const g = this.g, pitch = this.pitch, b = this.curBatter; this.crossed = true; this.lastCls = pitch.cls;
    let kind, contact = null, note = '';
    if (this.swingStart == null) kind = DU.hitsBatter(b, pitch.x, this.ox) ? 'hbp' : DU.inZone(pitch.x) ? 'called' : 'ball';
    else if (this.bunting) {
      const ax = this.input.axis();
      contact = DU.resolveBunt(g.rng, b, pitch.x, this.ox, ax.x > 0.4 ? 1 : ax.x < -0.4 ? -1 : 0); kind = contact.kind === 'miss' ? 'whiff' : contact.kind;
      note = contact.kind === 'miss' ? 'Bunt attempt · ' + (contact.off > 0 ? 'ball was beyond the end of the bat' : 'ball was in on your hands') : 'Bunt';
      if (kind === 'foul' && g.strikes === 2) { kind = 'whiff'; note = 'Bunted foul with two strikes'; this.buntK = true; }
      this.lastSwing = { te: 0, contact, note, x: pitch.x, ox: this.ox };
    } else {
      const te = pitch.T - this.swingStart - DU.CONTACT_T, ease = this.userBatting ? DU.humanEase(this.info.tierIdx) : 1;
      contact = DU.resolveContact(g.rng, b, pitch.x, te, this.ox, pitch.mph, ease, this.power); kind = contact.kind === 'miss' ? 'whiff' : contact.kind;
      // a swing that was on time has the bat flat across the plate at this instant, so what you see is what was judged
      if (!contact.timing) this.swingT = DU.CONTACT_T;
      if (this.userBatting) {
        const tn = te / (DU.timingWindow(b) * ease * (this.power ? DU.POWER.window : 1));
        note = Math.abs(tn) < 0.3 ? 'Good timing' : tn > 1 ? 'Swung too early' : tn < -1 ? 'Swung too late' : tn > 0 ? 'A little early' : 'A little late';
        if (contact.kind === 'miss' && !contact.timing) note += contact.off > 0 ? ' · ball was beyond the end of the bat' : DU.hitsBatter(b, pitch.x, this.ox) ? ' · the pitch hit you, but you swung' : ' · ball was in on your hands';
        else if (contact.mishit) note += contact.off > 0 ? ' · off the end of the bat' : ' · jammed on the handle';
        if (this.power) note = 'Power swing · ' + note;
      }
      this.lastSwing = { te, contact, note, x: pitch.x, ox: this.ox };
    }
    this.mark = { x: pitch.x, t: 0, strike: DU.inZone(pitch.x) };
    const sub = pitch.mph + ' mph ' + pitch.name + (note ? '  ·  ' + note : '');
    if (kind === 'inplay') {
      sfx.crack(contact.q); this.fx.push({ kind: 'flash', t: 0, x: pitch.x, y: DU.PLATE_Y - BALL_H, life: 0.25 }); this.hitBall = true;
      const human = !this.userBatting, leads = {}; if (this.steal && this.steal.broke) for (const x of this.steal.list) leads[x.from] = clamp(this.steal.el / x.tr, 0.05, 0.75); this.steal = null;
      this.P = createPlay(g.rng, { leads, ev: contact.ev, la: contact.la, sp: contact.sp, batter: b, runners: g.bases, outs: g.outs, defense: G.defense(g), park: g.park, carry: g.carry, slick: g.slick, humanDefense: human, humanOffense: this.userBatting });
      this.evI = 0; this.saidRuns = 0; this.heldRuns = 0; this.hitstop = 0.06 + 0.12 * contact.q; this.shake = 0.1 + 0.22 * contact.q; this.btrail = []; this.phase = 'contact'; this.t = 0; this.callout('', sub);
      const bp = f2p(0, 0); this.cam = { x: clamp(bp[0] - LW / 2, 0, fieldW - LW), y: clamp(bp[1] - LH * 0.7, 0, fieldH - LH) };
      return;
    }
    this.hitBall = kind === 'foul';
    this.finishPitch(kind, null, sub);
  }
  finishPitch(kind, play, sub) {
    const g = this.g, pre = this.view, mine = this.userBatting;
    const out = G.applyEvent(g, kind, play, this.pitch.mph); this.out = out;
    const after = out.halfOver || out.gameOver ? { ...pre, outs: out.gameOver && !out.halfOver ? pre.outs : 3, balls: 0, strikes: 0, score: g.score.slice() } : this.snap();
    if (kind === 'inplay') { this.pendingView = after; return out; }
    let call = '';
    if (kind === 'ball') { call = 'BALL'; sfx.pop(); sfx.ball(); }
    else if (kind === 'called' || kind === 'whiff') { call = 'STRIKE!'; sfx.pop(); sfx.strike(); }
    else if (kind === 'hbp') { call = ''; sfx.thud(); sfx.groan(); this.hitBall = true; this.flinch = 0.6; this.shake = 0.2; this.fx.push({ kind: 'foulball', t: 0, x: this.pitch.x, y: DU.PLATE_Y - BALL_H, vx: (this.curBatter.bats === 'L' ? -1 : 1) * (60 + Math.random() * 60), vy: -60, life: 0.7 }); }
    else if (kind === 'foul') { call = 'FOUL'; sfx.foul(); this.fx.push({ kind: 'foulball', t: 0, x: this.pitch.x, y: DU.PLATE_Y - BALL_H, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 120, life: 0.9 }); }
    this.view = after; this.syncHud(); this.callout(call, sub);
    this.phase = 'call'; this.t = 0; this.callDur = 0.85;
    if (out.result === 'K') { this.banner('STRIKEOUT!', out.desc, mine ? 'red' : 'gold', 1.5); this.callDur = 1.7; mine ? sfx.groan() : sfx.cheer(0.4); }
    if (out.result === 'HBP') { this.banner('HIT BY PITCH', out.runs ? 'A run scores!' : 'Take your base', mine ? 'gold' : 'red', 1.4); this.callDur = 1.6; }
    if (out.result === 'BB') { this.banner('WALK', out.runs ? 'A run scores!' : 'Take your base', mine ? 'gold' : 'red', 1.4); this.callDur = 1.6; }
    this.throwOut(out);
    return out;
  }
  afterPitch() {
    const out = this.out;
    if (out.gameOver) return this.finish();
    if (out.halfOver) {
      const g = this.g; this.phase = 'change'; this.t = 0; this.view = this.snap(); this.syncHud(); this.P = null; this.pitch = null; this.swingT = null;
      this.banner((g.half === 0 ? 'Top' : 'Bottom') + ' of the ' + ORD(g.inning), g.half === this.us ? 'You are up to bat' : 'Take the field', 'white', 1.9);
      sfx.organ(this.organN++); return;
    }
    if (out.paOver) return this.startPA();
    this.nextPitch();
  }
  finish() {
    this.phase = 'over'; this.t = 0; this.view = this.snap(); this.syncHud(); this.P = null;
    const g = this.g, won = g.winner === this.us, tie = g.winner < 0;
    this.banner(won ? 'YOU WIN!' : tie ? 'TIE GAME' : 'FINAL', g.teams[0].abbr + ' ' + g.score[0] + '  –  ' + g.score[1] + ' ' + g.teams[1].abbr, won ? 'gold' : tie ? 'white' : 'red', 3);
    won ? (sfx.win(), sfx.cheer(1)) : tie ? 0 : sfx.lose();
  }
  simToEnd() {
    const g = this.g; let guard = 0;
    while (!g.over && guard++ < 6000) { if (g.balls === 0 && g.strikes === 0) { G.aiManage(g, 0); G.aiManage(g, 1); } G.autoPitch(g); }
    this.paused = false; $('pause').style.display = 'none'; this.finish();
  }

  // a bonus goal that can be ticked off on the spot gets a shout the moment it happens
  checkGoals() {
    for (const q of this.info.goals || []) if (q.live && !q.hit && goalMet(q, this.g, this.us)) { q.hit = true; setTimeout(() => { if (!this.dead) { this.toast('BONUS GOAL  ✔  ' + q.text + '  +$' + q.amt); sfx.cash(); } }, 1500); }
  }
  // ---------- HUD ----------
  syncHud() { this.checkGoals();
    const v = this.view, g = this.g, t = g.teams, prev = this._hudScore || v.score, bump = [v.score[0] > prev[0], v.score[1] > prev[1]]; this._hudScore = v.score.slice();
    const was = this._hudCnt || {}, dots = (n, max, cls, key) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? cls : ''}${i === n - 1 && n > (was[key] ?? n) ? ' pop' : ''}"></i>`).join('');
    this._hudCnt = { b: v.balls, s: v.strikes, o: v.outs };
    $('sb').innerHTML = `<div class="teams"><div class="${v.half === 0 ? 'bat' : ''}"><b style="background:${t[0].color}"></b>${t[0].abbr}<span class="${bump[0] ? 'bump' : ''}">${v.score[0]}</span></div><div class="${v.half === 1 ? 'bat' : ''}"><b style="background:${t[1].color}"></b>${t[1].abbr}<span class="${bump[1] ? 'bump' : ''}">${v.score[1]}</span></div></div>
      <div class="inn"><em>${v.half === 0 ? '▲' : '▼'}</em>${v.inning}<small>of ${g.innings}</small></div>
      <div class="diamond"><i class="b2 ${v.bases[1] ? 'on' : ''}"></i><i class="b3 ${v.bases[2] ? 'on' : ''}"></i><i class="b1 ${v.bases[0] ? 'on' : ''}"></i></div>
      <div class="cnt"><div>B ${dots(v.balls, 3, 'g', 'b')}</div><div>S ${dots(v.strikes, 2, 'y', 's')}</div><div>O ${dots(v.outs, 2, 'r', 'o')}</div></div>`;
    const b = this.curBatter, p = this.curPitcher; if (!b || !p) return;
    const side = g.pitcher[0] === p ? 0 : 1, bs = g.box[b.id] || { ab: 0, h: 0 }, stam = G.pitcherStamina(g, side);
    const bar = (v2) => `<span class="mini"><i style="width:${v2 * 10}%"></i></span>`;
    $('bcard').innerHTML = `<div class="who"><em>AT BAT</em><b>${b.name}</b><small>${b.pos} · bats ${b.bats} · ${bs.h}-for-${bs.ab} today</small></div><div class="st">POW ${bar(b.pow)} CON ${bar(b.con)} SPD ${bar(b.spd)}</div>`;
    $('pcard').innerHTML = `<div class="who"><em>PITCHING</em><b>${p.name}</b><small>${p.throws === 'L' ? 'Left' : 'Right'}-hander · ${g.pitchCount[side]} pitches</small></div><div class="st">ARM <span class="mini stam ${stam < 0.3 ? 'low' : ''}"><i style="width:${Math.round(stam * 100)}%"></i></span>${stam < 0.3 ? ' <u>TIRED</u>' : ''}</div>`;
    const newB = this._hudB !== b.id, newP = this._hudP !== p.id; this._hudB = b.id; this._hudP = p.id;
    $('bcard').className = 'card ' + (this.userBatting ? 'mine' : '') + (newB ? ' in' : ''); $('pcard').className = 'card ' + (!this.userBatting ? 'mine' : '') + (newP ? ' in' : '');
  }
  banner(big, small, color = 'white', dur = 1.5) { const el = $('banner'); el.innerHTML = `<b>${big}</b>${small ? `<span>${small}</span>` : ''}`; el.className = 'show ' + color; clearTimeout(this._bt); this._bt = setTimeout(() => (el.className = ''), dur * 1000); }
  callout(big, small) { const el = $('callout'); el.innerHTML = `${big ? `<b>${big}</b>` : ''}<span>${small || ''}</span>`; el.className = 'show'; clearTimeout(this._ct); this._ct = setTimeout(() => (el.className = ''), 1700); }
  toast(msg) { const el = $('toast'); el.textContent = msg; el.className = 'show'; clearTimeout(this._tt); this._tt = setTimeout(() => (el.className = ''), 2400); }
  togglePause() {
    if (this.phase === 'over') return;
    this.paused = !this.paused; const el = $('pause'); el.style.display = this.paused ? 'flex' : 'none'; if (!this.paused) { this.input.flush(); return; }
    const g = this.g, pen = G.bullpen(g, this.us), cur = g.pitcher[this.us], canSwap = this.phase === 'ready' || this.phase === 'change' || this.phase === 'intro';
    el.querySelector('.box').innerHTML = `<h2>Time out</h2>
      <p class="dim">On the mound for you: <b>${cur.name}</b> · ${g.pitchCount[this.us]} pitches · arm ${Math.round(G.pitcherStamina(g, this.us) * 100)}%</p>
      <div class="pen">${!canSwap ? '<p class="dim">Pitching changes are made between pitches.</p>' : pen.length ? pen.map((p) => `<button class="btn small" data-p="${p.id}">Bring in ${p.name} <small>(${p.pos} · VEL ${p.vel} BRK ${p.brk} CTL ${p.ctl}${p.tired > 0.3 ? ' · tired' : ''}${p.hurt ? ' · HURT' : ''})</small></button>`).join('') : '<p class="dim">Nobody left in the bullpen.</p>'}</div>
      ${(this.info.goals || []).length ? `<div class="goals"><h4>BONUS GOALS</h4>${this.info.goals.map((q) => { const ok = q.live ? goalMet(q, g, this.us) : null; return `<div class="${ok ? 'ok' : ''}"><span>${ok ? '✔ ' : ''}${q.text}</span><b>+$${q.amt}</b></div>`; }).join('')}</div>` : ''}
      <label class="chk"><input type="checkbox" id="assistchk" ${this.settings.assist ? 'checked' : ''}> Easy batting: your batter lines himself up, you just time the swing</label>
      <label class="chk"><input type="checkbox" id="autochk" ${this.settings.autoField ? 'checked' : ''}> Auto fielding: the computer runs and throws for your fielders</label>
      <div class="row"><button class="btn" id="resume">Resume</button><button class="btn dark" id="simend">Sim to the end</button></div>
      <p class="dim tiny"><b>Batting:</b> ← → slide in the box, Space swings, X is a power swing (harder to time, hit farther), ↓ + Space bunts (hold ← or → to aim it). <b>Pitching:</b> ← → set up, Space pitches, hold ↓ fast / ↑ slow, steer with ← →. <b>Fielding:</b> arrows run, Space without the ball dives or jumps, X switches to another fielder, direction + Space throws (→ 1st, ↑ 2nd, ← 3rd, ↓ home; Space alone picks for you). <b>Running:</b> Space sends runners, X calls them back; while batting, ↑ sends a runner to steal (a slow pitch helps him, a fastball helps the catcher).</p>`;
    el.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { const p = getPlayer(g.teams[this.us], +b.dataset.p); G.setPitcher(g, this.us, p); if (!this.userBatting) this.curPitcher = p; this.toast(p.name + ' comes in to pitch'); this.syncHud(); this.togglePause(); }));
    $('resume').onclick = () => this.togglePause();
    $('simend').onclick = () => this.simToEnd();
    $('assistchk').onchange = (e) => { this.settings.assist = e.target.checked; this.onSettings?.(); this.setHint(); };
    $('autochk').onchange = (e) => { this.settings.autoField = e.target.checked; this.onSettings?.(); this.setHint(); };
  }

  // ---------- update ----------
  frame(dt, steps = 1) {
    if (this.dead) return;
    if (this.input.hit('pause')) this.togglePause();
    for (let i = 0; i < steps && !this.paused && !this.dead; i++) this.update(Math.min(dt, 0.05));
    if (this.dead) return;
    this.draw();
  }
  update(dt) {
    this.time += dt; this.t += dt;
    for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < (f.life || 1));
    for (const p of this.pops) p.t += dt; this.pops = this.pops.filter((p) => p.t < 1.1);
    if (this.mark) this.mark.t += dt;
    if (this.swingT != null && !(this.bunting && !this.crossed)) this.swingT += dt;
    if (this.flinch > 0) this.flinch -= dt;
    if (this.shake > 0) this.shake -= dt;
    if (this.xf > 0) this.xf -= dt;
    const ax = this.input.axis(), g = this.g;
    const inDuel = this.phase === 'ready' || this.phase === 'windup' || this.phase === 'flight';
    this.stepSteal(dt, ax);
    if (inDuel && this.userBatting && !this.settings.assist && this.swingStart == null) this.ox = clamp(this.ox + ax.x * 34 * dt, -DU.BOX, DU.BOX);
    switch (this.phase) {
      case 'intro': this.input.flush(); if (this.t > 2.2) this.nextPitch(); break;
      case 'ready':
        if (this.userBatting) { this.input.hit('a'); if (this.t > this.wait) { this.phase = 'windup'; this.t = 0; } }
        else { this.px0 = clamp(this.px0 + ax.x * 22 * dt, -DU.RUBBER, DU.RUBBER); if (this.t > 0.25 && this.input.hit('a')) { this.phase = 'windup'; this.t = 0; this.seenPitch = true; this.setHint(); } }
        break;
      case 'windup':
        if (this.userBatting) this.input.hit('a');
        if (this.t >= WIND) this.release(this.userBatting ? null : ax.y < -0.4 ? 'fast' : ax.y > 0.4 ? 'slow' : 'mid');
        break;
      case 'flight': {
        const p = this.pitch;
        if (this.userBatting) {
          if (this.input.hit('b')) this.swing(true); else if (this.input.hit('a')) { if (ax.y < -0.4) this.bunt(); else this.swing(); }
          if (this.settings.assist && this.bp && this.swingStart == null) { const save = this.bp.swingAt; this.bp.swingAt = null; DU.aiBatStep(this.bp, this.curBatter, p, dt); this.bp.swingAt = save; this.ox = this.bp.ox; }
        } else if (this.bp) { if (DU.aiBatStep(this.bp, this.curBatter, p, dt)) this.swing(); if (this.swingStart == null) this.ox = this.bp.ox; }
        const steer = this.userBatting ? DU.aiSteer(p, this.plan) : ax.x;
        if (!this.crossed) { DU.stepPitch(g.rng, p, dt, steer); this.trail.push([p.x, DU.pitchProg(p)]); if (this.trail.length > 7) this.trail.shift(); if (p.t >= p.T) this.cross(); }
        break;
      }
      case 'call': this.pitch.t += dt; if (this.t > this.callDur) this.afterPitch(); break;
      case 'contact': if (this.t > this.hitstop) { this.phase = 'field'; this.t = 0; this.input.flush(); this.setHint(); } break;
      case 'field': this.stepField(dt, ax); break;
      case 'hrtrot': this.stepTrot(dt); break;
      case 'playresult': if (this.t > this.resDur) this.afterPitch(); break;
      case 'change': if (this.t > 1.9) this.startPA(); break;
      case 'over': if (this.t > 3 && !this.ended) { this.ended = true; this.onEnd(this.g); } break;
    }
  }
  stepField(dt, ax) {
    const P = this.P, human = P.humanDefense && !this.settings.autoField;
    const inp = { auto: !!this.settings.autoField };
    if (P.humanDefense) {
      inp.mx = ax.x; inp.my = ax.y;
      if (Math.abs(ax.x) + Math.abs(ax.y) > 0.3) this.seenField = true;
      if (this.input.hit('a')) { inp.act = true; inp.throwTo = Math.abs(ax.x) < 0.3 && Math.abs(ax.y) < 0.3 ? 'smart' : Math.abs(ax.x) > Math.abs(ax.y) ? (ax.x > 0 ? 1 : 3) : ax.y > 0 ? 2 : 4; }
      if (this.input.hit('b')) inp.switch = true;
    } else { if (this.input.hit('a')) { inp.advance = true; this.seenRun = true; } if (this.input.hit('b')) { inp.retreat = true; this.seenRun = true; } }
    stepPlay(P, dt * (human ? FIELD_PACE * 0.88 : FIELD_PACE), inp);
    while (this.evI < P.events.length) this.playEvent(P.events[this.evI++]);
    if (P.ball.mode !== 'held') { (this.btrail ||= []).push([P.ball.x, P.ball.y, P.ball.z]); if (this.btrail.length > 9) this.btrail.shift(); } else this.btrail = [];
    // camera
    const b = P.ball, bp = f2p(b.x, b.y); let tx = bp[0], ty = bp[1];
    if (human && P.ctrl >= 0 && (b.mode === 'hit' || b.mode === 'loose')) { const f = P.fielders[P.ctrl], fp = f2p(f.x, f.y); if (Math.abs(fp[0] - tx) < LW * 0.8 && Math.abs(fp[1] - ty) < LH * 0.8) { tx = (tx + fp[0]) / 2; ty = (ty + fp[1]) / 2; } }
    const cx = clamp(tx - LW / 2, 0, fieldW - LW), cy = clamp(ty - LH * 0.5, 0, fieldH - LH), a = Math.min(1, dt * 5);
    this.cam.x += (cx - this.cam.x) * a; this.cam.y += (cy - this.cam.y) * a;
    if (P.done) { if (P.path.hr && P.result.kind === 'HR') this.startTrot(); else this.showPlayResult(); }
  }
  // ---------- the home run moment: everybody on base jogs home while the fireworks go off ----------
  startTrot() {
    const P = this.P, pl = P.result, mine = this.userBatting;
    this.phase = 'hrtrot'; this.t = 0; this.fwT = 0; this.input.flush();
    this.trot = P.runners.map((r) => ({ from: r.isBatter ? 0 : r.origin, home: false })).sort((a, b) => b.from - a.from);
    for (const f of P.fielders) { f.moving = false; f.dive = null; }
    this.banner(pl.desc, pl.dist + ' feet!', mine ? 'gold' : 'red', TROT + 0.6);
    sfx.cheer(mine ? 1.6 : 0.5); this.shake = 0.25;
  }
  stepTrot(dt) {
    const P = this.P, half = this.paHalf, u = this.t / TROT;
    for (const r of this.trot) if (!r.home && r.from + 4 * u >= 4) { r.home = true; this.view.score[half]++; this.syncHud(); sfx.safe(); this.pops.push({ text: 'RUN!', col: '#ffe066', x: 0, y: 0, t: 0 }); this.fx.push({ kind: 'dust', t: 0, x: 0, y: 0, life: 0.5 }); }
    this.fwT -= dt; if (this.fwT <= 0 && this.userBatting) { this.fwT = 0.34; this.fx.push({ kind: 'firework', t: 0, x: 160 + Math.random() * 960, y: 80 + Math.random() * 240, hue: Math.random() * 360, life: 1.6 }); if (Math.random() < 0.5) sfx.firework(); }
    // swing the camera back from the fence to the infield to watch him come round
    const q = f2p(0, 70), cx = clamp(q[0] - LW / 2, 0, fieldW - LW), cy = clamp(q[1] - LH * 0.5, 0, fieldH - LH), a = Math.min(1, dt * 2.6);
    this.cam.x += (cx - this.cam.x) * a; this.cam.y += (cy - this.cam.y) * a;
    if (this.t > TROT + 0.5 || (this.t > 0.9 && this.input.hit('a'))) { for (const r of this.trot) if (!r.home) { r.home = true; } this.trot = null; this.afterTrot = true; this.showPlayResult(); this.afterTrot = false; }
  }
  playEvent(e) {
    const good = this.userBatting;
    const pop = (text, col, x, y) => this.pops.push({ text, col, x, y, t: 0 });
    if (e.kind === 'catch') { sfx.pop(); good ? sfx.groan() : sfx.cheer(0.3); if (e.x != null) this.fx.push({ kind: 'ring', t: 0, x: e.x, y: e.y, life: 0.3 }); }
    else if (e.kind === 'land') { for (; this.heldRuns > 0; this.heldRuns--) { sfx.safe(); good ? sfx.cheer(0.6) : sfx.groan(); pop('RUN!', '#ffe066', 0, 0); this.saidRuns = (this.saidRuns || 0) + 1; } sfx.thud(); if (e.x != null) this.fx.push({ kind: 'dust', t: 0, x: e.x, y: e.y, life: 0.5 }); }
    else if (e.kind === 'wall') { sfx.thud(); sfx.cheer(0.3); this.shake = 0.15; }
    else if (e.kind === 'field' || e.kind === 'catchthrow') { sfx.pop(); if (e.x != null) this.fx.push({ kind: 'ring', t: 0, x: e.x, y: e.y, life: 0.3 }); }
    else if (e.kind === 'throw') sfx.throwBall();
    else if (e.kind === 'out') { sfx.out(); pop('OUT!', '#ff6b5a', e.x, e.y); this.fx.push({ kind: 'dust', t: 0, x: e.x, y: e.y, life: 0.5 }); }
    else if (e.kind === 'reach') { pop('SAFE', '#8dfc9a', BASES[e.base][0], BASES[e.base][1]); this.fx.push({ kind: 'dust', t: 0, x: BASES[e.base][0], y: BASES[e.base][1], life: 0.5 }); }
    else if (e.kind === 'score') {
      // with two out and the ball still in the air, a runner crossing the plate counts for nothing if it is caught: say nothing yet
      const P = this.P; if (P.outs0 === 2 && P.ball.mode === 'hit' && P.path.air && !P.landed) this.heldRuns = (this.heldRuns || 0) + 1;
      else { sfx.safe(); good ? sfx.cheer(0.6) : sfx.groan(); pop('RUN!', '#ffe066', 0, 0); this.saidRuns = (this.saidRuns || 0) + 1; }
    }
    else if (e.kind === 'error') { pop('ERROR!', '#ffb14a', e.x, e.y); sfx.thud(); }
    else if (e.kind === 'dive' || e.kind === 'jump') { sfx.whoosh(); this.seenDive = true; }
    else if (e.kind === 'greatplay') { pop(e.air ? 'GREAT CATCH!' : 'GREAT STOP!', '#ffe066', e.x, e.y); sfx.cheer(0.7); this.shake = 0.12; }
    else if (e.kind === 'switch') sfx.click?.();
    else if (e.kind === 'hrcall') sfx.cheer(1.2);
    else if (e.kind === 'hr') { sfx.homer(); for (let i = 0; i < 5; i++) this.fx.push({ kind: 'firework', t: -i * 0.28, x: 200 + Math.random() * 880, y: 90 + Math.random() * 220, hue: Math.random() * 360, life: 1.6 }); }
  }
  showPlayResult() {
    const pl = this.P.result, mine = this.userBatting;
    // a bunt that gets the batter thrown out at first while a runner moves up is a sacrifice, not an at-bat
    if (this.bunting && pl.kind === 'GO' && pl.outsAdded === 1 && this.g.outs + 1 < 3 && this.g.bases.some(Boolean) && pl.basesAfter.some(Boolean)) { pl.sac = true; pl.desc = 'Sacrifice bunt' + (pl.runs ? '' : ': the runner moves up'); }
    const out = this.finishPitch('inplay', pl, '');
    this.phase = 'playresult'; this.t = 0; this.view = this.pendingView; this.syncHud(); this.setHint();
    const hit = pl.hitBases > 0, goodForBatter = (hit && pl.outsAdded === 0) || pl.kind === 'E' || pl.kind === 'SF' || pl.kind === 'HR';
    const color = goodForBatter === mine ? 'gold' : 'red';
    const big = pl.kind === 'HR' ? pl.desc : pl.outsAdded && hit ? 'OUT!' : { '1B': 'SINGLE', '2B': 'DOUBLE!', '3B': 'TRIPLE!', GO: pl.sac ? 'SACRIFICE' : 'OUT', FO: 'OUT', LO: 'OUT', DP: 'DOUBLE PLAY!', FC: "FIELDER'S CHOICE", E: 'ERROR!', SF: 'SAC FLY' }[pl.kind] || pl.kind;
    let small = pl.kind === 'HR' ? pl.dist + ' feet!' : pl.kind === 'DP' && !this.P.flyCaught ? 'Two outs on one swing' : pl.desc;
    if (out.runs && pl.kind !== 'HR') small += ' · ' + out.runs + ' run' + (out.runs > 1 ? 's score!' : ' scores!');
    // a runner who crossed the plate before the third out was made on a caught fly or a force does not score
    const crossed = (this.saidRuns || 0) + (this.heldRuns || 0); if (pl.kind !== 'HR' && crossed > out.runs && out.halfOver) small += ' · Third out: the run does not count';
    this.saidRuns = 0; this.heldRuns = 0;
    this.resDur = pl.kind === 'HR' ? (this.afterTrot ? 1.3 : 2.8) : 1.5;
    this.banner(big, small, color, this.resDur);
    if (pl.kind !== 'HR' && hit && mine) sfx.cheer(0.4 + pl.hitBases * 0.2);
  }

  // ---------- draw ----------
  draw() {
    const lx = this.lx, ctx = this.ctx, field = this.P && (this.phase === 'field' || this.phase === 'playresult' || this.phase === 'hrtrot');
    // cutting between the plate and the field: keep the last frame of the old view and dissolve out of it
    if (this._wasField != null && field !== this._wasField) { this.snapCv.getContext('2d').drawImage(this.canvas, 0, 0); this.xf = 0.22; }
    this._wasField = field;
    if (field) this.drawField(lx); else this.drawDuel(lx);
    const sh = this.shake > 0 ? Math.min(1, this.shake / 0.3) * 10 : 0, ox = sh ? Math.round((Math.random() - 0.5) * sh) : 0, oy = sh ? Math.round((Math.random() - 0.5) * sh) : 0;
    ctx.imageSmoothingEnabled = false; if (sh) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, LW * SCALE, LH * SCALE); } ctx.drawImage(this.lo, ox, oy, LW * SCALE, LH * SCALE);
    if (this.light.mul) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = this.light.mul; ctx.fillRect(0, 0, LW * SCALE, LH * SCALE); ctx.globalCompositeOperation = 'source-over'; }
    ctx.drawImage(this.light, 0, 0);
    if (this.wx.weather === 'rain') {      // rain falls on the finished picture: slanting streaks, a few of them close to the lens
      const tk = this.time * 900, Wp = LW * SCALE, Hp = LH * SCALE;
      for (let i = 0; i < 90; i++) { const near = i % 6 === 0, sp = near ? 1.5 : 1, x0 = hash01(i, 3) * (Wp + 200), y = (hash01(i, 5) * Hp + tk * sp * (0.8 + hash01(i, 9) * 0.4)) % (Hp + 40) - 20, x = x0 - y * 0.18; ctx.fillStyle = near ? 'rgba(214,226,255,.5)' : 'rgba(196,212,246,.32)'; for (let k = 0; k < (near ? 5 : 3); k++) ctx.fillRect(Math.round((x - k * 1.5) / 2) * 2, Math.round((y + k * 6) / 2) * 2, 2, 6); }
    }
    if (this.xf > 0) { ctx.globalAlpha = Math.min(1, this.xf / 0.22); ctx.drawImage(this.snapCv, 0, 0); ctx.globalAlpha = 1; }
    if (!field) for (const p of this.pops) if (p.duel) { const sx = p.x * 4, sy = p.y * 4 - 80 - p.t * 40; ctx.globalAlpha = clamp(1.6 - p.t * 1.5, 0, 1); ctx.font = '900 30px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = OUTLINE; ctx.strokeText(p.text, sx, sy); ctx.fillStyle = p.col; ctx.fillText(p.text, sx, sy); ctx.globalAlpha = 1; }
    if (field) for (const p of this.pops) { if (p.duel) continue; const q = f2p(p.x, p.y), sx = (q[0] - this.cam.x) * SCALE, sy = (q[1] - this.cam.y) * SCALE - 70 - p.t * 40; ctx.globalAlpha = clamp(1.6 - p.t * 1.5, 0, 1); ctx.font = '900 30px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = OUTLINE; ctx.strokeText(p.text, sx, sy); ctx.fillStyle = p.col; ctx.fillText(p.text, sx, sy); ctx.globalAlpha = 1; }
    if (field && this.phase === 'field' && this.P.path.hr && this.P.ball.mode === 'hit') { const d = Math.round(Math.hypot(this.P.ball.x, this.P.ball.y)); ctx.font = '900 44px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.strokeText(d + ' FT', LW * SCALE / 2, 150); ctx.fillStyle = '#ffe066'; ctx.fillText(d + ' FT', LW * SCALE / 2, 150); }
    for (const f of this.fx) if (f.kind === 'firework' && f.t > 0) { const n = 20, r = Math.round(f.t * 150 * (1 - f.t * 0.25)); ctx.globalAlpha = clamp(1.4 - f.t, 0, 1); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ctx.fillStyle = `hsl(${f.hue + i * 5},100%,${60 + (i % 3) * 10}%)`; ctx.fillRect(Math.round((f.x + Math.cos(a) * r) / 8) * 8, Math.round((f.y + Math.sin(a) * r + f.t * f.t * 40) / 8) * 8, 8, 8); } ctx.globalAlpha = 1; }
  }
  drawDuel(lx) {
    const fSide = 1 - this.paHalf, bSide = this.paHalf, p = this.curPitcher, b = this.curBatter, fa = this.art[fSide], ba = this.art[bSide];
    const R = (v) => Math.round(v * K), rect = (x, y, w, h) => lx.fillRect(R(x), R(y), R(w), R(h));
    lx.drawImage(this.bg, 0, 0);
    // the crowd: a few camera flashes, a lot of them when something big has just happened
    const cl = theme(this.info.tierIdx).crowd; if (cl > 0) { const big = this.shake > 0 || this.phase === 'contact', n = Math.round((big ? 26 : 3) * cl), tk = Math.floor(this.time * 12); lx.fillStyle = '#fff'; for (let i = 0; i < n; i++) lx.fillRect(Math.floor(hash01(tk, i) * LW), R(4 + hash01(tk + 7, i) * 14), K, K); }
    const bob = (i) => (Math.floor(this.time * 1.5 + i * 0.37) % 2 ? 0 : 1);   // everybody breathes, each in his own time
    [[112, 52], [208, 52], [40, 86], [280, 86]].forEach(([x, y], i) => { shadow(lx, R(x), R(y), 9 * K); drawArt(lx, fa, 'inf', 0, R(x), R(y) - bob(i)); });
    // runners waiting on their bases
    const st = this.steal && this.steal.broke ? this.steal : null;
    if (st) for (const x of st.list) {
      const a = DUEL_BASES[x.from - 1], z = DUEL_BASES[x.from], k = clamp(st.el / x.tr, 0, 1), rx = a[0] + (z[0] - a[0]) * k, ry = a[1] + (z[1] - a[1]) * k + 1, slide = k > 0.86 && k < 1;
      shadow(lx, R(rx), R(ry), (slide ? 13 : 9) * K);
      if (k >= 1) drawArt(lx, ba, 'inf', 0, R(rx), R(ry)); else drawArt(lx, ba, slide ? 'dive_s' : 'run_s', slide ? 0 : Math.floor(this.time * 12), R(rx), R(ry), z[0] < a[0]);
      if (slide && !x.dust) { x.dust = true; this.fx.push({ kind: 'ddust', t: 0, x: rx, y: ry, life: 0.5 }); }
    }
    if (st && st.res && !st.done) {   // the catcher's throw
      const pop = Math.min(0.4, st.res.tc * 0.35), k = clamp((st.at - pop) / (st.res.tc - pop), 0, 1), z = DUEL_BASES[st.list[0].from];
      if (st.at > pop) { const tx = DU.PLATE_X + (z[0] - DU.PLATE_X) * k, ty = DU.PLATE_Y - 6 + (z[1] - 8 - DU.PLATE_Y + 6) * k - Math.sin(Math.PI * k) * 10; lx.fillStyle = 'rgba(0,0,0,.3)'; lx.fillRect(R(tx) - K, R(ty + 8 + Math.sin(Math.PI * k) * 10), 3 * K, K); pball(lx, R(tx), R(ty), Math.round((2 - k) * K)); }
    }
    this.view.bases.forEach((on, i) => { if (!on || (st && st.list.some((x) => x.from === i + 1))) return; const [bx0, by0] = DUEL_BASES[i], rx = bx0 + (i === 0 ? -5 : i === 2 ? 5 : 6), ry = by0 + 1; shadow(lx, R(rx), R(ry), 9 * K); drawArt(lx, ba, 'inf', 0, R(rx), R(ry) - bob(i + 5)); });
    // pitcher: the baked windup runs frames 0..6, release near 6.5, follow-through after
    const px = DU.PLATE_X + this.px0, py = DU.MOUND_Y + 4, n = frames('pit');
    let pf = 0;
    if (this.phase === 'windup') pf = Math.round((this.t / WIND) * 6.4);
    else if (this.pitch && (this.phase === 'flight' || this.phase === 'call' || this.phase === 'contact')) pf = Math.min(n - 1, 7 + Math.floor((this.phase === 'flight' ? this.t : 0.6 + this.t) * 9));
    shadow(lx, R(px), R(py), 13 * K); drawArt(lx, fa, 'pit', pf, R(px), R(py) - (pf === 0 ? bob(9) : 0), p.throws === 'L');
    if (this.mark && this.mark.t < 1.6 && this.phase !== 'flight') { lx.fillStyle = this.mark.strike ? '#ffe066' : '#ff6b5a'; rect(this.mark.x - 1, DU.PLATE_Y - BALL_H, 3, 1); rect(this.mark.x, DU.PLATE_Y - BALL_H - 1, 1, 3); }
    if (!this.userBatting && this.phase === 'ready' && Math.floor(this.time * 4) % 2) { lx.fillStyle = '#ffe066'; rect(px - 1.5, py + 3, 3, 1); rect(px - 0.5, py + 4, 1, 1); }
    const pitch = this.pitch;
    if (pitch && (this.phase === 'flight' || this.phase === 'call') && !this.hitBall) {
      const pr = DU.pitchProg(pitch);
      if (pr < 1.2) { const by = DU.MOUND_Y - 12 + (DU.PLATE_Y - BALL_H - DU.MOUND_Y + 12) * pr, sy = DU.MOUND_Y + 3 + (DU.PLATE_Y + 1 - DU.MOUND_Y - 3) * pr, r = Math.round((1 + pr * 1.2) * K); lx.fillStyle = 'rgba(0,0,0,.3)'; lx.fillRect(R(pitch.x) - r, R(sy), 2 * r + 1, K);
        if (pr <= 1) this.trail.forEach(([tx, tp], i) => { if (i >= this.trail.length - 1 || i % 2) return; lx.globalAlpha = 0.12 + 0.06 * i; const ty = DU.MOUND_Y - 12 + (DU.PLATE_Y - BALL_H - DU.MOUND_Y + 12) * tp, tr = Math.max(K, Math.round((1 + tp * 1.2) * K) - K); lx.fillStyle = '#fff'; lx.fillRect(R(tx) - tr, R(ty) - tr, 2 * tr, 2 * tr); lx.globalAlpha = 1; });
        pball(lx, R(pitch.x), R(by), r); }
    }
    for (const f of this.fx) {
      if (f.kind === 'flash') { lx.fillStyle = '#fff'; const r = 3 + Math.round(f.t * 60); rect(f.x - r, f.y - 1, r * 2, 2); rect(f.x - 1, f.y - r, 2, r * 2); }
      if (f.kind === 'ddust') { const u = f.t / f.life, r = 2 + u * 6; lx.fillStyle = `rgba(222,196,150,${(0.7 * (1 - u)).toFixed(2)})`; for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4; rect(f.x + Math.cos(a) * r - 1, f.y + Math.sin(a) * r * 0.5 - u * 3 - 1, 2, 2); } }
      if (f.kind === 'foulball') pball(lx, R(f.x + f.vx * f.t), R(f.y + f.vy * f.t + 200 * f.t * f.t), 2 * K);
    }
    if (this.phase === 'contact' && this.P) {
      const u = Math.min(1, this.t / Math.max(0.05, this.hitstop)), spR = (this.P.sp * Math.PI) / 180, lift = clamp((this.P.la + 10) / 50, 0, 1);
      const x0 = this.pitch.x, y0 = DU.PLATE_Y - BALL_H, dx = Math.sin(spR) * 62, dy = -(26 + 46 * lift);
      for (let i = 0; i <= 8; i++) { const k = (u * i) / 8; lx.fillStyle = `rgba(255,255,255,${(0.1 + 0.07 * i).toFixed(2)})`; const r = Math.max(1, Math.round((2.4 - 1.2 * k) * K * (i === 8 ? 1 : 0.6))); lx.fillRect(R(x0 + dx * k) - r, R(y0 + dy * k) - r, 2 * r, 2 * r); }
    }
    // batter: frame 0 is the stance, the bat lies flat across the plate in frame 4 (u = 0.36), which is the moment of contact
    const away = b.bats === 'L' ? 1 : -1, bx = this.batterDrawX() + (this.flinch > 0 ? away * (2 + (Math.floor(this.time * 30) % 2)) : 0), by = DU.PLATE_Y + 2, bn = frames('bat');
    shadow(lx, R(bx), R(by), 20 * K); drawArt(lx, ba, 'bat', this.swingFrame(bn), R(bx), R(by), b.bats === 'L');
  }
  drawField(lx) {
    const P = this.P, cx = Math.round(this.cam.x), cy = Math.round(this.cam.y), b = P.ball;
    lx.drawImage(this.fbg, -cx, -cy);
    const S = (x, y) => { const q = f2p(x, y); return [q[0] - cx, q[1] - cy]; };
    const fa = this.art[1 - this.paHalf], ra = this.art[this.paHalf], rf = Math.floor(this.time * 12), ents = [];
    const human = P.humanDefense && !this.settings.autoField;
    if (b.mode === 'hit' && !P.landed && P.path.air && !P.path.hr) { const e = P.path.posAt(P.path.landT), q = S(e.x, e.y), on = Math.floor(this.time * 8) % 2; lx.fillStyle = on ? '#ffe066' : '#ffffff'; const mx = Math.round(q[0]), my = Math.round(q[1]); lx.fillRect(mx - 4 * K, my, 3 * K, K); lx.fillRect(mx + 2 * K, my, 3 * K, K); lx.fillRect(mx, my - 3 * K, K, 2 * K); lx.fillRect(mx, my + 2 * K, K, 2 * K); }
    // pick a sheet from the way a body is moving (dx right, dy up the field)
    const pose = (o, x, y, moving) => { const dx = x - (o._lx ?? x), dy = y - (o._ly ?? y); o._lx = x; o._ly = y; if (moving && (Math.abs(dx) + Math.abs(dy) > 0.01)) { o._dx = dx; o._dy = dy; } const mx = o._dx || 0, my = o._dy || 0; if (!moving) return ['idle_f', 0, false]; if (Math.abs(mx) > Math.abs(my) * 0.9) return ['run_s', rf, mx < 0]; return [my > 0 ? 'run_b' : 'run_f', rf, false]; };
    for (const f of P.fielders) {
      const q = S(f.x, f.y); let [name, fr, flip] = pose(f, f.x, f.y, f.moving);
      if (name === 'idle_f') { if (b.y > f.y + 6) name = 'idle_b'; q[1] -= Math.floor(this.time * 1.5 + f.i * 0.37) % 2 ? 0 : 1; }   // he turns to watch the ball
      let lift = 0;
      if (f.dive || f.down > P.t) { name = 'dive_s'; fr = 0; flip = (f.dive ? f.dive.dx : f.downDx) < 0 || ((f.dive ? f.dive.dx : f.downDx) === 0 && f.face < 0); }
      else if (f.jump > P.t) { name = 'jump_f'; fr = 0; flip = false; lift = Math.sin(Math.PI * clamp((P.t - f.jumpT0) / JUMP_T, 0, 1)) * 9 * K; }
      else if (f.threwAt != null && P.t - f.threwAt < 0.32) { name = 'thr_s'; fr = Math.min(3, Math.floor(((P.t - f.threwAt) / 0.32) * 4)); flip = f.threwDx < 0; }
      ents.push({ y: q[1], draw: () => { shadow(lx, q[0], q[1], (name === 'dive_s' ? 13 : 8) * K); drawArt(lx, fa, name, fr, q[0], q[1] - lift, flip); if (human && f.i === P.ctrl && P.outs < 3) { const ax = Math.round(q[0]), ay = Math.round(q[1]) - 27 * K; lx.fillStyle = OUTLINE; lx.fillRect(ax - 3 * K, ay - K, 7 * K, 4 * K); lx.fillStyle = '#ffe066'; lx.fillRect(ax - 2 * K, ay, 5 * K, K); lx.fillRect(ax - K, ay + K, 3 * K, K); lx.fillRect(ax, ay + 2 * K, K, K); } if (b.mode === 'held' && b.holder === f) pball(lx, q[0] + 5 * K, q[1] - 11 * K, K); } });
    }
    for (const r of P.runners) {
      if (r.scored || (r.out && P.t - r.out.t > 0.5)) continue;
      const xy = runnerXY(r), q = S(xy[0], xy[1]), mv = r.dir !== 0 && P.t >= r.t0; let [name, fr, flip] = pose(r, xy[0], xy[1], mv);
      // head first into the bag when there is going to be a play on him (never at first: he runs through it)
      const to = r.seg + 1, bb = BASES[Math.min(4, to)], near = b.mode === 'throw' ? b.th.base === to : b.mode === 'held' && Math.hypot(b.x - bb[0], b.y - bb[1]) < 45;
      if (mv && r.dir > 0 && r.prog > 0.84 && to >= 2 && near) { name = 'dive_s'; fr = 0; flip = (r._dx || 0) < 0; if (!r._slid) { r._slid = true; this.fx.push({ kind: 'dust', t: 0, x: xy[0], y: xy[1], life: 0.5 }); } }
      ents.push({ y: q[1] + 0.5, draw: () => { shadow(lx, q[0], q[1], (name === 'dive_s' ? 13 : 8) * K); drawArt(lx, ra, name, fr, q[0], q[1], flip); } });
    }
    for (const f of this.fx) if (f.kind === 'dust') { const q = S(f.x, f.y), u = f.t / f.life, r = (2 + u * 7) * K; lx.fillStyle = `rgba(222,196,150,${(0.7 * (1 - u)).toFixed(2)})`; for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4; lx.fillRect(Math.round(q[0] + Math.cos(a) * r) - K, Math.round(q[1] + Math.sin(a) * r * 0.5 - u * 3 * K) - K, 2 * K, 2 * K); } }
    if (this.trot) for (const r of this.trot) {
      if (r.home) continue; const sN = Math.min(3.999, r.from + (4 * this.t) / TROT), seg = Math.floor(sN), k = sN - seg, a0 = BASES[seg], a1 = BASES[Math.min(4, seg + 1)], x = a0[0] + (a1[0] - a0[0]) * k, y = a0[1] + (a1[1] - a0[1]) * k;
      const q = S(x, y), [name, fr, flip] = pose(r, x, y, true), hop = Math.abs(Math.sin(this.time * 9)) * 1.5 * K;
      ents.push({ y: q[1] + 0.5, draw: () => { shadow(lx, q[0], q[1], 8 * K); drawArt(lx, ra, name, fr, q[0], q[1] - hop, flip); } });
    }
    ents.sort((p, q) => p.y - q.y).forEach((e) => e.draw());
    for (const f of this.fx) if (f.kind === 'ring') { const q = S(f.x, f.y), u = f.t / f.life, r = Math.round((3 + u * 8) * K); lx.fillStyle = `rgba(255,255,255,${(0.85 * (1 - u)).toFixed(2)})`; const cx2 = Math.round(q[0]), cy2 = Math.round(q[1]) - 9 * K; for (let a = 0; a < 8; a++) lx.fillRect(cx2 + Math.round(Math.cos(a * 0.785) * r) - 1, cy2 + Math.round(Math.sin(a * 0.785) * r * 0.6) - 1, K, K); }
    if (b.mode !== 'held' && this.btrail && !this.trot) this.btrail.forEach(([tx, ty, tz], i) => { if (i >= this.btrail.length - 1) return; const g2 = S(tx, ty); lx.fillStyle = `rgba(255,255,255,${(0.07 + 0.045 * i).toFixed(2)})`; lx.fillRect(Math.round(g2[0]) - K / 2, Math.round(g2[1] - 2 * K - tz * FS * 0.9) - K / 2, K, K); });
    if (b.mode !== 'held' && !this.trot) { const g = S(b.x, b.y), zpx = b.z * FS * 0.9; lx.fillStyle = 'rgba(0,0,0,.35)'; lx.fillRect(Math.round(g[0]) - K, Math.round(g[1]), 3 * K, K); pball(lx, g[0], g[1] - 2 * K - zpx, (b.z > 40 ? 2 : 1) * K); }
  }
}
