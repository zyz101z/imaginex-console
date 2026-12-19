// Drive-based game simulation. Deterministic given rng. Tuned CHALKY (user pick, GDD §12 #4):
// target ~72-75% favorite win rate at a 5+ ovr gap (real NFL is ~65%).
import { teamUnits, depthChart, attr } from "./players.mjs";

export const TUNE = {
  DRIVES_PER_TEAM: 11,
  EDGE_SCALE: 0.0201,      // how strongly unit-rating gaps move drive outcomes (chalk dial; +15% 2026-10-21 so roster building pays more)
  BASE_TD: 0.210,         // league-average per-drive TD prob
  BASE_FG_ATT: 0.21,      // per-drive FG attempt prob
  BASE_TO: 0.115,         // per-drive turnover prob
  HOME_EDGE: 3.0,         // rating-point equivalent of home field
  MOMENTUM_MAX: 2.2,      // max rating-point swing from momentum
  INJURY_PER_GAME: 0.038, // per-player appearance injury chance (durability-modified)
  CLUTCH_Q4_VAR: 0.35,    // extra variance in one-score 4th quarters
  FIELD_POS_SCALE: 0.004, // TD-prob shift per yard of field position off the 25
  MATCHUP_CAP: 2.6,       // max rating-point swing from an individual matchup edge
  SAFETY_BASE: 0.055,     // safety chance when pinned inside the 8
  EDGE_SOFTCAP: 16,       // huge mismatches flatten (C·tanh(x/C)): even powerhouses lay an egg now and then, so 17-0 stays rare
  BEST_SHOT: 3.0,         // rating points an opponent finds vs. an UNBEATEN team from 8-0 on ("everyone's Super Bowl")
  BEST_SHOT_FROM: 8,      // unbeaten win count where the target appears
  PLAN_GAIN: 2.0,         // gameplan payoff: attacking the softer side of a defense is worth double the old linear slope...
  PLAN_KEY: 25,           // ...but going one-dimensional lets the defense key on you (quadratic cost off the 55% base)
  OPEN_TD: 1.20,          // halftime "open it up": touchdown chance on your second-half drives...
  OPEN_TO: 1.60,          // ...and giveaways
  HOUSE_TO: 0.45,         // halftime "send the house": extra takeaways on their second-half drives, scaled by YOUR blitzers (x0.4 weak .. x1.6 elite)...
  HOUSE_TD: 1.06,         // ...and the big plays you give up doing it
  FOCUS_SCALE: 1.6,       // how hard the weekly defensive focus bites (both what it takes away and what it opens up)
  QB_TO: 0.012,           // per point of QB decision off 75: a smart QB protects the ball, a reckless one gives it away
};

// ---------------------------------------------------------------- gameplan
// Pass lean 0.55 = the league-normal mix (bit-for-bit the old engine). Moving off it
// earns PLAN_GAIN x the gap between your pass and run edges, minus a quadratic
// "they key on it" cost, so the BEST lean depends on this week's opponent instead of
// always being a slider extreme. A better offensive coach disguises tendencies (lower cost).
export function planKey(coach) {
  const q = coach ? coach.quality : 1;
  return TUNE.PLAN_KEY * (1.15 - 0.15 * q);   // 1★ 25 · 2★ 21.3 · 3★ 17.5
}
export function planEdge(lean, passEdge, runEdge, key = TUNE.PLAN_KEY) {
  const d = lean - 0.55;
  return 0.55 * passEdge + 0.45 * runEdge + TUNE.PLAN_GAIN * (d * (passEdge - runEdge) - key * d * d);
}
export function bestLean(passEdge, runEdge, key = TUNE.PLAN_KEY) {
  return Math.max(0.3, Math.min(0.75, 0.55 + (passEdge - runEdge) / (2 * key)));
}
// AI play-callers game-plan each opponent; better coaches read the matchup more sharply.
// Scheme identity still tugs the call (AIR throws, GROUND runs).
const SCHEME_LEAN = { AIR: 0.66, GROUND: 0.44, DEFENSE: 0.55, BALANCED: 0.55 };
export function aiLean(coach, passEdge, runEdge) {
  const q = coach ? coach.quality : 1;
  const read = [0, 0.4, 0.65, 0.9][q];
  const ideal = bestLean(passEdge, runEdge, planKey(coach));
  const lean = 0.55 + (ideal - 0.55) * read + ((SCHEME_LEAN[coach && coach.scheme] ?? 0.55) - 0.55) * 0.4;
  return Math.max(0.3, Math.min(0.75, lean));
}

// ---------------------------------------------------------------- weather & stadiums
// Domes never see weather. Cold-city teams live in it late season — and are built for it
// (small home run-game bonus in snow/freeze). Everyone else is warm/mild outdoor.
export const STADIUM = {
  dome: ["ARI", "ATL", "DAL", "DET", "HOU", "IND", "LV", "LAR", "LAC", "MIN", "NO"],
  cold: ["BUF", "GB", "CHI", "CLE", "DEN", "NE", "NYG", "NYJ", "PIT", "KC", "BAL", "CIN", "PHI", "WAS"],
};

// per-weather unit/kicking shifts (symmetric: both offenses suffer; run suffers least)
export const WEATHER_FX = {
  snow: { icon: "❄️", desc: "Snow", pass: -3.5, run: 1.0, kick: -0.10, to: 0.015 },
  cold: { icon: "🥶", desc: "Freezing", pass: -1.5, run: 0, kick: -0.04, to: 0 },
  rain: { icon: "🌧️", desc: "Rain", pass: -2.0, run: 0, kick: -0.05, to: 0.010 },
  wind: { icon: "💨", desc: "High winds", pass: -1.5, run: 0, kick: -0.09, to: 0 },
};

// deterministic per (seed, season, week, home): the forecast you see IS the game you get
export function gameWeather(seed, seasonNum, week, homeId) {
  if (STADIUM.dome.includes(homeId)) return null;
  let h = (seed ^ (seasonNum * 2654435761) ^ ((week + 1) * 40503)) >>> 0;
  for (const c of homeId) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  const r1 = (h % 1000) / 1000;
  const r2 = ((h >>> 10) % 1000) / 1000;
  const late = Math.max(0, Math.min(1, (week - 8) / 8)); // Nov→Jan ramp
  if (STADIUM.cold.includes(homeId) && late > 0) {
    if (r1 < 0.08 + 0.18 * late) return { type: "snow", ...WEATHER_FX.snow };
    if (r1 < 0.20 + 0.32 * late) return { type: "cold", ...WEATHER_FX.cold };
  }
  if (r2 < 0.10) return { type: "rain", ...WEATHER_FX.rain };
  if (r2 < 0.17) return { type: "wind", ...WEATHER_FX.wind };
  return null;
}

// individual matchups: a burner WR vs a slow CB, or an elite edge vs a turnstile tackle,
// creates a capped-but-real per-game edge — and the mismatch winner eats in the box score.
export function matchupEdges(offChart, defChart) {
  const wr1 = offChart.WR[0], cb1 = defChart.CB[0];
  const wrEdge = wr1 && cb1
    ? Math.max(-15, Math.min(15, (0.55 * attr(wr1, "speed") + 0.45 * attr(wr1, "route")) - attr(cb1, "coverage")))
    : 0;
  const protectors = offChart.OL.slice(0, 5).filter(p => p.injuredWeeks === 0);
  const weakOL = protectors.length ? protectors.reduce((w, p) => attr(p, "passBlock") < attr(w, "passBlock") ? p : w) : null;
  const rushers = defChart.DL.slice(0, 4).filter(p => p.injuredWeeks === 0);
  const topRusher = rushers.length ? rushers.reduce((b, p) => attr(p, "passRush") > attr(b, "passRush") ? p : b) : null;
  const rushEdge = topRusher && weakOL
    ? Math.max(-15, Math.min(15, attr(topRusher, "passRush") - attr(weakOL, "passBlock")))
    : 0;
  return { wrEdge, rushEdge, wr1, cb1, topRusher, weakOL };
}

// individual matchups nudge the passing unit every drive (capped): a burner WR1 vs a slow
// CB helps, a turnstile tackle vs an elite edge hurts. Shared by the sim, the AI play-callers
// and the OC's read so the "best mix" is the real one.
export function passMatchupAdj(mu) {
  const wrBoost = Math.max(-TUNE.MATCHUP_CAP, Math.min(TUNE.MATCHUP_CAP, mu.wrEdge * 0.13));
  const rushHit = Math.max(-TUNE.MATCHUP_CAP, Math.min(TUNE.MATCHUP_CAP, mu.rushEdge > 0 ? -mu.rushEdge * 0.16 : -mu.rushEdge * 0.06));
  return wrBoost + rushHit;
}

// ---------------------------------------------------------------- defensive focus ("key on a player")
// One weekly defensive choice (strategy.focus). Each takes something away and opens something else, and what
// it is worth depends on THIS opponent, so there is no always-right answer:
//   wr1 = double their top receiver: the bigger the drop-off behind him, the more it takes off their passing game; their run game gets a lighter box
//   qb  = spy the quarterback: takes away a runner's legs (worth nothing against a statue); one fewer man in coverage
//   run = stack the box: their run game suffers, their passing game gets single coverage
// Returns the shift applied to the OFFENSE being keyed on. No dice: a pure function of the depth chart.
export const FOCUS_KEYS = ["none", "wr1", "qb", "run"];
export function focusShift(focus, offChart) {
  const r = focusRaw(focus, offChart);
  return { pass: r.pass * TUNE.FOCUS_SCALE, run: r.run * TUNE.FOCUS_SCALE };
}
function focusRaw(focus, offChart) {
  if (focus === "wr1") {
    // worth the most against a true No. 1 with nobody behind him; against two good receivers the other one eats
    const ws = offChart.WR.filter(p => p.injuredWeeks === 0);
    const th = p => p ? 0.55 * attr(p, "speed") + 0.45 * attr(p, "route") : 70;
    const t1 = th(ws[0]), t2 = th(ws[1]);
    return { pass: 0.6 - Math.max(0, Math.min(3.4, (t1 - t2 - 4) * 0.22 + (t1 - 86) * 0.08)), run: 1.0 };   // the other receivers see single coverage (+0.6)
  }
  if (focus === "qb") {
    const q = offChart.QB[0];
    const mob = q ? ((q.attrs && q.attrs.mobility) || 55) : 55;
    const c = Math.max(0, Math.min(3.4, (mob - 70) * 0.13));   // a runner's legs hurt you on scrambles AND on broken pass plays
    return { pass: 0.9 - c * 0.5, run: -c * 0.6 };
  }
  if (focus === "run") return { pass: 1.3, run: -3.0 };
  return { pass: 0, run: 0 };
}

function drivePlan(rng, offUnits, defUnits, passLean, key) {
  // Returns probabilities for this drive given matchup edges and gameplan
  const passEdge = offUnits.offPass - defUnits.defPass;
  const runEdge = offUnits.offRun - defUnits.defRun;
  const raw = planEdge(passLean, passEdge, runEdge, key);
  const C = TUNE.EDGE_SOFTCAP;
  const blendedEdge = C ? C * Math.tanh(raw / C) : raw;
  const e = blendedEdge * TUNE.EDGE_SCALE;
  let td = TUNE.BASE_TD + e * 0.55;
  let fgAtt = TUNE.BASE_FG_ATT + e * 0.15;
  let to = TUNE.BASE_TO - e * 0.30;
  td = Math.max(0.06, Math.min(0.50, td));
  fgAtt = Math.max(0.10, Math.min(0.30, fgAtt));
  to = Math.max(0.04, Math.min(0.24, to));
  return { td, fgAtt, to, passEdge, runEdge };
}

function attributeDrive(rng, off, result, yards, chart, mu) {
  // Split drive yardage into pass/run and credit players.
  // 0.93 factor: drives include penalty yards/incompletions that don't credit anyone.
  const statYards = Math.round(yards * 0.93);
  const passShare = 0.56 + rng.f() * 0.2;
  const passYd = Math.round(statYards * passShare);
  const runYd = statYards - passYd;
  const qb = chart.QB[0]; const rbs = chart.RB; const wrs = chart.WR; const tes = chart.TE;
  if (qb) { qb.stats.passYd += passYd; }
  // Touch counting: catches/carries derive from CUMULATIVE season yards at a
  // realistic yards-per-touch rate, instead of "any yards this drive = a touch".
  // The old per-drive floor handed a receiver 1 catch for a 3-yard scrap on
  // nearly every drive — box scores showed 10+ catches for under 30 yards, and
  // team totals read like 50 pass attempts + 40 rushes a game (user report).
  // ceil(post/rate) - ceil(pre/rate) is deterministic (no rng draws) and
  // converges every player to ~rate yards per touch across a season — and a
  // player's FIRST yards always come with a touch (floor allowed "9 yds, 0 rec").
  const touches = (stats, key, got, rate) => {
    const pre = stats[key];
    stats[key] += got;
    return Math.ceil(Math.max(0, stats[key]) / rate) - Math.ceil(Math.max(0, pre) / rate);
  };
  // receivers — yds/catch grades by role: WR1s work downfield, slot guys and the
  // TE live short (a flat rate let a 2,100-yd mismatch monster rack up 180+ catches)
  const YPC = [13.5, 11, 9.5, 9];
  let remaining = passYd;
  const targets = [...wrs.slice(0, 3), ...tes.slice(0, 1)].filter(p => p && p.injuredWeeks === 0);
  for (let i = 0; i < targets.length && remaining > 0; i++) {
    // a mismatch WR1 sees more targets (edge 12 → ~+20% share), capped by the pie itself
    // ...unless the defense is keying on him (focus "wr1"): the ball goes elsewhere
    const mismatchBoost = (i === 0 ? ((mu && mu.wrEdge > 4) ? 1 + Math.min(0.15, mu.wrEdge * 0.010) : 1) * (off.keyed === "wr1" ? 0.78 : 1) : 1);
    // a receiver already past 1,600 yds gets bracketed: his share tapers (no rng draw — replay-safe)
    const bracket = targets[i].stats.recYd > 1600 ? Math.max(0.6, 1 - (targets[i].stats.recYd - 1600) / 1500) : 1;
    const share = i === targets.length - 1 ? remaining
      : Math.round(remaining * (0.42 - i * 0.07) * mismatchBoost * bracket * (0.7 + rng.f() * 0.6));
    const got = Math.max(0, Math.min(remaining, share));
    targets[i].stats.rec += touches(targets[i].stats, "recYd", got, YPC[Math.min(i, YPC.length - 1)]);
    remaining -= got;
  }
  // rushers — mobile QBs take a scramble share first (Lamar runs; Goff does not)
  const rb1 = rbs[0], rb2 = rbs[1];
  let rbYd = runYd;
  const qbMob = qb ? ((qb.attrs && qb.attrs.mobility) || 55) : 55;
  if (qb && qbMob > 68 && runYd > 0) {
    const share = Math.min(0.4, (qbMob - 68) / 75) * (off.keyed === "qb" ? 0.6 : 1); // mob 96 → ~37% of team rush yards (a spy takes some of it away)
    const qbYd = Math.round(runYd * share * (0.6 + rng.f() * 0.8));
    if (qbYd > 0) {
      qb.stats.car += touches(qb.stats, "rushYd", qbYd, 6.5);   // scrambles run long
      rbYd -= qbYd;
    }
  }
  if (rb1 && rb2) {
    const s1 = Math.round(rbYd * (0.62 + rng.f() * 0.2));
    rb1.stats.car += touches(rb1.stats, "rushYd", s1, 4.6);
    rb2.stats.car += touches(rb2.stats, "rushYd", rbYd - s1, 4.6);
  } else if (rb1) {
    rb1.stats.car += touches(rb1.stats, "rushYd", rbYd, 4.6);
  }
  // TD credit (returns scorer text for the drive log / ticker)
  if (result === "TD") {
    const playYd = rng.int(1, Math.max(2, Math.min(35, yards)));
    if (rng.chance(passShare)) {
      if (qb) qb.stats.passTD += 1;
      const t = targets.length ? targets[Math.floor(rng.f() * Math.min(3, targets.length))] : null;
      if (t) {
        t.stats.recTD += 1;
        t.stats.rec += 1; // a TD catch IS a reception
        return `${qb ? qb.name : "QB"} → ${t.name}, ${playYd}-yd TD pass`;
      }
      return qb ? `${qb.name} TD pass` : null;
    } else if (rb1 || (qb && qbMob > 68)) {
      let scorer;
      if (qb && qbMob > 68 && rng.chance(Math.min(0.35, (qbMob - 68) / 90))) scorer = qb;
      else scorer = (rng.chance(0.75) || !rb2) ? (rb1 || qb) : rb2;
      scorer.stats.rushTD += 1;
      scorer.stats.car += 1; // a TD run IS a carry
      return `${scorer.name}, ${playYd}-yd TD ${scorer === qb ? "scramble" : "run"}`;
    }
  }
  return null;
}

function attributeDefense(rng, chart, sacks, ints, star = null, bz = 0) {
  // healthy players only — a depth chart thinned by injuries could previously
  // credit tackles/sacks to a player who isn't dressed (stats with gp = 0)
  const fit = list => list.filter(p => p && p.injuredWeeks === 0);
  const dl = fit(chart.DL).slice(0, 4), lb = fit(chart.LB).slice(0, 3);
  // blitz-heavy: LBs come more often, and the best blitzer among them most of all
  const lbPool = bz > 0.05 && lb.length
    ? (() => { const s2 = [...lb].sort((a, b) => attr(b, "blitz") - attr(a, "blitz")); return [s2[0], ...s2]; })()
    : lb;
  for (let i = 0; i < sacks; i++) {
    // a mismatch edge rusher wins his rep more often (tuned: season leaders stay <26)
    const p = (star && star.injuredWeeks === 0 && rng.chance(0.16)) ? star
      : rng.chance(0.7 - Math.max(0, bz) * 0.8) ? rng.pick(dl.length ? dl : lbPool) : rng.pick(lbPool.length ? lbPool : dl);
    if (p) p.stats.sacks += 1;
  }
  const dbs = [...fit(chart.CB).slice(0, 3), ...fit(chart.S).slice(0, 2)];
  for (let i = 0; i < ints; i++) {
    const p = rng.pick(dbs.length ? dbs : lb);
    if (p) p.stats.defInts += 1;
  }
  for (const p of [...dl, ...lb, ...fit(chart.CB).slice(0, 2), ...fit(chart.S).slice(0, 2)]) {
    if (p) p.stats.tackles += rng.int(2, 7);
  }
}

// One game. teamA/teamB: {id, players, strategy:{passLean 0..1, aggression 0..1}}
// homeId: which team id is at home. Returns box score + drive log.
const BOX_KEYS = ["passYd", "passTD", "ints", "car", "rushYd", "rushTD", "rec", "recYd", "recTD",
  "tackles", "sacks", "defInts", "fgm", "fga"];

function applyCoach(units, coach, coachModsFn) {
  if (!coach || !coachModsFn) return;
  const m = coachModsFn(coach, units);
  units.offPass += m.offPass; units.offRun += m.offRun;
  units.defPass += m.defPass; units.defRun += m.defRun;
}

export function simGame(rng, teamA, teamB, homeId, coachModsFn, weather = null, hooks = null) {
  const ua = teamUnits(teamA.players), ub = teamUnits(teamB.players);
  applyCoach(ua, teamA.coach, coachModsFn);
  applyCoach(ub, teamB.coach, coachModsFn);
  if (weather) {
    // symmetric: the elements don't pick sides — but run-heavy rosters mind them less
    for (const u of [ua, ub]) { u.offPass += weather.pass; u.offRun += weather.run; }
    // cold-city home team in snow/freeze: they practice in this (small run edge)
    if ((weather.type === "snow" || weather.type === "cold") && STADIUM.cold.includes(homeId)) {
      (homeId === teamA.id ? ua : ub).offRun += 1.0;
    }
  }
  const chartA = depthChart(teamA.players), chartB = depthChart(teamB.players);
  // snapshot season stats so we can diff a per-game box score afterward (no rng consumed)
  const preSnap = new Map();
  for (const p of [...teamA.players, ...teamB.players]) {
    preSnap.set(p, BOX_KEYS.map(k => p.stats[k]));
  }
  const muA = matchupEdges(chartA, chartB); // A's offense vs B's defense
  const muB = matchupEdges(chartB, chartA);
  // BLITZ DIAL (defense gameplan, 0.5 = base four-man rush → zero effect). Payoff
  // scales with the blitzers themselves: LB blitz + DL passRush ratings.
  const blitzDial = t => ((t.strategy && t.strategy.defAggression != null) ? t.strategy.defAggression : 0.5) - 0.5;
  const blitzTalent = chart => {
    const lbs = chart.LB.slice(0, 3), dls = chart.DL.slice(0, 4);
    const a = lbs.length ? lbs.reduce((x, p) => x + attr(p, "blitz"), 0) / lbs.length : 70;
    const b = dls.length ? dls.reduce((x, p) => x + attr(p, "passRush"), 0) / dls.length : 70;
    return 0.55 * a + 0.45 * b;
  };
  const sides = [
    { t: teamA, u: ua, chart: chartA, mu: muA, score: 0, momentum: 0, drives: [], sacksFor: 0, intsFor: 0,
      bz: blitzDial(teamA), bzTal: blitzTalent(chartA) },
    { t: teamB, u: ub, chart: chartB, mu: muB, score: 0, momentum: 0, drives: [], sacksFor: 0, intsFor: 0,
      bz: blitzDial(teamB), bzTal: blitzTalent(chartB) },
  ];
  if (homeId === teamA.id) { ua.offPass += TUNE.HOME_EDGE / 2; ua.offRun += TUNE.HOME_EDGE / 2; }
  if (homeId === teamB.id) { ub.offPass += TUNE.HOME_EDGE / 2; ub.offRun += TUNE.HOME_EDGE / 2; }
  // TARGET ON YOUR BACK: playWeek flags a team facing an unbeaten 8-0+ opponent (bestShot) —
  // they bring their best game. Keeps 17-0 legendary without touching normal games.
  for (const [t, u] of [[teamA, ua], [teamB, ub]]) {
    if (t.bestShot) { u.offPass += TUNE.BEST_SHOT; u.offRun += TUNE.BEST_SHOT; u.defPass += TUNE.BEST_SHOT; u.defRun += TUNE.BEST_SHOT; }
    // DIFFICULTY (strategy.edge, set by the app for the human's team only): a flat tilt on all four units
    const ed = t.strategy && t.strategy.edge;
    if (ed) { u.offPass += ed; u.offRun += ed; u.defPass += ed; u.defRun += ed; }
  }
  // DEFENSIVE FOCUS: shifts the OTHER side's offense before anyone reads the matchup (an AI play-caller
  // adjusts its mix to what the defense is giving, as far as its coach can read it).
  for (const [side, opp] of [[sides[0], sides[1]], [sides[1], sides[0]]]) {
    const f = side.t.strategy && side.t.strategy.focus;
    if (f && f !== "none") {
      const sh = focusShift(f, opp.chart);
      opp.u.offPass += sh.pass; opp.u.offRun += sh.run; opp.keyed = f;
    }
  }
  // gameplan: the human's slider as set; AI play-callers (strategy.auto) read this matchup.
  // No rng draws here — replay determinism untouched.
  for (const side of sides) side.mAdj = passMatchupAdj(side.mu);
  for (const [side, opp] of [[sides[0], sides[1]], [sides[1], sides[0]]]) {
    const st = side.t.strategy;
    side.key = planKey(side.t.coach);
    side.lean = st && st.auto
      ? aiLean(side.t.coach, side.u.offPass + side.mAdj - opp.u.defPass, side.u.offRun - opp.u.defRun)
      : (st && st.passLean != null ? st.passLean : 0.55);
    // QB decision-making feeds the turnover column (75 = league-normal)
    const qb1 = side.chart.QB[0];
    side.toMul = Math.max(0.75, Math.min(1.25, 1 - ((qb1 ? attr(qb1, "decision") : 75) - 75) * TUNE.QB_TO));
  }

  const log = [];
  let scorerText = null;
  let stealNext = false;   // a recovered onside kick steals the opponent's next slot
  const totalDrives = TUNE.DRIVES_PER_TEAM * 2;
  // FIELD POSITION: where each side's NEXT drive starts (yards from own goal; 25 = touchback).
  // Turnovers hand the defense the ball AT THE SPOT — a pick near your goal line is a gift.
  const nextStart = [25, 25];
  for (let d = 0; d < totalDrives; d++) {
    const offIdx = d % 2, defIdx = 1 - offIdx;
    const off = sides[offIdx], def = sides[defIdx];
    const quarter = Math.min(4, 1 + Math.floor(d / (totalDrives / 4)));
    // 🧠 HALFTIME ADJUSTMENT (human's team, tied or behind at the half): one second-half tilt.
    //   open  = open it up: more touchdowns AND more giveaways on your drives
    //   house = send the house: more takeaways (as many as your blitzers are good) AND more big plays allowed
    //   mix   = fix the gameplan: your pass/run mix moves to the true best mix for this opponent
    //   stay  = nothing
    // Undecided = marked on the first second-half drive, no dice used, nothing changes.
    let halfAsk = null;
    if (hooks && d === totalDrives / 2) {
      const ui = sides[0].t.id === hooks.teamId ? 0 : 1, me = sides[ui], them = sides[1 - ui];
      const hd = me.score - them.score;
      if (hd <= 0 && hd >= -24) {
        const mix = bestLean(me.u.offPass + me.mAdj - them.u.defPass, me.u.offRun - them.u.defRun, me.key);
        const qbH = them.chart.QB[0];
        const ctxH = { drive: d, type: 'half', quarter: 3, diff: hd, us: me.score, them: them.score, lean: me.lean, mix,
          bzTal: Math.round(me.bzTal), qbDec: Math.round(qbH ? attr(qbH, "decision") : 75) };
        const decH = hooks.decide ? hooks.decide(ctxH) : null;
        if (!decH) halfAsk = ctxH;
        else if (decH === 'open') me.open = true;
        else if (decH === 'house') me.house = Math.max(0.4, Math.min(1.6, 1 + (me.bzTal - 78) / 12));
        else if (decH === 'mix') me.lean = mix;
      }
    }
    const passLean = off.lean;
    const start = nextStart[offIdx];
    nextStart[offIdx] = 25; // consumed; scores/normal exchanges reset below

    // momentum as temp rating shift + individual-matchup edges (capped havoc)
    const offU = { ...off.u,
      offPass: off.u.offPass + off.momentum + off.mAdj,
      offRun: off.u.offRun + off.momentum };
    const p = drivePlan(rng, offU, def.u, passLean, off.key);
    p.to = Math.max(0.03, p.to * off.toMul);
    // pressure mismatch also cooks up turnovers (strip sacks, hurried throws)
    if (off.mu.rushEdge > 5) p.to = Math.min(0.28, p.to + off.mu.rushEdge * 0.0028);
    // slick ball, numb hands: weather feeds the turnover column
    if (weather && weather.to) p.to = Math.min(0.28, p.to + weather.to);
    // BLITZ DIAL: heat cooks turnovers (amplified by blitzer talent); over-blitzing a
    // cool veteran QB gives up chunk TDs instead. Bend-don't-break runs it in reverse.
    if (def.bz !== 0) {
      const amp = Math.max(0.4, 1 + (def.bzTal - 76) / 25);
      p.to = Math.max(0.03, Math.min(0.30, p.to + def.bz * 0.115 * amp));
      const qb1 = off.chart.QB[0];
      const cool = qb1 ? Math.max(0, (attr(qb1, "decision") - 74) / 30) : 0;
      p.td = Math.max(0.04, Math.min(0.60, p.td + def.bz * (0.05 + cool * 0.12)));
    }

    if (off.open) { p.td = Math.min(0.60, p.td * TUNE.OPEN_TD); p.to = Math.min(0.30, p.to * TUNE.OPEN_TO); }
    if (def.house) { p.to = Math.min(0.30, p.to * (1 + TUNE.HOUSE_TO * def.house)); p.td = Math.min(0.60, p.td * TUNE.HOUSE_TD); }

    // SAFETY: pinned deep against a live pass rush, bad things happen (2 pts + free kick)
    if (start <= 8 && rng.chance(TUNE.SAFETY_BASE + (off.mu.rushEdge > 5 ? 0.03 : 0))) {
      def.score += 2;
      def.sacksFor += 1;
      nextStart[defIdx] = rng.int(45, 62); // free kick = great field position too
      const tackler = off.mu.rushEdge > 5 && def.mu ? null : null;
      log.push({ q: quarter, off: off.t.id, result: "SAFETY", points: 0, defPoints: 2,
        yards: 0, scorer: null, start, ask: halfAsk || undefined });
      continue;
    }
    // short field = easier points; backed up = harder (0.4% per yard off the 25)
    const fp = (start - 25) * TUNE.FIELD_POS_SCALE;
    p.td = Math.max(0.04, Math.min(0.60, p.td + fp));
    p.fgAtt = Math.max(0.06, Math.min(0.38, p.fgAtt + fp * 0.6));

    // clutch variance late in one-score games
    let variance = 1;
    if (quarter === 4 && Math.abs(sides[0].score - sides[1].score) <= 8) variance += TUNE.CLUTCH_Q4_VAR;

    // ---- END-GAME SITUATIONAL FOOTBALL (last 6 drive slots) ----
    const remaining = totalDrives - d; // includes this drive
    const diff = off.score - def.score;
    const lateGame = remaining <= 6;
    // 4TH-DOWN AGGRESSION (gameplan dial, 0..1, 0.5 = league-normal): riverboat coaches
    // convert punts into extended drives — or turnovers on downs. Conservatives punt more,
    // protect the ball, and leave points on the field. Late-game logic overrides this.
    const agg = ((off.t.strategy && off.t.strategy.aggression != null)
      ? off.t.strategy.aggression : 0.5) - 0.5;
    let gambled = false;
    if (!lateGame && agg !== 0) {
      const puntP = Math.max(0, 1 - (p.to + p.td + p.fgAtt));
      if (agg > 0) {
        p.td = Math.min(0.55, p.td + puntP * agg * 0.42);
        p.to = Math.min(0.28, p.to + puntP * agg * 0.34);
        gambled = true;
      } else {
        p.td *= 1 + agg * 0.25;   // fewer TDs...
        p.to *= 1 + agg * 0.50;   // ...but the ball stays safe
        p.fgAtt = Math.min(0.38, p.fgAtt - agg * 0.05); // settle for 3
      }
    }
    let hurry = false, milk = false, noPunt = false;
    // LIVE COACH'S CALL (user team, trailing, crunch time): the app can pause the
    // ticker here and let the human pick the branch. hooks null (or decide->null)
    // = the automatic policy below runs exactly as it always has.
    // ONSIDE recovery from the previous drive: the opponent's slot is consumed
    if (stealNext) {
      stealNext = false;
      log.push({ q: quarter, off: off.t.id, result: 'ONSIDE', points: 0, yards: 0, scorer: null, start });
      continue;
    }
    // (The 4th-down call is no longer asked here at the top of the drive: it is asked when the drive
    // actually stalls, with the real spot — see fourthDown() below.)
    let askInfo;
    if (lateGame && diff > 0 && remaining <= 2) {
      // victory formation: leading team with the ball late kneels it out
      if (remaining === 1 || rng.chance(0.6)) {
        log.push({ q: 4, off: off.t.id, result: "KNEEL", points: 0, yards: 0,
          scorer: null, start });
        break; // ballgame (kneels never GAIN yards)
      }
    }
    if (lateGame && diff < 0) {
      // trailing: hurry-up, and 4th downs are GO downs — punting is (mostly) off the table
      const deficit = -diff;
      const puntP = Math.max(0, 1 - (p.to + p.td + p.fgAtt));
      if (deficit >= 4) {
        // need a TD (or two): all-out aggression — converts or turns it over on downs
        p.td += puntP * 0.40; p.fgAtt += puntP * 0.15; p.to += puntP * 0.45;
        noPunt = true;
      } else {
        // a FG ties/wins: bleed toward the kick, keep some caution
        p.td += puntP * 0.15; p.fgAtt += puntP * 0.45; p.to += puntP * 0.15;
      }
      // FINAL possession while trailing: punting is surrender — never do it.
      // (User report: teams punted down 1-3 with almost no time left; the
      // deficit-1-3 branch above still left punt probability mass on the table.)
      if (remaining <= 2) noPunt = true;
      hurry = true;
    } else if (lateGame && diff > 0) {
      // leading: conservative, run-heavy, protect the ball, grind clock
      p.to *= 0.65; p.td *= 0.80;
      milk = true;
    }

    // 🧊 ICE THE KICKER declarations — the ask itself now lives INSIDE kickFG,
    // so it only ever fires when a field goal is actually being attempted.
    // (User report: "ice the kicker and the other team isn't even kicking" —
    // the old ask fired at the top of any late one-score drive, before anyone
    // knew whether the drive would end in a kick, a TD, or a punt.)
    let iced = false, askIce = null;
    // Kicker RANGE: nobody trots out the FG unit for a 67-yard prayer. Range
    // scales with the leg (kicker 70 → ~52 yds, 90 → ~57), and a desperate
    // crunch-time coach will try from a few yards deeper.
    const maxDist = Math.round(51 + (off.u.kicker - 70) * 0.25) + (hurry && remaining <= 2 ? 6 : 0);
    const minSpotFG = 117 - maxDist;   // shallowest field position that's still in range
    let roll = rng.f() * variance;
    // desperation: clutch variance must not leak the roll back into "punt"
    if (noPunt) roll = roll % (p.to + p.td + p.fgAtt);
    let result, points = 0, yards, conv = null;
    let downs = false;
    // One kick implementation for both paths that can end in a FG attempt
    // (the stall-in-range branch, and a "punt" that stalled inside range).
    const fgMakeP = (dist) => Math.max(0.3, Math.min(0.97,
      1.14 - dist * 0.0082 + (off.u.kicker - 75) * 0.006 + (weather ? weather.kick : 0)));
    const kickFG = (spot) => {
      spot = Math.min(97, spot);   // dist floor ~20 — chip shots read as chip shots
      const dist = 100 - spot + 17;
      // 🧊 ICE THE KICKER (defensive coach's call): asked HERE, when the FG unit
      // is actually trotting out and the kick ties or wins it. The decision
      // consumes no rng draw, and `iced` only multiplies the make probability,
      // so relocating the ask never changes the dice.
      if (hooks && hooks.teamId === def.t.id && lateGame && remaining <= 3 && diff >= -3 && diff <= 0) {
        const ctxI = { drive: d, type: 'ice', quarter, diff, remaining, start, dist, us: def.score, them: off.score };
        const decI = hooks.decide ? hooks.decide(ctxI) : null;
        if (!decI) askIce = ctxI;
        else if (decI === 'ice') iced = true;
      }
      const k = off.chart.K[0];
      const made = rng.chance(fgMakeP(dist) * (iced ? 0.85 : 1));
      if (k) { k.stats.fga += 1; if (made) k.stats.fgm += 1; }
      result = made ? "FG" : "FG-MISS"; points = made ? 3 : 0;
      scorerText = k ? `${k.name}, ${dist}-yd attempt` : null;
      if (!made) nextStart[defIdx] = Math.max(5, Math.min(95, 100 - spot)); // missed FG = spot of the kick
    };
    const scoreTD = () => {
      result = "TD";
      // 2-point decisions: classic chart, late game only (down 2/5/10/16 or up 1/4/12 after the 6)
      const lead6 = off.score + 6 - def.score;
      let ask2 = null;
      if (lateGame && [-2, -5, -10, -16, 1, 4, 12].includes(lead6)) {
        let tp = null;
        if (hooks && hooks.teamId === off.t.id) {
          const ctx2 = { drive: d, type: 'twopt', quarter, lead6, remaining, us: off.score + 6, them: def.score };
          tp = hooks.decide ? hooks.decide(ctx2) : null;
          if (!tp) ask2 = ctx2;
        }
        if (tp === 'kick') {
          if (rng.chance(0.96)) { points = 7; } else { points = 6; conv = "XM"; }
        } else if (rng.chance(0.48)) { points = 8; conv = "2G"; }
        else { points = 6; conv = "2F"; }
      } else if (rng.chance(0.96)) { points = 7; }
      else { points = 6; conv = "XM"; }
      if (ask2) askInfo = askInfo || ask2;
      yards = Math.max(1, 100 - start); // drive length IS the field you actually crossed
      off.momentum = Math.min(TUNE.MOMENTUM_MAX, off.momentum + 0.7);
    };
    const turnoverOnDowns = (sp) => {
      yards = sp - start;
      result = "TO"; downs = true;
      nextStart[defIdx] = Math.max(5, Math.min(95, 100 - sp));
      def.momentum = Math.min(TUNE.MOMENTUM_MAX, def.momentum + 1.1);
      off.momentum = Math.max(-TUNE.MOMENTUM_MAX, off.momentum - 0.8);
    };
    // 🏈 4TH-DOWN CALL (user's offense, 4th quarter, tight game): asked only when the drive has ALREADY
    // stalled, with the real spot. (User report: "TAKE THE POINTS" used to be a drive-long tilt asked before
    // the drive, so it could end in a touchdown or a punt.)
    //  - undecided: mark the moment and return false; the automatic policy runs untouched and no dice are used.
    //  - decided: the call is carried out for real. A kick always kicks, a punt always punts, going for it is
    //    one snap that converts or does not. These dice come after the point of divergence, so everything
    //    before the call still replays identically.
    let fourth = null;
    const fourthDown = (spotRaw) => {
      if (!(hooks && hooks.teamId === off.t.id && lateGame && quarter === 4 && diff >= -9 && diff <= 3)) return false;
      const spot = Math.max(1, Math.min(97, Math.round(spotRaw)));
      const dist = 100 - spot + 17;
      const toGo = Math.min(100 - spot, 1 + ((spot * 7 + d * 13 + off.score * 3 + def.score) % 6));   // 4th & 1-6, no dice
      const canKick = dist <= maxDist + 6;
      const canPunt = spot <= 65 && !(diff < 0 && remaining <= 2);   // punting on your last chance while behind is surrender
      if (!canKick && !canPunt) return false;                        // only one thing to do: not a decision
      const goP = Math.max(0.2, Math.min(0.8, 0.70 - 0.062 * (toGo - 1)));
      const ctx = { drive: d, type: '4th', quarter, diff, start, spot, toGo, dist, remaining, us: off.score, them: def.score,
        canKick, canPunt, kickPct: Math.round(fgMakeP(dist) * 100), goPct: Math.round(goP * 100) };
      const dec = hooks.decide ? hooks.decide(ctx) : null;
      if (!dec) { askInfo = ctx; return false; }
      const call = dec === 'kick' && canKick ? 'kick' : dec === 'punt' && canPunt ? 'punt' : 'go';
      fourth = { call, spot, toGo, dist };
      if (call === 'kick') {
        yards = Math.max(0, spot - start);
        kickFG(spot);
        fourth.good = result === "FG";
      } else if (call === 'punt') {
        yards = Math.max(0, spot - start);
        result = "PUNT";
        const landing = spot + 38 + rng.int(-8, 12);
        nextStart[defIdx] = landing >= 100 ? 20 : Math.max(2, 100 - landing);
        fourth.pin = nextStart[defIdx];
        off.momentum *= 0.6;
      } else if (rng.chance(goP)) {
        // moved the chains: the drive lives. Closer to the goal line = more likely to punch it in.
        fourth.good = true;
        const s2 = Math.min(99, spot + toGo + rng.int(0, 12));
        if (rng.chance(Math.max(0.3, Math.min(0.8, 0.40 + (s2 - 60) * 0.009)))) scoreTD();
        else {
          const s3 = Math.min(97, s2 + rng.int(0, 8));
          if (100 - s3 + 17 <= maxDist + 6) { yards = Math.max(0, s3 - start); kickFG(s3); }
          else if (diff < 0 && remaining <= 2) turnoverOnDowns(s3);   // last chance while behind: they keep going and fall short
          else {
            // the drive stalls again out of range: punt from the better spot the conversion bought
            yards = Math.max(0, s3 - start); result = "PUNT";
            const landing = s3 + 38 + rng.int(-8, 12);
            nextStart[defIdx] = landing >= 100 ? 20 : Math.max(2, 100 - landing);
            off.momentum *= 0.6;
          }
        }
      } else {
        fourth.good = false;
        turnoverOnDowns(spot);
      }
      return true;
    };
    if (roll < p.to) {
      result = "TO"; yards = Math.min(rng.int(3, 22), 99 - start);
      // defense takes over AT THE SPOT — turn it over deep in your own end and pay for it
      nextStart[defIdx] = Math.max(5, Math.min(95, 100 - (start + yards)));
      def.momentum = Math.min(TUNE.MOMENTUM_MAX, def.momentum + 1.1);
      off.momentum = Math.max(-TUNE.MOMENTUM_MAX, off.momentum - 0.8);
      // a gambler's giveaway is often a failed 4th down, not a pick
      downs = gambled && agg > 0 && rng.chance(Math.min(0.5, agg * 1.3));
      if (!downs && rng.chance(0.55)) { def.intsFor += 1; if (off.chart.QB[0]) off.chart.QB[0].stats.ints += 1; }
    } else if (roll < p.to + p.td) {
      scoreTD();
    } else if (roll < p.to + p.td + p.fgAtt) {
      // the drive stalls; where depends on where it started (a gift at the
      // opponent 6 stalls where it stands — never BEHIND its own start)
      const rawSpot = Math.min(Math.max(92, start), start + rng.int(25, 50));
      if (rawSpot >= minSpotFG - 5) {
        // in range — or close enough that the coach pushes to the EDGE of range
        // and lets the kicker rip one from the max (long tries miss plenty).
        const spot = Math.max(rawSpot, minSpotFG);
        if (!fourthDown(spot)) {
          yards = spot - start;
          kickFG(spot);
        }
      } else if (fourthDown(rawSpot)) {
        // the human made the call
      } else if (noPunt) {
        // way out of range but desperate: go for it on 4th — and come up short
        turnoverOnDowns(rawSpot);
      } else {
        // stalled well outside range: punt it away instead of attempting a bomb
        yards = rawSpot - start;
        result = "PUNT";
        const landing = rawSpot + 38 + rng.int(-8, 12);
        nextStart[defIdx] = landing >= 100 ? 20 : Math.max(2, 100 - landing);
        off.momentum *= 0.6;
      }
    } else {
      yards = Math.min(rng.int(5, 30), 99 - start);
      const spotP = start + yards;
      if (fourthDown(spotP)) {
        // the human made the call
      } else if (spotP >= minSpotFG) {
        // "punting" from inside field-goal range is not a thing — kick it instead.
        // (Short fields hit this: a turnover gift at the opponent 30 could
        // previously end in a punt into the end zone.)
        kickFG(spotP);
      } else {
        result = "PUNT";
        const landing = spotP + 38 + rng.int(-8, 12);
        nextStart[defIdx] = landing >= 100 ? 20 : Math.max(2, 100 - landing); // touchback or pinned
        off.momentum *= 0.6;
      }
    }
    off.score += points;
    // 🏈 ONSIDE KICK: just scored, still trailing, clock dying — steal a possession?
    // Only a made decision consumes a draw, and only from this point on (post-divergence).
    let onsideRes = null;
    // (asked only in the last three possessions: an onside kick with most of a quarter left was a wasted call)
    if (hooks && hooks.teamId === off.t.id && lateGame && points > 0 && remaining >= 2 && remaining <= 3 && (diff + points) < 0) {
      const ctxO = { drive: d, type: 'onside', quarter, diff: diff + points, remaining, us: off.score, them: def.score };
      const decO = hooks.decide ? hooks.decide(ctxO) : null;
      if (!decO) askInfo = askInfo || ctxO;
      else if (decO === 'onside') {
        if (rng.chance(0.18)) {
          // recovered: the RECOVERING team gets the short field on ITS next drive
          // (the opponent's consumed slot just logs the ONSIDE row)
          stealNext = true; nextStart[offIdx] = 45; onsideRes = 'win';
        }
        else { nextStart[defIdx] = Math.max(nextStart[defIdx], 55); onsideRes = 'lose'; }
      }
    }
    const tdText = attributeDrive(rng, off, result, yards, off.chart, off.mu);
    if (result === "TD") scorerText = tdText;
    if (result === "TO" || rng.chance(0.40 + def.bz * 0.5)) def.sacksFor += rng.chance(0.55 + def.bz * 0.3) ? 1 : 0;
    log.push({ q: quarter, off: off.t.id, result, points, yards, scorer: scorerText, start,
      hurry: hurry || undefined, milk: milk || undefined, conv: conv || undefined,
      downs: downs || undefined, ask: halfAsk || askInfo || askIce || undefined,
      iced: iced || undefined, onside: onsideRes || undefined, fourth: fourth || undefined });
    scorerText = null;
  }
  // defense stat attribution — the mismatch rusher (facing side's weak OL) eats first
  attributeDefense(rng, chartB, sides[1].sacksFor, sides[1].intsFor, muA.rushEdge > 5 ? muA.topRusher : null, sides[1].bz);
  attributeDefense(rng, chartA, sides[0].sacksFor, sides[0].intsFor, muB.rushEdge > 5 ? muB.topRusher : null, sides[0].bz);

  // game clock: assign each drive a duration (longer drives eat more clock), scale the
  // total to a 60-minute game, then stamp remaining time + quarter onto each log entry.
  {
    const durs = log.map(d => {
      if (d.result === "KNEEL") return 1.6;
      const base = 1.2 + d.yards * 0.045 + (d.result === "PUNT" ? 0.4 : 0);
      return base * (d.hurry ? 0.55 : d.milk ? 1.45 : 1);
    });
    const total = durs.reduce((a, b) => a + b, 0);
    let elapsed = 0;
    for (let i = 0; i < log.length; i++) {
      elapsed += durs[i] * (60 / total);
      const el = Math.min(59.99, elapsed);
      log[i].q = Math.min(4, Math.floor(el / 15) + 1);
      const remQ = 15 - (el % 15);
      const mm = Math.floor(remQ), ss = Math.floor((remQ - mm) * 60);
      log[i].clock = `${mm}:${String(ss).padStart(2, "0")}`;
    }
  }

  // overtime: sudden-ish decision by strength + luck
  if (sides[0].score === sides[1].score) {
    const edge = (ua.offPass + ua.offRun - ub.defPass - ub.defRun)
      - (ub.offPass + ub.offRun - ua.defPass - ua.defRun);
    const winA = rng.chance(0.5 + edge * 0.004);
    const otPts = rng.chance(0.5) ? 3 : 6;
    sides[winA ? 0 : 1].score += otPts;
    log.push({ q: 5, off: winA ? teamA.id : teamB.id, result: "OT-WIN", points: otPts, yards: 0 });
  }

  // injuries + games-played
  for (const side of sides) {
    const chart = side.chart;
    for (const pos of Object.keys(chart)) {
      // top-4 DL accrue tackles/sacks in attributeDefense — they must earn gp too,
      // or the season page shows the impossible "40 tackles, 0 games played"
      for (const p of chart[pos].slice(0, pos === "OL" ? 5 : pos === "DL" ? 4 : 3)) {
        if (p.injuredWeeks > 0) continue;
        p.stats.gp += 1;
        const risk = TUNE.INJURY_PER_GAME * (1.4 - p.durability / 100);
        // +1 compensates the same-week heal tick in playWeek — min injury now actually sits a game
        if (rng.chance(risk)) { p.injuredWeeks = rng.int(1, 8) + 1; p.newInjury = true; }
      }
    }
  }
  // per-game box score: diff vs pre-game snapshot, keep players who did something
  const box = { [teamA.id]: [], [teamB.id]: [] };
  for (const [team, side] of [[teamA, box[teamA.id]], [teamB, box[teamB.id]]]) {
    for (const p of team.players) {
      const pre = preSnap.get(p);
      const g = {};
      let any = false;
      BOX_KEYS.forEach((k, i) => {
        const d = p.stats[k] - pre[i];
        if (d !== 0) { g[k] = d; any = true; }
      });
      if (any) side.push({ name: p.name, pos: p.pos, g });
    }
  }

  return {
    scoreA: sides[0].score, scoreB: sides[1].score,
    winner: sides[0].score > sides[1].score ? teamA.id : teamB.id,
    log, box, weather,
  };
}
