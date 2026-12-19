// Coach's Call probe: what does each choice actually do to the drive it is made on?
//   node test/calls.probe.mjs [games]
// (4th down: asked when the drive has stalled; GO / KICK / PUNT are carried out literally.)
// For every marked moment it replays the SAME dice with each choice and tallies the outcome of that drive, checks that
// everything before the call is untouched, and compares the results with what the buttons promise.
import { makeRng } from "../src/rng.mjs";
import { buildLeague } from "../src/players.mjs";
import { simGame, TUNE } from "../src/sim.mjs";
for (const k of ["OPEN_TD", "OPEN_TO", "HOUSE_TO", "HOUSE_TD"]) if (process.env[k]) TUNE[k] = +process.env[k];   // tuning aid

const N = +process.argv[2] || 6000;
const base = JSON.stringify(buildLeague(makeRng(1212)));
const ids = Object.keys(JSON.parse(base));
let pass = 0, fail = 0; const check = (m, c, x = "") => { if (c) pass++; else { fail++; console.log("FAIL", m, x); } };
const play = (seed, A, B, me, decide) => { const lg = JSON.parse(base); return simGame(makeRng(seed), { id: A, players: lg[A] }, { id: B, players: lg[B] }, A, null, null, { teamId: me, decide: (ctx) => (ctx.type === "half" ? "stay" : decide(ctx)) }); };   // the halftime ask has its own section below
const tally = {}; const add = (k, r) => { const t = tally[k] || (tally[k] = { n: 0 }); t.n++; t[r] = (t[r] || 0) + 1; };
const CHOICES = { "4th": ["go", "kick", "punt"], twopt: ["go2", "kick"], onside: ["onside", "deep"], ice: ["ice", "hold"] };
let kickNotKick = 0, puntNotPunt = 0, goPunted = 0, failSpotBad = 0, kickPred = 0, kickMade = 0, kickN = 0, goPred = 0, goConv = 0, goN = 0, noChoice = 0, badCtx = 0, autoChanged = 0;
let onsideEarly = 0, iceDistBad = 0;
let prefixBad = 0, wrongDrive = 0, leftover = 0, moments = 0, fgWhenOutOfRange = 0, onsideFailSpotBad = 0, stealBad = 0;
for (let i = 0; i < N; i++) {
  const A = ids[i % ids.length], B = ids[(i * 7 + 9) % ids.length]; if (A === B) continue;
  const me = i % 2 ? A : B, seed = 500000 + i;
  const g0 = play(seed, A, B, me, () => null);
  const idx = g0.log.findIndex((d) => d.ask); if (idx < 0) continue;
  const ask = g0.log[idx].ask; moments++;
  if (ask.type === "4th") { if (!ask.canKick && !ask.canPunt) noChoice++; if (!(ask.quarter === 4 && ask.diff >= -9 && ask.diff <= 3 && ask.spot >= 1 && ask.spot <= 97 && ask.toGo >= 1 && ask.toGo <= 6 && ask.toGo <= 100 - ask.spot && g0.log[idx].off === me)) badCtx++;
    // marking a moment must not change the game: same result with no hooks at all
    const lg = JSON.parse(base); const plain = simGame(makeRng(seed), { id: A, players: lg[A] }, { id: B, players: lg[B] }, A, null, null, null); if (plain.scoreA !== g0.scoreA || plain.scoreB !== g0.scoreB || plain.log.length !== g0.log.length) autoChanged++; }
  for (const c of CHOICES[ask.type]) {
    if (ask.type === "4th" && ((c === "kick" && !ask.canKick) || (c === "punt" && !ask.canPunt))) continue;
    const g = play(seed, A, B, me, (ctx) => (ctx.drive === ask.drive && ctx.type === ask.type ? c : null));
    for (let j = 0; j < idx; j++) { const a = g0.log[j], b = g.log[j]; if (!b || a.result !== b.result || a.points !== b.points || a.off !== b.off || a.start !== b.start) { prefixBad++; break; } }
    const row = g.log[idx]; if (!row) { wrongDrive++; continue; }
    if (row.ask && row.ask.type === ask.type) leftover++;
    if (ask.type === "4th") { const f = row.fourth; if (row.off !== me || !f || f.call !== c || f.spot !== ask.spot) { wrongDrive++; continue; }
      add("4th:" + c, c === "go" ? (f.good ? "CONVERTED>" + row.result : "STOPPED") : row.result);
      if (c === "kick") { if (!/^FG/.test(row.result)) kickNotKick++; kickN++; kickPred += ask.kickPct / 100; if (row.result === "FG") kickMade++; if (100 - f.spot + 17 !== ask.dist) kickNotKick++; }
      if (c === "punt" && row.result !== "PUNT") puntNotPunt++;
      if (c === "go") { goN++; goPred += ask.goPct / 100; if (f.good) goConv++; if (row.result === "PUNT" && !f.good) goPunted++; const nxt = g.log[idx + 1];
        if (!f.good && (row.result !== "TO" || !row.downs || (nxt && nxt.q !== 5 && nxt.off !== me && nxt.start !== Math.max(5, Math.min(95, 100 - f.spot))))) failSpotBad++; } }
    if (ask.type === "twopt") { if (row.result !== "TD") wrongDrive++; add("twopt:" + c, row.points === 8 ? "GOOD(8)" : row.points === 7 ? "GOOD(7)" : "FAILED(6)"); }
    if (ask.type === "onside") { if (ask.remaining > 3) onsideEarly++; add("onside:" + c, row.onside || "none"); const nxt = g.log[idx + 1];
      if (c === "onside" && row.onside === "win" && nxt && nxt.result !== "ONSIDE") stealBad++;
      if (c === "onside" && row.onside === "lose" && nxt && nxt.off !== me && nxt.start < 55) onsideFailSpotBad++; }
    if (ask.type === "ice") { const m = /(\d+)-yd attempt/.exec(row.scorer || ""); if (!m || +m[1] !== ask.dist) iceDistBad++; if (row.off === me || !/^FG/.test(row.result)) wrongDrive++; add("ice:" + c, row.result); }
  }
}
// ---- HALFTIME ADJUSTMENT: asked when tied or behind at the half; one second-half tilt.
const H = { n: 0, prefixBad: 0, stayChanged: 0, notAsked: 0, leftover: 0, by: {} };
const raw = (seed, A, B, me, decide) => { const lg = JSON.parse(base); return simGame(makeRng(seed), { id: A, players: lg[A] }, { id: B, players: lg[B] }, A, null, null, me ? { teamId: me, decide } : null); };
const sc = (g, A, me) => (me === A ? g.scoreA - g.scoreB : g.scoreB - g.scoreA);
for (let i = 0; i < N; i++) {
  const A = ids[i % ids.length], B = ids[(i * 7 + 9) % ids.length]; if (A === B) continue;
  const me = i % 2 ? A : B, seed = 500000 + i;
  const g0 = raw(seed, A, B, me, () => null);
  const idx = g0.log.findIndex((d) => d.ask && d.ask.type === "half");
  let us = 0, them = 0; for (const d of g0.log.slice(0, 11)) { const mine = d.off === me; us += mine ? d.points : (d.defPoints || 0); them += mine ? (d.defPoints || 0) : d.points; }
  if (idx < 0) { if (us <= them && us - them >= -24 && g0.log.length > 11) H.notAsked++; continue; }
  const ask = g0.log[idx].ask; H.n++;
  if (ask.us !== us || ask.them !== them || ask.diff > 0) H.notAsked++;
  const plain = raw(seed, A, B, null);
  const bucket = ask.diff <= -10 ? "down 10+" : ask.diff < 0 ? "down 1-9" : "tied";
  for (const c of ["stay", "open", "house", "mix"]) {
    const g = raw(seed, A, B, me, (ctx) => (ctx.type === "half" ? c : null));
    for (let j = 0; j < idx; j++) { const a = g0.log[j], b = g.log[j]; if (!b || a.result !== b.result || a.points !== b.points || a.start !== b.start) { H.prefixBad++; break; } }
    if (g.log.some((d) => d.ask && d.ask.type === "half")) H.leftover++;
    if (c === "stay" && (g.scoreA !== plain.scoreA || g.scoreB !== plain.scoreB || g.log.length !== plain.log.length)) H.stayChanged++;
    const hk = ask.bzTal == null ? [] : ["blitzers " + (ask.bzTal >= 81 ? "81+" : ask.bzTal >= 76 ? "76-80" : "<76")];
    for (const k of ["all", bucket, ...(c === "house" || c === "stay" ? hk : [])]) { const t = H.by[k + ":" + c] || (H.by[k + ":" + c] = { n: 0, win: 0, margin: 0, pts: 0, to: 0, opp: 0 }); t.n++;
      t.win += sc(g, A, me) > 0 ? 1 : 0; t.margin += sc(g, A, me);
      for (const d of g.log.slice(idx)) { if (d.q === 5) continue; if (d.off === me) { t.pts += d.points; if (d.result === "TO") t.to++; } else t.opp += d.points; } }
  }
}
console.log(`\nhalftime adjustment: asked in ${H.n} of ${N} games`);
for (const k of Object.keys(H.by).sort()) { const t = H.by[k]; console.log("  " + k.padEnd(18), "n=" + String(t.n).padEnd(5), "win " + (100 * t.win / t.n).toFixed(1) + "%", " margin " + (t.margin / t.n).toFixed(2), " 2nd-half pts " + (t.pts / t.n).toFixed(2), " giveaways " + (t.to / t.n).toFixed(2), " allowed " + (t.opp / t.n).toFixed(2)); }
const hb = (k) => H.by[k] || { n: 1, win: 0, margin: 0, pts: 0, to: 0, opp: 0 }; const hw = (k) => hb(k).win / hb(k).n;
check("halftime: asked exactly when tied or behind (by 24 or fewer), with the real score", H.notAsked === 0, H.notAsked);
check("halftime: nothing in the first half changes", H.prefixBad === 0, H.prefixBad);
check("halftime: STICK TO THE PLAN is the same game as no call at all", H.stayChanged === 0, H.stayChanged);
check("halftime: a decided call is not asked again", H.leftover === 0, H.leftover);
check("halftime: OPEN IT UP scores more and gives it away more", hb("all:open").pts / hb("all:open").n > hb("all:stay").pts / hb("all:stay").n + 0.3 && hb("all:open").to > hb("all:stay").to * 1.1, "");
const hm = (k) => hb(k).margin / hb(k).n;
check("halftime: SEND THE HOUSE pays off more with strong blitzers than weak ones", hm("blitzers 81+:house") - hm("blitzers 81+:stay") > hm("blitzers <76:house") - hm("blitzers <76:stay"), "");
check("halftime: no choice is a must-pick (each within 5 points of win% of standing pat)", ["open", "house", "mix"].every((c) => Math.abs(hw("all:" + c) - hw("all:stay")) < 0.05), ["open", "house", "mix"].map((c) => c + " " + (100 * (hw("all:" + c) - hw("all:stay"))).toFixed(1)).join(", "));
check("halftime: OPEN IT UP is for when you are behind, not when it is tied", hw("down 10+:open") - hw("down 10+:stay") > hw("tied:open") - hw("tied:stay") && hw("down 1-9:open") - hw("down 1-9:stay") > hw("tied:open") - hw("tied:stay"), "");
const pct = (t, k) => (100 * (t[k] || 0) / t.n).toFixed(1) + "%";
console.log(`${moments} call moments in ${N} games\n`);
console.log(`kicks: ${(100 * kickMade / kickN).toFixed(1)}% made vs ${(100 * kickPred / kickN).toFixed(1)}% shown (n=${kickN});  4th downs: ${(100 * goConv / goN).toFixed(1)}% converted vs ${(100 * goPred / goN).toFixed(1)}% shown (n=${goN})\n`);
for (const k of Object.keys(tally).sort()) { const t = tally[k]; console.log(k.padEnd(24), "n=" + String(t.n).padEnd(6), Object.keys(t).filter((x) => x !== "n").sort().map((x) => x + " " + pct(t, x)).join("  ")); }
const T = (k) => tally[k] || { n: 1 }; const r = (k, x) => (T(k)[x] || 0) / T(k).n;
check("nothing before a call changes when the call is made", prefixBad === 0, prefixBad);
check("the call always lands on the drive it was asked about", wrongDrive === 0, wrongDrive);
check("a decided call is not asked again", leftover === 0, leftover);
check("marking a 4th-down moment never changes the game", autoChanged === 0, autoChanged);
check("every 4th-down call is a real choice in a sensible spot", noChoice === 0 && badCtx === 0, noChoice + "/" + badCtx);
check("KICK always kicks, from the spot and distance shown", kickNotKick === 0, kickNotKick);
check("PUNT always punts", puntNotPunt === 0, puntNotPunt);
check("GO FOR IT never punts on that 4th down (only later, after converting)", goPunted === 0, goPunted);
check("a failed 4th down hands them the ball right there", failSpotBad === 0, failSpotBad);
check("kicks are made as often as the button says", Math.abs(kickMade / kickN - kickPred / kickN) < 0.04, (100 * kickMade / kickN).toFixed(1) + "% made vs " + (100 * kickPred / kickN).toFixed(1) + "% shown, n=" + kickN);
check("4th downs convert as often as the button says", Math.abs(goConv / goN - goPred / goN) < 0.04, (100 * goConv / goN).toFixed(1) + "% vs " + (100 * goPred / goN).toFixed(1) + "% shown, n=" + goN);
check("two-point try converts about 48%", Math.abs(r("twopt:go2", "GOOD(8)") - 0.48) < 0.05, pct(T("twopt:go2"), "GOOD(8)"));
check("extra point converts about 96%", Math.abs(r("twopt:kick", "GOOD(7)") - 0.96) < 0.03, pct(T("twopt:kick"), "GOOD(7)"));
check("onside kicks are only offered in the last three possessions", onsideEarly === 0, onsideEarly);
check("onside kick recovers about 18%", Math.abs(r("onside:onside", "win") - 0.18) < 0.04, pct(T("onside:onside"), "win"));
check("a recovered onside kick takes the opponent's possession", stealBad === 0, stealBad);
check("a failed onside kick gives them the ball at midfield or better", onsideFailSpotBad === 0, onsideFailSpotBad);
check("the kick you are asked to ice is the distance announced", iceDistBad === 0, iceDistBad);
check("icing the kicker lowers the make rate", r("ice:ice", "FG") < r("ice:hold", "FG") - 0.03, pct(T("ice:ice"), "FG") + " vs " + pct(T("ice:hold"), "FG"));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
