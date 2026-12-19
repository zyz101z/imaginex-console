// Depth probe: difficulty levels and the weekly defensive focus, measured on the real sim.
//   node test/depth.probe.mjs [games]
// Difficulty: what the +/-2 rating edge is worth over a 17-game season.
// Focus: for every matchup, score each option with the same math the DC's read uses, then PLAY it and check that the
// option the math likes really allows fewer points, that the wrong one costs you, and that no option is always right.
import { makeRng } from "../src/rng.mjs";
import { buildLeague, teamUnits, depthChart } from "../src/players.mjs";
import { simGame, matchupEdges, passMatchupAdj, planEdge, planKey, aiLean, focusShift, TUNE } from "../src/sim.mjs";

const N = +process.argv[2] || 8000;
const base = JSON.stringify(buildLeague(makeRng(1212)));
const ids = Object.keys(JSON.parse(base));
let pass = 0, fail = 0; const check = (m, c, x = "") => { if (c) pass++; else { fail++; console.log("FAIL", m, x); } };
const AUTO = { passLean: 0.55, aggression: 0.5, defAggression: 0.5, auto: true };
const game = (seed, A, B, me, strat) => { const lg = JSON.parse(base);
  const r = simGame(makeRng(seed), { id: A, players: lg[A], strategy: me === A ? strat : AUTO }, { id: B, players: lg[B], strategy: me === B ? strat : AUTO }, A);
  return me === A ? { us: r.scoreA, them: r.scoreB } : { us: r.scoreB, them: r.scoreA }; };

// ---- difficulty
const D = {};
for (const e of [-2, 0, 2]) { let w = 0, n = 0;
  for (let i = 0; i < N / 2; i++) { const A = ids[i % ids.length], B = ids[(i * 7 + 9) % ids.length]; if (A === B) continue;
    for (const me of [A, B]) {   // every pairing from both benches, so "average team" really is average
      const lg = JSON.parse(base), st = { passLean: 0.55, aggression: 0.5, defAggression: 0.5 };
      const r = simGame(makeRng(700000 + i), { id: A, players: lg[A], strategy: me === A ? { ...st, edge: e } : st }, { id: B, players: lg[B], strategy: me === B ? { ...st, edge: e } : st }, A);
      n++; if ((me === A) === (r.scoreA > r.scoreB)) w++; } }
  D[e] = w / n; }
console.log(`difficulty: wins per 17 games for an average team: Legend ${(17 * D[-2]).toFixed(2)} · Pro ${(17 * D[0]).toFixed(2)} · Rookie ${(17 * D[2]).toFixed(2)}`);
check("Pro is a coin flip for an average team (the old game)", Math.abs(D[0] - 0.5) < 0.02, D[0].toFixed(3));
check("Rookie is worth about 1 to 2 extra wins a season", 17 * (D[2] - D[0]) > 0.8 && 17 * (D[2] - D[0]) < 2.2, (17 * (D[2] - D[0])).toFixed(2));
check("Legend costs about 1 to 2 wins a season", 17 * (D[0] - D[-2]) > 0.8 && 17 * (D[0] - D[-2]) < 2.2, (17 * (D[0] - D[-2])).toFixed(2));

// ---- focus
const FO = ["none", "wr1", "qb", "run"];
const truth = (A, B, me) => { const lg = JSON.parse(base); const opp = me === A ? B : A;
  const mu = teamUnits(lg[me]), ou = teamUnits(lg[opp]), mc = depthChart(lg[me]), oc = depthChart(lg[opp]);
  const h = opp === A ? TUNE.HOME_EDGE / 2 : 0;
  const pE = ou.offPass + h + passMatchupAdj(matchupEdges(oc, mc)) - mu.defPass, rE = ou.offRun + h - mu.defRun;
  const at = (f) => { const sh = focusShift(f, oc); return planEdge(aiLean(null, pE + sh.pass, rE + sh.run), pE + sh.pass, rE + sh.run, planKey(null)); };
  const b = at("none"); const v = {}; for (const f of FO) v[f] = b - at(f); return v; };
const F = { best: { n: 0, w: 0, pa: 0 }, worst: { n: 0, w: 0, pa: 0 } }; for (const f of FO) F[f] = { n: 0, w: 0, pa: 0 };
const bestCount = { none: 0, wr1: 0, qb: 0, run: 0 }; let sameAsOld = 0, gainSum = 0, lossSum = 0, m = 0;
const REP = 6;   // each matchup is played several times so the small edges show through the dice
const pairs = Math.floor(N / REP);
for (let i = 0; i < pairs; i++) {
  const A = ids[i % ids.length], B = ids[(i * 11 + 5) % ids.length]; if (A === B) continue; const me = i % 2 ? A : B;
  const v = truth(A, B, me); const order = [...FO].sort((a, b) => v[b] - v[a]); const best = order[0], worst = order[3];
  bestCount[best]++; gainSum += v[best]; lossSum += v[worst]; m++;
  for (let r = 0; r < REP; r++) { const seed = 900000 + i * 31 + r;
    for (const f of FO) { const g = game(seed, A, B, me, { passLean: 0.55, aggression: 0.5, defAggression: 0.5, focus: f });
      const add = (k) => { F[k].n++; F[k].pa += g.them; if (g.us > g.them) F[k].w++; };
      add(f); if (f === best) add("best"); if (f === worst) add("worst");
      if (f === "none" && r === 0) { const old = game(seed, A, B, me, { passLean: 0.55, aggression: 0.5, defAggression: 0.5 }); if (old.us === g.us && old.them === g.them) sameAsOld++; } } }
}
for (const k of [...FO, "best", "worst"]) console.log(`focus ${k.padEnd(6)} win ${(100 * F[k].w / F[k].n).toFixed(1)}%  points allowed ${(F[k].pa / F[k].n).toFixed(2)}`);
console.log(`best option by matchup: ${FO.map((f) => f + " " + (100 * bestCount[f] / m).toFixed(0) + "%").join(" · ")}; the right call is worth ${(gainSum / m).toFixed(2)} rating pts on average, the wrong one costs ${(-lossSum / m).toFixed(2)}`);
const pa = (k) => F[k].pa / F[k].n, wp = (k) => F[k].w / F[k].n;
check("Base defense is exactly the old game", sameAsOld === m, sameAsOld + "/" + m);
check("the option the read likes allows fewer points than base defense", pa("best") < pa("none") - 0.15, (pa("none") - pa("best")).toFixed(2));
check("the wrong option allows more points than base defense", pa("worst") > pa("none") + 0.15, (pa("worst") - pa("none")).toFixed(2));
check("no single focus beats base defense across the board by much (it has to be picked per opponent)", ["wr1", "qb", "run"].every((f) => pa(f) > pa("best") + 0.05), ["wr1", "qb", "run"].map((f) => f + " " + (pa("none") - pa(f)).toFixed(2)).join(", "));
check("at least three different answers are each right in 10%+ of matchups", FO.filter((f) => bestCount[f] / m >= 0.10).length >= 3, JSON.stringify(bestCount));
check("the right call is worth under a win a season (a lever, not a cheat code)", 17 * (wp("best") - wp("none")) < 1.0 && wp("best") > wp("none"), (17 * (wp("best") - wp("none"))).toFixed(2));
// ---- trades: team needs and the trade block
{ const { teamNeeds, tradeFit, genBlockOffers, playerValue, evalTrade, freshPicks, legalAfterLoss, PICK_VALUE, FUTURE_DISCOUNT, ROSTER_MAX } = await import("../src/gm.mjs");
  const lg = JSON.parse(base); const picks = freshPicks(), fut = freshPicks();
  let needTeams = 0, fitUp = 0, fitDown = 0, fitBad = 0, offers = 0, players = 0, noStart = 0, outOfBand = 0, badAsset = 0, tooMany = 0, notRepeatable = 0, withNeed = 0, needPays = 0, needN = 0, bookN = 0, bookPays = 0, scaled = 0, scaledN = 0;
  for (const id of ids) { const nd = teamNeeds(lg[id]); if (nd.length) needTeams++; if (nd.some((n, i) => i && n.ovr < nd[i - 1].ovr)) fitBad++; }
  for (const me of ids) {
    const mine = [...lg[me]].filter((p) => p.injuredWeeks === 0).sort((a, b) => b.ovr - a.ovr).slice(0, 14);
    for (const p of mine) { players++;
      for (const t of ids) { if (t === me) continue; const f = tradeFit(lg[t], p); if (f.mult > 1.25 || f.mult < 0.9 || (f.mult > 1 && !(f.need && f.gain > 0)) || (f.mult < 1 && f.gain > -4)) fitBad++; if (f.mult > 1) fitUp++; if (f.mult < 1) fitDown++; }
      const seed = 4242 + p.id; const os = genBlockOffers(makeRng(seed), lg, picks, fut, me, p.id);
      if (JSON.stringify(os) !== JSON.stringify(genBlockOffers(makeRng(seed), lg, picks, fut, me, p.id))) notRepeatable++;
      if (os.length > 3) tooMany++;
      const hi = genBlockOffers(makeRng(seed), lg, picks, fut, me, p.id, { factor: 1.3 }), sum = (a) => a.reduce((x, o) => x + o.value, 0);
      if (os.length && hi.length) { scaledN++; if (sum(hi) / hi.length > sum(os) / os.length) scaled++; }
      for (const o of os) { offers++; const book = playerValue(p), f = tradeFit(lg[o.from], p);
        if (f.gain <= 0) noStart++;
        if (o.value < book * 0.6 || o.value > book * 1.4) outOfBand++;
        if (o.need) { withNeed++; needN++; needPays += o.value / book; } else { bookN++; bookPays += o.value / book; }
        const val = o.giveIds.reduce((x, pid) => { const g = lg[o.from].find((y) => y.id === pid); if (!g) badAsset++; return x + (g ? playerValue(g) : 0); }, 0)
          + o.givePicks.reduce((x, r) => x + PICK_VALUE[r], 0) + o.giveFPicks.reduce((x, r) => x + PICK_VALUE[r] * FUTURE_DISCOUNT, 0);
        if (Math.abs(val - o.value) > 1) badAsset++;
        if (!legalAfterLoss(lg[o.from], o.giveIds) || new Set(o.givePicks).size !== o.givePicks.length || o.givePicks.length + o.giveFPicks.length > 3) badAsset++;
        if (lg[o.from].length >= ROSTER_MAX) badAsset++; } } }
  console.log(`trades: ${needTeams}/32 teams have a need; ${offers} bids on ${players} shopped players (${(offers / players).toFixed(2)} each); bids average ${(100 * needPays / Math.max(1, needN)).toFixed(0)}% of book from teams that need the position, ${(100 * bookPays / Math.max(1, bookN)).toFixed(0)}% from teams that do not`);
  check("most teams have at least one need, listed worst first", needTeams >= 20 && fitBad === 0, needTeams + " / " + fitBad);
  check("a player is worth more only to a team he fills a need for, and less only as depth", fitBad === 0 && fitUp > 0 && fitDown > 0, [fitBad, fitUp, fitDown].join("/"));
  check("trade block: never more than three bids, and looking again gives the same bids", tooMany === 0 && notRepeatable === 0, tooMany + "/" + notRepeatable);
  check("trade block: bids only come from teams he would start for", noStart === 0, noStart);
  check("trade block: every bid is made of real assets worth what it says, and leaves the bidder a legal roster", badAsset === 0, badAsset);
  check("trade block: bids land between 60% and 140% of book value", outOfBand === 0, outOfBand);
  check("trade block: teams that need the position bid more", needN > 20 && bookN > 20 && needPays / needN > bookPays / bookN + 0.03, (needPays / needN).toFixed(2) + " vs " + (bookPays / bookN).toFixed(2));
  check("trade block: a good share of solid players draw at least one bid", offers / players > 0.6, (offers / players).toFixed(2));
  check("trade block: the difficulty factor moves the bids", scaled / Math.max(1, scaledN) > 0.9, scaled + "/" + scaledN);
  // needs in a proposal: the same package is worth more to a team that needs the player
  let moreToNeedy = 0, pairsN = 0;
  for (const me of ids) { const p = [...lg[me]].sort((a, b) => b.ovr - a.ovr)[3];
    const fits = ids.filter((t) => t !== me).map((t) => ({ t, m: tradeFit(lg[t], p).mult })); const up = fits.find((f) => f.m > 1.05), flat = fits.find((f) => f.m === 1);
    if (!up || !flat) continue; pairsN++;
    const ev = (t) => evalTrade(lg, picks, me, t, { players: [p.id], picks: [], fpicks: [] }, { players: [], picks: [{ round: 1, from: t }], fpicks: [] }, 1, { needs: true }).getVal;
    if (ev(up.t) > ev(flat.t)) moreToNeedy++; }
  check("a proposal is worth more to a team that needs the player", pairsN > 10 && moreToNeedy === pairsN, moreToNeedy + "/" + pairsN);
}
console.log(`\n=== depth probe: ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
