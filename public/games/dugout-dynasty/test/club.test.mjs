// The club through the years: trades, the draft, ageing and retirement, injuries, season awards, the record book,
// and the weather.  node test/club.test.mjs [careers] [seasons]
import { makeRng } from '../src/engine/rng.js';
import { simulateGame } from '../src/engine/game.js';
import { ballPath } from '../src/engine/play.js';
import { getPlayer, LINEUP_POS, tradeValue, playerValue, HURT_PENALTY, makeHitter } from '../src/engine/players.js';
import * as L from '../src/engine/league.js';
const careers = +(process.argv[2] || 10), seasons = +(process.argv[3] || 12);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 20) console.log('FAIL', m); } };
const HIT = ['pow', 'con', 'spd', 'fld', 'arm'], PIT = ['vel', 'brk', 'ctl', 'sta'], wantPos = LINEUP_POS.slice().sort().join();
function legal(S, where) {
  const t = S.team, ids = new Set(t.players.map((p) => p.id));
  ok(t.lineup.length === 9 && new Set(t.lineup).size === 9, where + ': nine different men in the lineup');
  ok([...t.lineup, ...t.bench, ...t.rotation].every((id) => ids.has(id)), where + ': every listed player is on the roster');
  ok(t.players.length === t.lineup.length + t.bench.length + t.rotation.length, where + ': nobody is on the roster without a job');
  ok(t.lineup.map((id) => getPlayer(t, id).pos).sort().join() === wantPos, where + ': every position is filled once');
  ok(t.rotation.length >= 2 && t.rotation.every((id) => getPlayer(t, id).isPitcher) && [...t.lineup, ...t.bench].every((id) => !getPlayer(t, id).isPitcher), where + ': pitchers pitch and hitters hit');
  ok(t.players.every((p) => p.age >= 17 && p.age < 45 && (p.isPitcher ? PIT : HIT).every((k) => p[k] >= 1 && p[k] <= 10) && p.pot >= (p.isPitcher ? PIT : HIT).reduce((s, k) => s + p[k], 0)), where + ': ages and ratings are sane');
  ok(S.season.teams.every((T) => T.players.length === 15 && T.lineup.map((id) => getPlayer(T, id)?.pos).sort().join() === wantPos), where + ': the other clubs are whole');
  ok(Number.isFinite(S.money) && S.money >= 0, where + ': money is a number, not below zero');
}
const tot = { games: 0, hurt: 0, retired: 0, faded: 0, grew: 0, trades: 0, mine: 0, awards: 0 }, sky = {}, wth = {};
for (let seed = 1; seed <= careers; seed++) {
  let S = L.newCareer(seed, { name: 'Test Nine', abbr: 'TST', color: '#c0392b', trim: '#fff' }); const rng = makeRng(seed * 3 + 1);
  ok(S.team.players.every((p) => p.age >= 17 && p.age <= 34), 'a new club has nobody about to retire');
  for (let s = 0; s < seasons; s++) {
    while (S.season.stage !== 'done') {
      if (rng.chance(0.4)) {
        const ti = rng.int(0, 4), T = S.season.teams[ti], a = rng.pick(S.team.players), b = rng.pick(T.players), q = L.tradeQuote(S, ti, a.id, b.id), before = S.money;
        if (a.isPitcher !== b.isPitcher || a.hurt || !L.tradeOpen(S).ok) ok(!q.ok && !L.trade(S, ti, a.id, b.id), 'a trade that breaks the rules is refused');
        else if (q.ok) {
          ok(q.cash <= S.money && (q.cash > 0 || -q.cash <= tradeValue(a)), 'the money in a trade is fair game');
          const r = L.trade(S, ti, a.id, b.id); tot.trades++;
          ok(r && S.money === before - q.cash && getPlayer(S.team, b.id) && !getPlayer(S.team, a.id) && getPlayer(T, a.id) && !getPlayer(T, b.id), 'the players and the money change hands');
        }
        legal(S, 'after a trade');
      }
      if (rng.chance(0.5)) L.restHurt(S);
      const m = L.nextMatch(S); sky[m.wx.sky] = (sky[m.wx.sky] || 0) + 1; wth[m.wx.weather] = (wth[m.wx.weather] || 0) + 1;
      ok(!(m.wx.sky === 'night' && m.tierIdx < 2), 'no night games where there are no lights');
      ok(m.wx.carry > 0.9 && m.wx.carry < 1.1 && m.wx.slick === (m.wx.weather === 'rain') && JSON.stringify(L.nextMatch(S).wx) === JSON.stringify(m.wx), 'the weather is mild and does not change until the game is played');
      const snap = JSON.stringify(S.team), mine = L.gameTeam(S);
      ok(JSON.stringify(S.team) === snap, 'taking the field never changes the real roster');
      if (mine !== S.team) { const h = S.team.players.find((p) => p.hurt), c = getPlayer(mine, h.id), k = h.isPitcher ? 'vel' : 'pow'; ok(c[k] === Math.max(1, h[k] - HURT_PENALTY), 'a hurt man plays marked down'); }
      const st = L.suggestStarter(S.team);
      const g = simulateGame(m.home ? m.opp : mine, m.home ? mine : m.opp, { innings: 3, rng: makeRng(rng.int(1, 1e9)), park: m.park, carry: m.wx.carry, slick: m.wx.slick, noTies: m.noTies, starters: m.home ? [undefined, st.id] : [st.id, undefined] });
      const rec = L.recordGame(S, g, m); tot.games++; tot.hurt += rec.events.filter((e) => e.kind === 'hurt' && !e.again).length;
      ok(rec.events.filter((e) => e.kind === 'hurt' && !e.again).length <= 1, 'at most one new injury a game');
      S.money += 200 * (S.tier + 1); legal(S, 'after a game');
      S = L.rehydrate(JSON.parse(JSON.stringify(S)));                       // a save and a load after every game
    }
    const ages = Object.fromEntries(S.team.players.map((p) => [p.id, p.age])), rep = L.advanceSeason(S);
    tot.retired += rep.retired.length; tot.faded += rep.faded.length; tot.grew += rep.grew.length; tot.awards += rep.awards.length; tot.mine += rep.awards.filter((a) => a.mine).length;
    ok(rep.awards.length >= 3 && rep.awards.every((a) => a.name && a.team && a.line), 'the season hands out its awards');
    ok(S.team.players.every((p) => ages[p.id] == null || p.age === ages[p.id] + 1), 'everybody who stays is a year older');
    ok(S.team.players.every((p) => !p.hurt && !p.season && !p.pseason), 'a new season starts fit, with a clean stat line');
    ok(rep.retired.every((x) => x.age >= L.RETIRE_AGE) && rep.faded.every((x) => x.age >= L.FADE_AGE), 'only the old fade or retire');
    legal(S, 'after the winter');
    ok(S.draft && S.draft.pool.length === 3 && S.draft.pool.every((p) => p.age <= 20 && p.prospect) && S.offseason === rep, 'three youngsters wait in the draft');
    const pick = rng.pick(S.draft.pool), need = L.draftNeedsRoom(S, pick), n0 = S.team.players.length;
    if (need) ok(!L.draftPick(S, pick.id) && S.draft, 'no room: the pick waits until somebody is released');
    ok(L.draftPick(S, pick.id, need ? (pick.isPitcher ? S.team.rotation.at(-1) : S.team.bench[0]) : undefined) && !S.draft && getPlayer(S.team, pick.id) && S.team.players.length === n0 + (need ? 0 : 1), 'the pick joins the club');
    legal(S, 'after the draft');
  }
  const B = L.bookOf(S);
  ok(B.bestStreak >= 1 && B.bestSeason && B.season.h && B.game.runs && L.careerLeaders(S, 'h').length > 0, 'the record book fills up');
  ok(L.careerLeaders(S, 'h').every((c, i, a) => i === 0 || a[i - 1].h >= c.h), 'career leaders are in order');
  ok(S.career.awards.length >= seasons * 3 && S.career.awards.length <= 80, 'awards are kept, and not for ever');
}
// one-off rules
{
  const S = L.newCareer(3, { name: 'T', short: 'T', abbr: 'TTT', color: '#d8452f', trim: '#fff' }), T = S.season.teams[0];
  const a = getPlayer(S.team, S.team.lineup[0]), stars = T.players.filter((p) => !p.isPitcher && L.isStar(T, p)), plain = T.players.find((p) => !p.isPitcher && !L.isStar(T, p));
  ok(stars.length === 2, 'each club has two star hitters'); S.money = 1e6;
  const q1 = L.tradeQuote(S, 0, a.id, plain.id); ok(q1.ok && Math.abs(q1.cash - (tradeValue(plain) * L.TRADE_PREMIUM - tradeValue(a))) < 1e4, 'a quote comes back for a legal swap');
  a.hurt = 2; ok(!L.tradeQuote(S, 0, a.id, plain.id).ok && tradeValue(a) < playerValue(a) * 1.11, 'nobody takes an injured player'); delete a.hurt;
  a.age = 36; ok(!L.tradeQuote(S, 0, a.id, plain.id).ok, 'nor one about to retire'); a.age = 25;
  S.money = 0; const dear = stars[0], q2 = L.tradeQuote(S, 0, a.id, dear.id); ok(q2.ok ? q2.cash <= 0 : q2.cash > 0, 'no money, no deal that costs money');
  S.season.round = L.TRADE_DEADLINE; ok(!L.tradeOpen(S).ok, 'the deadline shuts the window'); S.season.round = 0;
  S.season.trades = L.TRADE_LIMIT; ok(!L.tradeOpen(S).ok, 'three trades and no more'); S.season.trades = 0;
  const r = makeRng(5), old = makeHitter(r, 5, 'SS', { age: 34 }), kid = { ...old, age: 20 }; ok(tradeValue(kid) > tradeValue(old), 'youth is worth more');
  ok(L.retireChance(34) === 0 && L.retireChance(38) === 1 && L.fadeChance(30) === 0 && L.fadeChance(33) > 0, 'the ageing curve');
  // the wind
  const still = ballPath(100, 30, 0, 1), out = ballPath(100, 30, 0, 1, 1.07), inn = ballPath(100, 30, 0, 1, 0.93), liner = ballPath(100, 8, 0, 1, 1.07), liner0 = ballPath(100, 8, 0, 1);
  ok(out.D > still.D * 1.06 && inn.D < still.D * 0.94 && Math.abs(liner.D - liner0.D) < liner0.D * 0.01, 'the wind carries a fly ball and leaves a liner alone');
  // rain: more fumbles over a lot of games
  const errs = (slick) => { let e = 0; for (let i = 0; i < 300; i++) { const g = simulateGame(S.team, T, { innings: 3, rng: makeRng(900 + i), slick }); e += g.errors[0] + g.errors[1]; } return e; };
  const dry = errs(false), wet = errs(true); ok(wet > dry * 1.2, 'a wet ball is fumbled more (' + dry + ' -> ' + wet + ')');
  // an old save: no ages, no book
  const old2 = JSON.parse(JSON.stringify(S)); for (const p of old2.team.players) delete p.age; delete old2.book; delete old2.career.awards;
  const up = L.rehydrate(old2); ok(up.team.players.every((p) => p.age >= 20 && p.age <= 30) && up.book && Array.isArray(up.career.awards), 'a save from before this update loads and gets ages');
}
console.log(`${pass} passed, ${fail} failed`);
console.log('per season: injuries', (tot.hurt / (careers * seasons)).toFixed(2), 'retired', (tot.retired / (careers * seasons)).toFixed(2), 'faded', (tot.faded / (careers * seasons)).toFixed(2), 'grew', (tot.grew / (careers * seasons)).toFixed(2), 'trades', (tot.trades / (careers * seasons)).toFixed(2), '| awards to the player\'s club', tot.mine + '/' + tot.awards, '| sky', JSON.stringify(sky), 'weather', JSON.stringify(wth));
process.exit(fail ? 1 : 0);
