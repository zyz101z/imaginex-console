// Career pacing bot: plays every game with the computer on both sides and spends money greedily.
// node test/career.mjs [seasons] [seed]
import { makeRng } from '../src/engine/rng.js';
import { simulateGame } from '../src/engine/game.js';
import { getPlayer, canUpgrade, statsOf, teamOverall } from '../src/engine/players.js';
import * as L from '../src/engine/league.js';
const seasons = +(process.argv[2] || 14), seed = +(process.argv[3] || 7);
const S = L.newCareer(seed, { name: 'Test Nine', abbr: 'TST', color: '#c0392b', trim: '#fff' });
const rng = makeRng(seed * 3 + 1);
function shop() {
  for (const m of S.market.slice().sort((a, b) => b.pot - a.pot)) {
    if (m.price > S.money) continue;
    if (m.isPitcher) {
      const worst = S.team.rotation.map((id) => getPlayer(S.team, id)).sort((a, b) => a.pot - b.pot)[0];
      if (m.pot < worst.pot + 4) continue;
      if (L.rosterCounts(S).pitchers >= L.MAX_PITCHERS) L.release(S, worst.id);
      L.sign(S, m.id);
    } else {
      const worst = S.team.lineup.map((id) => getPlayer(S.team, id)).sort((a, b) => a.pot - b.pot)[0];
      if (m.pot < worst.pot + 5) continue;
      if (L.rosterCounts(S).hitters >= L.MAX_HITTERS) L.release(S, S.team.bench.map((id) => getPlayer(S.team, id)).sort((a, b) => a.pot - b.pot)[0].id);
      if (L.sign(S, m.id)) L.swapIn(S, worst.id, m.id);
    }
  }
}
function spend() {
  shop();
  for (let guard = 0; guard < 400; guard++) {
    let best = null;
    const ids = [...S.team.lineup, ...S.team.rotation];
    for (const id of ids) { const p = getPlayer(S.team, id); for (const k of statsOf(p)) if (canUpgrade(p, k)) { const c = L.trainingCost(p, k); if (c <= S.money && (!best || c < best.c)) best = { id, k, c }; } }
    if (!best) break; L.train(S, best.id, best.k);
  }
}
let games = 0;
for (let s = 0; s < seasons; s++) {
  const tier = S.tier; let cupsTried = 0;
  while (S.season.stage !== 'done') {
    for (const cup of L.CUPS) if (cup.tier <= S.tier && L.cupStatus(S, cup).ok && S.money > cup.entry * 2) { L.enterCup(S, cup.id); cupsTried++; break; }
    const m = L.nextMatch(S);
    const away = m.home ? m.opp : S.team, home = m.home ? S.team : m.opp;
    const st = L.suggestStarter(S.team);
    const g = simulateGame(away, home, { innings: 3, rng: makeRng(rng.int(1, 1e9)), park: m.park, noTies: m.noTies, starters: m.home ? [undefined, st.id] : [st.id, undefined] });
    L.recordGame(S, g, m); games++; spend();
  }
  const row = S.season.table[0];
  console.log(`season ${S.seasonNo} ${L.TIERS[tier].short.padEnd(8)} ${row.w}-${row.l}-${row.t} place ${L.standings(S).findIndex((x) => x.i === 0) + 1} ${S.season.result.champion ? 'CHAMP' : ''} ${S.season.result.promoted ? 'promoted' : ''}  money $${S.money} ovr ${teamOverall(S.team)} games ${games} cups ${S.career.cups}/${cupsTried}`);
  L.advanceSeason(S);
}
console.log('career', JSON.stringify(S.career).slice(0, 200), 'score', L.dynastyScore(S));
