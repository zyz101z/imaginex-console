// Gridiron GM — P1 browser app: pick team, advance through a season, watch your games
// on a ~30s drive ticker, standings/roster/leaders/schedule views, localStorage saves.
import { makeRng } from "./rng.mjs";
import { buildLeague, emptyStats, depthChart, teamUnits, TEMPLATE, ATTR_DEFS, attr, ensureAttrs, bumpNextId } from "./players.mjs";
import { simGame, matchupEdges, gameWeather, STADIUM, TUNE, planKey, bestLean, passMatchupAdj, planEdge, aiLean, focusShift } from "./sim.mjs";
import { makeSchedule, emptyStandings, playWeek, simPlayoffs, seeds, nextPlayoffRound, replayUserGame } from "./season.mjs";
import { TEAMS, TEAM_BY_ID } from "./data_teams.mjs";
import { sfx, playDrive, setMuted, isMuted, startCrowd, stopCrowd, playMusic, stopMusic, setDuck } from "./sfx.mjs";
import { ensureContracts, ageAndRetire, expireContracts, aiResign, aiFreeAgencyRound,
  genDraftClass, draftOrder, aiPick, rookieContract, fillMinimums, payroll, capRoom,
  faAsking, resyncDraftSlots,
  cutPlayer, contractFor, CAP_LIMIT, ROSTER_MAX,
  archiveSeasonStats, computeAwards, computeAllPro, statLine, careerTotals,
  SCHEMES, genCoach, coachFit, coachMods, playerValue, PICK_VALUE,
  evalTrade, execTrade, freshPicks, legalAfterLoss, applyTraining, scoutProspect,
  genAIOffer, updateRecords, RECORD_KEYS, hofScore, seedStreetFA, teamNeeds, tradeFit, genBlockOffers, FUTURE_DISCOUNT } from "./gm.mjs";

const SAVE_KEY = "gridiron_gm_save_v1";          // slot 1 keeps the legacy key so existing dynasties survive
const SLOT_KEY = "gridiron_gm_slot";              // which of the 3 slots is active
const SLOT_COUNT = 3;
function slotKeyFor(n) { return n === 1 ? SAVE_KEY : `${SAVE_KEY}_s${n}`; }
function activeSlot() { const n = parseInt(localStorage.getItem(SLOT_KEY) || "1", 10); return n >= 1 && n <= SLOT_COUNT ? n : 1; }
function slotKey() { return slotKeyFor(activeSlot()); }
function slotSummary(n) {
  try {
    const raw = localStorage.getItem(slotKeyFor(n)); if (!raw) return null;
    const g = JSON.parse(raw); const st = g.standings && g.standings[g.teamId];
    return { teamId: g.teamId, season: g.seasonNum, week: g.week, phase: g.phase, record: st ? `${st.w}-${st.l}` : "", titles: (g.history || []).filter(h => h.champ === g.teamId).length,
      seasons: (g.history || []).length, score: dynastyScoreOf(g), savedAt: g.savedAt || 0, fired: g.phase === "fired" };
  } catch (e) { return null; }
}
const $ = sel => document.querySelector(sel);

let S = null; // game state

// ---------------------------------------------------------------- difficulty
// One setting, six dials. Pro = the game exactly as it was before difficulty existed (and what old saves load as).
//   edge  = rating points added to all four of YOUR units in every game (sim: strategy.edge)
//   trade = multiplier on what a rival GM demands from you;  offer = multiplier on what rivals bid for your players
//   fog   = how blurry your coordinators' weekly reads are;   sec = how hard a bad season hits job security
//   scout = scout points per week;                            mult = Dynasty Score multiplier for seasons played on it
const DIFFS = {
  rookie: { rank: 0, name: "Rookie", icon: "🟢", edge: 2, trade: 0.93, offer: 1.06, fog: 0.5, sec: 0.6, scout: 3, mult: 0.75,
    blurb: "Your team plays a little above its ratings, rival GMs go easier on you in trades, your staff reads opponents clearly, and the owner is patient. Dynasty Score ×0.75." },
  pro: { rank: 1, name: "Pro", icon: "🔵", edge: 0, trade: 1, offer: 1, fog: 1, sec: 1, scout: 2, mult: 1,
    blurb: "The standard game." },
  legend: { rank: 2, name: "Legend", icon: "🔴", edge: -2, trade: 1.08, offer: 0.94, fog: 1.5, sec: 1.35, scout: 1, mult: 1.5,
    blurb: "Opponents play you tougher, rival GMs squeeze you in trades, your staff's reads are foggier, scouting is thinner, and the owner has no patience. Dynasty Score ×1.5." },
};
const diffKey = (g = S) => (g && DIFFS[g.diff]) ? g.diff : "pro";
const DIFF = () => DIFFS[diffKey()];
function setDifficulty(k) {
  if (!DIFFS[k] || k === diffKey()) return;
  // a season scores at the EASIEST level it was played on, so dropping down for a week cannot be hidden
  const low = DIFFS[S.diffLow] ? S.diffLow : diffKey();
  S.diffLow = DIFFS[k].rank < DIFFS[low].rank ? k : low;
  S.diff = k;
  save(); render();
}

// ---------------------------------------------------------------- state
function newFranchise(teamId, capMode, diff = "pro") {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const rng = makeRng(seed);
  S = {
    teamId, seed, capMode: capMode || "strict", seasonNum: 1, week: 0,
    phase: "season", // season | postseason | offseason | freeagency | draft
    league: buildLeague(rng),
    schedule: makeSchedule(rng, 1),
    standings: emptyStandings(),
    lastResults: [], bracket: null, history: [],
    deadMoney: {}, fa: null, draft: null,
    news: [], security: 60, goal: null, hof: [], lastAwards: null,
    strategy: { passLean: 0.55, aggression: 0.5, defAggression: 0.5, focus: "none" },
    coaches: {}, picks: null, coachMarket: [], tradeUI: null,
    rngTick: 1000,
    diff: DIFFS[diff] ? diff : "pro", diffLow: DIFFS[diff] ? diff : "pro", block: [],
  };
  for (const t of TEAMS) S.coaches[t.id] = genCoach(rng);
  S.picks = freshPicks();
  S.futurePicks = freshPicks();
  S.training = [];
  S.scoutPts = 10;
  S.nextClass = genDraftClass(rng);
  ensureContracts(rng, S.league);
  S.streetFA = seedStreetFA(rng);   // season 1 opens with a real street market
  setOwnerGoal();
  save();
}

// owner expectation scales with roster strength (recomputed each season)
function setOwnerGoal() {
  const rank = [...TEAMS].map(t => {
    const u = teamUnits(S.league[t.id]);
    return { id: t.id, v: (u.offPass + u.offRun + u.defPass + u.defRun) / 4 };
  }).sort((a, b) => b.v - a.v).findIndex(x => x.id === S.teamId) + 1;
  if (rank <= 8) S.goal = { text: "Contend: win 11+ games", minWins: 11 };
  else if (rank <= 20) S.goal = { text: "Make a push: win 9+ games", minWins: 9 };
  else S.goal = { text: "Show progress: win 6+ games", minWins: 6 };
}

// ---- Dynasty Score (ImagineX leaderboard) ----
// 10 per regular-season win + 100 per season completed + 150 per playoff appearance + 500 per Gridiron Bowl title,
// summed over the franchise's history. Posted to the console after every season (and on firing).
export function dynastyScore(history = S && S.history || []) { return dynastyScoreOf({ teamId: S.teamId, history }); }
function dynastyScoreOf(g) {
  let sc = 0;
  // each season counts at the difficulty it was played on (seasons from before difficulty existed = Pro, ×1)
  for (const h of (g.history || [])) { sc += (100 + 10 * (parseInt(h.record, 10) || 0) + (h.playoffs ? 150 : 0) + (h.champ === g.teamId ? 500 : 0)) * (DIFFS[h.diff] || DIFFS.pro).mult; }
  return Math.round(sc);
}
function postDynastyScore() {
  try {
    const score = dynastyScore();
    if (score > 0 && window.parent && window.parent !== window)
      window.parent.postMessage({ type: "imaginex-score", gameId: "gridiron-gm", score, nickname: "Coach" }, "*");
  } catch (e) { /* standalone (not in the console) */ }
}
function save() {
  try { S.savedAt = Date.now(); localStorage.setItem(slotKey(), JSON.stringify(S)); } catch (e) { /* full */ }
}
function load() {
  try {
    const raw = localStorage.getItem(slotKey());
    if (raw) {
      S = JSON.parse(raw);
      // migrate pre-P2 saves
      if (!S.capMode) S.capMode = "strict";
      if (!S.deadMoney) S.deadMoney = {};
      if (!S.news) S.news = [];
      if (S.security == null) S.security = 60;
      if (!S.hof) S.hof = [];
      if (!S.strategy) S.strategy = { passLean: 0.55 };
      if (!S.coaches || !Object.keys(S.coaches).length) {
        S.coaches = {};
        const crng = makeRng((S.seed ^ 0xc0ac4) >>> 0);
        for (const t of TEAMS) S.coaches[t.id] = genCoach(crng);
      }
      if (!S.picks) S.picks = freshPicks();
      if (!S.futurePicks) S.futurePicks = freshPicks();
      if (S.strategy.aggression == null) S.strategy.aggression = 0.5;
      if (S.strategy.defAggression == null) S.strategy.defAggression = 0.5;
      if (!S.strategy.focus) S.strategy.focus = "none";
      if (!DIFFS[S.diff]) S.diff = "pro";
      if (!DIFFS[S.diffLow]) S.diffLow = S.diff;
      if (!Array.isArray(S.block)) S.block = [];
      if (S.draft && S.draft.order && !S.draft.slots) S.draft = null; // abandon mid-draft pre-P3b saves
      ensureAttrs(makeRng((S.seed ^ 0xa77) >>> 0), S.league);
      if (!S.training) S.training = [];
      if (S.scoutPts == null) S.scoutPts = 10;
      if (!S.nextClass) S.nextClass = genDraftClass(makeRng((S.seed ^ 0xdc1) >>> 0));
      // prevent id collisions between loaded players and future generated ones
      let maxId = 0;
      for (const roster of Object.values(S.league)) for (const p of roster) maxId = Math.max(maxId, p.id);
      for (const p of (S.nextClass || [])) maxId = Math.max(maxId, p.id);
      for (const p of ((S.fa && S.fa.pool) || [])) maxId = Math.max(maxId, p.id);
      for (const p of ((S.draft && S.draft.prospects) || [])) maxId = Math.max(maxId, p.id);
      bumpNextId(maxId);
      if (S.muted) setMuted(true);
      if (!S.streetFA) S.streetFA = [];
      // migrate: season-1 saves from before the launch street pool existed
      if (S.seasonNum === 1 && !S.fa && !S.streetFA.length) {
        S.streetFA = seedStreetFA(makeRng((S.seed ^ 0x5fa) >>> 0));
      }
      if (!S.records) S.records = {};
      if (S.fa && S.fa.pool) ensureAttrs(makeRng((S.seed ^ 0xa78) >>> 0), { pool: S.fa.pool });
      ensureContracts(makeRng((S.seed ^ 0x5eed) >>> 0), S.league);
      return true;
    }
  } catch (e) {}
  return false;
}
function weekRng() {
  S.rngTick += 1;
  return makeRng((S.seed + S.seasonNum * 977 + S.rngTick * 7919) >>> 0);
}

// ---------------------------------------------------------------- helpers
const teamName = id => `${TEAM_BY_ID[id].city} ${TEAM_BY_ID[id].name}`;
const rec = id => { const s = S.standings[id]; return `${s.w}-${s.l}${s.t ? "-" + s.t : ""}`; };

function chip(id) {
  const t = TEAM_BY_ID[id];
  return `<span class="chip" style="background:${t.color};border-color:${t.color2}">` +
    `<img src="${logoUrl(id)}" width="14" height="14" onerror="this.style.display='none'" alt="">${id}</span>`;
}

// Real team logos via ESPN's public CDN (personal-use app; graceful fallback to color chip
// if offline). Full visual pass deferred to P4 per user.
function logoUrl(id) {
  const espn = id === "WAS" ? "wsh" : id.toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/nfl/500/${espn}.png`;
}
function logo(id, size = 22) {
  return `<img class="logo" src="${logoUrl(id)}" width="${size}" height="${size}" onerror="this.style.display='none'" alt="">`;
}

// ---------------------------------------------------------------- views
function renderTop() {
  const phaseTxt = S.phase === "season" ? `Season ${S.seasonNum} — Week ${S.week + 1}/18`
    : S.phase === "postseason" ? `Season ${S.seasonNum} — ${S.playoffs ? PLAYOFF_STAGES[S.playoffs.stage] : "Playoffs"}`
    : S.phase === "freeagency" ? `Season ${S.seasonNum + 1} — Free Agency (round ${S.fa.round + 1}/3)`
    : S.phase === "draft" ? `Season ${S.seasonNum + 1} — Draft R${S.draft.slots[Math.min(S.draft.idx, S.draft.slots.length - 1)].round}`
    : `Season ${S.seasonNum} — Complete`;
  $("#topbar").innerHTML = `
    ${logo(S.teamId, 28)} <b class="tb">${teamName(S.teamId)}</b>
    <span class="dim tb">${rec(S.teamId)}</span>
    <span class="dim tt tb" title="Owner goal: ${S.goal ? S.goal.text : "TBD"}. Hit your goal or job security falls — at 20% or lower after a season, you're fired.">Job: ${S.security}%</span>
    ${["offseason", "freeagency", "draft"].includes(S.phase) ?
      `<button class="mini ${S.training.length < 3 ? "warn" : ""}" onclick="__gm.goRoster()"
        title="Training camp: focuses apply when the new season starts. Click attribute numbers on the Roster to set them — don't waste your ${3 - S.training.length} open slot(s)!">🎯 Training ${S.training.length}/3</button>` : ""}
    <span class="grow"></span>
    <span class="phase tb">${phaseTxt}</span>
    <button id="muteBtn" class="mini mute" title="Toggle sound">${isMuted() ? "🔇" : "🔊"}</button>
    <button id="advanceBtn" class="advance">${
      S.phase === "season" ? "ADVANCE WEEK ▶" :
      S.phase === "postseason" ? `PLAY ${S.playoffs ? PLAYOFF_STAGES[S.playoffs.stage].toUpperCase() : "PLAYOFFS"} ▶` :
      S.phase === "offseason" ? "START OFFSEASON ▶" :
      S.phase === "freeagency" ? (S.fa.round < 3 ? "RUN FA ROUND ▶" : "TO DRAFT ▶") :
      "SIM TO MY PICK ▶"}</button>`;
  $("#advanceBtn").onclick = () => { sfx.tick(); advance(); };
  $("#muteBtn").onclick = () => {
    setMuted(!isMuted());
    S.muted = isMuted();
    save(); render();
  };
  const tc = TEAM_BY_ID[S.teamId];
  $("#topbar").style.borderBottom = `3px solid ${tc.color}`;
  $("#topbar").style.background = `linear-gradient(90deg, ${tc.color}26, #171b22 40%)`;
}

function viewStandings() {
  let html = "";
  if (S.phase === "season" && S.week >= 6) {
    html += `<h3>Playoff picture — if the season ended today</h3><div class="divgrid">`;
    for (const conf of ["NFC", "AFC"]) {
      const s = seeds(S.standings, conf);
      const inHunt = TEAMS.filter(t => t.conf === conf && !s.includes(t.id))
        .sort((x, y) => (S.standings[y.id].w - S.standings[y.id].l) - (S.standings[x.id].w - S.standings[x.id].l))[0];
      html += `<table><tr><th colspan=3>${conf}</th></tr>`;
      s.forEach((id, i) => {
        const st = S.standings[id];
        html += `<tr${id === S.teamId ? ' class="me"' : ""}><td>${i + 1}${i < 4 ? " 👑" : ""}${i === 0 ? " (bye)" : ""}</td><td>${chip(id)} ${teamName(id)}</td><td>${st.w}-${st.l}</td></tr>`;
      });
      if (inHunt) html += `<tr class="dim"${inHunt.id === S.teamId ? ' style="color:var(--loss,#e66)"' : ""}><td>—</td><td>first out: ${chip(inHunt.id)} ${inHunt.name}</td><td>${S.standings[inHunt.id].w}-${S.standings[inHunt.id].l}</td></tr>`;
      html += "</table>";
    }
    html += "</div>";
  }
  for (const conf of ["NFC", "AFC"]) {
    html += `<div class="conf"><h3>${conf}</h3><div class="divgrid">`;
    for (const div of ["North", "East", "South", "West"]) {
      const teams = TEAMS.filter(t => t.conf === conf && t.div === div)
        .sort((a, b) => {
          const x = S.standings[a.id], y = S.standings[b.id];
          return (y.w - y.l) - (x.w - x.l) || (y.pf - y.pa) - (x.pf - x.pa);
        });
      html += `<table><tr><th colspan=4>${conf} ${div}</th></tr>
        <tr class="hdr"><td>Team</td><td>W-L</td><td>PF</td><td>PA</td></tr>`;
      for (const t of teams) {
        const s = S.standings[t.id];
        const me = t.id === S.teamId ? ' class="me"' : "";
        html += `<tr${me}><td>${chip(t.id)} ${t.name}${formStrip(t.id)}</td><td><b>${s.w}-${s.l}</b></td><td>${s.pf}</td><td>${s.pa}</td></tr>`;
      }
      html += "</table>";
    }
    html += "</div></div>";
  }
  return html;
}

// 📋 OC's weekly read: the pass lean that best attacks THIS defense. The ideal comes from
// the same math the sim uses (planEdge), seen through your coach's eyes: a 3★ staff
// reads it within a few points, a 1★ staff can be well off (seeded per week, no rerolls).
function gameplanRead(g, opp, mu, ou, oc, myAtk) {
  const myC = S.coaches[S.teamId];
  const withMods = (u, c) => { const m = coachMods(c, u); return { ...u, offPass: u.offPass + m.offPass, offRun: u.offRun + m.offRun, defPass: u.defPass + m.defPass, defRun: u.defRun + m.defRun }; };
  const me = withMods(mu, myC), them = withMods(ou, oc);
  const h = g.home === S.teamId ? TUNE.HOME_EDGE / 2 : 0;
  const pE = me.offPass + h + passMatchupAdj(myAtk) - them.defPass, rE = me.offRun + h - them.defRun;
  const q = myC ? myC.quality : 1;
  const ideal = bestLean(pE, rE, planKey(myC)) * 100;
  let hsh = (S.seed ^ Math.imul(S.seasonNum, 2654435761) ^ Math.imul(S.week + 7, 40503)) >>> 0;
  hsh = Math.imul(hsh ^ (hsh >>> 15), 2246822519) >>> 0;
  const fog = [0, 12, 7, 3][q] * DIFF().fog;
  const read = Math.max(30, Math.min(75, Math.round((ideal + ((hsh % 2001) / 1000 - 1) * fog) / 5) * 5));
  const yours = Math.round((S.strategy ? S.strategy.passLean : 0.55) * 100);
  const sg = v => (v >= 0 ? "+" : "") + v.toFixed(0);
  let out = `<span class="win tt" title="Edges = your offense (with coach, home field and this week's individual matchups) minus their defense (with their coach). Attack the bigger edge — but lean too hard one way and they key on it. Your coach's stars decide how sharp this read is (★★★ within a few points) and how well your play-calling disguises a lopsided mix.">📋 OC's read: pass edge <b>${sg(pE)}</b> · run edge <b>${sg(rE)}</b> → best mix ≈ <b>${read}% pass</b> (${"★".repeat(q)} staff, ±${fog}).</span> `
    + `<span class="dim">Yours: ${yours}%</span>`
    + (Math.abs(yours - read) >= 10 ? ` <button class="mini" onclick="__gm.setLean(${read})">USE ${read}%</button>` : " ✓");
  if (Math.abs(yours - read) >= 20) out += `<br><span class="loss">⚠️ ${yours > read ? "Pass" : "Run"}-heavy by ${Math.abs(yours - read)} pts — they'll key on it.</span>`;
  // TARGET ON YOUR BACK (season.mjs/sim.mjs): unbeaten 8-0+ teams get everyone's best shot
  const unbeaten = id => { const st = S.standings[id]; return st && st.l === 0 && st.w >= TUNE.BEST_SHOT_FROM; };
  if (unbeaten(S.teamId)) out += `<br><span class="loss tt" title="Every opponent plays an unbeaten team like it's their Super Bowl: +${TUNE.BEST_SHOT} to all their units. Perfect seasons are supposed to be legendary.">🎯 You're unbeaten — ${teamName(opp)} will bring their best shot.</span>`;
  else if (unbeaten(opp)) out += `<br><span class="win tt" title="Your guys get up for an unbeaten opponent: +${TUNE.BEST_SHOT} to all your units this week.">🎯 They're unbeaten — your locker room is fired up for this one.</span>`;
  return out;
}

// 🛡 DC's weekly read: which defensive focus hurts THIS offense most. Each option is scored with the sim's own
// math (how much it lowers their drive edge once their play-caller adjusts to it), then seen through your
// coach's eyes like the OC's read: a 3★ staff is close, a 1★ staff can talk you into the wrong one.
function focusLabel(f, oppChart) {
  const wr = oppChart ? (oppChart.WR.find(p => p.injuredWeeks === 0) || oppChart.WR[0]) : null, qb = oppChart ? oppChart.QB[0] : null;
  return f === "wr1" ? `Double ${wr ? wr.name : "their top receiver"}` : f === "qb" ? `Spy ${qb ? qb.name : "the quarterback"}`
    : f === "run" ? "Stack the box" : "Base defense";
}
function focusValues(g, opp, mu, ou, oc, oppAtk, oppChart) {
  const myC = S.coaches[S.teamId];
  const withMods = (u, c) => { const m = coachMods(c, u); return { ...u, offPass: u.offPass + m.offPass, offRun: u.offRun + m.offRun, defPass: u.defPass + m.defPass, defRun: u.defRun + m.defRun }; };
  const me = withMods(mu, myC), them = withMods(ou, oc);
  const h = g.home === opp ? TUNE.HOME_EDGE / 2 : 0;
  const pE = them.offPass + h + passMatchupAdj(oppAtk) - me.defPass, rE = them.offRun + h - me.defRun;
  const key = planKey(oc);
  const at = f => { const sh = focusShift(f, oppChart); return planEdge(aiLean(oc, pE + sh.pass, rE + sh.run), pE + sh.pass, rE + sh.run, key); };
  const base = at("none");
  return { wr1: base - at("wr1"), qb: base - at("qb"), run: base - at("run") };   // + = rating points taken off their offense
}
function defenseRead(g, opp, mu, ou, oc, oppAtk, oppChart) {
  const myC = S.coaches[S.teamId], q = myC ? myC.quality : 1;
  const truth = focusValues(g, opp, mu, ou, oc, oppAtk, oppChart);
  const fog = [0, 1.3, 0.8, 0.35][q] * DIFF().fog;
  const seen = {};
  for (const f of ["wr1", "qb", "run"]) seen[f] = truth[f] + (hash01("dcRead", S.seasonNum, S.week, f) * 2 - 1) * fog;
  const best = Object.keys(seen).sort((a, b) => seen[b] - seen[a])[0];
  const pick = seen[best] >= 0.3 ? best : "none";
  const yours = S.strategy.focus || "none";
  const why = pick === "none" ? "nothing stands out to take away" : `takes about ${Math.max(0.3, seen[pick]).toFixed(1)} pts off their offense`;
  return `<br><span class="win tt" title="Defensive focus: take one thing away and live with what it opens up. Double their top receiver (strong against a star, their run game gets a lighter box), spy the quarterback (only worth it against a runner), or stack the box (their passing game gets single coverage). Your coach's stars decide how sharp this read is. Set it here or on My Roster.">🛡 DC's read: <b>${focusLabel(pick, oppChart)}</b></span> <span class="dim">(${why})</span> · `
    + `<span class="dim">Yours: ${focusLabel(yours, oppChart)}</span>`
    + (yours !== pick ? ` <button class="mini" onclick="__gm.setFocus('${pick}')">USE</button>` : " ✓");
}

function viewRoster() {
  const chart = depthChart(S.league[S.teamId]);
  const u = teamUnits(S.league[S.teamId]);
  const lean = Math.round((S.strategy ? S.strategy.passLean : 0.55) * 100);
  const agg = Math.round(((S.strategy && S.strategy.aggression != null) ? S.strategy.aggression : 0.5) * 100);
  const defAgg = Math.round(((S.strategy && S.strategy.defAggression != null) ? S.strategy.defAggression : 0.5) * 100);
  let html = `<div class="units dim">Off Pass ${u.offPass.toFixed(0)} · Off Run ${u.offRun.toFixed(0)} · Def Pass ${u.defPass.toFixed(0)} · Def Run ${u.defRun.toFixed(0)}</div>
  <div class="units"><label class="tt" title="Gameplan: how pass-heavy your offense plays. Attack the softer side of THIS week's defense (see the OC's read on the Season page) — but going too one-dimensional lets them key on it, so the best mix changes opponent to opponent.">Gameplan — Pass lean: <b id="leanVal">${lean}%</b></label>
    <input type="range" min="30" max="75" value="${lean}" style="width:220px;vertical-align:middle"
      oninput="document.getElementById('leanVal').textContent=this.value+'%'"
      onchange="__gm.setLean(this.value)">
    <span style="margin-left:18px"></span>
    <label class="tt" title="4th-down aggression. Riverboat (high): more go-for-it conversions AND more turnovers on downs — boom-or-bust. Conservative (low): punt/kick more, protect the ball, score less. 50% = league normal.">4th-down aggression: <b id="aggVal">${agg}%</b></label>
    <input type="range" min="20" max="80" value="${agg}" style="width:180px;vertical-align:middle"
      oninput="document.getElementById('aggVal').textContent=this.value+'%'"
      onchange="__gm.setAgg(this.value)">
    <span class="dim small">${agg >= 62 ? "🎲 riverboat" : agg <= 38 ? "🛡️ conservative" : "balanced"}</span>
    <span style="margin-left:18px"></span>
    <label class="tt" title="Defensive style. Blitz-happy (high): more sacks and forced turnovers — but a cool veteran QB will burn you for chunk touchdowns. Bend-don't-break (low): fewer big plays allowed either way. The payoff scales with YOUR blitzers: LB Blz and DL Rush ratings. 50% = base four-man rush.">Blitz rate: <b id="defAggVal">${defAgg}%</b></label>
    <input type="range" min="20" max="80" value="${defAgg}" style="width:180px;vertical-align:middle"
      oninput="document.getElementById('defAggVal').textContent=this.value+'%'"
      onchange="__gm.setDefAgg(this.value)">
    <span class="dim small">${defAgg >= 62 ? "🔥 blitz-happy" : defAgg <= 38 ? "🧘 bend-don't-break" : "base rush"}</span>
    <span style="margin-left:18px"></span>
    <label class="tt" title="Defensive focus: take one thing away each week and live with what it opens up. Double their top receiver: the better he is, the more it hurts their passing game, but their run game sees a lighter box. Spy the quarterback: takes away a running QB's legs, worth nothing against a pocket passer, and costs a man in coverage. Stack the box: stuffs the run, gives their receivers single coverage. The DC's read on the Schedule page says which one fits this week's opponent.">Defensive focus:</label>
    <select id="focusSel" onchange="__gm.setFocus(this.value)">${[["none", "Base defense"], ["wr1", "Double their top receiver"], ["qb", "Spy the quarterback"], ["run", "Stack the box"]]
      .map(([k, n]) => `<option value="${k}" ${(S.strategy.focus || "none") === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>`;
  const hc = S.coaches[S.teamId];
  if (hc) {
    const fit = coachFit(hc, u);
    const fitPct = Math.round(fit * 100);
    const focus = hc.scheme === "AIR" ? "QB Acc/Arm, WR, OL PassBlk" : hc.scheme === "GROUND" ? "RB Pow, OL RunBlk, TE Blk"
      : hc.scheme === "DEFENSE" ? "the whole defense" : "everything a little";
    const lbs = chart.LB.slice(0, 3), dls = chart.DL.slice(0, 4);
    const bzTal = Math.round(0.55 * (lbs.length ? lbs.reduce((x, p) => x + (p.attrs?.blitz ?? p.ovr), 0) / lbs.length : 70)
                           + 0.45 * (dls.length ? dls.reduce((x, p) => x + (p.attrs?.passRush ?? p.ovr), 0) / dls.length : 70));
    html += `<div class="units dim">Identity: <b>${SCHEMES[hc.scheme].name}</b> (${"★".repeat(hc.quality)}) — roster fit <b>${fitPct}%</b>
      <span class="small">(fit amplifies the coach bonus; build up: ${focus})</span>
      · Blitz unit <b>${bzTal}</b> <span class="small">(LB Blz + DL Rush — powers the blitz dial)</span></div>`;
  }
  const ATTR_LABEL = { arm: "Arm", accuracy: "Acc", decision: "Dec", speed: "Spd", power: "Pow",
    hands: "Hnd", route: "Rte", catching: "Cat", blocking: "Blk", passBlock: "PassBlk", runBlock: "RunBlk",
    passRush: "Rush", runStop: "RunStp", coverage: "Cov", tackling: "Tkl", blitz: "Blz",
    runSupport: "RunSup", kickPower: "Pow", kickAcc: "Acc", mobility: "Mob" };
  const STARTERS = { QB: 1, RB: 2, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1 };
  for (const pos of ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K"]) {
    const defs = ATTR_DEFS[pos] || [];
    html += `<table><tr><th colspan="2">${pos} <span class="dim small">(top ${STARTERS[pos]} start)</span></th>
      <th>Age</th><th class="tt" title="Overall — a blend of the attributes. The sim uses the ATTRIBUTES, so start players whose strengths fit your scheme.">OVR</th>` +
      defs.map(k => `<th>${ATTR_LABEL[k]}</th>`).join("") + `<th>Status</th><th>Stats</th></tr>`;
    chart[pos].forEach((p, i) => {
      const st = p.stats;
      let stat = "";
      if (pos === "QB") stat = `${st.passYd} yds, ${st.passTD} TD, ${st.ints} INT` +
        (st.rushYd > 0 ? ` · ${st.car} car, ${st.rushYd} rush, ${st.rushTD} rTD` : "");
      else if (pos === "RB") stat = `${st.car} car, ${st.rushYd} yds (${st.car ? (st.rushYd / st.car).toFixed(1) : "0.0"}), ${st.rushTD} TD`;
      else if (pos === "WR" || pos === "TE") stat = `${st.rec}-${st.recYd}-${st.recTD}`;
      else if (pos === "K") stat = `${st.fgm}/${st.fga} FG`;
      else stat = `${st.tackles}t ${st.sacks}s ${st.defInts}i`;
      const status = p.injuredWeeks > 0 ? `<span class="inj">OUT ${p.injuredWeeks}w</span>` : (i < STARTERS[pos] ? "<b class='win'>START</b>" : "");
      const up = i > 0 && p.injuredWeeks === 0
        ? `<button class="mini up" onclick="__gm.promote(${p.id})" title="Move up the depth chart">▲</button>` : "";
      const starter = i < STARTERS[pos];
      html += `<tr class="${p.real ? "" : "genp"}${starter ? " starter" : ""}">
        <td>${up}</td><td>${pn(p)}</td><td>${p.age}</td><td>${ovrBadge(p.ovr)}</td>` +
        defs.map(k => {
          const v = attr(p, k);
          const focused = S.training.some(t => t.playerId === p.id && t.attr === k);
          const cls = focused ? "focus" : (v >= p.ovr + 4 ? "win" : v <= p.ovr - 4 ? "loss" : "");
          const pct = Math.max(4, Math.min(100, (v - 40) * 100 / 59));
          return `<td class="${cls} clickattr abar" onclick="__gm.train(${p.id}, '${k}')"
            title="Click to set as offseason training focus (${S.training.length}/3 slots used)">${focused ? "🎯" : ""}${v}<span class="bar"><i style="width:${pct}%;background:${barColor(v)}"></i></span></td>`;
        }).join("") +
        `<td>${status}</td><td class="dim small">${stat}</td></tr>`;
    });
    html += `</table>`;
  }
  return html + `<div class='dim small'>▲ moves a player up his position's depth chart. Green/red attributes = notably above/below overall.
    <b>Click any attribute to set a 🎯 training focus (${S.training.length}/3)</b> — focused attributes grow each offseason (young players + good coaches develop faster). Build your run-mauler.</div>`;
}

function holdoutBanner() {
  const H = S.holdout;
  if (!H || H.resolved) return "";
  const p = S.league[S.teamId].find(x => x.id === H.id);
  if (!p) return "";
  return `<div class="coachcard" style="border-left:4px solid #ff8f9f"><b>HOLDOUT:</b>
    <span class="pn" onclick="__gm.pcard(${p.id})">${p.name}</span> (${p.pos} ${p.ovr}, $${p.contract.salary}M now)
    demands <b>$${H.ask.salary}M × ${H.ask.years}y</b>.
    <button class="mini" onclick="__gm.resolveHoldout(true)">PAY HIM</button>
    <button class="mini" onclick="__gm.resolveHoldout(false)">LET HIM SIT (3 wks)</button></div>`;
}
function viewSchedule() {
  let html = holdoutBanner() + postGameCoachCard();
  if (S.seasonNum === 1 && S.week === 0 && !S.sawIntro) {
    html += `<div class="coachcard intro"><b>Welcome, Coach.</b> The loop: check <b>THIS WEEK</b> below → tweak your
      <b>gameplan slider</b> (My Roster) → hit <b>ADVANCE WEEK</b> and watch the game. Between seasons you'll re-sign,
      shop free agency, and draft. Click attribute numbers to set <b>training focuses</b>, spend <b>scout points</b>
      (Draft/Scout) all season, and keep the owner happy — <span class="tt" title="Job security. Lose too much and you're fired.">Job %</span> is watching.
      <button class="mini" onclick="__gm.dismissIntro()">GOT IT</button></div>`;
  }
  if (S.phase === "season") {
    const g = S.schedule[S.week] && S.schedule[S.week].find(x => x.home === S.teamId || x.away === S.teamId);
    if (g) {
      const opp = g.home === S.teamId ? g.away : g.home;
      const ou = teamUnits(S.league[opp]);
      const mu = teamUnits(S.league[S.teamId]);
      const oc = S.coaches[opp];
      const myChart = depthChart(S.league[S.teamId]);
      const oppChart = depthChart(S.league[opp]);
      const myAtk = matchupEdges(myChart, oppChart);
      const oppAtk = matchupEdges(oppChart, myChart);
      let mmHtml = "";
      if (myAtk.wrEdge >= 7 && myAtk.wr1) mmHtml += `<br><span class="win">🔥 MISMATCH: ${myAtk.wr1.name} torches their CB1 — feed him (pass lean up).</span>`;
      if (myAtk.rushEdge >= 7 && myAtk.topRusher === null) {}
      if (oppAtk.wrEdge >= 7 && oppAtk.wr1) mmHtml += `<br><span class="loss">⚠️ Their ${oppAtk.wr1.name} outclasses your CB1 — expect deep shots.</span>`;
      if (oppAtk.rushEdge >= 7 && oppAtk.topRusher) mmHtml += `<br><span class="loss">⚠️ ${oppAtk.topRusher.name} vs ${oppAtk.weakOL ? oppAtk.weakOL.name : "your line"} is a problem — pressure coming (running helps).</span>`;
      if (myAtk.rushEdge >= 7 && myAtk.topRusher) mmHtml += `<br><span class="win">🔥 ${myAtk.topRusher.name} owns their ${myAtk.weakOL ? myAtk.weakOL.name : "line"} — sacks incoming.</span>`;
      const wx = weatherFor(g.home, S.week);
      const wxHtml = wx
        ? `<br><span class="tt" title="Weather hits both offenses — but passing and kicking suffer most, and cold-city teams keep a run edge at home. Lean run in bad weather.">${wx.icon} Forecast: <b>${wx.desc}</b> — ${wx.type === "snow" ? "passing/kicking suffer badly; the ground game travels" : wx.type === "wind" ? "kicks and deep balls get shaky" : wx.type === "rain" ? "slick ball — turnovers up, passing down" : "tough on the passing game"}.</span>`
        : "";
      // Narrative lines: division rivalry, revenge game, live streak (flavor only)
      let nHtml = "";
      if (TEAM_BY_ID[opp].conf === TEAM_BY_ID[S.teamId].conf && TEAM_BY_ID[opp].div === TEAM_BY_ID[S.teamId].div)
        nHtml += `<br><span class="dim">🏈 DIVISION RIVALRY — these count double in the locker room.</span>`;
      for (let w2 = 0; w2 < S.week; w2++) {
        const pg = S.schedule[w2].find(x => (x.home === S.teamId && x.away === opp) || (x.away === S.teamId && x.home === opp));
        if (pg && pg.played) {
          const my = pg.home === S.teamId ? pg.scoreHome : pg.scoreAway;
          const their = pg.home === S.teamId ? pg.scoreAway : pg.scoreHome;
          if (their > my) nHtml += `<br><span class="loss">😤 REVENGE GAME: they took Week ${w2 + 1}, ${their}-${my}. Answer back.</span>`;
        }
      }
      let streak = 0, kind = null;
      for (let w2 = S.week - 1; w2 >= 0; w2--) {
        const pg = S.schedule[w2].find(x => x.home === S.teamId || x.away === S.teamId);
        if (!pg || !pg.played) continue;
        const my = pg.home === S.teamId ? pg.scoreHome : pg.scoreAway;
        const their = pg.home === S.teamId ? pg.scoreAway : pg.scoreHome;
        const k = my > their ? "W" : "L";
        if (!kind) { kind = k; streak = 1; }
        else if (k === kind) streak++;
        else break;
      }
      if (streak >= 3) nHtml += kind === "W"
        ? `<br><span class="win">🔥 ${streak}-game win streak — keep it rolling.</span>`
        : `<br><span class="loss">🧊 ${streak} straight losses — this one has to stop the bleeding.</span>`;
      html += `<div class="coachcard"><b>THIS WEEK:</b> ${g.home === S.teamId ? "vs" : "@"} ${logo(opp)} <b>${teamName(opp)}</b> (${rec(opp)}) — ${SCHEMES[oc.scheme].name} team<br>
        <span class="dim">Their D: pass ${ou.defPass.toFixed(0)} / run ${ou.defRun.toFixed(0)} · Your O: pass ${mu.offPass.toFixed(0)} / run ${mu.offRun.toFixed(0)}</span>${mmHtml}${wxHtml}${nHtml}<br>
        ${gameplanRead(g, opp, mu, ou, oc, myAtk)}${defenseRead(g, opp, mu, ou, oc, oppAtk, oppChart)}</div>`;
    }
  }
  html += "<table><tr class='hdr'><td>Wk</td><td>Matchup</td><td>Result</td></tr>";
  for (let w = 0; w < 18; w++) {
    const g = S.schedule[w].find(x => x.home === S.teamId || x.away === S.teamId);
    if (!g) { html += `<tr><td>${w + 1}</td><td class="dim">BYE</td><td></td></tr>`; continue; }
    const home = g.home === S.teamId;
    const opp = home ? g.away : g.home;
    const vs = home ? "vs" : "@";
    let res = "";
    if (g.played) {
      const my = home ? g.scoreHome : g.scoreAway, their = home ? g.scoreAway : g.scoreHome;
      res = `<b class="${my > their ? "win" : "loss"}">${my > their ? "W" : "L"} ${my}-${their}</b>`;
    }
    const cur = w === S.week && S.phase === "season" ? ' class="me"' : "";
    const wx = weatherFor(g.home, w);
    const wxIcon = wx ? ` <span class="tt" title="Forecast: ${wx.desc}">${wx.icon}</span>` : "";
    html += `<tr${cur}><td>${w + 1}</td><td>${vs} ${chip(opp)} ${teamName(opp)}${wxIcon}</td><td>${res}</td></tr>`;
  }
  return html + "</table>";
}

let leadersConf = "NFL";
function viewLeaders() {
  const all = Object.values(S.league).flat().filter(p =>
    leadersConf === "NFL" || (p.teamId && TEAM_BY_ID[p.teamId] && TEAM_BY_ID[p.teamId].conf === leadersConf));
  const tabs = ["NFL", "NFC", "AFC"].map(cf =>
    `<button class="mini ${cf === leadersConf ? "" : "off"}" onclick="__gm.leadersFilter('${cf}')">${cf}</button>`).join(" ");
  const cat = (label, key, fmt) => {
    const top = [...all].sort((a, b) => b.stats[key] - a.stats[key]).slice(0, 5);
    let h = `<table><tr><th colspan=3>${label}</th></tr>`;
    for (const p of top) h += `<tr><td>${chip(p.teamId)}</td><td>${pn(p)}</td><td>${fmt(p.stats)}</td></tr>`;
    return h + "</table>";
  };
  let races = "";
  if (S.phase === "season" && S.week >= 4) {
    const aw = computeAwards(S.league);
    const row = (label, w) => w ? `<tr><td>${label}</td><td>${chip(w.teamId)} ${w.name} (${w.pos})</td><td class="dim small">${w.line}</td></tr>` : "";
    races = `<table style="margin-bottom:10px"><tr><th colspan=3>🏅 Award races — leaders through week ${S.week}</th></tr>
      ${row("MVP", aw.mvp)}${row("OPOY", aw.opoy)}${row("DPOY", aw.dpoy)}${row("ROY", aw.roy)}</table>`;
  }
  return `<h2>League Leaders <span style="margin-left:12px">${tabs}</span></h2>${races}<div class="divgrid">
    ${cat("Passing Yards", "passYd", s => s.passYd + " yds, " + s.passTD + " TD")}
    ${cat("Rushing Yards", "rushYd", s => s.rushYd + " yds, " + s.rushTD + " TD")}
    ${cat("Receiving Yards", "recYd", s => s.recYd + " yds, " + s.recTD + " TD")}
    ${cat("Sacks", "sacks", s => s.sacks + " sacks")}
  </div>`;
}

// ---------------------------------------------------------------- player card
// Click any underlined player name to open this. Live everywhere the roster,
// leaders, free agency and awards render — one lookup, one card.
function findPlayerById(id) {
  for (const roster of Object.values(S.league)) {
    for (const p of roster) if (p.id === id) return p;
  }
  if (S.fa && S.fa.pool) { const p = S.fa.pool.find(x => x.id === id); if (p) return p; }
  return null;   // draft prospects excluded on purpose — the card would leak true ratings
}
function pcard(id) {
  const p = findPlayerById(id);
  if (p) showPlayerCard(p);
}
function pcardByName(name) {
  for (const roster of Object.values(S.league)) {
    for (const p of roster) if (p.name === name) return showPlayerCard(p);
  }
}
function closePcard() {
  const el = document.getElementById("pcard");
  if (el) el.remove();
}
function showPlayerCard(p) {
  closePcard();
  const div = document.createElement("div");
  div.id = "pcard";
  const teamRow = p.teamId
    ? `${logo(p.teamId, 22)} ${teamName(p.teamId)}`
    : `<span class="dim">FREE AGENT</span>`;
  const bars = (ATTR_DEFS[p.pos] || []).map(k => {
    const v = attr(p, k);
    const pct = Math.max(4, Math.round((v - 40) / 59 * 100));
    const col = v >= 88 ? "#4de37f" : v >= 75 ? "#ffd166" : "#8fa5cf";
    return `<div class="pcRow"><span class="pcAttr">${k}</span>
      <span class="pcBarBg"><span class="pcBar" style="width:${pct}%;background:${col}"></span></span>
      <b>${v}</b></div>`;
  }).join("");
  const contract = p.contract
    ? `$${p.contract.salary}M × ${p.contract.years}y` : "no contract";
  const seasonL = p.stats.gp > 0 ? `${statLine(p.pos, p.stats)} <span class="dim">(${p.stats.gp} gp)</span>` : `<span class="dim">no games yet</span>`;
  const tot = careerTotals(p);
  const careerL = p.career.length
    ? `${statLine(p.pos, tot)} <span class="dim">(${p.career.length} season${p.career.length > 1 ? "s" : ""} + this one)</span>`
    : `<span class="dim">rookie season</span>`;
  const PP = PERSONAS[personaOf(p)];
  const badges = [
    S.franchiseTag === p.id ? `<span class="pcBadge" style="border-color:#4de37f;color:#4de37f">🏈 FRANCHISE</span>` : "",
    `<span class="pcBadge" style="border-color:#9fb3d9;color:#9fb3d9" title="${PP.blurb}">${PP.icon} ${PP.name}</span>`,
    p.allPro ? `<span class="pcBadge">★ ALL-PRO ×${p.allPro}</span>` : "",
    p.rookie ? `<span class="pcBadge" style="border-color:#7fd8c8;color:#7fd8c8">ROOKIE</span>` : "",
    p.injuredWeeks > 0 ? `<span class="pcBadge" style="border-color:#ff8f9f;color:#ff8f9f">INJURED ${p.injuredWeeks}w</span>` : "",
  ].join(" ");
  div.innerHTML = `<div class="pcBox">
    <button class="pcClose" onclick="__gm.closePcard()">✕</button>
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
      <div style="font-size:34px;font-weight:900;color:#ffd166">${p.ovr}</div>
      <div><b style="font-size:18px">${p.name}</b><br>
        <span class="dim">${p.pos} · age ${p.age} · ${teamRow}</span></div>
    </div>
    ${badges ? `<div style="margin:4px 0 8px">${badges}</div>` : ""}
    ${bars}
    <div class="pcSec">CONTRACT</div><div>${contract}${
      p.teamId === S.teamId && S.franchiseTag !== p.id && p.ovr >= 78
        ? ` &nbsp;<button class="mini" onclick="__gm.setFranchiseTag(${p.id})" title="One tag per team: he extends at a discount and never holds out">MAKE FRANCHISE PLAYER</button>`
        : ""}</div>
    <div class="pcSec">THIS SEASON</div><div>${seasonL}</div>
    <div class="pcSec">CAREER</div><div>${careerL}</div>
  </div>`;
  div.onclick = (e) => { if (e.target === div) closePcard(); };
  document.body.appendChild(div);
}
const pn = (p) => `<span class="pn" onclick="__gm.pcard(${p.id})">${p.name}</span>`;
// Hall of Fame plaque — career card for an inducted legend
function hofCard(i) {
  const h2 = S.hof[i];
  if (!h2) return;
  closePcard();
  const div = document.createElement("div");
  div.id = "pcard";
  const t = h2.totals || {};
  div.innerHTML = `<div class="pcBox" style="border-color:#c9a227">
    <button class="pcClose" onclick="__gm.closePcard()">✕</button>
    
    <div style="text-align:center"><b style="font-size:19px">${h2.name}</b><br>
      <span class="dim">${h2.pos}${h2.lastTeamId ? " · " + teamName(h2.lastTeamId) : ""}</span></div>
    <div class="pcSec">CAREER</div>
    <div>${statLine(h2.pos, t)} <span class="dim">(${t.gp || 0} games, ${h2.seasons} seasons)</span></div>
    <div class="pcSec">LEGACY</div>
    <div>HOF score <b style="color:#c9a227">${h2.score}</b> · retired Season ${h2.seasonRetired}</div>
  </div>`;
  div.onclick = (e) => { if (e.target === div) closePcard(); };
  document.body.appendChild(div);
}

// Weekly milestone watch — the living world celebrates round numbers as they fall
const MILESTONES = [
  ["passYd", 4000, "passing yards"], ["passTD", 30, "passing TDs"],
  ["rushYd", 1000, "rushing yards"], ["recYd", 1000, "receiving yards"],
  ["sacks", 10, "sacks"], ["defInts", 8, "interceptions"],
];
// 📖 SEASON YEARBOOK — snapshot the season's story while the stats are still live
// (built at the offseason turn, BEFORE archiveSeasonStats wipes the season lines)
function buildYearbook(standing) {
  const roster = S.league[S.teamId];
  const active = roster.filter(p => p.stats.gp > 0);
  const top = score => active.reduce((b, p) => (!b || score(p.stats) > score(b.stats)) ? p : b, null);
  // the line follows the CATEGORY, not the position (a scrambling QB leading in rushing shows his rushing line)
  const mk = (label, p, as) => p && { label, id: p.id, name: p.name, pos: p.pos, line: statLine(as || p.pos, p.stats) };
  const leaders = [
    mk("Passing", top(x => x.passYd || 0), "QB"),
    mk("Rushing", top(x => x.rushYd || 0), "RB"),
    mk("Receiving", top(x => x.recYd || 0), "WR"),
    mk("Defense", top(x => (x.sacks || 0) * 45 + (x.defInts || 0) * 55 + (x.tackles || 0) * 1.5), "LB"),
  ].filter(Boolean);
  // the season's story, read from the schedule
  let bigWin = null, toughLoss = null, bestStreak = 0, run = 0;
  for (let w = 0; w < 18; w++) {
    const g = S.schedule[w] && S.schedule[w].find(x => x.home === S.teamId || x.away === S.teamId);
    if (!g || !g.played) continue;
    const my = g.home === S.teamId ? g.scoreHome : g.scoreAway;
    const their = g.home === S.teamId ? g.scoreAway : g.scoreHome;
    const opp = g.home === S.teamId ? g.away : g.home;
    if (my > their) {
      run++; bestStreak = Math.max(bestStreak, run);
      if (!bigWin || my - their > bigWin.m) bigWin = { opp, sc: `${my}-${their}`, m: my - their, w: w + 1 };
    } else if (my < their) {
      run = 0;
      if (!toughLoss || their - my > toughLoss.m) toughLoss = { opp, sc: `${their}-${my}`, m: their - my, w: w + 1 };
    } else run = 0;
  }
  // rookie report: how the newest class actually played
  const grade = sc => sc >= 1100 ? "A" : sc >= 650 ? "B" : sc >= 320 ? "C" : sc >= 120 ? "D" : "—";
  const rscore = st => (st.passYd || 0) + (st.passTD || 0) * 40 + ((st.rushYd || 0) + (st.recYd || 0)) * 1.2 +
    ((st.rushTD || 0) + (st.recTD || 0)) * 40 + (st.sacks || 0) * 45 + (st.defInts || 0) * 55 + (st.tackles || 0) * 1.5;
  const rookies = roster.filter(p => p.rookie).map(p => ({
    id: p.id, name: p.name, pos: p.pos, ovr: p.ovr,
    line: p.stats.gp > 0 ? statLine(p.pos, p.stats) : "did not play",
    grade: p.stats.gp > 0 ? grade(rscore(p.stats)) : "—",
  }));
  const myAwards = [];
  if (S.lastAwards) {
    for (const [label, w] of [["MVP", S.lastAwards.mvp], ["OPOY", S.lastAwards.opoy],
                              ["DPOY", S.lastAwards.dpoy], ["ROY", S.lastAwards.roy]]) {
      if (w && w.teamId === S.teamId) myAwards.push(`${label}: ${w.name}`);
    }
  }
  const allProMine = (S.lastAllPro || []).filter(ap => ap.teamId === S.teamId).map(ap => ap.name);
  return { season: S.seasonNum, record: `${standing.w}-${standing.l}`,
           leaders, bigWin, toughLoss, bestStreak, rookies, myAwards, allProMine };
}

function milestoneNews() {
  for (const roster of Object.values(S.league)) {
    for (const p of roster) {
      if (!p.stats.gp) continue;
      p.mstone = p.mstone || {};
      for (const [k, th, label] of MILESTONES) {
        if (!p.mstone[k] && (p.stats[k] || 0) >= th) {
          p.mstone[k] = true;
          S.news.unshift({ week: S.week + 1, season: S.seasonNum,
            text: `🎉 MILESTONE: ${p.name} (${p.teamId}) crosses ${th.toLocaleString()} ${label}${p.teamId === S.teamId ? " — that's your guy!" : ""}` });
        }
      }
    }
  }
}

// 📊 Power Rankings — computed fresh at render (no news-feed spam), blurbs seeded
// per team+week so they hold still until the next games change the story.
const PR_BLURBS_HOT = [
  "that defense travels", "quietly the best team in football", "the schedule softens from here",
  "nobody wants this matchup in January", "the film doesn't lie — it's real",
  "winning ugly still counts", "peaking at the right time",
];
const PR_BLURBS_COLD = [
  "the locker room feels it slipping", "the point differential says fraud",
  "winnable games keep getting away", "changes are coming if this holds",
  "the tape is worse than the record", "a soft schedule flattered them",
];
function powerRankings() {
  const rows = TEAMS.map(t => {
    const st = S.standings[t.id];
    return { id: t.id, st, score: (st.w + 0.5 * st.t) * 3 + (st.pf - st.pa) / 25 };
  }).sort((x, y) => y.score - x.score);
  return rows;
}
function prBlurb(id, rank) {
  const h = ((id.charCodeAt(0) * 31 + (id.charCodeAt(1) || 7)) * 2654435761 ^ (S.week * 40503)) >>> 0;
  const pool = rank <= 5 ? PR_BLURBS_HOT : PR_BLURBS_COLD;
  return pool[h % pool.length];
}
function powerRankingsHtml() {
  if (S.phase !== "season" || S.week === 0) return "";
  const rows = powerRankings();
  const myRank = rows.findIndex(r => r.id === S.teamId) + 1;
  let h = `<div class="coachcard"><b>WEEK ${S.week} POWER RANKINGS</b>` +
    (myRank > 10 ? ` <span class="dim">— you: #${myRank}</span>` : "") + "<br>";
  rows.slice(0, 10).forEach((r, i) => {
    const mine = r.id === S.teamId;
    h += `<span class="${mine ? "win" : "dim"}" style="display:inline-block;width:49%;${mine ? "font-weight:800;" : ""}">` +
      `#${i + 1} ${chip(r.id)} ${r.st.w}-${r.st.l} <span class="dim small">· ${prBlurb(r.id, i + 1)}</span></span>`;
  });
  return h + "</div>";
}

function viewNews() {
  if (!S.news.length) return powerRankingsHtml() + "<p class='dim'>No news yet — play some games.</p>";
  let html = powerRankingsHtml() + "<h2>League News</h2>";
  let lastWk = null;
  for (const n of S.news) {
    const wk = `S${n.season} · Week ${n.week}`;
    if (wk !== lastWk) { html += `<h3 class="dim">${wk}</h3>`; lastWk = wk; }
    html += `<div class="newsline">${n.text}</div>`;
  }
  return html;
}

function viewBracket() {
  let html = "";
  // the answer everyone came for goes FIRST (it was buried under awards/records/HOF)
  if (S.bracket && !S.playoffs) {
    const mine = S.bracket.champion === S.teamId;
    html += `<div class="coachcard champbox"><h2 class="champ" style="margin:4px 0">🏆 ${logo(S.bracket.champion, 40)}
      ${teamName(S.bracket.champion)} win the Gridiron Bowl!${mine ? " DYNASTY! 🎉🎉🎉" : ""}</h2></div>`;
  }
  html += `<p><b>Owner goal:</b> ${S.goal ? S.goal.text : "TBD"} · <b>Job security:</b> ${S.security}%</p>`;
  if (S.lastAwards) {
    const a = S.lastAwards;
    html += `<h3>Season ${S.lastAwardsSeason || S.seasonNum} Awards</h3><table>`;
    for (const [label, w] of [["MVP", a.mvp], ["Off. Player of the Year", a.opoy], ["Def. Player of the Year", a.dpoy], ["Rookie of the Year", a.roy]]) {
      if (w) html += `<tr><td><b>${label}</b></td><td>${chip(w.teamId)} ${w.id ? `<span class="pn" onclick="__gm.pcard(${w.id})">${w.name}</span>` : w.name} (${w.pos})</td><td class="dim">${w.line}</td></tr>`;
    }
    html += "</table>";
    if (S.lastAllPro && S.lastAllPro.length) {
      html += `<h3>★ Gridiron All-Pro Team</h3><table>`;
      for (const ap of S.lastAllPro) {
        html += `<tr><td><b>${ap.pos}</b></td><td>${chip(ap.teamId)} <span class="pn" onclick="__gm.pcard(${ap.id})">${ap.name}</span></td><td class="dim">${ap.line}</td></tr>`;
      }
      html += "</table>";
    }
  }
  const yb = S.yearbook;
  if (yb && yb.season === S.seasonNum) {
    html += `<h3>Season ${yb.season} Yearbook — ${yb.record}</h3>`;
    html += `<div class="coachcard">`;
    if (yb.bigWin) html += `📈 <b>Signature win:</b> ${yb.bigWin.sc} over ${chip(yb.bigWin.opp)} ${teamName(yb.bigWin.opp)} (Week ${yb.bigWin.w})<br>`;
    if (yb.toughLoss) html += `📉 <b>The one that stung:</b> ${yb.toughLoss.sc} to ${chip(yb.toughLoss.opp)} ${teamName(yb.toughLoss.opp)} (Week ${yb.toughLoss.w})<br>`;
    if (yb.bestStreak >= 2) html += `🔥 <b>Longest win streak:</b> ${yb.bestStreak} games<br>`;
    if (yb.myAwards.length) html += `🏆 <b>Hardware:</b> ${yb.myAwards.join(" · ")}<br>`;
    if (yb.allProMine.length) html += `★ <b>All-Pros:</b> ${yb.allProMine.join(", ")}<br>`;
    html += `</div>`;
    if (yb.leaders.length) {
      html += `<table><tr class="hdr"><td>Team leader</td><td>Player</td><td>Line</td></tr>`;
      for (const L of yb.leaders) html += `<tr><td>${L.label}</td><td><span class="pn" onclick="__gm.pcard(${L.id})">${L.name}</span> <span class="dim">${L.pos}</span></td><td class="dim">${L.line}</td></tr>`;
      html += `</table>`;
    }
    if (yb.rookies.length) {
      html += `<h3>🎓 Rookie report card</h3><table><tr class="hdr"><td>Grade</td><td>Rookie</td><td>Season</td></tr>`;
      for (const r of yb.rookies) html += `<tr><td><b class="${r.grade === "A" || r.grade === "B" ? "win" : r.grade === "—" ? "dim" : ""}">${r.grade}</b></td><td><span class="pn" onclick="__gm.pcard(${r.id})">${r.name}</span> <span class="dim">${r.pos} ${r.ovr}</span></td><td class="dim">${r.line}</td></tr>`;
      html += `</table>`;
    }
  }
  if (S.records && S.records.player && Object.keys(S.records.player).length) {
    html += `<h3>📜 Record Book (single season)</h3><table>`;
    for (const [key, label] of RECORD_KEYS) {
      const r = S.records.player[key];
      if (r) html += `<tr><td>${label}</td><td>${chip(r.teamId)} ${r.name}</td><td><b>${r.value}</b></td><td class="dim">S${r.season}</td></tr>`;
    }
    if (S.records.teamWins) {
      const tw = S.records.teamWins;
      html += `<tr><td>team wins</td><td>${chip(tw.teamId)} ${teamName(tw.teamId)}</td><td><b>${tw.value}</b></td><td class="dim">S${tw.season}</td></tr>`;
    }
    html += "</table>";
  }
  if (S.hof.length) {
    html += `<h3>Hall of Fame</h3><table>`;
    for (const h of [...S.hof].reverse().slice(0, 15)) {
      const idx = S.hof.indexOf(h);
      html += `<tr><td><span class="pn" onclick="__gm.hofCard(${idx})">${h.name}</span> (${h.pos})</td><td class="dim">${h.seasons} seasons · retired S${h.seasonRetired}</td></tr>`;
    }
    html += "</table>";
  }
  const roundHtml = r => {
    let h = `<p><b>${r.name}:</b></p>`;
    if (r.games) {
      for (const g of r.games) {
        const wChip = id => id === g.winner ? `<b>${chip(id)} ${g.winner === g.home ? g.hs : g.as}</b>` : `${chip(id)} ${id === g.home ? g.hs : g.as}`;
        h += `<div class="newsline">${wChip(g.away)} @ ${wChip(g.home)} — <b>${teamName(g.winner)}</b> advance${g.winner === S.teamId ? " 🎉" : ""}${(g.home === S.teamId || g.away === S.teamId) && g.winner !== S.teamId ? " 💔" : ""}</div>`;
      }
    } else {
      h += `<p class="dim">${r.winners.map(w => chip(w) + " " + teamName(w)).join(" · ")} advance</p>`;
    }
    return h;
  };
  if (S.playoffs) {
    const P = S.playoffs;
    html += `<h3>🏆 Playoff Picture — ${PLAYOFF_STAGES[P.stage]} up next</h3>`;
    // next-round matchup preview
    let preview = [];
    if (P.stage === 3) {
      preview.push(`${teamName(P.champs.NFC)} vs ${teamName(P.champs.AFC)}`);
    } else {
      for (const conf of ["NFC", "AFC"]) {
        const seedsArr = conf === "NFC" ? P.nfcSeeds : P.afcSeeds;
        const alive = conf === "NFC" ? P.nfcAlive : P.afcAlive;
        const { bye, pairs } = nextPlayoffRound(seedsArr, alive);
        if (bye) preview.push(`${teamName(bye)} — BYE`);
        for (const [h2, a2] of pairs) {
          const mine = h2 === S.teamId || a2 === S.teamId;
          preview.push(`${mine ? "⭐ " : ""}${teamName(a2)} (${rec(a2)}) @ ${teamName(h2)} (${rec(h2)})`);
        }
      }
    }
    html += preview.map(x => `<div class="newsline">${x}</div>`).join("");
    html += `<p class="win">Hit PLAY ${PLAYOFF_STAGES[P.stage].toUpperCase()} to run it.</p>`;
    for (const r of [...P.rounds].reverse()) html += roundHtml(r);
    return html;
  }
  if (!S.bracket) return html + "<p class='dim'>Playoffs not yet simulated this season.</p>";
  html += "<h3>Playoff Bracket</h3>";
  for (const r of [...S.bracket.rounds].reverse()) html += roundHtml(r);
  if (S.history.length) {
    const titles = S.history.filter(h => h.champ === S.teamId).length;
    const parsed = S.history.map(h => ({ w: parseInt(h.record, 10) || 0, h }));
    const best = parsed.reduce((b, x) => (!b || x.w > b.w) ? x : b, null);
    const avgW = (parsed.reduce((s2, x) => s2 + x.w, 0) / parsed.length).toFixed(1);
    html += `<h3>Franchise history</h3>
      <p class="dim">🏈 GM legacy: <b>${S.history.length}</b> season${S.history.length > 1 ? "s" : ""} ·
      <b class="${titles ? "champ" : ""}">${titles}</b> title${titles === 1 ? "" : "s"} ·
      best <b>${best.h.record}</b> (S${best.h.season}) · avg <b>${avgW}</b> wins</p>
      <p class="dim"><span class="tt" title="10 per win + 100 per season + 150 per playoff trip + 500 per Gridiron Bowl. Posted to the ImagineX leaderboard after every season.">🏆 Dynasty Score: <b style="color:#c9a227">${dynastyScore().toLocaleString()}</b></span></p>`;
    html += `<p><button class="sharebtn" onclick="__gm.seasonCard()">📇 Season ${S.history[S.history.length - 1].season} card (share)</button></p>`;
    html += "<table><tr class='hdr'><td>Season</td><td>Your record</td><td>Champion</td></tr>";
    for (const h of S.history) html += `<tr><td>${h.season}</td><td>${h.record}</td><td>${chip(h.champ)} ${teamName(h.champ)}</td></tr>`;
    html += "</table>";
  }
  return html;
}

function viewBoxScore() {
  const b = S.lastBox;
  if (!b) return "<p class='dim'>No completed game yet — play a week first.</p>";
  const secDefs = [
    ["Passing", p => p.g.passYd != null || p.g.passTD != null,
      p => `${p.g.passYd || 0} yds, ${p.g.passTD || 0} TD, ${p.g.ints || 0} INT`],
    ["Rushing", p => p.g.rushYd != null || p.g.car != null,
      p => `${p.g.car || 0} car, ${p.g.rushYd || 0} yds (${p.g.car ? ((p.g.rushYd || 0) / p.g.car).toFixed(1) : "0.0"} ypc)${p.g.rushTD ? ", " + p.g.rushTD + " TD" : ""}`],
    ["Receiving", p => p.g.recYd != null || p.g.rec != null,
      p => `${p.g.rec || 0} rec, ${p.g.recYd || 0} yds${p.g.recTD ? ", " + p.g.recTD + " TD" : ""}`],
    ["Defense", p => p.g.tackles != null || p.g.sacks != null || p.g.defInts != null,
      p => `${p.g.tackles || 0} tkl${p.g.sacks ? ", " + p.g.sacks + " sck" : ""}${p.g.defInts ? ", " + p.g.defInts + " INT" : ""}`],
    ["Kicking", p => p.g.fga != null, p => `${p.g.fgm || 0}/${p.g.fga || 0} FG`],
  ];
  let html = `<h2>Week ${b.week + 1}: ${teamName(b.away)} ${b.scoreAway} @ ${b.scoreHome} ${teamName(b.home)}</h2>`;
  html += `<div class="divgrid">`;
  for (const id of [b.away, b.home]) {
    html += `<div><h3>${chip(id)} ${teamName(id)}</h3>`;
    for (const [label, match, fmt] of secDefs) {
      const rows = (b.box[id] || []).filter(match);
      if (!rows.length) continue;
      // passing first by yds, defense by tackles, etc — sort by the most relevant magnitude
      rows.sort((x, y) => (y.g.passYd || y.g.rushYd || y.g.recYd || y.g.tackles || y.g.fga || 0) -
                          (x.g.passYd || x.g.rushYd || x.g.recYd || x.g.tackles || x.g.fga || 0));
      html += `<table><tr><th colspan=2>${label}</th></tr>`;
      for (const p of rows) html += `<tr><td>${p.name} <span class="dim">${p.pos}</span></td><td>${fmt(p)}</td></tr>`;
      html += `</table>`;
    }
    html += `</div>`;
  }
  return html + "</div>";
}

function viewStreetFA() {
  const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  let html = `<h2>Street Free Agents</h2>
    <p class="dim">Unsigned veterans available on 1-year deals — injury insurance. Cap room: <b>$${room === Infinity ? "∞" : room + "M"}</b> · Roster: ${S.league[S.teamId].length}/${ROSTER_MAX}</p>`;
  if (!S.streetFA || !S.streetFA.length) return html + "<p class='dim'>The street is empty this season.</p>";
  html += `<table><tr class="hdr"><td>Pos</td><td>Player</td><td>Age</td><td>OVR</td><td>Asking</td><td></td></tr>`;
  for (const p of S.streetFA.slice(0, 30)) {
    const hi = (ATTR_DEFS[p.pos] || []).map(k => `${k} ${attr(p, k)}`).join(" · ");
    html += `<tr><td>${p.pos}</td><td>${pn(p)}<br><span class="dim small">${hi}</span></td><td>${p.age}</td><td><b>${p.ovr}</b></td>
      <td>$${p.asking.salary}M × 1y</td>
      <td><button class="mini" onclick="__gm.signStreet(${p.id})">SIGN</button></td></tr>`;
  }
  return html + "</table>";
}

function viewFreeAgency() {
  if (!S.fa) return viewStreetFA();
  const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  let html = `<h2>Free Agency — Round ${Math.min(S.fa.round + 1, 3)}/3</h2>
    <p>Cap room: <b>$${room === Infinity ? "∞" : room + "M"}</b> · Roster: ${S.league[S.teamId].length}/${ROSTER_MAX}</p>`;
  if (S.training.length < 3) {
    html += `<div class="coachcard" style="border-left:4px solid #ffc62f">🎯 <b>Training camp is coming:</b>
      only ${S.training.length}/3 focuses set. Click attribute numbers on <b>My Roster</b> (works on rookies too) —
      they apply when the season starts.</div>`;
  }
  const mine = S.fa.pool.filter(p => p.lastTeamId === S.teamId);
  if (mine.length) {
    html += `<h3>Your expiring players (re-sign before they leave!)</h3><table>`;
    for (const p of mine.slice(0, 12)) {
      const ask = askOf(p, true);
      html += `<tr><td>${p.pos}</td><td>${personaBadge(p)} ${pn(p)}</td><td>${p.age}y</td><td><b>${p.ovr}</b></td>
        <td>$${ask.salary}M × ${ask.years}y</td>
        <td><button class="mini" onclick="__gm.userSignFA(${p.id})">RE-SIGN</button></td></tr>`;
    }
    html += "</table>";
  }
  const market = S.fa.pool.filter(p => p.lastTeamId !== S.teamId);
  const marketShown = prospectPos === "ALL" ? market : market.filter(p => p.pos === prospectPos);
  html += `<h3>Open market — ${market.length} available</h3><p>${posTabs()}</p>
  <table><tr class="hdr"><td>Pos</td><td>Player</td><td>Age</td><td>OVR</td><td>Asking</td><td></td></tr>`;
  for (const p of marketShown.slice(0, 40)) {
    const hi = (ATTR_DEFS[p.pos] || []).map(k => `${k} ${attr(p, k)}`).join(" · ");
    const ask = askOf(p, false);
    html += `<tr><td>${p.pos}</td><td>${personaBadge(p)} ${pn(p)}<br><span class="dim small">${hi}</span></td><td>${p.age}</td><td><b>${p.ovr}</b></td>
      <td>$${ask.salary}M × ${ask.years}y</td>
      <td><button class="mini" onclick="__gm.userSignFA(${p.id})">SIGN</button></td></tr>`;
  }
  html += "</table>";
  if (S.fa.signings.length) {
    html += `<h3>Recent signings</h3><div class="dim small">` +
      S.fa.signings.slice(0, 12).map(x => `${x.mine ? "⭐ " : ""}${chip(x.team)} signed ${x.name} (${x.pos}, ${x.ovr}) — $${x.salary}M`).join("<br>") + "</div>";
  }
  if (S.fa.news.length) {
    html += `<h3>Offseason news</h3><div class="dim small">` +
      S.fa.news.slice(0, 15).map(n => n.text).join("<br>") + "</div>";
  }
  return html;
}

let prospectPos = "ALL";
function posTabs() {
  return ["ALL", "QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K"].map(x =>
    `<button class="mini ${x === prospectPos ? "" : "off"}" onclick="__gm.prospectFilter('${x}')">${x}</button>`).join(" ");
}
function filterProspects(list) {
  return prospectPos === "ALL" ? list : list.filter(p => p.pos === prospectPos);
}

function viewScouting() {
  if (!S.nextClass || !S.nextClass.length) return "";
  const shown = filterProspects(S.nextClass);
  let html = `<h2>Scouting — next draft class</h2>
    <p>Scout points: <b>${S.scoutPts}</b> <span class="dim tt" title="1st point on a prospect tightens his range. 2nd point reveals exact rating + ceiling. You gain +2 points per week (max 24 banked) — scout all season, don't hoard.">(?)</span>
    &nbsp; ${posTabs()}</p>
    <p class="dim small">${S.nextClass.length} prospects in the class · showing ${Math.min(60, shown.length)} of ${shown.length}${prospectPos === "ALL" ? "" : " at " + prospectPos}</p>
    <table><tr class="hdr"><td>#</td><td>Pos</td><td>Prospect</td><td>Age</td><td>Scouted</td><td>Ceiling</td><td></td></tr>`;
  shown.slice(0, 60).forEach((p, i) => {
    const range = p.scoutLo === p.scoutHi ? `<b>${p.scoutLo}</b>` : `${p.scoutLo}–${p.scoutHi}`;
    const btn = (p.scouted || 0) >= 2 ? "<span class='dim small'>fully scouted</span>"
      : S.scoutPts > 0 ? `<button class="mini" onclick="__gm.scout(${p.id})">SCOUT (1pt)</button>` : "";
    html += `<tr><td>${i + 1}</td><td>${p.pos}</td><td>${p.name}</td><td>${p.age}</td>
      <td>${range}</td><td class="dim small">${p.ceiling || ""}</td><td>${btn}</td></tr>`;
  });
  return html + "</table>";
}

function viewDraft() {
  if (!S.draft) {
    const sc = viewScouting();
    return sc || "<p class='dim'>The draft follows free agency.</p>";
  }
  const D = S.draft;
  const slot = D.slots[D.idx] || D.slots[D.slots.length - 1];
  const onClock = slot.owner;
  const myClock = onClock === S.teamId;
  let html = `<div class="draftbanner"><div class="draftbanner-inner">
      <h2 style="margin:0">🏈 DRAFT DAY — Round ${slot.round}, Pick ${(D.idx % 32) + 1}</h2>
      <p style="margin:6px 0 0">On the clock: ${chip(onClock)} <b>${teamName(onClock)}</b>${myClock ? " — <b class='win'>YOUR PICK!</b>" : ""}</p>
    </div></div>`;
  // team needs summary
  const chart = depthChart(S.league[S.teamId]);
  const needs = Object.entries(TEMPLATE)
    .filter(([pos, want]) => chart[pos].length < want || (chart[pos][0] && chart[pos][0].ovr < 74))
    .map(([pos]) => pos);
  html += `<p class="dim">Your needs: ${needs.length ? needs.join(", ") : "none — best available"}</p>`;
  if (myClock && D.offerHandled !== D.idx && !D.offer) D.offer = genPickOffer();
  if (myClock && D.offer) {
    const o = D.offer;
    html += `<div class="coachcard"><b>${teamName(o.partner)} want to trade up</b> — they covet <b>${o.covet}</b>.
      Their offer: your pick (R${o.round}P${(D.idx % 32) + 1}) for their <b>R${o.round}P${(o.backIdx % 32) + 1}</b>
      <b>PLUS their R${D.slots[o.extraIdx].round}</b> later in this draft.
      <button class="mini" onclick="__gm.acceptPickTrade()">ACCEPT — TRADE DOWN</button>
      <button class="mini danger" onclick="__gm.declinePickTrade()">STAY PUT</button></div>`;
  }
  const myRemainingPicks = D.slots.slice(D.idx).filter(sl => sl.owner === S.teamId);
  const rookiePool = myRemainingPicks.reduce((sum, sl) => sum + rookieContract(sl.round).salary, 0);
  const dRoom = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  if (dRoom !== Infinity) {
    const short = rookiePool > dRoom;
    html += `<p class="${short ? "loss" : "dim"}">Cap room $${dRoom}M · your remaining picks will cost ~$${rookiePool.toFixed(1)}M in rookie contracts${short ? " — ⚠️ THIS WILL PUT YOU OVER THE CAP (trade picks or clear salary)" : ""}</p>`;
  }
  html += `<p>${posTabs()}</p>
  <table><tr class="hdr"><td>#</td><td>Pos</td><td>Prospect</td><td>Age</td><td>Scouted</td><td>Ceiling</td><td></td></tr>`;
  filterProspects(D.prospects).slice(0, 40).forEach((p, i) => {
    const range = p.scoutLo === p.scoutHi ? `<b>${p.scoutLo}</b>` : `${p.scoutLo}–${p.scoutHi}`;
    html += `<tr><td>${i + 1}</td><td>${p.pos}</td><td>${p.name}</td><td>${p.age}</td>
      <td>${range}</td><td class="dim small">${p.ceiling || ""}</td>
      <td>${myClock ? `<button class="mini" onclick="__gm.userDraftPickById(${p.id})">PICK</button>` : ""}</td></tr>`;
  
  });
  html += "</table>";
  if (D.log.length) {
    html += `<h3>Recent picks</h3><div class="dim small">` +
      D.log.slice(0, 14).map(x => `${x.mine ? "⭐ " : ""}R${x.round}P${x.pick} ${chip(x.team)}${x.via ? " (via " + x.via + ")" : ""} — ${x.name} (${x.pos})`).join("<br>") + "</div>";
  }
  return html;
}

function viewFinances() {
  const roster = [...S.league[S.teamId]].sort((a, b) => b.contract.salary - a.contract.salary);
  const pr = payroll(roster);
  const dead = S.deadMoney[S.teamId] || 0;
  const room = capRoom(roster, dead, S.capMode);
  const capTxt = S.capMode === "none" ? "No cap (sandbox)" :
    S.capMode === "soft" ? `Soft cap $${CAP_LIMIT}M (can exceed to $${Math.round(CAP_LIMIT * 1.15)}M)` :
    `Hard cap $${CAP_LIMIT}M`;
  let html = `<h2>Finances</h2>`;
  if (room !== Infinity && room < 0) {
    html += `<div class="coachcard" style="border-left:4px solid #ff7b72"><b class="loss">⚠️ $${Math.abs(room).toFixed(1)}M OVER THE CAP.</b>
      You can't sign or acquire salary. Escape routes: TRADE players for picks (salary-shedding trades are always allowed), or CUT (30% dead money, 70% relief).</div>`;
  }
  html += `<p class="tt" title="Changing level takes effect right away. Each season's Dynasty Score counts at the easiest level you used during that season.">Difficulty:
    <select id="diffSel" onchange="__gm.setDifficulty(this.value)">${Object.entries(DIFFS).map(([k, d]) => `<option value="${k}" ${k === diffKey() ? "selected" : ""}>${d.icon} ${d.name}</option>`).join("")}</select>
    <span class="dim small">${DIFF().blurb}</span></p>`;
  html += `<p>${capTxt}<br>Payroll: <b>$${pr}M</b> · Dead money: $${dead}M · Room: <b class="${room !== Infinity && room < 10 ? "loss" : "win"}">$${room === Infinity ? "∞" : room + "M"}</b></p>
    <table><tr class="hdr"><td>Pos</td><td>Player</td><td>Age</td><td>OVR</td><td>Salary</td><td>Years</td><td></td></tr>`;
  for (const p of roster) {
    let ext = "";
    if (p.contract.years === 1 && S.phase === "season") {
      const ask = extensionAsk(p);
      ext = `<button class="mini" onclick="__gm.userExtend(${p.id})"
        title="Extend before he hits free agency">EXTEND $${ask.salary}M×${ask.years}</button> `;
    }
    const expiring = p.contract.years === 1 ? ' <span class="loss small">expiring</span>' : "";
    html += `<tr${p.real ? "" : ' class="genp"'}><td>${p.pos}</td><td>${pn(p)}${expiring}</td><td>${p.age}</td><td>${p.ovr}</td>
      <td>$${p.contract.salary}M</td><td>${p.contract.years}</td>
      <td>${ext}<button class="mini danger" onclick="__gm.userCut(${p.id})">CUT</button></td></tr>`;
  }
  return html + "</table><div class='dim small'>Extend expiring players during the season to keep them off the market (they charge a premium for security).</div>";
}

function coachCard(c, extra = "") {
  const stars = "★".repeat(c.quality) + "☆".repeat(3 - c.quality);
  return `<div class="coachcard"><b>${c.name}</b> <span class="dim">${stars}</span><br>
    <b>${SCHEMES[c.scheme].name}</b> — <span class="dim">${SCHEMES[c.scheme].desc}</span>${extra}</div>`;
}

function viewCoach() {
  const c = S.coaches[S.teamId];
  const u = teamUnits(S.league[S.teamId]);
  const fit = coachFit(c, u);
  const m = coachMods(c, u);
  const fmt = v => (v >= 0 ? "+" : "") + v.toFixed(1);
  let html = `<h2>Coaching & Team Identity</h2>` + coachCard(c,
    `<br><span class="tt" title="How well your roster suits the scheme. Build the right units and the identity bonus grows.">Roster fit: <b>${Math.round(fit * 100)}%</b></span>
     · Effect: <span class="dim">Pass off ${fmt(m.offPass)} · Run off ${fmt(m.offRun)} · Pass def ${fmt(m.defPass)} · Run def ${fmt(m.defRun)}</span>`);
  html += `<p class="dim small">Your coach's scheme is your team identity. Want a "defense team"? Hire a Defense First coach and stack defenders — the fit bonus amplifies them. Identity changes are offseason-only (free agency window).
    Stars matter beyond the bonus: a ★★★ staff reads each opponent sharply (OC's read on the Season page) and disguises a lopsided gameplan, so you can lean harder before defenses key on it.</p>`;
  if (S.phase === "freeagency" && S.coachMarket.length) {
    html += `<h3>Available coaches (hire replaces your current coach)</h3>`;
    S.coachMarket.forEach((cand, i) => {
      html += coachCard(cand, ` <button class="mini" onclick="__gm.hireCoach(${i})">HIRE</button>`);
    });
  } else {
    html += `<p class="dim">Coach market opens during free agency.</p>`;
  }
  return html;
}

function tradesOpen() {
  // draft-day deals are classic GM play — and the cap-relief escape hatch when
  // rookie contracts push you over (user report: "over cap and I can't do anything")
  return (S.phase === "season" && S.week <= 8) || S.phase === "freeagency" || S.phase === "draft";
}
// During the draft, a current-year pick in the book is only tradeable while its
// slot hasn't been exercised yet (stale book entries for spent picks stay dead).
function pickLive(k) {
  if (S.phase !== "draft" || !S.draft) return true;
  const idx = S.draft.slots.findIndex(sl => sl.round === k.round && sl.slotTeam === k.from);
  return idx >= S.draft.idx;
}

// ---------------------------------------------------------------- storylines
// Season-open beats that make year 4 feel different from year 1.
function seasonStorylines(rng) {
  S.holdout = null;
  // HOLDOUT: a greedy/mercenary star clearly outplaying his contract wants a new one.
  // Franchise-tagged players never hold out — that's half the point of the tag.
  const candidates = S.league[S.teamId].filter(p => {
    const key = personaOf(p);
    return (key === "greedy" || key === "mercenary") && p.ovr >= 82 && p.id !== S.franchiseTag
      && p.contract && p.contract.salary < extensionAsk(p).salary * 0.6;
  }).sort((a, b) => b.ovr - a.ovr);
  if (candidates.length && rng.chance(0.6)) {
    const p = candidates[0];
    const base = extensionAsk(p);
    const ask = { salary: Math.round(base.salary * 1.1 * 10) / 10, years: Math.max(2, base.years) };
    S.holdout = { id: p.id, ask, resolved: false };
    S.news.unshift({ week: 0, season: S.seasonNum,
      text: `HOLDOUT: ${p.name} (${p.pos} ${p.ovr}) wants a new deal — $${ask.salary}M × ${ask.years}y. Pay him or he sits 3 weeks.` });
  }
  // RETIREMENT WATCH: aging legends on their possible final ride (league-wide, max 3)
  let watches = 0;
  for (const roster of Object.values(S.league)) {
    for (const p of roster) {
      if (watches >= 3) break;
      if (p.age >= 34 && hofScore(p) >= 200 && p.rwatchSeason !== S.seasonNum) {
        p.rwatchSeason = S.seasonNum;
        watches++;
        S.news.unshift({ week: 0, season: S.seasonNum,
          text: `RETIREMENT WATCH: ${p.name} (${p.teamId} ${p.pos}, ${p.age}) enters what may be his final ride — a Hall of Fame case is on the line` });
      }
    }
  }
}
function resolveHoldout(pay) {
  const H = S.holdout;
  if (!H || H.resolved) return;
  const p = S.league[S.teamId].find(x => x.id === H.id);
  if (!p) { S.holdout = null; save(); render(); return; }
  if (pay) {
    const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
    if (room !== Infinity && H.ask.salary - p.contract.salary > room) {
      alert(`Not enough cap room (needs $${(H.ask.salary - p.contract.salary).toFixed(1)}M more). Clear salary or let him sit.`);
      return;
    }
    p.contract = { salary: H.ask.salary, years: H.ask.years };
    S.news.unshift({ week: S.week + 1, season: S.seasonNum,
      text: `🤝 ${p.name} gets his money ($${H.ask.salary}M/yr) — holdout over, back in the building` });
  } else {
    p.injuredWeeks = Math.max(p.injuredWeeks, 3);   // he sits — the depth chart carries on
    S.news.unshift({ week: S.week + 1, season: S.seasonNum,
      text: `🧊 ${teamName(S.teamId)} refuse ${p.name}'s demands — he'll sit the next 3 weeks` });
  }
  S.holdout = { ...H, resolved: true };
  save(); render();
}
// 🏈 FRANCHISE PLAYER: one tag, set from the player card. He extends at a discount
// and never holds out. Moving the tag is allowed — telling the old guy is on you.
function setFranchiseTag(id) {
  const p = S.league[S.teamId].find(x => x.id === id);
  if (!p) return;
  S.franchiseTag = id;
  S.news.unshift({ week: S.week + 1, season: S.seasonNum,
    text: `🏈 ${p.name} named the FRANCHISE PLAYER — the locker room takes note` });
  closePcard();
  save(); render();
}

// ---------------------------------------------------------------- trade deadline
// Weeks 7-9 are DEADLINE SEASON: winning teams turn buyers (more calls, fatter
// premiums), losing teams turn sellers (veterans go ~20% under sticker).
// 🤝 NEGOTIATING MOOD: each front office prices trades a little differently each
// week (seeded — no reroll-scumming). 0.90 = motivated seller, 1.12 = wants a premium.
// This is where "a good deal now and then" lives for user-proposed trades.
function hash01(...parts) {
  let h = (S.seed >>> 0) || 1;
  for (const part of parts) {
    for (const ch of String(part)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  }
  return (h % 100000) / 100000;
}
// 🧑‍💼 RIVAL GM PERSONALITIES: every front office has a persistent archetype
// (seeded per franchise) that shifts WHAT they value in a package, on top of the
// weekly mood. Shop the package to the right buyer.
const GM_ARCHETYPES = {
  winnow:  { icon: "🏆", name: "win-now",   desc: "covets proven veterans; draft picks bore him" },
  rebuild: { icon: "🌱", name: "rebuilder", desc: "covets draft picks and players 25 and under" },
  caphawk: { icon: "🧮", name: "cap hawk",  desc: "loves salary relief, hates taking on money" },
  gambler: { icon: "🎲", name: "gambler",   desc: "streaky — his hot and cold weeks run hotter and colder" },
};
function gmArchetype(teamId) {
  if (teamId === S.teamId) return null;
  const keys = Object.keys(GM_ARCHETYPES);
  return keys[Math.floor(hash01("gmArch", teamId) * keys.length)];
}
// multiplier on the acceptance threshold (<1 = easier sell) given MY outgoing package
function archetypeLean(arch, myAssets, partnerId, mood, theirSalary) {
  if (!arch) return 1;
  const mine = myAssets.players.map(pid => S.league[S.teamId].find(p => p.id === pid)).filter(Boolean);
  const pv = mine.reduce((s, p) => s + playerValue(p), 0);
  const pickV = myAssets.picks.reduce((s, r) => s + (PICK_VALUE[r.round != null ? r.round : r] || 0), 0)
              + myAssets.fpicks.reduce((s, r) => s + (PICK_VALUE[r.round != null ? r.round : r] || 0) * 0.6, 0);
  const total = Math.max(1, pv + pickV);
  const youngV = mine.filter(p => p.age <= 25).reduce((s, p) => s + playerValue(p), 0);
  const vetV = mine.filter(p => p.age >= 27 && p.ovr >= 76).reduce((s, p) => s + playerValue(p), 0);
  if (arch === "rebuild") return 1 - 0.12 * ((pickV + youngV * 0.7) / total) + 0.05 * (vetV / total);
  if (arch === "winnow") return 1 - 0.12 * (vetV / total) + 0.06 * (pickV / total);
  if (arch === "caphawk") {
    const inSal = mine.reduce((s, p) => s + (p.contract ? p.contract.salary : 0), 0);
    const net = inSal - (theirSalary || 0); // + = they take on money
    return Math.max(0.9, Math.min(1.1, 1 + net * 0.004));
  }
  if (arch === "gambler") return 1 + (mood - 1) * 0.8; // amplifies the weekly mood swing
  return 1;
}
function tradeMood(partnerId) {
  let h = (S.seed ^ (S.seasonNum * 2654435761) ^ ((S.week + 1) * 40503)) >>> 0;
  for (const ch of partnerId) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return 0.90 + ((h % 1000) / 1000) * 0.22;   // 0.90 .. 1.12
}
function moodLabel(m) {
  return m < 0.96 ? { icon: "🔥", txt: "motivated to deal" }
       : m > 1.06 ? { icon: "💎", txt: "asking a premium" }
       : { icon: "😐", txt: "by-the-book" };
}
function deadlineWindow() { return S.phase === "season" && S.week >= 6 && S.week <= 8; }  // weeks 7-9 shown to the user
function teamRecord(id) { const st = S.standings[id]; return st ? st.w - st.l : 0; }
function sellerTeams() { return TEAMS.filter(t => t.id !== S.teamId && teamRecord(t.id) <= -2).map(t => t.id); }
function buyerTeams() { return TEAMS.filter(t => t.id !== S.teamId && teamRecord(t.id) >= 2).map(t => t.id); }
function fireSaleList() {
  const sellers = new Set(sellerTeams());
  const out = [];
  for (const tid of sellers) {
    for (const p of S.league[tid]) {
      if (p.ovr >= 74 && (p.age >= 29 || p.contract.years === 1) && p.injuredWeeks === 0) {
        out.push(p);
      }
    }
  }
  return out.sort((a, b) => b.ovr - a.ovr).slice(0, 8);
}
function shopPlayer(teamId, pid) {
  if (!S.tradeUI) S.tradeUI = { partner: teamId, mine: [], theirs: [], minePicks: [], theirPicks: [], mineFPicks: [], theirFPicks: [], verdict: null };
  S.tradeUI.partner = teamId;
  S.tradeUI.theirs = [pid];
  S.tradeUI.mine = []; S.tradeUI.minePicks = []; S.tradeUI.theirPicks = [];
  S.tradeUI.mineFPicks = []; S.tradeUI.theirFPicks = []; S.tradeUI.verdict = null;
  activeView = "trades";
  render();
}

function viewTrades() {
  if (!tradesOpen()) return `<h2>Trade Center</h2><p class='dim'>Trades are open weeks 1–9, during free agency, and on draft day. ${S.phase === "season" ? "The deadline has passed for this season." : ""}</p>`;
  if (!S.tradeUI) S.tradeUI = { partner: S.teamId === "GB" ? "CHI" : "GB", mine: [], theirs: [], minePicks: [], theirPicks: [], mineFPicks: [], theirFPicks: [], verdict: null };
  if (!S.tradeUI.mineFPicks) { S.tradeUI.mineFPicks = []; S.tradeUI.theirFPicks = []; } // migrate open UIs
  // migrate pre-keyed selections (bare round numbers) — clear them, they're ambiguous now
  for (const k of ["minePicks", "theirPicks", "mineFPicks", "theirFPicks"]) {
    if ((S.tradeUI[k] || []).some(x => typeof x !== "string")) S.tradeUI[k] = [];
  }
  let offerHtml = "";
  if (S.phase === "draft") {
    offerHtml += `<div class="coachcard" style="border-left:4px solid #ffc62f"><b>🏈 DRAFT-DAY TRADES ARE OPEN.</b>
      <span class="dim">Deal players or remaining picks — the board re-slots instantly. Over the cap? Salary-shedding trades are always legal.</span></div>`;
  }
  if (deadlineWindow()) {
    const weeksLeft = 9 - (S.week + 1);
    const sellers = sellerTeams();
    offerHtml += `<div class="coachcard" style="border-left:4px solid #ff8f9f"><b>🔥 TRADE DEADLINE ${weeksLeft <= 0 ? "— FINAL WEEK!" : `— ${weeksLeft + 1} weeks left`}</b><br>
      <span class="dim">Contenders are buying (expect rich offers for your stars). Sellers accept ~20% under value:</span>
      ${sellers.length ? sellers.map(id => chip(id)).join(" ") : '<span class="dim">nobody is selling yet</span>'}</div>`;
    const sale = fireSaleList();
    if (sale.length) {
      offerHtml += `<h3>Fire sale — veterans on the block</h3><table><tr class="hdr"><td>Team</td><td>Player</td><td>Age</td><td>OVR</td><td>Deal</td><td></td></tr>`;
      for (const p of sale) {
        offerHtml += `<tr><td>${chip(p.teamId)}</td><td>${pn(p)}</td><td>${p.age}</td><td><b>${p.ovr}</b></td>
          <td class="dim">$${p.contract.salary}M × ${p.contract.years}y</td>
          <td><button class="mini" onclick="__gm.shopPlayer('${p.teamId}', ${p.id})">SHOP</button></td></tr>`;
      }
      offerHtml += "</table>";
    }
  }
  if (S.aiOffer) {
    const o = S.aiOffer;
    const giveDesc = o.giveIds.map(id => {
      const p = S.league[o.from].find(x => x.id === id);
      return p ? `${p.name} (${p.pos} ${p.ovr})` : null;
    }).filter(Boolean).concat(o.givePicks.map(r => `R${r} pick`))
      .concat((o.giveFPicks || []).map(r => `next-yr R${r} pick`)).join(" + ");
    offerHtml = `<div class="coachcard offer"><b>📞 INCOMING OFFER</b> — ${chip(o.from)} ${teamName(o.from)} want
      <b>${o.wantName}</b> (${o.wantPos}) and offer: <b>${giveDesc || "nothing?"}</b>
      <br><button class="mini" onclick="__gm.acceptOffer()">ACCEPT</button>
      <button class="mini danger" onclick="__gm.rejectOffer()">REJECT</button>
      <span class="dim small"> expires in ${Math.max(0, S.aiOffer.week + 3 - S.week)} wk</span></div>`;
  }
  // 📣 trade block
  S.block = (S.block || []).filter(pid => S.league[S.teamId].some(p => p.id === pid));
  if (S.block.length) {
    let bh = `<div class="coachcard" id="blockBox" style="border-left:4px solid #8fd0a0"><b>📣 YOUR TRADE BLOCK</b> <span class="dim small">Bids come from teams your player would start for. New bids every week.</span>`;
    for (const pid of S.block) {
      const p = S.league[S.teamId].find(x => x.id === pid);
      const offers = blockOffers(pid);
      bh += `<div style="margin-top:8px">${p.pos} <b>${pn(p)}</b> <span class="dim">${p.age}y · ${p.ovr} OVR · book value ${playerValue(p)}v</span>
        <button class="mini danger" onclick="__gm.blockToggle(${pid})">TAKE OFF BLOCK</button>`;
      if (!offers.length) bh += `<div class="dim small">No bids this week. Nobody he would start for is offering enough. Check back next week.</div>`;
      offers.forEach((o, i) => {
        const desc = o.giveIds.map(id => { const x = S.league[o.from].find(y => y.id === id); return x ? `${x.name} (${x.pos} ${x.ovr}, ${x.age}y)` : null; }).filter(Boolean)
          .concat(o.givePicks.map(r => `R${r} pick`)).concat(o.giveFPicks.map(r => `next-yr R${r} pick`)).join(" + ");
        bh += `<div class="small" style="margin:3px 0 0 10px">${chip(o.from)} offer <b>${desc}</b> <span class="${o.value >= o.book ? "win" : "dim"}">(${o.value}v${o.need ? ", 🎯 they need a " + p.pos : ""})</span>
          <button class="mini" onclick="__gm.acceptBlockOffer(${pid}, ${i})">ACCEPT</button></div>`;
      });
      bh += `</div>`;
    }
    offerHtml += bh + `</div>`;
  }
  const T = S.tradeUI;
  const partners = TEAMS.filter(t => t.id !== S.teamId);
  let html = `<h2>Trade Center</h2>${offerHtml}<p>Partner:
    <select onchange="__gm.tradePartner(this.value)">` +
    partners.map(t => `<option value="${t.id}" ${t.id === T.partner ? "selected" : ""}>${t.city} ${t.name}</option>`).join("") +
    `</select> <span class="dim small">${(() => { const m = moodLabel(tradeMood(T.partner)); const ar = GM_ARCHETYPES[gmArchetype(T.partner)];
      return `${m.icon} front office is ${m.txt} this week · GM: ${ar.icon} <b>${ar.name}</b> — ${ar.desc}`; })()}</span></p>
    <p class="small" style="margin:-4px 0 8px"><span class="tt" title="A team pays up to 25% over book value for a player who fills one of these holes and would start for them. Players who would only be depth for them go for 10% under. Your players marked 🎯 are worth more to this team.">🎯 They need:</span> ${(() => {
      const nd = teamNeeds(S.league[T.partner]).filter(n => n.pos !== "K").slice(0, 4);
      return nd.length ? nd.map(n => `<b>${n.pos}</b> <span class="dim">(starter ${n.ovr})</span>`).join(" · ") : '<span class="dim">no glaring holes, so they pay book value</span>'; })()}</p><div class="divgrid">`;
  const side = (teamId, sel, picksSel, tag) => {
    const roster = [...S.league[teamId]].sort((a, b) => b.ovr - a.ovr); // FULL roster
    let h = `<div><h3>${chip(teamId)} send: <span class="dim small">(${roster.length} players)</span></h3><div class="scrollbox"><table>`;
    for (const p of roster) {
      const on = sel.includes(p.id);
      h += `<tr class="${on ? "me" : ""}"><td><input type="checkbox" ${on ? "checked" : ""}
        onchange="__gm.tradeToggle('${tag}', ${p.id})"></td>
        <td>${p.pos} ${p.name}</td><td>${p.age}y <b>${p.ovr}</b></td>
        ${(() => { if (tag !== "mine") return `<td class="dim tt" title="Trade value">${playerValue(p)}v</td>`;
          const m = tradeFit(S.league[T.partner], p).mult, v = Math.round(playerValue(p) * m), onB = (S.block || []).includes(p.id);
          return `<td class="${m > 1 ? "win" : "dim"} tt" title="${m > 1 ? "Fills a need for this team: worth more to them than book value" : m < 1 ? "Would only be depth for this team: worth less to them" : "Trade value to this team"}">${v}v${m > 1 ? " 🎯" : ""}</td>
            <td><button class="mini blk${onB ? " on" : ""}" title="${onB ? "Take him off your trade block" : "Put him on your trade block: teams he would start for send bids"}" onclick="__gm.blockToggle(${p.id})">📣</button></td>`; })()}</tr>`;
    }
    // checkboxes key on round:origin — a team holding TWO same-round picks
    // (its own + one acquired) gets two independently-selectable boxes
    h += `</table></div><div>Picks: `;
    for (const k of [...S.picks[teamId]].sort((x, y) => x.round - y.round).filter(pickLive)) {
      const key = k.round + ":" + k.from;
      const on = picksSel.includes(key);
      h += `<label><input type="checkbox" ${on ? "checked" : ""}
        onchange="__gm.tradeTogglePick('${tag}', '${key}')"> R${k.round}${k.from !== teamId ? " (via " + k.from + ")" : ""}</label> `;
    }
    const fSel = tag === "mine" ? T.mineFPicks : T.theirFPicks;
    h += `</div><div class="tt" title="Next year's picks trade at a discount (~60% of a current pick). Sell them to win now; collect them to rebuild.">Next-year picks: `;
    for (const k of [...S.futurePicks[teamId]].sort((x, y) => x.round - y.round)) {
      const key = k.round + ":" + k.from;
      const on = fSel.includes(key);
      h += `<label><input type="checkbox" ${on ? "checked" : ""}
        onchange="__gm.tradeTogglePick('${tag}', '${key}', true)"> R${k.round}${k.from !== teamId ? " (via " + k.from + ")" : ""}</label> `;
    }
    return h + `</div></div>`;
  };
  html += side(S.teamId, T.mine, T.minePicks, "mine");
  html += side(T.partner, T.theirs, T.theirPicks, "theirs");
  html += `</div><p><button class="advance" onclick="__gm.tradePropose()">PROPOSE TRADE</button></p>`;
  if (T.verdict) html += `<p class="${T.verdict.accept ? "win" : "loss"}"><b>${T.verdict.accept ? "ACCEPTED" : "REJECTED"}:</b> ${T.verdict.reason}</p>`;
  if (T.counter && T.verdict && !T.verdict.accept) html += `<div class="coachcard offer" id="counterBox"><b>🤝 COUNTER-OFFER</b> from the ${TEAM_BY_ID[T.partner].name}: “${T.counter.text}”
    <button class="mini" onclick="__gm.acceptCounter()">ACCEPT COUNTER</button></div>`;
  return html;
}

const VIEWS = {
  standings: viewStandings, roster: viewRoster, schedule: viewSchedule,
  leaders: viewLeaders, playoffs: viewBracket, boxscore: viewBoxScore,
  freeagency: viewFreeAgency, draft: viewDraft, finances: viewFinances,
  news: viewNews, coach: viewCoach, trades: viewTrades,
};
let activeView = "schedule";

// Awards Night: once per season, when the offseason begins, walk the four awards
// on stage — ROY -> DPOY -> OPOY -> MVP, saving the big one for last.
function runAwardsNight() {
  S.awardsCeremonySeason = S.seasonNum;
  save();
  const seq = [
    ["ROOKIE OF THE YEAR", S.lastAwards.roy],
    ["DEFENSIVE PLAYER OF THE YEAR", S.lastAwards.dpoy],
    ["OFFENSIVE PLAYER OF THE YEAR", S.lastAwards.opoy],
    ["MOST VALUABLE PLAYER", S.lastAwards.mvp],
  ].filter(x => x[1]);
  if (S.lastAllPro && S.lastAllPro.length) seq.push(["__ALLPRO__", null]);
  if (!seq.length) return;
  const div = document.createElement("div");
  div.id = "awardsNight";
  document.body.appendChild(div);
  let i = 0;
  const show = () => {
    if (i >= seq.length) { div.remove(); return; }
    const [label, w] = seq[i++];
    sfx.fanfare();
    if (label === "__ALLPRO__") {
      const mineCt = S.lastAllPro.filter(ap => ap.teamId === S.teamId).length;
      div.innerHTML = `<div class="revealcard">
        <div class="dim" style="letter-spacing:3px">AWARDS NIGHT — SEASON ${S.seasonNum}</div>
        <h2 class="champ" style="margin:12px 0 6px">★ GRIDIRON ALL-PRO TEAM</h2>
        <div style="text-align:left;display:inline-block;margin:6px 0">` +
        S.lastAllPro.map(ap => `<div style="margin:3px 0"><b style="display:inline-block;width:34px">${ap.pos}</b> ${logo(ap.teamId, 18)} ${ap.name}${ap.teamId === S.teamId ? " ⭐" : ""}</div>`).join("") +
        `</div>${mineCt ? `<p class="win" style="margin:8px 0">⭐ ${mineCt} OF YOURS MADE THE TEAM! ⭐</p>` : ""}
        <button class="revealbtn">CLOSE THE CURTAIN 🏆</button></div>`;
      div.querySelector(".revealbtn").onclick = show;
      return;
    }
    const mine = w.teamId === S.teamId;
    div.innerHTML = `<div class="revealcard">
      <div class="dim" style="letter-spacing:3px">AWARDS NIGHT — SEASON ${S.seasonNum}</div>
      <h2 class="champ" style="margin:12px 0 6px">${label}</h2>
      <p style="font-size:26px;margin:10px 0">${logo(w.teamId, 36)} <b>${w.name}</b> <span class="dim">(${w.pos}, ${w.teamId})</span></p>
      <p style="margin:4px 0">${w.line}</p>
      ${mine ? '<p class="win" style="margin:8px 0">⭐ THAT\'S YOUR GUY! ⭐</p>' : ""}
      <button class="revealbtn">${i >= seq.length ? "CLOSE THE CURTAIN 🏆" : "NEXT AWARD ▶"}</button></div>`;
    div.querySelector(".revealbtn").onclick = show;
  };
  show();
}

// ---------------------------------------------------------------- music director
// One decision point: what should be playing right now? Missing mp3s fail silent.
let victoryLock = false, pendingVictoryMusic = false;
function updateMusic() {
  if (victoryLock) return;
  const tk = document.getElementById("ticker");
  if (tk && !tk.classList.contains("hidden")) return;   // the ticker owns the speakers
  if (pendingVictoryMusic) {
    pendingVictoryMusic = false;
    victoryLock = true;
    playMusic("victory", { loop: false, vol: 0.4, onend: () => { victoryLock = false; updateMusic(); } });
    return;
  }
  if (!S) { playMusic("menu"); return; }
  let want = "menu";
  if (activeView === "draft" && S.draft) want = "draft";
  else if (S.phase === "offseason" || S.phase === "fired") want = "offseason";
  playMusic(want, { vol: 0.28 });
}

// Team colours drive the chrome (top bar, advance button, nav accent, headers). color2 is the accent unless it is
// near-white/black, in which case the gold stays so headers remain readable.
function applyTheme() {
  const r = document.documentElement.style;
  const t = S && TEAM_BY_ID[S.teamId];
  if (!t) { r.setProperty("--team", "#2e7d32"); r.setProperty("--team2", "#ffc62f"); r.setProperty("--accent", "#ffc62f"); r.setProperty("--teamText", "#fff"); return; }
  const lum = hex => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const c2ok = lum(t.color2) > 0.12 && lum(t.color2) < 0.92;
  r.setProperty("--team", t.color); r.setProperty("--team2", c2ok ? t.color2 : "#ffc62f"); r.setProperty("--accent", c2ok ? t.color2 : "#ffc62f");
  r.setProperty("--teamText", lum(t.color) > 0.55 ? "#0b0d12" : "#fff");
}
const ovrBadge = v => `<span class="ovr ${v >= 90 ? "t5" : v >= 80 ? "t4" : v >= 70 ? "t3" : v >= 60 ? "t2" : "t1"}">${v}</span>`;
const barColor = v => v >= 90 ? "#ffd54f" : v >= 80 ? "#7ee787" : v >= 70 ? "#7cc4ff" : v >= 60 ? "#b0b7bc" : "#6b7280";
function formStrip(teamId, n = 5) {
  const res = [];
  for (let w = 0; w < (S.schedule || []).length && w <= S.week; w++) {
    const g = (S.schedule[w] || []).find(x => x.played && (x.home === teamId || x.away === teamId)); if (!g) continue;
    const my = g.home === teamId ? g.scoreHome : g.scoreAway, th = g.home === teamId ? g.scoreAway : g.scoreHome; res.push(my > th ? "w" : my < th ? "l" : "t");
  }
  const last = res.slice(-n); return `<span class="form" title="Last ${last.length} games">${last.map(x => `<i class="${x}"></i>`).join("")}</span>`;
}
function render() {
  if (S) document.body.classList.remove("door");
  applyTheme();
  updateMusic();
  if (S && S.phase === "offseason" && S.lastAwards && S.awardsCeremonySeason !== S.seasonNum
      && !document.getElementById("awardsNight") && !document.getElementById("moment")) {
    runAwardsNight();
  }
  if (S && S.phase === "fired") {
    $("#topbar").innerHTML = `<b>GRIDIRON GM</b>`;
    const candidates = [...TEAMS].map(t => {
      const u = teamUnits(S.league[t.id]);
      return { t, v: (u.offPass + u.offRun + u.defPass + u.defRun) / 4 };
    }).sort((a, b) => a.v - b.v).slice(0, 10);
    $("#content").innerHTML = `<h2 class="loss">YOU'RE FIRED.</h2>
      <p>After ${S.seasonNum} season${S.seasonNum > 1 ? "s" : ""}, ${teamName(S.teamId)} ownership has moved on.
      Your record: ${S.history.map(h => h.record).join(", ")}. Final Dynasty Score: <b style="color:#c9a227">${dynastyScore().toLocaleString()}</b> (posted to the leaderboard).</p>
      <p><button class="sharebtn" onclick="__gm.seasonCard()">📇 Last season's card (share)</button></p>
      <h3>Rebuild elsewhere — these franchises will take your call:</h3>
      <div class="pickgrid">` + candidates.map(c =>
        `<button class="pick" data-id="${c.t.id}" style="border-color:${c.t.color}" onclick="__gm.takeOver('${c.t.id}')">
          ${logo(c.t.id, 30)} <b>${c.t.id}</b> ${c.t.city} ${c.t.name}</button>`).join("") + `</div>
      <p class="dim small">…or use "Reset franchise" in the nav to start completely over.</p>`;
    return;
  }
  renderTop();
  syncNav();
  $("#content").innerHTML = VIEWS[activeView]();
}

// Player of the Game: best statline on the winning side (whole game on a tie).
// Same weighting family as computeAwards so "best" feels consistent.
function playerOfTheGame(myGame, hs, as) {
  const winner = hs > as ? myGame.home : as > hs ? myGame.away : null;
  const pool = [];
  for (const [team, side] of Object.entries(myGame.box)) {
    if (winner && team !== winner) continue;
    for (const e of side) pool.push({ team, ...e });
  }
  const sc = g => (g.passYd || 0) + (g.passTD || 0) * 40 - (g.ints || 0) * 25 +
    ((g.rushYd || 0) + (g.recYd || 0)) * 1.2 + ((g.rushTD || 0) + (g.recTD || 0)) * 40 +
    (g.sacks || 0) * 45 + (g.defInts || 0) * 55 + (g.fgm || 0) * 10;
  const best = pool.reduce((b, p) => (!b || sc(p.g) > sc(b.g)) ? p : b, null);
  if (!best || sc(best.g) < 40) return null;   // nobody popped — skip the honor
  const g = best.g, parts = [];
  if (g.passYd) parts.push(`${g.passYd} pass yds${g.passTD ? `, ${g.passTD} TD` : ""}`);
  if (g.rushYd) parts.push(`${g.rushYd} rush yds${g.rushTD ? `, ${g.rushTD} TD` : ""}`);
  if (g.recYd) parts.push(`${g.rec || 0} rec, ${g.recYd} yds${g.recTD ? `, ${g.recTD} TD` : ""}`);
  if (g.sacks) parts.push(`${g.sacks} sacks`);
  if (g.defInts) parts.push(`${g.defInts} INT`);
  if (!parts.length && g.fgm) parts.push(`${g.fgm}/${g.fga || g.fgm} FG`);
  return { ...best, line: parts.join(" · ") };
}

// ---------------------------------------------------------------- ticker
let weekHooks = null;   // rng/snapshot capture for the user's game (live decisions)

// The COACH'S CALL panel: ticker pauses BEFORE showing the marked drive's outcome.
function showDecisionPanel(ctx, onPick) {
  const old = document.getElementById("decisionBox");
  if (old) old.remove();
  const box = document.createElement("div");
  box.id = "decisionBox";
  let situation = "", btns = "";
  // Shared situation chips — the same at-a-glance strip on every call type:
  // quarter, score, ball spot (when a spot is meaningful), and clock estimate.
  const spotTxt = (s, theirs) => s == null ? null
    : theirs ? (s >= 50 ? `their ball at YOUR ${100 - s}` : `their ball at their ${s}`)
             : (s >= 50 ? `your ball at THEIR ${100 - s}` : `your ball at your ${s}`);
  const chips = [];
  if (ctx.quarter) chips.push(`Q${ctx.quarter}`);
  if (ctx.us != null) {
    chips.push(ctx.us === ctx.them ? `TIED <b>${ctx.us}–${ctx.them}</b>`
      : ctx.us > ctx.them ? `YOU LEAD <b>${ctx.us}–${ctx.them}</b>`
      : `YOU TRAIL <b>${ctx.us}–${ctx.them}</b>`);
  }
  const is4th = !ctx.type || ctx.type === "4th";
  const spotLine = spotTxt(is4th ? ctx.spot : ctx.start, ctx.type === "ice");
  if (is4th) chips.push(`<b>4TH &amp; ${ctx.toGo}</b>`);
  if (spotLine && ctx.type !== "twopt" && ctx.type !== "onside") chips.push(`🏈 ${spotLine}`);
  if (ctx.remaining != null) {
    chips.push(`⏱ ≈${Math.max(1, Math.round(ctx.remaining * 2.5))} min left · ${ctx.remaining} possession${ctx.remaining === 1 ? "" : "s"}`);
  }
  const chipRow = chips.length ? `<div class="decChips">${chips.map(c => `<span>${c}</span>`).join("")}</div>` : "";
  if (ctx.type === "half") {
    const from = Math.round(ctx.lean * 100), to = Math.round(ctx.mix * 100);
    situation = `HALFTIME. ${ctx.diff === 0 ? "All square." : `You trail by ${-ctx.diff}.`} One adjustment for the second half:`;
    btns = `<button data-c="open">🔥 OPEN IT UP<br><span>more touchdowns on your drives, and more giveaways</span></button>
      <button data-c="house">🚨 SEND THE HOUSE<br><span>more takeaways, more big plays allowed · your blitzers: ${ctx.bzTal} (${ctx.bzTal >= 81 ? "strong, good bet" : ctx.bzTal >= 76 ? "average" : "weak, risky"})</span></button>`
      + (Math.abs(to - from) >= 5 ? `<button data-c="mix">🧠 FIX THE GAMEPLAN<br><span>your staff reworks the mix: pass ${from}% → ${to}%</span></button>` : "")
      + `<button data-c="stay">📋 STICK TO THE PLAN<br><span>no changes, trust what you came in with</span></button>`;
  } else if (ctx.type === "twopt") {
    situation = `TOUCHDOWN! Go for 2, or kick the extra point?`;
    btns = `<button data-c="go2">💪 GO FOR TWO<br><span>~48% — chart says this is the moment</span></button>
      <button data-c="kick">🦶 KICK THE XP<br><span>~96% — take the sure point</span></button>`;
  } else if (ctx.type === "onside") {
    situation = `You scored — but they get the ball back. Steal it?`;
    btns = `<button data-c="onside">ONSIDE KICK!<br><span>~18% to steal the ball back — fail = they get midfield</span></button>
      <button data-c="deep">🦵 KICK DEEP<br><span>trust the defense to get one stop</span></button>`;
  } else if (ctx.type === "ice") {
    situation = `They're lining up a ${ctx.dist ? ctx.dist + "-yard " : ""}field goal to ${ctx.diff === 0 ? "WIN it" : "tie or win"} — mess with the kicker?`;
    btns = `<button data-c="ice">🧊 ICE THE KICKER<br><span>call timeout — shaken kickers miss more</span></button>
      <button data-c="hold">😤 LET THEM KICK<br><span>save the drama — no mind games</span></button>`;
  } else {
    // 4th down, asked when the drive has actually stalled: what you pick is what happens.
    const at = ctx.spot >= 50 ? `their ${100 - ctx.spot}` : `your own ${ctx.spot}`;
    const after3 = ctx.diff + 3;
    situation = `4th &amp; ${ctx.toGo} at ${at}. It's your call, Coach.`;
    btns = `<button data-c="go">🎲 GO FOR IT<br><span>about ${ctx.goPct}% to convert — fail and they take over right here</span></button>`
      + (ctx.canKick ? `<button data-c="kick">🎯 KICK THE FIELD GOAL<br><span>${ctx.dist}-yard try, about ${ctx.kickPct}% — ${after3 < 0 ? "still down " + (-after3) + " if it's good" : after3 === 0 ? "ties the game" : ctx.diff < 0 ? "takes the lead" : "pads the lead"}</span></button>` : "")
      + (ctx.canPunt ? `<button data-c="punt">🛡️ PUNT<br><span>pin them deep and trust the defense</span></button>` : "");
  }
  box.innerHTML = `<div class="dim" style="letter-spacing:2px">COACH'S CALL</div>
    <b>${situation}</b>
    ${chipRow}
    <div class="decBtns">${btns}</div>`;
  for (const b of box.querySelectorAll("button")) {
    b.onclick = () => { box.remove(); onPick(b.dataset.c); };
  }
  document.getElementById("ticker").insertBefore(box, document.getElementById("tickerLog"));
  sfx.count();
}
// What a Coach's Call led to, read off the re-simulated drive: a setup line, then the result.
// good: true = it worked for the user, false = it did not, null = nothing to cheer or groan about.
function callOutcome(ctx, choice, row) {
  const t = ctx.type || "4th", f = row.fourth || {};
  if (t === "half") return { good: null,
    setup: choice === "open" ? "🔥 The offense is opening it up" : choice === "house" ? "🚨 The defense is bringing everybody" : choice === "mix" ? "🧠 The staff redraws the gameplan" : "📋 No changes at the half",
    out: "Second half is under way." };
  if (t === "twopt") return choice === "go2"
    ? { setup: "💪 They line up for two", good: row.conv === "2G", out: row.conv === "2G" ? "TWO POINTS — GOOD!" : "NO GOOD — stopped short!" }
    : { setup: "🦶 The extra point is up", good: row.points === 7 ? null : false, out: row.points === 7 ? "Extra point is good." : "MISSED the extra point!" };
  if (t === "onside") return choice === "onside"
    ? { setup: "🏈 Onside kick — it's bouncing, bodies everywhere", good: row.onside === "win", out: row.onside === "win" ? "RECOVERED! You keep the ball!" : "They fall on it. Short field for them." }
    : { setup: "🦵 Kicking it deep", good: null, out: "Defense, it's on you." };
  if (t === "ice") { const miss = row.result === "FG-MISS";
    return { setup: choice === "ice" ? "🧊 TIMEOUT! Let him think about it" : "😤 No timeout. Here's the kick", good: miss, out: miss ? "HE MISSED IT!" : "He drills it anyway." }; }
  if (f.call === "kick") return { setup: `🎯 The kicking unit is on. ${f.dist} yards — the kick is up`, good: row.result === "FG", out: row.result === "FG" ? "IT'S GOOD!" : "NO GOOD!" };
  if (f.call === "punt") return { setup: "🛡️ The punt team trots on", good: null, out: f.pin != null ? `Punt is away — they start at their own ${f.pin}.` : "Punt is away." };
  return { setup: `🎲 The offense stays on the field! 4th & ${f.toGo || ctx.toGo}`, good: !!f.good, out: f.good ? "FIRST DOWN! The drive is alive!" : "STOPPED! Turnover on downs!" };
}
// ~30s pacing (user decision): drive log ≈ 22-24 entries → ~1.15s each. Skippable.
function runTicker(myGame, results, done) {
  const overlay = $("#ticker");
  // Weather-matched stadium backdrop (Meshy paintings). Missing file -> the
  // gradient just sits on the flat dark background, exactly as before.
  const wxT = myGame.weather ? myGame.weather.type : null;
  const scene = myGame.bowl ? "bowl"
    : STADIUM.dome.includes(myGame.home) ? "dome"
    : wxT === "snow" ? "snow" : wxT === "rain" ? "rain"
    : (wxT === "cold" || wxT === "wind") ? "cold" : "clear";
  overlay.style.backgroundImage =
    `linear-gradient(rgba(10,12,16,.82), rgba(10,12,16,.93)), url('img/stadium_${scene}.png')`;
  overlay.classList.remove("hidden");
  startCrowd();
  playMusic(myGame.bowl ? "bowl" : "gameday", { vol: myGame.bowl ? 0.22 : 0.14 });
  setDuck(0.45);   // crowd swells + horns become accents under the music bed
  const home = myGame.home, away = myGame.away;
  let hs = 0, as = 0, i = 0;
  let log = myGame.log;
  let decisionsLeft = 2;                 // max coach's calls per game
  const decisionsMade = {};              // drive index -> choice (fed to the re-sim)
  const drivesEl = $("#tickerLog");
  drivesEl.innerHTML = "";
  if (myGame.weather) {
    const w = myGame.weather;
    const wline = document.createElement("div");
    wline.className = "tline";
    wline.textContent = `${w.icon} Conditions in ${TEAM_BY_ID[home].city}: ${w.desc}`;
    drivesEl.prepend(wline);
  } else if (myGame.bowl) {
    const bline = document.createElement("div");
    bline.className = "tline";
    bline.textContent = "🏆 THE GRIDIRON BOWL — neutral site, perfect conditions. For all of it.";
    drivesEl.prepend(bline);
  }
  const scoreEl = $("#tickerScore");
  $("#tickerBox").classList.add("hidden");
  // --- broadcast score bug + field strip ---
  const T = id => TEAM_BY_ID[id];
  const txtOn = hex => { const n = parseInt(hex.slice(1), 16); const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; return l > 0.6 ? "#0b0d12" : "#fff"; };
  const bug = (poss, label) => {
    const side = (id, pts) => `<div class="sbTeam ${poss === id ? "poss" : ""}" style="background:${T(id).color};color:${txtOn(T(id).color)};border-bottom:3px solid ${T(id).color2}">${logo(id, 30)}<span class="abbr">${id}</span><span class="pts">${pts}</span></div>`;
    scoreEl.innerHTML = side(away, as) + `<div class="sbMid"><b>${label}</b><span class="dim small">${T(away).name} at ${T(home).name}</span></div>` + side(home, hs);
  };
  const field = $("#field");
  field.innerHTML = `<div class="ez l" style="background:${T(away).color};color:${txtOn(T(away).color)}">${away}</div><div class="ez r" style="background:${T(home).color};color:${txtOn(T(home).color)}">${home}</div>` +
    [10, 20, 30, 40, 50, 40, 30, 20, 10].map((n, k) => { const x = 8 + (k + 1) * 8.4; return `<div class="yl" style="left:${x}%"></div><div class="yn" style="left:${x}%">${n}</div>`; }).join("") +
    `<div class="mid"></div><div class="drive" id="fDrive" style="left:50%;width:0"></div><div class="ball" id="fBall" style="left:50%"></div><div class="flash" id="fFlash"></div>`;
  // yard line -> % across the strip: the offense always drives toward the opponent's end zone (away drives right → left? no:
  // keep it simple and readable: away attacks the HOME end zone on the right, home attacks the AWAY end zone on the left).
  const xFor = (off, yd) => { const f = 8 + Math.max(0, Math.min(100, yd)) * 0.84; return off === away ? f : 100 - f; };
  const showDrive = (d) => {
    const start = d.start != null ? d.start : 25; const end = Math.min(100, start + (d.yards || 0));
    const x0 = xFor(d.off, start), x1 = xFor(d.off, end); const dr = $("#fDrive"), ball = $("#fBall");
    dr.className = "drive" + (d.result === "TD" ? " td" : d.result === "TO" ? " to" : ""); dr.style.left = Math.min(x0, x1) + "%"; dr.style.width = Math.abs(x1 - x0) + "%";
    ball.style.left = x1 + "%";
    const big = d.result === "TD" ? "TOUCHDOWN" : d.result === "FG" ? "FIELD GOAL" : d.result === "TO" ? (d.downs ? "TURNOVER ON DOWNS" : "TURNOVER") : d.result === "SAFETY" ? "SAFETY" : d.result === "OT-WIN" ? "GAME OVER" : d.result === "ONSIDE" ? "ONSIDE!" : "";
    if (big) { const f = $("#fFlash"); f.textContent = big; f.style.color = d.result === "TO" ? "#ff7b72" : "#fff"; f.classList.remove("on"); void f.offsetWidth; f.classList.add("on"); if (d.result === "TD" || d.result === "TO") { field.classList.remove("shake"); void field.offsetWidth; field.classList.add("shake"); } }
  };
  bug(null, "PREGAME");
  // one drive row: text, then full render (score update + log line). Factored out
  // so an onside ask can reveal its scoring drive BEFORE the question.
  const rowText = (d) => {
    const clockTxt = d.q === 5 ? "OVERTIME" : `Q${d.q} · ${d.clock || ""}`;
    const conv = d.conv === "2G" ? " +2-POINT CONVERSION!" : d.conv === "2F" ? " (2-pt try FAILS)"
      : d.conv === "XM" ? " (XP shanked!)" : "";
    const desc = ({
      TD: "TOUCHDOWN!" + conv, FG: "Field goal is GOOD",
      "FG-MISS": d.iced ? "ICED!! The rattled kicker pushes it wide!" : "Field goal MISSES",
      ONSIDE: "ONSIDE KICK RECOVERED — they never get the ball back!",
      PUNT: "drive stalls — punt",
      TO: d.downs ? "TURNOVER ON DOWNS — the gamble fails!" : "TURNOVER!",
      "OT-WIN": "wins it in overtime!",
      KNEEL: "kneels it out. That's the ballgame.",
      SAFETY: "SAFETY!! Swallowed up in his own end zone — 2 points!",
    })[d.result] || d.result;
    // Field goals lead with the KICK distance ("50-yard field goal is GOOD — Folk"), so it cannot be confused with the
    // drive length printed just before it (user read "42 yd drive, Field goal is GOOD" as a 42-yard kick).
    const fgm = (d.result === "FG" || d.result === "FG-MISS") && d.scorer ? /^(.*), (\d+)-yd attempt$/.exec(d.scorer) : null;
    const who = fgm ? ` — ${fgm[1]}` : d.scorer && (d.result === "TD" || d.result === "FG" || d.result === "FG-MISS")
      ? ` — ${d.scorer}` : "";
    const f4 = d.fourth ? (d.fourth.call === "go" ? (d.fourth.good ? `4TH & ${d.fourth.toGo} CONVERTED — ` : `4th & ${d.fourth.toGo}, they go for it — `)
      : d.fourth.call === "kick" ? "4th down, on comes the kicker — " : "4th down — ") : "";
    const sf = f4 + (d.onside === "win" ? "ONSIDE GAMBLE PAYS — " : d.onside === "lose" ? "onside fails, short field... " : "") +
      (d.hurry ? "HURRY-UP — " : d.milk ? "grinding clock — " : "") +
      (d.start >= 50 ? "SHORT FIELD! " : d.start <= 10 ? "backed up... " : "");
    const descTxt = fgm ? (d.result === "FG" ? `${fgm[2]}-yard field goal is GOOD` : d.iced ? `ICED!! The rattled kicker pushes the ${fgm[2]}-yarder wide!` : `${fgm[2]}-yard field goal MISSES`) : desc;
    return `${clockTxt} · ${teamName(d.off)} — ${sf}${d.yards ? d.yards + " yd drive, " : ""}${descTxt}${who}`;
  };
  const renderRow = (d) => {
    if (d.off === home) hs += d.points; else as += d.points;
    if (d.defPoints) { if (d.off === home) as += d.defPoints; else hs += d.defPoints; }
    const clockTxt = d.q === 5 ? "OT" : `Q${d.q} ${d.clock || ""}`;
    bug(d.off, clockTxt); showDrive(d);
    playDrive(d);
    const line = document.createElement("div");
    line.className = "tline" + (d.result === "TD" ? " td" : d.result === "TO" ? " to" : "");
    if (d.result !== "TD" && d.result !== "TO") {
      line.style.borderLeftColor = TEAM_BY_ID[d.off].color;
    }
    line.textContent = rowText(d);
    drivesEl.prepend(line);
    return line;
  };
  const step = () => {
    // COACH'S CALL: the next entry is a decision moment we haven't shown yet.
    // Pause, ask, re-sim the rest of the game with the choice, splice the log.
    if (i < log.length && log[i].ask && (decisionsLeft > 0 || log[i].ask.type === "half") && weekHooks && weekHooks.captured) {
      const ctx = log[i].ask;
      if (ctx.type !== "half") decisionsLeft--;   // the halftime adjustment is extra: it does not use up a crunch-time call
      // ONSIDE asks come AFTER the score is banked, and the choice doesn't change
      // that drive's outcome — so show the touchdown (and the real score) FIRST,
      // then ask. 4th/2-pt/ice stay pre-reveal: their choice changes the drive.
      let revealed = null;
      if (ctx.type === "onside") revealed = renderRow(log[i++]);
      // 4th down: put the ball where the drive stalled, so the field shows what is at stake
      if (ctx.type === "4th" && ctx.spot != null) { bug(log[i].off, `Q${log[i].q} ${log[i].clock || ""}`); showDrive({ off: log[i].off, start: ctx.start, yards: ctx.spot - ctx.start, result: "" }); }
      showDecisionPanel(ctx, (choice) => {
        decisionsMade[ctx.drive + ":" + (ctx.type || "4th")] = choice;
        const r2 = replayUserGame(weekHooks, S.standings, coachMods, decisionsMade);
        if (r2) {
          // determinism: entries before i are identical rolls — swap in the new tail
          log = myGame.log = r2.log;
          myGame.box = r2.box;
          myGame.scoreHome = r2.scoreA; myGame.scoreAway = r2.scoreB;
          // the revealed scoring drive may gain onside flavor in the re-sim
          // ("ONSIDE GAMBLE PAYS —") — refresh its text in place
          if (revealed && log[i - 1]) revealed.textContent = rowText(log[i - 1]);
        }
        // THE MOMENT: say what is happening, hold a beat, then show whether it worked. The drive's row (and its
        // sounds) lands with the result. A follow-up call on the same drive (two-point try after a conversion
        // touchdown, onside after a score) is left for step() to ask in its usual order.
        const row = revealed ? log[i - 1] : log[i];
        if (!row) { timer = setTimeout(step, 500); return; }
        const o = callOutcome(ctx, choice, row);
        const card = document.createElement("div");
        card.id = "decisionBox"; card.className = "reveal";
        card.innerHTML = `<div class="dim" style="letter-spacing:2px">COACH'S CALL</div><div class="callSetup">${o.setup}</div>`;
        overlay.insertBefore(card, document.getElementById("tickerLog"));
        sfx.tick();
        timer = setTimeout(() => {
          card.classList.add(o.good === true ? "good" : o.good === false ? "bad" : "flat");
          card.querySelector(".callSetup").classList.remove("callSetup");
          card.insertAdjacentHTML("beforeend", `<div class="callOut ${o.good === true ? "good" : o.good === false ? "bad" : "flat"}">${o.out}</div>`);
          if (!revealed && !(log[i].ask && decisionsLeft > 0)) renderRow(log[i++]);
          timer = setTimeout(() => { card.remove(); step(); }, 2000);
        }, 1500);
      });
      return;
    }
    if (i >= log.length) {
      $("#tickerSkip").textContent = "CONTINUE ▶";
      $("#tickerBox").classList.remove("hidden");
      bug(null, "FINAL");
      const potg = playerOfTheGame(myGame, hs, as);
      if (potg) {
        const pl = document.createElement("div");
        pl.className = "tline potg";
        pl.textContent = `⭐ PLAYER OF THE GAME: ${potg.name} (${potg.pos}, ${potg.team}) — ${potg.line}`;
        drivesEl.prepend(pl);
        drivesEl.scrollTop = 0;
      }
      return;
    }
    renderRow(log[i++]);
    timer = setTimeout(step, 1150);
  };
  let timer = setTimeout(step, 400);
  $("#tickerSkip").onclick = () => {
    clearTimeout(timer);
    const db = document.getElementById("decisionBox");
    if (db) db.remove();   // skipping abandons a pending call — auto-coach takes it
    if (weekHooks) weekHooks.captured = null;
    stopCrowd();
    stopMusic();
    setDuck(1);
    overlay.classList.add("hidden");
    $("#tickerSkip").textContent = "SKIP ▶";
    done();
  };
  $("#tickerBox").onclick = () => {
    clearTimeout(timer);
    const db2 = document.getElementById("decisionBox");
    if (db2) db2.remove();
    if (weekHooks) weekHooks.captured = null;
    stopCrowd();
    stopMusic();
    setDuck(1);
    overlay.classList.add("hidden");
    $("#tickerSkip").textContent = "SKIP ▶";
    activeView = "boxscore";
    done();
  };
}

// ---------------------------------------------------------------- advance
// forecast is deterministic: what THIS WEEK shows is what the game gets
const weatherFor = (homeId, week) => gameWeather(S.seed, S.seasonNum, week, homeId);

function advance() {
  if (S.phase === "season") {
    const rng = weekRng();
    weekHooks = { teamId: S.teamId };
    const results = playWeek(rng, S.league, S.schedule, S.week, S.standings, aiStrategies(), S.coaches, coachMods, weatherFor, weekHooks);
    S.scoutPts = Math.min(24, (S.scoutPts || 0) + DIFF().scout); // scouts file weekly reports
    // AI teams occasionally call about your players (trade window only)
    if (S.aiOffer && S.week > S.aiOffer.week + 2) S.aiOffer = null; // offer expired
    const inDeadline = S.week >= 6 && S.week <= 8;
    const offerChance = inDeadline ? 0.5 : 0.22;   // deadline season: the phone rings off the hook
    if (!S.aiOffer && S.week <= 8 && rng.chance(offerChance)) {
      const opts = inDeadline
        ? { preferTeams: buyerTeams(), premium: 1.15 + rng.f() * 0.2 }   // contenders overpay
        : {};
      opts.premiumMul = DIFF().offer;
      const offer = genAIOffer(rng, S.league, S.picks, S.teamId, S.futurePicks, opts);
      if (offer) {
        S.aiOffer = { ...offer, week: S.week };
        S.news.unshift({ week: S.week + 1, season: S.seasonNum,
          text: `${inDeadline ? "DEADLINE" : "OFFER"}: The ${TEAM_BY_ID[offer.from].name} are calling about ${offer.wantName} — check the Trade Center` });
      }
    }
    if (S.week === 5) S.news.unshift({ week: 6, season: S.seasonNum,
      text: "🔥 TRADE DEADLINE SEASON opens next week — buyers pay up, sellers cash out (deadline: end of week 9)" });
    const myGame = results.find(g => g.home === S.teamId || g.away === S.teamId);
    const finish = () => {
      // post-ticker so a COACH'S CALL replay is fully reflected in news/box/security
      genWeeklyNews(results);
      if (myGame) {
        S.lastBox = { week: S.week, home: myGame.home, away: myGame.away,
          scoreHome: myGame.scoreHome, scoreAway: myGame.scoreAway, box: myGame.box };
        const my = myGame.home === S.teamId ? myGame.scoreHome : myGame.scoreAway;
        const their = myGame.home === S.teamId ? myGame.scoreAway : myGame.scoreHome;
        const delta = my > their ? (my - their >= 17 ? 2 : 1) : (their - my >= 17 ? -2 : -1);
        S.security = Math.max(0, Math.min(100, S.security + delta));
      }
      milestoneNews();
      S.week += 1;
      if (S.week >= 18) {
        S.phase = "postseason";
        // regular season closed: awards + records lock BEFORE playoff stats accumulate
        S.lastAwards = computeAwards(S.league);
        S.lastAllPro = computeAllPro(S.league);
        for (const ap of S.lastAllPro) {
          const p = findPlayerById(ap.id);
          if (p) p.allPro = (p.allPro || 0) + 1;   // badge shows on the player card
        }
        S.lastAwardsSeason = S.seasonNum;
        if (!S.records) S.records = {};
        const recNews = updateRecords(S.records, S.league, S.standings, S.seasonNum);
        for (const n of recNews) S.news.unshift({ week: 18, season: S.seasonNum, text: n.text });
      }
      S.lastResults = results.map(({ log, box, ...g }) => g);
      save(); render();
      if (S.phase === "postseason") clinchMoment();
    };
    if (myGame) runTicker(myGame, results, finish);
    else finish(); // bye week
  } else if (S.phase === "postseason") {
    advancePlayoffs();
  } else if (S.phase === "offseason") {
    // awards + owner verdict first (stats still live), then retirements/contracts -> FA
    const s = S.standings[S.teamId];
    if (!S.lastAwards) S.lastAwards = computeAwards(S.league); // fallback for saves mid-transition
    const champion = S.bracket.champion === S.teamId;
    const madePlayoffs = ["NFC", "AFC"].some(c => seeds(S.standings, c).includes(S.teamId));
    let delta = 0;
    if (s.w >= S.goal.minWins + 2) delta += 18;
    else if (s.w >= S.goal.minWins) delta += 12;
    else if (s.w >= S.goal.minWins - 2) delta -= 10;
    else delta -= 22;
    if (madePlayoffs) delta += 8;
    if (champion) delta += 30;
    if (delta < 0) delta = Math.round(delta * DIFF().sec);   // difficulty: how hard the owner takes a bad year
    S.security = Math.max(0, Math.min(100, S.security + delta));
    S.yearbook = buildYearbook(s);
    const row = { season: S.seasonNum, record: `${s.w}-${s.l}`, champ: S.bracket.champion,
      awards: S.lastAwards, security: S.security, playoffs: madePlayoffs, teamId: S.teamId,
      finish: playoffFinish() || "Missed the playoffs", diff: DIFFS[S.diffLow] ? S.diffLow : diffKey() };
    S.history.push(row);
    S.diffLow = diffKey();   // next season starts counting from the current level
    postDynastyScore();
    if (S.security <= 20 && S.seasonNum >= 2 && !champion) {
      S.phase = "fired";
      save(); render();
      return;
    }
    startOffseasonPipeline();
    showSeasonCard(row);
  } else if (S.phase === "freeagency") {
    const rng = weekRng();
    if (S.fa.round < 3) {
      const signings = aiFreeAgencyRound(rng, S.league, S.fa.pool, S.capMode, S.deadMoney, S.teamId);
      for (const x of signings) {
        S.fa.signings.unshift({ team: x.team, name: x.p.name, pos: x.p.pos, ovr: x.p.ovr, salary: x.p.contract.salary });
      }
      S.fa.round += 1;
      save(); render();
    } else {
      const order = draftOrder(S.standings);
      const slots = [];
      for (let r = 1; r <= 7; r++) {
        for (const slotTeam of order) {
          const owner = Object.keys(S.picks).find(tid =>
            S.picks[tid].some(k => k.round === r && k.from === slotTeam)) || slotTeam;
          slots.push({ round: r, slotTeam, owner });
        }
      }
      S.draft = { slots, idx: 0, prospects: (S.nextClass && S.nextClass.length) ? S.nextClass : genDraftClass(rng), log: [] };
      S.nextClass = null;
      // unsigned free agents stay on the street — in-season injury insurance (1-yr cheap deals)
      S.streetFA = S.fa.pool.slice(0, 60).map(p => {
        p.asking = { salary: Math.max(0.8, Math.round(p.asking.salary * 0.7 * 10) / 10), years: 1 };
        return p;
      });
      S.phase = "draft";
      activeView = "draft";
      advanceDraftAI();
      save(); render();
    }
  } else if (S.phase === "draft") {
    advanceDraftAI();
    save(); render();
  }
}

// sim AI picks until the user is on the clock (or the draft ends). Slots respect traded picks.
function advanceDraftAI() {
  const D = S.draft;
  const rng = weekRng();
  while (D.idx < D.slots.length) {
    const slot = D.slots[D.idx];
    const teamId = slot.owner;
    if (teamId === S.teamId) {
      if (S.league[S.teamId].length < ROSTER_MAX && D.prospects.length) return; // your pick
    } else if (D.prospects.length && S.league[teamId].length < ROSTER_MAX) {
      const idx = aiPick(rng, S.league[teamId], D.prospects);
      const p = D.prospects.splice(idx, 1)[0];
      p.teamId = teamId; p.contract = rookieContract(slot.round);
      S.league[teamId].push(p);
      D.log.unshift({ round: slot.round, pick: (D.idx % 32) + 1, team: teamId, name: p.name, pos: p.pos,
        via: slot.slotTeam !== teamId ? slot.slotTeam : null });
    }
    D.idx += 1;
  }
  finishOffseason();
}

// A rival covets the board's top name and calls to trade UP into your slot.
// Deterministic per (seed, season, slot) — leaving the draft screen can't reroll it.
function genPickOffer() {
  const D = S.draft;
  const slot = D.slots[D.idx];
  if (!slot || slot.owner !== S.teamId || slot.round > 4 || !D.prospects.length) return null;
  if (D.offerHandled === D.idx) return null;
  if (hash01("pickOffer", S.seasonNum, D.idx) > 0.45) return null;
  // partners: own a later slot in this round (3-14 back) AND a sweetener slot later on
  const cands = [];
  for (let j = D.idx + 3; j < Math.min(D.idx + 15, D.slots.length); j++) {
    const s2 = D.slots[j];
    if (s2.round !== slot.round || s2.owner === S.teamId) continue;
    const extra = D.slots.findIndex((s3, k) => k > j && s3.owner === s2.owner && s3.round > slot.round);
    if (extra !== -1 && S.league[s2.owner].length < ROSTER_MAX) cands.push({ partner: s2.owner, backIdx: j, extraIdx: extra });
  }
  if (!cands.length) return null;
  const pick = cands[Math.floor(hash01("pickPartner", S.seasonNum, D.idx) * cands.length)];
  return { ...pick, covet: D.prospects[0].name, round: slot.round };
}
function acceptPickTrade() {
  const D = S.draft, o = D.offer;
  if (!o) return;
  D.slots[D.idx].owner = o.partner;
  D.slots[o.backIdx].owner = S.teamId;
  D.slots[o.extraIdx].owner = S.teamId;
  const backPick = (o.backIdx % 32) + 1, exSlot = D.slots[o.extraIdx];
  D.log.unshift({ round: o.round, pick: (D.idx % 32) + 1, team: o.partner, name: "TRADE ⬇ " + teamName(S.teamId) + " move back to P" + backPick + " (+R" + exSlot.round + ")", pos: "—" });
  S.news.unshift({ week: 0, season: S.seasonNum, text: `Draft-day deal: ${teamName(S.teamId)} trade down R${o.round}P${(D.idx % 32) + 1} → P${backPick}, adding a R${exSlot.round} from ${teamName(o.partner)}` });
  D.offer = null; D.offerHandled = D.idx;
  advanceDraftAI();
  save(); render();
}
function declinePickTrade() {
  const D = S.draft;
  D.offer = null; D.offerHandled = D.idx;
  save(); render();
}

function userDraftPickById(id) {
  const i = S.draft.prospects.findIndex(x => x.id === id);
  if (i !== -1) userDraftPick(i);
}

function userDraftPick(i) {
  const D = S.draft;
  const slot = D.slots[D.idx];
  const p = D.prospects.splice(i, 1)[0];
  if (!p || !slot) return;
  p.teamId = S.teamId; p.contract = rookieContract(slot.round);
  S.league[S.teamId].push(p);
  D.log.unshift({ round: slot.round, pick: (D.idx % 32) + 1, team: S.teamId, name: p.name, pos: p.pos,
    mine: true, via: slot.slotTeam !== S.teamId ? slot.slotTeam : null });
  showPickReveal(p, slot, (D.idx % 32) + 1);
  D.idx += 1;
  advanceDraftAI();
  save(); render();
}

// Full-screen "THE PICK IS IN" card over the draft-stage art. User picks only —
// AI picks would spam it. Purely presentational; the pick is already executed.
function showPickReveal(p, slot, pickNo) {
  sfx.draftPick();
  const div = document.createElement("div");
  div.id = "pickReveal";
  const range = p.scoutLo === p.scoutHi ? `${p.scoutLo} ovr` : `${p.scoutLo}–${p.scoutHi} ovr`;
  div.innerHTML = `<div class="revealcard">
    <div class="dim" style="letter-spacing:3px">THE PICK IS IN</div>
    <h2 style="margin:10px 0 4px">Round ${slot.round}, Pick ${pickNo}</h2>
    <p style="margin:4px 0">${logo(S.teamId, 38)} <b>${teamName(S.teamId)}</b> select…</p>
    <h1 style="margin:12px 0;font-size:40px">${p.name}</h1>
    <p style="margin:4px 0"><b>${p.pos}</b> · age ${p.age} · scouted ${range}${p.ceiling ? ` · <span class="dim">${p.ceiling}</span>` : ""}</p>
    <button class="revealbtn">WELCOME ABOARD ▶</button></div>`;
  div.querySelector(".revealbtn").onclick = () => div.remove();
  document.body.appendChild(div);
}

// ---------------------------------------------------------------- moment cards
// Full-screen beats for the big franchise moments (clinch, elimination, Gridiron Bowl, season review).
// One at a time: Awards Night waits while a moment is up, and closing a moment re-renders so it can run.
function showMoment({ bg = "stadium_bowl.png", kicker, title, titleClass = "champ", body = "", btn = "CONTINUE ▶", extra = "", onClose = null }) {
  document.getElementById("moment")?.remove();
  const div = document.createElement("div");
  div.id = "moment";
  div.style.backgroundImage = `linear-gradient(rgba(8, 10, 16, .55), rgba(8, 10, 16, .85)), url('img/${bg}')`;
  div.innerHTML = `<div class="revealcard">
    <div class="dim" style="letter-spacing:3px">${kicker}</div>
    <h2 class="${titleClass}" style="margin:12px 0 6px;font-size:34px">${title}</h2>
    ${body}${extra}
    <div><button class="revealbtn">${btn}</button></div></div>`;
  div.querySelector(".revealbtn").onclick = () => { div.remove(); if (onClose) onClose(); render(); };
  document.body.appendChild(div);
  return div;
}

// how far the user's team got this postseason, read from the finished bracket
function playoffFinish(bracket = S.bracket, teamId = S.teamId) {
  if (!bracket || !bracket.rounds) return null;
  if (bracket.champion === teamId) return "Won the Gridiron Bowl";
  let last = null;
  for (const r of bracket.rounds) if ((r.games || []).some(g => g.home === teamId || g.away === teamId)) last = r.name;
  return last ? `Lost in the ${last.replace(/^(NFC|AFC) /, "$1 ")}` : null;
}

function clinchMoment() {
  const conf = TEAM_BY_ID[S.teamId].conf;
  const seed = seeds(S.standings, conf).indexOf(S.teamId) + 1;
  const st = S.standings[S.teamId];
  if (seed > 0) {
    sfx.fanfare();
    showMoment({ bg: "stadium_clear.png", kicker: `SEASON ${S.seasonNum} — WEEK 18 FINAL`,
      title: "PLAYOFFS CLINCHED!",
      body: `<p style="font-size:24px;margin:10px 0">${logo(S.teamId, 40)} <b>${teamName(S.teamId)}</b></p>
        <p style="margin:4px 0">${st.w}-${st.l}${st.t ? `-${st.t}` : ""} · <b>#${seed} seed</b> in the ${conf}${seed === 1 ? " · first-round BYE" : ""}</p>`,
      btn: "ON TO THE PLAYOFFS ▶" });
  } else {
    showMoment({ bg: "stadium_cold.png", kicker: `SEASON ${S.seasonNum} — WEEK 18 FINAL`,
      title: "Missed the playoffs", titleClass: "loss",
      body: `<p style="margin:10px 0">${logo(S.teamId, 32)} ${teamName(S.teamId)} finish ${st.w}-${st.l}${st.t ? `-${st.t}` : ""}.</p>
        <p class="dim" style="margin:4px 0">Watch the playoffs, then fix it this offseason: free agency, the draft and training camp.</p>`,
      btn: "WATCH THE PLAYOFFS ▶" });
  }
}

function eliminatedMoment(stageName, score) {
  showMoment({ bg: "stadium_rain.png", kicker: `SEASON ${S.seasonNum} — ${stageName.toUpperCase()}`,
    title: "Season over", titleClass: "loss",
    body: `<p style="margin:10px 0">${logo(S.teamId, 32)} ${teamName(S.teamId)} fall ${score}.</p>
      <p class="dim" style="margin:4px 0">Final record ${S.standings[S.teamId].w}-${S.standings[S.teamId].l}. Awards Night and the offseason are next.</p>`,
    btn: "CONTINUE ▶" });
}

function championMoment(score) {
  sfx.fanfare();
  const titles = S.history.filter(h => h.champ === S.teamId).length + 1;   // history row for this season isn't written yet
  showMoment({ bg: "trophy.png", kicker: `SEASON ${S.seasonNum} — GRIDIRON BOWL`,
    title: "🏆 CHAMPIONS! 🏆",
    body: `<p style="font-size:26px;margin:10px 0">${logo(S.teamId, 46)} <b>${teamName(S.teamId)}</b></p>
      <p style="margin:4px 0">Won the Gridiron Bowl ${score}${titles > 1 ? ` · title #${titles} of your run` : ""}</p>`,
    btn: "RAISE THE TROPHY ▶" });
}

// ---------------------------------------------------------------- shareable season card
function seasonCardData(row) {
  const yb = S.yearbook && S.yearbook.season === row.season ? S.yearbook : null;
  return {
    season: row.season, teamId: row.teamId || S.teamId, record: row.record,
    finish: row.finish || (row.champ === (row.teamId || S.teamId) ? "Won the Gridiron Bowl" : row.playoffs ? "Made the playoffs" : "Missed the playoffs"),
    leaders: yb ? yb.leaders.slice(0, 3) : [],
    awards: yb ? yb.myAwards : [],
    allPro: yb ? yb.allProMine.length : 0,
    score: dynastyScore(), security: row.security,
  };
}

function seasonCardText(d) {
  const t = TEAM_BY_ID[d.teamId];
  return [`🏈 Gridiron GM: ${t.city} ${t.name}, Season ${d.season}`,
    `${d.record} · ${d.finish}`,
    ...d.leaders.map(l => `${l.label}: ${l.name} (${l.line})`),
    d.awards.length ? `Awards: ${d.awards.join(", ")}` : "",
    `Dynasty Score ${d.score.toLocaleString()}`,
    "Play free: https://www.imaginex.games/play/gridiron-gm"].filter(Boolean).join("\n");
}

// 1200x630 PNG, drawn on a canvas (team colours + text; the logo is added only if its server allows it)
async function seasonCardImage(d) {
  const t = TEAM_BY_ID[d.teamId];
  const c = document.createElement("canvas"); c.width = 1200; c.height = 630;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, t.color); grad.addColorStop(1, "#0b0e14");
  g.fillStyle = grad; g.fillRect(0, 0, 1200, 630);
  g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(40, 40, 1120, 550);
  g.strokeStyle = "#ffc62f"; g.lineWidth = 4; g.strokeRect(40, 40, 1120, 550);
  try {
    const img = new Image(); img.crossOrigin = "anonymous"; img.src = logoUrl(d.teamId);
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; setTimeout(bad, 2500); });
    g.drawImage(img, 880, 90, 230, 230);
    c.toDataURL();   // throws if the logo tainted the canvas
  } catch {
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(880, 90, 230, 230);   // cover any partial draw, keep the layout
  }
  g.fillStyle = "#ffc62f"; g.font = "bold 26px system-ui, sans-serif"; g.fillText(`GRIDIRON GM · SEASON ${d.season}`, 80, 105);
  g.fillStyle = "#fff"; g.font = "900 64px system-ui, sans-serif"; g.fillText(`${t.city} ${t.name}`.toUpperCase().slice(0, 24), 80, 185);
  g.font = "bold 46px system-ui, sans-serif"; g.fillText(d.record, 80, 255);
  g.fillStyle = d.finish.startsWith("Won") ? "#ffc62f" : "#cfd6e6"; g.font = "bold 34px system-ui, sans-serif";
  g.fillText((d.finish.startsWith("Won") ? "🏆 " : "") + d.finish, 80, 305);
  g.fillStyle = "#e8ecf4"; g.font = "26px system-ui, sans-serif";
  d.leaders.forEach((l, i) => g.fillText(`${l.label}: ${l.name} · ${l.line}`.slice(0, 70), 80, 375 + i * 40));
  if (d.awards.length) { g.fillStyle = "#ffd166"; g.fillText(`🏅 ${d.awards.join(" · ")}`.slice(0, 70), 80, 375 + d.leaders.length * 40); }
  g.fillStyle = "#ffc62f"; g.font = "bold 30px system-ui, sans-serif"; g.fillText(`Dynasty Score ${d.score.toLocaleString()}`, 80, 560);
  g.fillStyle = "#9fb0d0"; g.font = "22px system-ui, sans-serif"; g.textAlign = "right";
  g.fillText("imaginex.games/play/gridiron-gm", 1120, 560);
  return c;
}

function showSeasonCard(row, onClose = null) {
  const d = seasonCardData(row);
  const won = d.finish.startsWith("Won");
  const div = showMoment({ bg: won ? "trophy.png" : "stadium_clear.png", kicker: `SEASON ${d.season} IN REVIEW`,
    title: `${logo(d.teamId, 40)} ${d.record}`, titleClass: won ? "champ" : "",
    body: `<p style="font-size:20px;margin:6px 0"><b>${d.finish}</b></p>
      ${d.leaders.map(l => `<p style="margin:3px 0">${l.label}: <b>${l.name}</b> <span class="dim">${l.line}</span></p>`).join("")}
      ${d.awards.length ? `<p class="win" style="margin:6px 0">🏅 ${d.awards.join(" · ")}</p>` : ""}
      ${d.allPro ? `<p style="margin:3px 0">★ ${d.allPro} All-Pro${d.allPro > 1 ? "s" : ""}</p>` : ""}
      <p style="margin:10px 0 0">Dynasty Score <b style="color:#ffc62f">${d.score.toLocaleString()}</b> · Job ${d.security}%${DIFFS[row.diff] && row.diff !== "pro" ? ` · ${DIFFS[row.diff].icon} ${DIFFS[row.diff].name} season ×${DIFFS[row.diff].mult}` : ""}</p>`,
    extra: `<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <button class="sharebtn" data-act="copy">📋 Copy summary</button>
      <button class="sharebtn" data-act="img">🖼 Save image</button></div>
      <p class="dim small sharemsg" style="min-height:1.2em;margin:6px 0 0"></p>
      <p class="small" style="margin:8px 0 0"><button class="asklink" data-act="ask">💬 One season down. What would you change about this game?</button></p>`,
    btn: "ON TO THE OFFSEASON ▶", onClose });
  const msg = t => { div.querySelector(".sharemsg").textContent = t; };
  div.querySelector('[data-act="copy"]').onclick = async () => {
    try { await navigator.clipboard.writeText(seasonCardText(d)); msg("Copied. Paste it anywhere."); }
    catch { msg("Copy blocked by the browser. Try Save image instead."); }
  };
  div.querySelector('[data-act="img"]').onclick = async () => {
    try {
      const c = await seasonCardImage(d);
      const a = document.createElement("a");
      a.download = `gridiron-gm-season-${d.season}.png`; a.href = c.toDataURL("image/png"); a.click();
      msg("Saved to your downloads.");
    } catch { msg("Couldn't build the image in this browser."); }
  };
  // the one moment every player who finished a season sees: ask them directly (the form opens on top of this card)
  div.querySelector('[data-act="ask"]').onclick = () => showFeedback({ kind: "idea", title: "💬 WHAT WOULD YOU CHANGE?",
    lead: "You just finished a season. What was fun, what was confusing, what is missing? One line is plenty. No account or email needed.",
    placeholder: "I wish the game…", tag: "season card" });
}

function userSignFA(playerId) {
  const idx = S.fa.pool.findIndex(p => p.id === playerId);
  if (idx === -1) return;
  const p = S.fa.pool[idx];
  const ask = askOf(p, p.lastTeamId === S.teamId);
  const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  if (S.league[S.teamId].length >= ROSTER_MAX) { alert("Roster is full (60)."); return; }
  if (ask.salary > room) { alert(`Not enough cap room ($${room}M left, asking $${ask.salary}M).`); return; }
  S.fa.pool.splice(idx, 1);
  p.contract = { salary: ask.salary, years: ask.years };
  p.teamId = S.teamId;
  S.league[S.teamId].push(p);
  S.fa.signings.unshift({ team: S.teamId, name: p.name, pos: p.pos, ovr: p.ovr, salary: p.contract.salary, mine: true });
  save(); render();
}

function userCut(playerId) {
  const p = S.league[S.teamId].find(x => x.id === playerId);
  if (!p) return;
  if (!legalAfterLoss(S.league[S.teamId], [playerId])) {
    alert("You can't cut him — your depth chart would be illegally thin at " + p.pos + ".");
    return;
  }
  if (!confirm(`Cut ${p.name}? $${(p.contract.salary * 0.3).toFixed(1)}M dead money this season.`)) return;
  cutPlayer(S.league, S.deadMoney, S.teamId, playerId);
  save(); render();
}
function setLean(v) {
  S.strategy.passLean = Math.max(0.3, Math.min(0.75, (+v) / 100));
  save(); render();
}
function setAgg(v) {
  S.strategy.aggression = Math.max(0.2, Math.min(0.8, (+v) / 100));
  save(); render();
}
function setFocus(k) {
  S.strategy.focus = ["wr1", "qb", "run"].includes(k) ? k : "none";
  save(); render();
}
function setDefAgg(v) {
  S.strategy.defAggression = Math.max(0.2, Math.min(0.8, (+v) / 100));
  save(); render();
}
function hireCoach(i) {
  const cand = S.coachMarket[i];
  if (!cand || S.phase !== "freeagency") return;
  S.news.unshift({ week: 0, season: S.seasonNum + 1, text: `${teamName(S.teamId)} hire ${cand.name} (${SCHEMES[cand.scheme].name})` });
  S.coaches[S.teamId] = cand;
  S.coachMarket.splice(i, 1);
  save(); render();
}

function tradePartner(id) {
  S.tradeUI = { partner: id, mine: [], theirs: [], minePicks: [], theirPicks: [], mineFPicks: [], theirFPicks: [], verdict: null };
  render();
}
function tradeToggle(side, pid) {
  const arr = side === "mine" ? S.tradeUI.mine : S.tradeUI.theirs;
  const i = arr.indexOf(pid);
  if (i === -1) arr.push(pid); else arr.splice(i, 1);
  S.tradeUI.verdict = null; S.tradeUI.counter = null;
  render();
}
function tradeTogglePick(side, key, future) {
  const arr = future
    ? (side === "mine" ? S.tradeUI.mineFPicks : S.tradeUI.theirFPicks)
    : (side === "mine" ? S.tradeUI.minePicks : S.tradeUI.theirPicks);
  const i = arr.indexOf(key);
  if (i === -1) arr.push(key); else arr.splice(i, 1);
  S.tradeUI.verdict = null; S.tradeUI.counter = null;
  render();
}
// What the partner says to a package (T = a tradeUI-shaped selection). Pure: nothing is changed.
function judgeTrade(T) {
  // selections are "round:origin" keys → resolve to exact {round, from} pick entries;
  // mid-draft, spent picks are dead assets — strip them so neither side trades a ghost
  const resolvePicks = (teamId, keys, book) => (keys || [])
    .map(key => { const [r, from] = String(key).split(":"); return { round: +r, from }; })
    .filter(k => (book[teamId] || []).some(b => b.round === k.round && b.from === k.from &&
      (book !== S.picks || pickLive(b))));
  const myAssets = { players: T.mine, picks: resolvePicks(S.teamId, T.minePicks, S.picks),
    fpicks: resolvePicks(S.teamId, T.mineFPicks, S.futurePicks) };
  const theirAssets = { players: T.theirs, picks: resolvePicks(T.partner, T.theirPicks, S.picks),
    fpicks: resolvePicks(T.partner, T.theirFPicks, S.futurePicks) };
  const sellerDiscount = deadlineWindow() && sellerTeams().includes(T.partner) ? 0.8 : 1;
  const mood = tradeMood(T.partner);
  const arch = gmArchetype(T.partner);
  const theirSalary = theirAssets.players.map(pid => S.league[T.partner].find(p => p.id === pid))
    .filter(Boolean).reduce((s, p) => s + (p.contract ? p.contract.salary : 0), 0);
  const lean = Math.max(0.85, Math.min(1.15, archetypeLean(arch, myAssets, T.partner, mood, theirSalary)));
  const verdict = evalTrade(S.league, S.picks, S.teamId, T.partner, myAssets, theirAssets, sellerDiscount * mood * lean * DIFF().trade, { needs: true });
  if (verdict.accept && sellerDiscount < 1) verdict.reason = "Deal! (fire-sale price — they're sellers)";
  else if (verdict.accept && mood < 0.96) verdict.reason = "Deal! (they were motivated — you caught them at the right time)";
  else if (!verdict.accept && mood > 1.06) verdict.reason = verdict.reason + " (they're asking a premium this week — try another team, or wait)";
  if (arch && verdict.accept && lean < 0.96) verdict.reason += ` (their ${GM_ARCHETYPES[arch].name} GM loved this package)`;
  else if (arch && !verdict.accept && lean > 1.04) verdict.reason += ` (their ${GM_ARCHETYPES[arch].name} GM isn't buying what you're selling — reshape the package or call another team)`;
  // user-side legality too: don't let a trade break your own minimums or cap
  if (verdict.accept) {
    const incoming = theirAssets.players.map(pid => S.league[T.partner].find(p => p.id === pid)).filter(Boolean);
    const inSalary = incoming.reduce((sum, p) => sum + p.contract.salary, 0);
    const outSalary = myAssets.players.map(pid => S.league[S.teamId].find(p => p.id === pid))
      .filter(Boolean).reduce((sum, p) => sum + p.contract.salary, 0);
    const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
    const delta = inSalary - outSalary;
    // cap-reducing (or neutral) trades are ALWAYS legal — they're how you escape cap hell
    if (room !== Infinity && delta > 0 && delta > room) {
      verdict.accept = false; verdict.short = false;
      verdict.reason = `You can't afford it — adds $${delta.toFixed(1)}M to payroll but you have $${room}M room.`;
    } else if (S.league[S.teamId].length - myAssets.players.length + incoming.length > ROSTER_MAX) {
      verdict.accept = false; verdict.short = false;
      verdict.reason = "Your roster would exceed 60.";
    } else if (!legalAfterLoss(S.league[S.teamId], myAssets.players)) {
      verdict.accept = false; verdict.short = false;
      verdict.reason = "That would leave YOUR depth chart illegally thin at a position.";
    }
  }
  return { verdict, myAssets, theirAssets };
}
// 🤝 COUNTER-OFFER: when a proposal is short on value, the partner names the smallest single change that
// would make him say yes: one more asset from you, or one of his own taken off the table. Every candidate
// is run through judgeTrade, so a counter is always a deal he really accepts (and that your cap allows).
function findCounter(T) {
  const base = judgeTrade(T).verdict;
  if (base.accept || !base.short) return null;
  const gap = base.gap || 0, cands = [];
  for (const k of S.picks[S.teamId].filter(pickLive)) { const key = k.round + ":" + k.from;
    if (!T.minePicks.includes(key)) cands.push({ v: PICK_VALUE[k.round] || 0, add: { minePicks: key }, label: `your round-${k.round} pick` }); }
  for (const k of S.futurePicks[S.teamId]) { const key = k.round + ":" + k.from;
    if (!T.mineFPicks.includes(key)) cands.push({ v: (PICK_VALUE[k.round] || 0) * FUTURE_DISCOUNT, add: { mineFPicks: key }, label: `your next-year round-${k.round} pick` }); }
  for (const p of S.league[S.teamId]) {
    if (!T.mine.includes(p.id) && playerValue(p) >= 2) cands.push({ v: playerValue(p) * tradeFit(S.league[T.partner], p).mult, add: { mine: p.id }, label: `${p.pos} ${p.name} (${p.ovr})` }); }
  cands.sort((a, b) => a.v - b.v);
  const withAdd = c => { const T2 = { ...T, mine: [...T.mine], minePicks: [...T.minePicks], mineFPicks: [...T.mineFPicks] };
    for (const [k, v] of Object.entries(c.add)) T2[k].push(v); return T2; };
  let tries = 0;
  for (const c of cands) {
    if (c.v < gap * 0.85) continue;          // too small to close it
    if (c.v > gap * 2.5 + 6 || ++tries > 12) break;   // he asks for a fair top-up, not your best player
    if (judgeTrade(withAdd(c)).verdict.accept) return { ...c, text: `Add ${c.label} and it's a deal.` };
  }
  // or: he keeps one of the things you asked for
  const theirs = [];
  for (const pid of T.theirs) { const p = S.league[T.partner].find(x => x.id === pid); if (p) theirs.push({ v: playerValue(p), drop: { theirs: pid }, label: `${p.pos} ${p.name}` }); }
  for (const key of T.theirPicks) theirs.push({ v: PICK_VALUE[+String(key).split(":")[0]] || 0, drop: { theirPicks: key }, label: `the round-${String(key).split(":")[0]} pick` });
  for (const key of T.theirFPicks) theirs.push({ v: (PICK_VALUE[+String(key).split(":")[0]] || 0) * FUTURE_DISCOUNT, drop: { theirFPicks: key }, label: `the next-year round-${String(key).split(":")[0]} pick` });
  if (theirs.length >= 2) {
    theirs.sort((a, b) => a.v - b.v);
    for (const c of theirs) {
      const [k, v] = Object.entries(c.drop)[0];
      const T2 = { ...T, [k]: T[k].filter(x => x !== v) };
      if (judgeTrade(T2).verdict.accept) return { ...c, text: `Take ${c.label} out of it and it's a deal.` };
    }
  }
  return null;
}
function acceptCounter() {
  const T = S.tradeUI, c = T && T.counter;
  if (!c || !tradesOpen()) return;
  if (c.add) for (const [k, v] of Object.entries(c.add)) { if (!T[k].includes(v)) T[k].push(v); }
  if (c.drop) for (const [k, v] of Object.entries(c.drop)) T[k] = T[k].filter(x => x !== v);
  T.counter = null;
  tradePropose();
}
function tradePropose() {
  const T = S.tradeUI;
  if (!T || !tradesOpen()) return;
  const { verdict, myAssets, theirAssets } = judgeTrade(T);
  T.counter = verdict.accept ? null : findCounter(T);
  T.verdict = verdict;
  if (verdict.accept) {
    const names = T.theirs.map(pid => (S.league[T.partner].find(p => p.id === pid) || {}).name).filter(Boolean);
    execTrade(S.league, S.picks, S.teamId, T.partner, myAssets, theirAssets, S.futurePicks);
    // draft-day deal: the board must re-slot the picks that just changed hands
    if (S.phase === "draft" && S.draft) resyncDraftSlots(S.draft.slots, S.draft.idx, S.picks);
    S.news.unshift({ week: S.week + 1, season: S.seasonNum, text: `TRADE: ${teamName(S.teamId)} acquire ${names.join(", ") || "picks"} from the ${TEAM_BY_ID[T.partner].name}` });
    S.tradeUI = { partner: T.partner, mine: [], theirs: [], minePicks: [], theirPicks: [], mineFPicks: [], theirFPicks: [], verdict };
  }
  save(); render();
}

function promote(playerId) {
  const roster = S.league[S.teamId];
  const p = roster.find(x => x.id === playerId);
  if (!p) return;
  // displayed (injury-aware) order determines WHO we swap with...
  const shown = depthChart(roster)[p.pos];
  const di = shown.findIndex(x => x.id === playerId);
  if (di <= 0) return;
  const above = shown[di - 1];
  // ...but we freeze the injury-INDEPENDENT order, so healed starters aren't left buried
  const base = roster.filter(x => x.pos === p.pos)
    .sort((a, b) => (a.depth != null ? a.depth : 900) - (b.depth != null ? b.depth : 900) || b.ovr - a.ovr);
  base.forEach((x, idx) => { x.depth = idx; });
  const tmp = p.depth; p.depth = above.depth; above.depth = tmp;
  save(); render();
}

function train(playerId, attrKey) {
  const i = S.training.findIndex(t => t.playerId === playerId && t.attr === attrKey);
  if (i !== -1) { S.training.splice(i, 1); save(); render(); return; }
  S.training = S.training.filter(t => t.playerId !== playerId); // one focus per player
  if (S.training.length >= 3) S.training.shift();
  S.training.push({ playerId, attr: attrKey, teamId: S.teamId });
  save(); render();
}

function scout(prospectId) {
  const p = (S.nextClass || []).find(x => x.id === prospectId);
  if (!p || S.scoutPts <= 0 || (p.scouted || 0) >= 2) return;
  S.scoutPts -= 1;
  scoutProspect(p);
  save(); render();
}

function dismissIntro() { S.sawIntro = true; save(); render(); }
function dismissPostGame() { S.postGameSeen = true; save(); render(); }
// After the Quick Start kickoff: one card that turns what they just watched into their first decision.
function postGameCoachCard() {
  if (!S.quickStart || S.postGameSeen || !S.lastBox || S.week !== 1) return "";
  const b = S.lastBox; const home = b.home === S.teamId; const my = home ? b.scoreHome : b.scoreAway, their = home ? b.scoreAway : b.scoreHome;
  const opp = home ? b.away : b.home; const won = my > their;
  const u = teamUnits(S.league[S.teamId]);
  const ranks = {};
  for (const k of ["offPass", "offRun", "defPass", "defRun"]) ranks[k] = [...TEAMS].map(t => teamUnits(S.league[t.id])[k]).sort((a, c) => c - a).findIndex(v => v <= u[k]) + 1;
  const names = { offPass: "passing attack", offRun: "run game", defPass: "pass defense", defRun: "run defense" };
  const fixes = { offPass: "a better QB or WR (Free Agency / Trade Center), or raise the pass lean on the gameplan slider",
    offRun: "an OL or RB upgrade, or lower the pass lean so you run more", defPass: "a CB or S (shop the Trade Center), or dial up the Blitz rate", defRun: "a DL or LB, or dial down the Blitz rate and sit back" };
  const worst = Object.keys(ranks).sort((a, c) => ranks[c] - ranks[a])[0];
  return `<div class="coachcard intro" style="border-left:4px solid #c9a227"><b>${won ? "Nice start" : "Tough one"}, Coach.</b> ${won ? "You beat" : "You lost to"} ${logo(opp)} <b>${teamName(opp)}</b> ${my}-${their}.
    Here's what the tape says: your <b>${names[worst]}</b> ranks <b>#${ranks[worst]}</b> of 32 — that's the first thing to fix.
    Fix it with ${fixes[worst]}. The owner wants <b>${S.goal.text.toLowerCase()}</b>; Job security is <b>${S.security}%</b> and every result moves it.
    <button class="mini" onclick="__gm.goRoster()">OPEN MY ROSTER</button> <button class="mini" onclick="__gm.dismissPostGame()">GOT IT</button></div>`;
}

// ---------------------------------------------------------------- save backup
// localStorage is one cleared-cache from oblivion — give the franchise an exit.
// In-page modal (NOT prompt/alert: the console iframe used to swallow those, and
// prompt() truncates multi-KB save strings on several browsers anyway)
function backupModal(mode) {
  const old = document.getElementById("pcard");
  if (old) old.remove();
  const isExport = mode === "export";
  const raw = isExport ? (localStorage.getItem(slotKey()) || "") : "";
  const div = document.createElement("div");
  div.id = "pcard";
  div.innerHTML = `<div class="pcBox" style="width:min(560px,94vw)">
    <button class="pcClose" onclick="__gm.closePcard()">✕</button>
    <b>${isExport ? "💾 EXPORT FRANCHISE" : "📥 IMPORT FRANCHISE"}</b>
    <p class="dim small" style="margin:6px 0">${isExport
      ? "Copy this code somewhere safe (notes, email to yourself). It IS your whole franchise."
      : "Paste a franchise code below. ⚠️ Applying it REPLACES the current save."}</p>
    <textarea id="bkText" style="width:100%;height:140px;background:#0a0f18;color:#cfe0ff;border:1px solid #3a5a8a;border-radius:8px;padding:8px;font-size:11px" ${isExport ? "readonly" : ""}></textarea>
    <p id="bkMsg" class="dim small" style="min-height:16px;margin:6px 0"></p>
    ${isExport
      ? `<button class="mini" id="bkCopy">COPY TO CLIPBOARD</button>`
      : `<button class="mini" id="bkApply">APPLY (replaces save)</button>`}
  </div>`;
  div.onclick = (e) => { if (e.target === div) closePcard(); };
  document.body.appendChild(div);
  const ta = document.getElementById("bkText");
  ta.value = raw;
  const msg = document.getElementById("bkMsg");
  if (isExport) {
    document.getElementById("bkCopy").onclick = () => {
      ta.select();
      const ok = () => { msg.textContent = "✅ Copied to clipboard."; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(raw).then(ok, () => { document.execCommand("copy"); ok(); });
      } else { document.execCommand("copy"); ok(); }
    };
  } else {
    document.getElementById("bkApply").onclick = () => {
      try {
        const parsed = JSON.parse(ta.value.trim());
        if (!parsed || !parsed.league || !parsed.seasonNum) throw new Error("bad");
        localStorage.setItem(slotKey(), ta.value.trim());
        location.reload();
      } catch (e) {
        msg.textContent = "❌ That doesn't look like a Gridiron GM franchise code.";
        msg.className = "loss small";
      }
    };
  }
}
function exportSave() { backupModal("export"); }
function importSave() { backupModal("import"); }

// ---------------------------------------------------------------- personalities
// Deterministic per player (hashed id — no save migration, no reroll scumming).
// App-layer only: engine contract math is untouched, so the batteries hold.
const PERSONAS = {
  greedy:    { icon: "💰", name: "GREEDY",      blurb: "Wants top dollar. Every time.",            ext: 1.25, fa: 1.15 },
  loyal:     { icon: "🤝", name: "LOYAL",       blurb: "Hometown discount to stay — don't shop him.", ext: 0.90, fa: 1.05 },
  chaser:    { icon: "💍", name: "RING CHASER", blurb: "Discounts for winners. Taxes losers.",     ext: 1.0,  fa: 1.0 },
  mercenary: { icon: "🧳", name: "MERCENARY",   blurb: "No loyalty. Just money.",                  ext: 1.12, fa: 1.05 },
  steady:    { icon: "😐", name: "STEADY",      blurb: "Fair market. No drama.",                   ext: 1.0,  fa: 1.0 },
};
function personaOf(p) {
  const h = ((p.id * 2654435761) ^ 0x9e3779b9) >>> 0;
  const r = h % 100;
  return r < 15 ? "greedy" : r < 30 ? "loyal" : r < 42 ? "chaser" : r < 55 ? "mercenary" : "steady";
}
function myRecentWins() {
  const last = S.history && S.history.length ? S.history[S.history.length - 1] : null;
  if (last && last.record) return parseInt(last.record, 10) || 0;
  const st = S.standings && S.standings[S.teamId];
  return st ? st.w : 8;
}
// Ring chasers read the room: your recent record moves their number
function personaMult(p, kind, resigning) {
  const key = personaOf(p);
  const P = PERSONAS[key];
  let m = kind === "ext" ? P.ext : P.fa;
  if (key === "chaser") {
    const w = myRecentWins();
    m *= w >= 11 ? 0.85 : w <= 5 ? 1.18 : 1.0;
  }
  if (key === "loyal" && resigning) m *= 0.85;   // stacking hometown discount on re-signs
  return m;
}
function personaBadge(p) {
  const P = PERSONAS[personaOf(p)];
  return `<span class="tt" title="${P.name}: ${P.blurb}">${P.icon}</span>`;
}
// A player's real asking price once his personality weighs in
function askOf(p, resigning) {
  const m = personaMult(p, "fa", resigning);
  return { salary: Math.max(0.8, Math.round(p.asking.salary * m * 10) / 10), years: p.asking.years };
}

// stable per-player extension asking price (seeded by player id — no reroll scumming)
function extensionAsk(p) {
  const r = makeRng(((S.seed ^ (p.id * 2654435761)) >>> 0));
  const base = contractFor(r, p, 1.15);
  const tagMult = S.franchiseTag === p.id ? 0.85 : 1;   // the tag means something at the table
  return { salary: Math.max(0.8, Math.round(base.salary * personaMult(p, "ext") * tagMult * 10) / 10), years: base.years };
}

function userExtend(playerId) {
  const p = S.league[S.teamId].find(x => x.id === playerId);
  if (!p || p.contract.years !== 1 || S.phase !== "season") return;
  const ask = extensionAsk(p);
  const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  if (room !== Infinity && ask.salary - p.contract.salary > room) {
    alert(`Not enough cap room (needs $${(ask.salary - p.contract.salary).toFixed(1)}M more).`);
    return;
  }
  if (!confirm(`Extend ${p.name}: $${ask.salary}M × ${ask.years} years?`)) return;
  p.contract = { salary: ask.salary, years: ask.years };
  S.news.unshift({ week: S.week + 1, season: S.seasonNum,
    text: `${teamName(S.teamId)} extend ${p.name} ($${ask.salary}M/yr)` });
  save(); render();
}

function acceptOffer() { takeOffer(S.aiOffer, () => { S.aiOffer = null; }); }
// carries out an incoming offer (a phone call about your player, or a bid on your trade block)
function takeOffer(o, clear) {
  if (!o) return;
  const stillMine = o.wantIds.every(id => S.league[S.teamId].some(p => p.id === id));
  const stillTheirs = o.giveIds.every(id => S.league[o.from].some(p => p.id === id));
  const picksTheirs = o.givePicks.every(r => S.picks[o.from].some(k => k.round === r)) &&
    (o.giveFPicks || []).every(r => S.futurePicks[o.from].some(k => k.round === r));
  if (!stillMine || !stillTheirs || !picksTheirs) {
    alert("The offer fell through — rosters changed since it was made.");
    clear(); save(); render(); return;
  }
  // same protections as manual trades: cap and roster room
  const incoming = o.giveIds.map(id => S.league[o.from].find(p => p.id === id)).filter(Boolean);
  const inSalary = incoming.reduce((sum, p) => sum + p.contract.salary, 0);
  const outSalary = o.wantIds.map(id => S.league[S.teamId].find(p => p.id === id))
    .filter(Boolean).reduce((sum, p) => sum + p.contract.salary, 0);
  const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  const offerDelta = inSalary - outSalary;
  if (room !== Infinity && offerDelta > 0 && offerDelta > room) {
    alert(`You can't afford this deal — adds $${offerDelta.toFixed(1)}M to payroll ($${room}M room).`);
    return;
  }
  if (S.league[S.teamId].length - o.wantIds.length + incoming.length > ROSTER_MAX) {
    alert("Your roster would exceed 60.");
    return;
  }
  // same rule as a trade you propose: you cannot deal yourself below the position minimums
  if (!legalAfterLoss(S.league[S.teamId], o.wantIds)) {
    alert("You can't make this deal: it would leave your depth chart illegally thin at that position. Add a player there first.");
    return;
  }
  const names = o.giveIds.map(id => (S.league[o.from].find(p => p.id === id) || {}).name).filter(Boolean);
  execTrade(S.league, S.picks, S.teamId, o.from,
    { players: o.wantIds, picks: [] },
    { players: o.giveIds, picks: o.givePicks, fpicks: o.giveFPicks || [] }, S.futurePicks);
  if (S.phase === "draft" && S.draft) resyncDraftSlots(S.draft.slots, S.draft.idx, S.picks);
  S.news.unshift({ week: S.week + 1, season: S.seasonNum,
    text: `TRADE: ${teamName(o.from)} land ${o.wantName}; ${teamName(S.teamId)} receive ${names.join(", ") || "picks"}${(o.givePicks.length || (o.giveFPicks || []).length) ? " + picks" : ""}` });
  clear();
  save(); render();
}
// 📣 TRADE BLOCK: shop up to three of your players. Bids are seeded on the week (and FA round), so looking
// again cannot reroll them, but next week the market is new.
const BLOCK_MAX = 3;
function blockOffers(pid) {
  const tick = S.phase === "freeagency" && S.fa ? "fa" + S.fa.round : S.phase === "draft" && S.draft ? "d" + S.draft.idx : "w" + S.week;
  const rng = makeRng(Math.floor(hash01("block", S.seasonNum, tick, pid) * 2147483647) >>> 0);
  const hot = deadlineWindow() ? 1.08 : 1;   // deadline buyers pay up
  return genBlockOffers(rng, S.league, S.picks, S.futurePicks, S.teamId, pid,
    { factor: DIFF().offer * hot, pickOk: () => S.phase !== "draft" });   // mid-draft, bids are players and next year's picks
}
function blockToggle(pid) {
  if (!Array.isArray(S.block)) S.block = [];
  const i = S.block.indexOf(pid);
  if (i !== -1) S.block.splice(i, 1);
  else if (S.block.length >= BLOCK_MAX) { alert(`You can shop ${BLOCK_MAX} players at a time. Take one off the block first.`); return; }
  else S.block.push(pid);
  save(); render();
}
function acceptBlockOffer(pid, idx) {
  if (!tradesOpen()) return;
  const o = blockOffers(pid)[idx];
  takeOffer(o, () => { S.block = (S.block || []).filter(x => x !== pid); });
}
function rejectOffer() { S.aiOffer = null; save(); render(); }

function signStreet(playerId) {
  const idx = (S.streetFA || []).findIndex(p => p.id === playerId);
  if (idx === -1) return;
  const p = S.streetFA[idx];
  const room = capRoom(S.league[S.teamId], S.deadMoney[S.teamId], S.capMode);
  if (S.league[S.teamId].length >= ROSTER_MAX) { alert("Roster is full (60)."); return; }
  if (p.asking.salary > room) { alert(`Not enough cap room ($${room}M left).`); return; }
  S.streetFA.splice(idx, 1);
  p.contract = { salary: p.asking.salary, years: 1 };
  p.teamId = S.teamId;
  p.stats = emptyStats();
  S.league[S.teamId].push(p);
  S.news.unshift({ week: S.week + 1, season: S.seasonNum, text: `${teamName(S.teamId)} sign ${p.name} (${p.pos}) off the street` });
  save(); render();
}

function goRoster() { activeView = "roster"; render(); }
function leadersFilter(cf) { leadersConf = cf; render(); }
function prospectFilter(x) { prospectPos = x; render(); }

window.__gm = { setDifficulty, setFocus, acceptCounter, blockToggle, acceptBlockOffer, userDraftPick, userDraftPickById, userSignFA, userCut, setLean, setAgg, setDefAgg, hireCoach, promote, train, scout, dismissIntro, leadersFilter, prospectFilter, signStreet, acceptOffer, rejectOffer, userExtend, goRoster,
  tradePartner, tradeToggle, tradeTogglePick, tradePropose, pcard, pcardByName, closePcard, hofCard, acceptPickTrade, declinePickTrade,
  exportSave, importSave, shopPlayer, seasonCard: () => showSeasonCard(S.history[S.history.length - 1]), resolveHoldout, setFranchiseTag, showSlots, switchSlot, newInSlot, deleteSlot, dismissPostGame };

function startOffseasonPipeline() {
    const rng = weekRng();
    archiveSeasonStats(S.league, S.seasonNum);
    for (const roster of Object.values(S.league)) for (const p of roster) { p.rookie = false; p.mstone = {}; }
    S.deadMoney = {}; for (const t of TEAMS) S.deadMoney[t.id] = 0;
    const news = ageAndRetire(rng, S.league);
    for (const n of news) if (n.type === "hof") S.hof.push({ ...n.inductee, seasonRetired: S.seasonNum });
    const pool = expireContracts(S.league);
    aiResign(rng, S.league, pool, S.capMode, S.deadMoney, S.teamId);
    for (const p of pool) p.asking = faAsking(rng, p);   // role players ask backup money
    S.fa = { pool, round: 0, news, signings: [] };
    // coaching carousel: bad AI teams change coaches; a fresh candidate market opens
    for (const t of TEAMS) {
      if (t.id !== S.teamId && S.standings[t.id].w <= 5 && rng.chance(0.4)) {
        S.coaches[t.id] = genCoach(rng);
      }
    }
    S.coachMarket = [genCoach(rng), genCoach(rng), genCoach(rng), genCoach(rng)];
  S.phase = "freeagency";
  activeView = "freeagency";
  save(); render();
}

function aiStrategies() {
  const strategies = { [S.teamId]: { ...S.strategy, edge: DIFF().edge } };
  for (const t of TEAMS) {
    if (t.id === S.teamId) continue;
    const sch = (S.coaches[t.id] || {}).scheme;
    strategies[t.id] = { passLean: sch === "AIR" ? 0.66 : sch === "GROUND" ? 0.44 : 0.55,
      aggression: sch === "AIR" ? 0.58 : sch === "DEFENSE" ? 0.42 : sch === "GROUND" ? 0.46 : 0.5,
      defAggression: sch === "DEFENSE" ? 0.62 : sch === "GROUND" ? 0.46 : 0.5, auto: true };
  }
  return strategies;
}

const PLAYOFF_STAGES = ["Wild Card", "Divisional Round", "Conference Championships", "GRIDIRON BOWL"];

// one ADVANCE = one playoff round (your game plays on the ticker); if you're not involved,
// remaining rounds resolve in the same click.
function advancePlayoffs() {
  const rng = weekRng();
  if (!S.playoffs) {
    S.playoffs = { stage: 0, rounds: [],
      nfcSeeds: seeds(S.standings, "NFC"), afcSeeds: seeds(S.standings, "AFC"),
      nfcAlive: null, afcAlive: null, champs: {} };
    S.playoffs.nfcAlive = [...S.playoffs.nfcSeeds];
    S.playoffs.afcAlive = [...S.playoffs.afcSeeds];
  }
  const P = S.playoffs;
  const strategies = aiStrategies();
  const mk = id => ({ id, players: S.league[id], strategy: strategies[id], coach: S.coaches[id] });

  // ONE round per click — even when you're out, every round is its own event
  let games = [];
  if (P.stage === 3) {
    const home = rng.chance(0.5) ? P.champs.NFC : P.champs.AFC;
    const away = home === P.champs.NFC ? P.champs.AFC : P.champs.NFC;
    games.push({ conf: "NFL", home, away });
  } else {
    for (const conf of ["NFC", "AFC"]) {
      const seedsArr = conf === "NFC" ? P.nfcSeeds : P.afcSeeds;
      const alive = conf === "NFC" ? P.nfcAlive : P.afcAlive;
      const { pairs } = nextPlayoffRound(seedsArr, alive);
      for (const [h, a] of pairs) games.push({ conf, home: h, away: a });
    }
  }
  // playoff week passes: injured players heal one week per round
  for (const roster of Object.values(S.league)) {
    for (const pl of roster) if (pl.injuredWeeks > 0) pl.injuredWeeks--;
  }
  const winners = { NFC: [], AFC: [], NFL: [] };
  const played = [];
  let myGame = null;
  for (const g of games) {
    // January football is weather football — except the neutral-site Bowl
    const wx = P.stage === 3 ? null : weatherFor(g.home, 18 + P.stage);
    const r = simGame(rng, mk(g.home), mk(g.away), g.home, coachMods, wx);
    const w = r.winner, l = w === g.home ? g.away : g.home;
    winners[g.conf].push(w);
    played.push({ conf: g.conf, home: g.home, away: g.away, hs: r.scoreA, as: r.scoreB, winner: w });
    S.news.unshift({ week: 19 + P.stage, season: S.seasonNum,
      text: `PLAYOFFS (${PLAYOFF_STAGES[P.stage]}): ${teamName(w)} eliminate the ${TEAM_BY_ID[l].name} ${Math.max(r.scoreA, r.scoreB)}-${Math.min(r.scoreA, r.scoreB)}` });
    if (g.home === S.teamId || g.away === S.teamId) {
      myGame = { home: g.home, away: g.away, log: r.log, box: r.box,
        scoreHome: r.scoreA, scoreAway: r.scoreB, weather: wx, bowl: P.stage === 3, stage: PLAYOFF_STAGES[P.stage] };
    }
  }
  if (P.stage === 3) {
    S.bracket = { rounds: P.rounds.concat([{ name: PLAYOFF_STAGES[3], winners: winners.NFL, games: played }]),
      champion: winners.NFL[0] };
    if (winners.NFL[0] === S.teamId) pendingVictoryMusic = true;   // fanfare after the ticker closes
    S.news.unshift({ week: 22, season: S.seasonNum, text: `🏆 ${teamName(winners.NFL[0])} WIN THE GRIDIRON BOWL!` });
    S.playoffs = null;
    S.phase = "offseason";
  } else {
    for (const conf of ["NFC", "AFC"]) {
      const seedsArr = conf === "NFC" ? P.nfcSeeds : P.afcSeeds;
      const alive = conf === "NFC" ? P.nfcAlive : P.afcAlive;
      const { bye } = nextPlayoffRound(seedsArr, alive);
      const newAlive = (bye ? [bye] : []).concat(winners[conf]);
      if (conf === "NFC") P.nfcAlive = newAlive; else P.afcAlive = newAlive;
      if (P.stage === 2) P.champs[conf] = winners[conf][0];
      P.rounds.push({ name: `${conf} ${PLAYOFF_STAGES[P.stage]}`, winners: winners[conf],
        games: played.filter(g => g.conf === conf) });
    }
    P.stage += 1;
  }
  activeView = "playoffs";
  if (myGame) {
    S.lastBox = { week: 18 + (S.playoffs ? S.playoffs.stage : 4), home: myGame.home, away: myGame.away,
      scoreHome: myGame.scoreHome, scoreAway: myGame.scoreAway, box: myGame.box };
    runTicker(myGame, [], () => {
      save(); render();
      const my = myGame.home === S.teamId ? myGame.scoreHome : myGame.scoreAway;
      const their = myGame.home === S.teamId ? myGame.scoreAway : myGame.scoreHome;
      if (my > their && myGame.bowl) championMoment(`${my}-${their}`);
      else if (my < their) eliminatedMoment(myGame.stage, `${their}-${my}`);
    });
    save();
    return;
  }
  save(); render();
}

const winPctOf = id => {
  const st = S.standings[id];
  const g = Math.max(1, st.w + st.l + st.t);
  return (st.w + 0.5 * st.t) / g;
};

function genWeeklyNews(results) {
  const items = [];
  for (const g of results) {
    const margin = Math.abs(g.scoreHome - g.scoreAway);
    const total = g.scoreHome + g.scoreAway;
    const winner = g.scoreHome > g.scoreAway ? g.home : g.away;
    const loser = winner === g.home ? g.away : g.home;
    const score = `${Math.max(g.scoreHome, g.scoreAway)}-${Math.min(g.scoreHome, g.scoreAway)}`;
    if (margin >= 24) items.push(`${teamName(winner)} DEMOLISH the ${TEAM_BY_ID[loser].name} ${score}`);
    else if (total >= 70) items.push(`Shootout! ${teamName(winner)} outlast the ${TEAM_BY_ID[loser].name} ${score}`);
    else if (S.week >= 4 && winPctOf(loser) - winPctOf(winner) >= 0.28)
      items.push(`UPSET: ${teamName(winner)} (${rec(winner)}) stun the ${TEAM_BY_ID[loser].name} (${rec(loser)})`);
    for (const [tid, arr] of Object.entries(g.box || {})) {
      for (const p of arr) {
        if ((p.g.passYd || 0) >= 380) items.push(`${p.name} (${tid}) torches for ${p.g.passYd} passing yards`);
        if ((p.g.rushYd || 0) >= 160) items.push(`${p.name} (${tid}) gashes for ${p.g.rushYd} on the ground`);
        if ((p.g.recYd || 0) >= 160) items.push(`${p.name} (${tid}) erupts for ${p.g.recYd} receiving yards`);
        if ((p.g.passTD || 0) >= 5) items.push(`${p.name} (${tid}) throws ${p.g.passTD} touchdowns`);
        if ((p.g.sacks || 0) >= 3) items.push(`${p.name} (${tid}) racks up ${p.g.sacks} sacks`);
      }
    }
  }
  for (const [tid, roster] of Object.entries(S.league)) {
    for (const p of roster) {
      if (p.newInjury) {
        p.newInjury = false;
        if (p.ovr >= 84) items.push(`🚑 ${p.name} (${tid} ${p.pos}) out ${p.injuredWeeks} week${p.injuredWeeks > 1 ? "s" : ""}`);
      }
    }
  }
  for (const t of items) S.news.unshift({ week: S.week + 1, season: S.seasonNum, text: t });
  S.news.length = Math.min(S.news.length, 60);
}

function takeOver(teamId) {
  S.teamId = teamId;
  S.security = 55;
  S.strategy = { passLean: 0.55, aggression: 0.5, defAggression: 0.5, focus: "none" };
  S.block = [];   // the trade block belonged to the old team
  // straight into the offseason pipeline — verdict/history already recorded pre-firing
  startOffseasonPipeline();
}
window.__gm.takeOver = takeOver;

function finishOffseason() {
  const rng = weekRng();
  // training camp: focuses apply NOW — you can set/adjust them all offseason, even on rookies
  const trainNews = applyTraining(rng, S.league, S.training, S.coaches[S.teamId]);
  for (const n of trainNews) S.news.unshift({ week: 0, season: S.seasonNum + 1, text: n.text });
  S.training = [];
  fillMinimums(rng, S.league);
  S.seasonNum += 1; S.week = 0; S.phase = "season"; S.bracket = null;
  for (const roster of Object.values(S.league)) {
    for (const p of roster) { p.stats = emptyStats(); p.injuredWeeks = 0; }
  }
  S.schedule = makeSchedule(rng, S.seasonNum);
  S.standings = emptyStandings();
  S.fa = null; S.draft = null; S.lastBox = null; S.tradeUI = null; S.aiOffer = null;
  seasonStorylines(rng);
  S.lastAwards = null; // recomputed at next week 18
  // futures convey: last year's "next-year" pick book IS this season's draft capital
  S.picks = S.futurePicks || freshPicks();
  S.futurePicks = freshPicks();
  S.nextClass = genDraftClass(rng);
  S.scoutPts = 8; // regenerates +2/week during the season (cap 24)
  setOwnerGoal();
  activeView = "schedule";
}

// ---------------------------------------------------------------- franchises (3 save slots)
function showSlots() {
  closePcard();
  const cur = activeSlot();
  const ago = t => { if (!t) return ""; const h = (Date.now() - t) / 3.6e6; return h < 1 ? "just now" : h < 48 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`; };
  const cards = [];
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const g = slotSummary(n); const here = n === cur;
    if (g) {
      const t = TEAM_BY_ID[g.teamId];
      cards.push(`<div class="slotcard ${here ? "cur" : ""}" style="border-color:${t.color}">
        <div class="slothead">${logo(g.teamId, 36)} <b>${teamName(g.teamId)}</b>${here ? ' <span class="dim small">(open)</span>' : ""}</div>
        <div class="dim small">Season ${g.season} · ${g.fired ? "FIRED" : g.phase === "season" ? "Week " + (g.week + 1) + " · " + g.record : g.phase}
          · ${g.seasons} season${g.seasons === 1 ? "" : "s"} played · ${g.titles} title${g.titles === 1 ? "" : "s"}
          · 🏆 <b style="color:#c9a227">${g.score.toLocaleString()}</b> · ${ago(g.savedAt)}</div>
        <div class="slotbtns">${here ? '<button class="mini" onclick="__gm.closePcard()">CONTINUE</button>' : `<button class="mini" onclick="__gm.switchSlot(${n})">OPEN</button>`}
          <button class="mini" style="color:#ff8f9f" onclick="__gm.deleteSlot(${n}, this)">DELETE</button></div></div>`);
    } else {
      cards.push(`<div class="slotcard empty"><div class="slothead"><b>Slot ${n}</b> <span class="dim small">empty</span></div>
        <div class="slotbtns"><button class="mini" onclick="__gm.newInSlot(${n})">NEW FRANCHISE</button></div></div>`);
    }
  }
  const div = document.createElement("div"); div.id = "pcard";
  div.innerHTML = `<div class="pcBox" style="max-width:520px"><button class="pcClose" onclick="__gm.closePcard()">✕</button>
    <b>FRANCHISES</b><p class="dim small" style="margin:6px 0 10px">Three dynasties, one browser. Each slot saves on its own.</p>${cards.join("")}</div>`;
  div.onclick = (e) => { if (e.target === div) closePcard(); };
  document.body.appendChild(div);
}
function switchSlot(n) { if (S) save(); localStorage.setItem(SLOT_KEY, String(n)); location.reload(); }
function newInSlot(n) { if (S) save(); localStorage.setItem(SLOT_KEY, String(n)); location.reload(); }   // boots into the team picker (slot is empty)
function deleteSlot(n, btn) {
  if (!btn.dataset.armed) { btn.dataset.armed = "1"; btn.textContent = "⚠️ CLICK AGAIN"; setTimeout(() => { delete btn.dataset.armed; btn.textContent = "DELETE"; }, 4000); return; }
  localStorage.removeItem(slotKeyFor(n));
  if (n === activeSlot()) location.reload(); else showSlots();
}

// ---------------------------------------------------------------- boot
// Quick Start: a recommended mid-table team (real QB, something to fix), strict cap, straight to the Week 1 kickoff.
// The strategy comes AFTER the first game, as the answer to what the player just watched (see postGameCoachCard).
function quickStartTeam() {
  const ranked = [...TEAMS].map(t => { const u = teamUnits(buildLeagueOnce()[t.id]); return { t, v: (u.offPass + u.offRun + u.defPass + u.defRun) / 4 }; })
    .sort((a, b) => b.v - a.v);
  return ranked[8 + Math.floor(Math.random() * 8)].t.id;   // ranks 9-16: competitive, not a juggernaut
}
let _leaguePreview = null;
function buildLeagueOnce() { if (!_leaguePreview) _leaguePreview = buildLeague(makeRng(12345)); return _leaguePreview; }
function quickStart() {
  const id = quickStartTeam();
  newFranchise(id, "strict");
  // Quick Start promises a game right now: about 1 schedule in 17 gives this team a Week 1 bye, so draw again
  // (a new seed = a new schedule) until it has an opponent.
  for (let n = 0; n < 40 && !S.schedule[0].some(g => g.home === id || g.away === id); n++) newFranchise(id, "strict");
  S.quickStart = true; S.sawIntro = true;   // the welcome wall is replaced by the post-game card
  save(); activeView = "schedule"; render();
  setTimeout(() => { sfx.tick(); advance(); }, 350);
}
function showTeamPicker() {
  // Front door. Teams grouped the way a fan looks for them (conference > division); colours are a stripe, never the text,
  // so dark-on-dark abbreviations cannot happen.
  const tbtn = t => `<button class="tpick${t.name.length >= 10 ? " long" : ""}" data-id="${t.id}" style="--c1:${t.color};--c2:${t.color2}" title="${t.city} ${t.name}">
      ${logo(t.id, 26)}<span><small>${t.city}</small><b>${t.name}</b></span></button>`;
  const conf = c => `<div><h3>${c}</h3>` + ["East", "North", "South", "West"].map(d =>
    `<div class="divname">${c} ${d}</div><div class="divrow">${TEAMS.filter(t => t.conf === c && t.div === d).map(tbtn).join("")}</div>`).join("") + `</div>`;
  let saved = 0; for (let n = 1; n <= SLOT_COUNT; n++) if (slotSummary(n)) saved++;
  document.body.classList.add("door"); document.body.classList.remove("navopen");
  $("#content").innerHTML = `<div class="hero">
      <h1>GRIDIRON <span>GM</span></h1>
      <p class="pitch">Run a pro football franchise. Draft, trade, set the gameplan, and make the big calls on game day.</p>
      <button class="heroBtn" id="quickBtn">⚡ QUICK START</button>
      <div class="sub">We pick you a competitive team and kick off Week 1 right now.</div>
      <div class="facts"><span>Free</span><span>No sign-up</span><span>All 32 teams</span><span>Saves in your browser</span></div>
    </div>
    <div class="pickwrap">
      <h2>…or choose your team</h2>
      <p class="dim" style="margin:6px 0 2px">Salary cap:
        <label><input type="radio" name="capmode" value="strict" checked> Strict ($${CAP_LIMIT}M hard)</label>
        <label><input type="radio" name="capmode" value="soft"> Soft (+15% overage allowed)</label>
        <label><input type="radio" name="capmode" value="none"> No cap</label></p>
      <p class="dim" style="margin:2px 0 2px">Difficulty:
        ${Object.entries(DIFFS).map(([k, d]) => `<label class="tt" title="${d.blurb}"><input type="radio" name="diffmode" value="${k}" ${k === "pro" ? "checked" : ""}> ${d.icon} ${d.name}</label>`).join("\n        ")}
        <span class="small">(you can change it later under Finances)</span></p>
      <div class="confs">${conf("AFC")}${conf("NFC")}</div>
      <div class="picklinks"><button id="pickFeedback">Send feedback</button>${saved ? `<button id="pickSlots">Saved franchises (${saved})</button>` : ""}<button id="pickRestore">Restore a backup</button></div>
    </div>`;
  $("#quickBtn").onclick = () => { sfx.tick(); quickStart(); };
  document.querySelectorAll(".tpick").forEach(b => b.onclick = () => {
    const mode = document.querySelector("input[name=capmode]:checked").value;
    newFranchise(b.dataset.id, mode, document.querySelector("input[name=diffmode]:checked").value);
    activeView = "schedule";
    render();
  });
  if ($("#pickSlots")) $("#pickSlots").onclick = () => showSlots();
  $("#pickRestore").onclick = () => $("#exportBtn").click();
  $("#pickFeedback").onclick = () => showFeedback();
  $("#topbar").innerHTML = "<b>GRIDIRON GM</b>";
}

// Phone tab bar: four everyday screens + "More", which slides the full menu up as a sheet.
const MNAV_VIEWS = ["schedule", "roster", "standings", "news"];
function syncNav() {
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("active", b.dataset.view === activeView));
  document.querySelectorAll("#mnav button[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === activeView));
  $("#moreBtn").classList.toggle("active", !MNAV_VIEWS.includes(activeView) || document.body.classList.contains("navopen"));
}
document.querySelectorAll("#mnav button[data-view]").forEach(b => b.onclick = () => {
  document.body.classList.remove("navopen"); activeView = b.dataset.view; render(); window.scrollTo(0, 0);
});
$("#moreBtn").onclick = () => { document.body.classList.toggle("navopen"); syncNav(); };
document.querySelector("nav").addEventListener("click", (e) => { if (e.target.closest("button")) { document.body.classList.remove("navopen"); syncNav(); } });
document.addEventListener("click", (e) => { if (document.body.classList.contains("navopen") && !e.target.closest("nav") && !e.target.closest("#mnav")) { document.body.classList.remove("navopen"); syncNav(); } });

document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  activeView = b.dataset.view; render();
});
$("#slotsBtn").onclick = () => showSlots();   // after the generic nav binding, so it is not treated as a view button
// Quiet link to the rest of ImagineX: only shown when running inside the console, sits with the
// save-level buttons at the bottom of the menu, and never pops up on its own.
if (window.parent !== window) {
  const mg = $("#moreGamesBtn");
  mg.style.display = "";
  mg.onclick = () => { try { window.parent.postMessage({ type: "imaginex-nav", to: "games" }, location.origin); } catch (_) {} };
}
// 💬 FEEDBACK: bug / idea / other, sent to the site's inbox (/api/feedback) for the owner to read.
// What the player types is only ever sent as JSON text: it is never put back into the page as HTML.
// The server enforces the real limits (size, rate, same-site); the checks here are just manners.
const APP_VERSION = (() => { try { return new URL(import.meta.url).searchParams.get("v") || "dev"; } catch (_) { return "dev"; } })();
let fbLastSent = 0;
function showFeedback({ kind = "bug", title = "💬 SEND FEEDBACK", lead = "Found a bug? Want a feature? Tell the developer. No account or email needed.", placeholder = "What happened, or what would you like to see?", tag = "" } = {}) {
  closePcard();
  const div = document.createElement("div");
  div.id = "pcard";
  div.innerHTML = `<div class="pcBox" style="text-align:center;width:min(460px,94vw)">
    <button class="pcClose" onclick="__gm.closePcard()">✕</button>
    <b>${title}</b>
    <p class="dim small" style="margin:6px 0 0">${lead}</p>
    <div class="fbKinds">
      <label><input type="radio" name="fbKind" value="bug"${kind === "bug" ? " checked" : ""}>🐞 Bug</label>
      <label><input type="radio" name="fbKind" value="idea"${kind === "idea" ? " checked" : ""}>💡 Idea</label>
      <label><input type="radio" name="fbKind" value="other"${kind === "other" ? " checked" : ""}>💬 Other</label>
    </div>
    <textarea id="fbText" maxlength="1000" placeholder="${placeholder}"></textarea>
    <input class="fbHp" id="fbSite" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="dim small" style="display:flex;justify-content:space-between;margin:4px 2px 10px"><span>Sent with: game version, screen size, season and week.</span><span id="fbCount">0 / 1000</span></div>
    <button class="revealbtn" id="fbSend" style="margin-top:0">SEND</button>
    <div id="fbMsg" class="small" style="min-height:18px;margin-top:8px"></div>
  </div>`;
  document.body.appendChild(div);
  const txt = div.querySelector("#fbText"), msg = div.querySelector("#fbMsg"), btn = div.querySelector("#fbSend");
  txt.oninput = () => { div.querySelector("#fbCount").textContent = `${txt.value.length} / 1000`; };
  txt.addEventListener("keydown", (e) => e.stopPropagation());   // typing must not trigger game shortcuts
  setTimeout(() => txt.focus(), 50);
  const say = (t, good) => { msg.textContent = t; msg.style.color = good ? "#7ee787" : "#ff9f8f"; };
  btn.onclick = async () => {
    const message = txt.value.trim();
    if (message.length < 5) { say("Please write a little more."); return; }
    if (Date.now() - fbLastSent < 20000) { say("Just sent one — give it a few seconds."); return; }
    btn.disabled = true; btn.textContent = "SENDING…";
    const where = S ? `S${S.seasonNum} W${(S.week || 0) + 1} ${S.phase} ${tag || activeView}`.replace(/[^\w .:\-\/#]/g, "").slice(0, 60) : "front door";
    let status = 0;
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: "gridiron-gm", kind: div.querySelector("input[name=fbKind]:checked").value, message,
          website: div.querySelector("#fbSite").value, ctx: { version: APP_VERSION, screen: `${window.innerWidth}x${window.innerHeight}`, where } }) });
      status = r.status;
    } catch (_) { status = 0; }
    btn.disabled = false; btn.textContent = "SEND";
    if (status === 200) { fbLastSent = Date.now(); txt.value = ""; txt.oninput(); say("Thanks! Your message was sent.", true); btn.style.display = "none"; setTimeout(() => { if (document.body.contains(div)) closePcard(); }, 1800); }
    else if (status === 429) say("That's a lot of messages — please try again later.");
    else say("Couldn't send right now. Please try again later.");
  };
}
$("#feedbackBtn").onclick = () => showFeedback();   // after the generic nav binding, so it is not treated as a view button
$("#exportBtn").onclick = () => {
  // chooser modal: export or import from one place (lives next to Reset — save-level actions together)
  closePcard();
  const div = document.createElement("div");
  div.id = "pcard";
  div.innerHTML = `<div class="pcBox" style="text-align:center">
    <button class="pcClose" onclick="__gm.closePcard()">✕</button>
    <b>💾 FRANCHISE SAVE</b>
    <p class="dim small" style="margin:8px 0">Your dynasty lives in this browser. Back it up, or restore one.</p>
    <button class="mini" onclick="__gm.exportSave()">💾 EXPORT (copy code)</button>
    <button class="mini" onclick="__gm.importSave()">📥 IMPORT (paste code)</button>
  </div>`;
  div.onclick = (e) => { if (e.target === div) closePcard(); };
  document.body.appendChild(div);
};
$("#resetBtn").onclick = () => {
  const b = $("#resetBtn");
  if (b.dataset.armed) { localStorage.removeItem(slotKey()); location.reload(); return; }
  b.dataset.armed = "1";
  b.textContent = "⚠️ CLICK AGAIN TO DELETE";
  b.style.color = "#ff8f9f";
  setTimeout(() => { delete b.dataset.armed; b.textContent = "Reset franchise"; b.style.color = ""; }, 4000);
};

// ".tt" tooltips: hover works via title, but also show on CLICK (title alone is easy to miss)
document.addEventListener("click", (e) => {
  const t = e.target.closest(".tt");
  document.querySelectorAll(".tipPop").forEach(x => x.remove());
  if (!t || !t.title) return;
  const pop = document.createElement("div");
  pop.className = "tipPop";
  pop.textContent = t.title;
  document.body.appendChild(pop);
  const r = t.getBoundingClientRect();
  pop.style.left = Math.min(window.innerWidth - 320, Math.max(8, r.left)) + "px";
  pop.style.top = (r.bottom + 6) + "px";
  setTimeout(() => pop.remove(), 6000);
});

if (load()) render(); else showTeamPicker();
