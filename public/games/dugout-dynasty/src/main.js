// Dugout Dynasty: screens, save file and the main loop.
import { Match } from './ui/match.js';
import { loadAtlas, hasAtlas, teamArt, drawArt } from './ui/atlas.js';
import { LW, LH, K, buildDuelBg } from './ui/pixscene.js';
import * as DU from './engine/duel.js';
const { PLATE_X, MOUND_Y } = DU;
const W = 1280, H = 720;
import * as audio from './ui/audio.js';
import { sfx } from './ui/audio.js';
import * as L from './engine/league.js';
import { newGame } from './engine/game.js';
import { getPlayer, statsOf, STAT_NAMES, STAT_HELP, overall, potStars, canUpgrade, statSum, teamOverall, TEAM_COLORS, PITCH_INFO, MAX_STAT } from './engine/players.js';

const $ = (id) => document.getElementById(id);
const KEY = 'dugout-dynasty-v1';
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
let S = null, match = null, tab = 'team', ui = { starter: null, subId: null }, titleBg = null, last = performance.now();
const cv = $('cv'), ctx = cv.getContext('2d');

// ---------- plumbing ----------
function fit() { const s = Math.min(innerWidth / W, innerHeight / H); const st = $('stage'); st.style.transform = `scale(${s})`; st.style.left = (innerWidth - W * s) / 2 + 'px'; st.style.top = (innerHeight - H * s) / 2 + 'px'; }
addEventListener('resize', fit); fit();
function show(id) { document.querySelectorAll('.screen').forEach((e) => e.classList.toggle('on', e.id === id)); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
function load() { try { const raw = localStorage.getItem(KEY); if (!raw) return null; const s = JSON.parse(raw); if (!s || s.v !== 1 || !s.team) return null; return L.rehydrate(s); } catch (e) { return null; } }
function postScore() { try { window.parent && window.parent !== window && window.parent.postMessage({ type: 'imaginex-score', gameId: 'dugout-dynasty', score: L.dynastyScore(S) }, '*'); } catch (e) { /* standalone */ } }
function modal(html, buttons) {
  return new Promise((res) => {
    $('modalbox').innerHTML = html + `<div class="row">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${b.label}</button>`).join('')}</div>`;
    $('modal').style.display = 'flex';
    $('modalbox').querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { sfx.click(); $('modal').style.display = 'none'; res(buttons[+b.dataset.i].value ?? +b.dataset.i); }));
  });
}
function applySettings() { audio.setEnabled(S ? S.settings.sfx : true); audio.setMusic(S ? S.settings.music : true); $('b-sfx').classList.toggle('off', S && !S.settings.sfx); $('b-mus').classList.toggle('off', S && !S.settings.music); }
$('b-sfx').onclick = () => { if (!S) return; S.settings.sfx = !S.settings.sfx; applySettings(); save(); };
$('b-mus').onclick = () => { if (!S) return; S.settings.music = !S.settings.music; applySettings(); save(); };
addEventListener('pointerdown', () => audio.unlock(), { once: true });

// ---------- title ----------
function title() {
  show('s-title'); audio.music('title');
  const has = !!load();
  $('title-btns').innerHTML = (has ? '<button class="btn big" id="t-cont">CONTINUE</button>' : '') + `<button class="btn ${has ? 'dark' : 'big'}" id="t-new">NEW CAREER</button><button class="btn dark" id="t-how">HOW TO PLAY</button>`;
  if (has) $('t-cont').onclick = () => { sfx.click(); S = load(); applySettings(); hub(); };
  $('t-new').onclick = async () => { sfx.click(); if (has && (await modal('<h2>Start over?</h2><p>This replaces your saved career.</p>', [{ label: 'Keep my career', cls: 'dark', value: 0 }, { label: 'Start fresh', cls: 'red', value: 1 }])) !== 1) return; newTeam(); };
  $('t-how').onclick = () => { sfx.click(); howTo(); };
}
function howTo() {
  return modal(`<h2>How to play</h2>
    <p><b class="gold">Batting.</b> ← → slide your batter in the box so the bat covers the pitch, Space swings. Swing as the ball reaches the plate: early pulls it, late pushes it the other way. Pitches that miss the plate are balls, so let them go.</p>
    <p><b class="gold">Pitching.</b> ← → set up on the rubber, Space throws. Hold ↓ for a fastball or ↑ for a slow one, then steer the ball with ← → while it is in the air. Start it off the plate and bring it back, or the other way round.</p>
    <p><b class="gold">Fielding.</b> You control the fielder with the yellow arrow: run him to the ball. Once he has it, hold a direction and press Space to throw: → first, ↑ second, ← third, ↓ home. Space alone throws to the smart base.</p>
    <p><b class="gold">Running.</b> Your runners go on their own. Space sends them for an extra base, X calls them back. While you bat, ↑ sends a runner to steal: quick men make it, and a slow pitch helps.</p>
    <p><b class="gold">Building.</b> Wins pay prize money. Spend it in the clubhouse on training and free agents. Finish in the top two to move up a league.</p>`, [{ label: 'Got it' }]);
}

// ---------- new team ----------
function newTeam() {
  show('s-new');
  const st = { color: 0, assist: false, innings: 3 };
  const draw = () => {
    const name = $('nm')?.value ?? 'Maple Street Sluggers';
    $('newform').innerHTML = `<h2>START YOUR BALL CLUB</h2>
      <label>Team name</label><input type="text" id="nm" maxlength="26" value="${esc(name)}">
      <label>Team colour</label><div class="sw">${TEAM_COLORS.map((c, i) => `<i data-c="${i}" class="${i === st.color ? 'sel' : ''}" style="background:${c[0]}"></i>`).join('')}</div>
      <label>Batting</label><div class="opts"><div class="opt ${!st.assist ? 'sel' : ''}" data-a="0"><b>Slide and swing</b><small>Move your batter in the box and time the swing. The classic way.</small></div><div class="opt ${st.assist ? 'sel' : ''}" data-a="1"><b>Timing only</b><small>Your batter lines himself up. Good for younger players.</small></div></div>
      <label>Game length</label><div class="opts">${[3, 5, 9].map((n) => `<div class="opt ${st.innings === n ? 'sel' : ''}" data-n="${n}"><b>${n} innings</b><small>${n === 3 ? 'About 10 minutes' : n === 5 ? 'About 17 minutes' : 'The full nine'}</small></div>`).join('')}</div>
      <div style="margin-top:26px;display:flex;gap:12px"><button class="btn dark" id="n-back">Back</button><button class="btn big" id="n-go" style="flex:1">PLAY BALL</button></div>`;
    $('newform').querySelectorAll('[data-c]').forEach((e) => (e.onclick = () => { st.color = +e.dataset.c; draw(); }));
    $('newform').querySelectorAll('[data-a]').forEach((e) => (e.onclick = () => { st.assist = e.dataset.a === '1'; draw(); }));
    $('newform').querySelectorAll('[data-n]').forEach((e) => (e.onclick = () => { st.innings = +e.dataset.n; draw(); }));
    $('n-back').onclick = () => title();
    $('n-go').onclick = () => {
      const nm = ($('nm').value.trim() || 'Maple Street Sluggers').slice(0, 26); const words = nm.split(/\s+/);
      const abbr = (words.length >= 3 ? words.map((w) => w[0]).join('') : nm.replace(/[^A-Za-z]/g, '')).slice(0, 3).toUpperCase() || 'YOU';
      const col = TEAM_COLORS[st.color];
      S = L.newCareer((Math.random() * 2 ** 31) | 0, { name: nm, short: words[words.length - 1], abbr, color: col[0], trim: col[1] });
      S.settings.assist = st.assist; S.settings.innings = st.innings; applySettings(); save(); sfx.upgrade();
      hub(true);
    };
  };
  draw();
}

// ---------- clubhouse ----------
function hub(first) {
  if (match) { match.destroy(); match = null; }
  show('s-hub'); audio.music('clubhouse'); ui.subId = null;
  if (!ui.starter || !getPlayer(S.team, ui.starter)) ui.starter = L.suggestStarter(S.team).id;
  renderHub();
  if (first) modal(`<h2>Welcome, skipper</h2><p>The <b class="gold">${esc(S.team.name)}</b> are yours. Right now they are a sandlot team with more heart than talent.</p><p>You have <b class="gold">${money(S.money)}</b> to start. Spend it on training in the <b>Team</b> tab, then hit <b>PLAY BALL</b>. Every win pays, and every dollar makes this club better.</p>`, [{ label: "Let's go" }]);
}
function renderHub() { renderTop(); renderNext(); renderTabs(); renderTab(); }
function renderTop(bump) {
  const t = S.team, row = S.season.table[0], place = L.standings(S).findIndex((x) => x.i === 0) + 1;
  $('hubtop').innerHTML = `<div class="badge" style="background:${t.color};color:${t.trim}">${esc(t.abbr)}</div><div><div class="nm">${esc(t.name)}</div><div class="sub">${L.TIERS[S.tier].name} · Season ${S.seasonNo} · ${row.w}-${row.l}${row.t ? '-' + row.t : ''} (${['1st', '2nd', '3rd', '4th', '5th', '6th'][place - 1]}) · Team rating ${teamOverall(t)}</div></div><div class="money ${bump ? 'bump' : ''}">${money(S.money)}</div>`;
}
function renderNext() {
  const m = L.nextMatch(S); const el = $('next');
  if (!m) { el.innerHTML = '<h3>SEASON OVER</h3><button class="btn big" id="go">NEXT SEASON</button>'; $('go').onclick = () => { L.advanceSeason(S); save(); hub(); }; return; }
  const ps = S.team.rotation.map((id) => getPlayer(S.team, id));
  el.innerHTML = `<h3>NEXT GAME</h3><div class="dim" style="font-size:12px">${esc(m.label)} · ${esc(m.parkName)}${m.kind === 'cup' ? ' · lose and you are out' : ''}</div>
    <div class="vs">${m.home ? 'vs' : 'at'} <span class="chip" style="background:${m.opp.color}"></span>${esc(m.opp.name)}</div>
    <div class="ovr"><div><b>${teamOverall(S.team)}</b><small>Your rating</small></div><div><b>${teamOverall(m.opp)}</b><small>Their rating</small></div><div><b class="gold">${money(m.purse)}</b><small>Win bonus</small></div></div>
    <div class="goals"><h4>BONUS GOALS</h4>${m.goals.map((q) => `<div><span>${q.text}</span><b>+${money(q.amt)}</b></div>`).join('')}</div>
    <h3 style="margin-top:6px">STARTING PITCHER</h3>
    <div class="starters">${ps.map((p) => `<button data-s="${p.id}" class="${p.id === ui.starter ? 'sel' : ''}"><span>${esc(p.name)} <span class="dim">${p.pos}</span></span><span class="${p.tired > 0.3 ? 'tired' : 'dim'}">${p.tired > 0.6 ? 'worn out' : p.tired > 0.3 ? 'tired' : 'fresh'} · ${overall(p)}</span></button>`).join('')}</div>
    <div class="seg" style="margin-top:4px">${[3, 5, 9].map((n) => `<button data-n="${n}" class="${S.settings.innings === n ? 'sel' : ''}">${n} innings</button>`).join('')}</div>
    <div class="seg"><button data-a="0" class="${!S.settings.assist ? 'sel' : ''}">Slide and swing</button><button data-a="1" class="${S.settings.assist ? 'sel' : ''}">Timing only</button></div>
    <div style="flex:1"></div><button class="btn big" id="go">PLAY BALL</button>`;
  el.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { ui.starter = +b.dataset.s; sfx.click(); renderNext(); }));
  el.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { S.settings.innings = +b.dataset.n; save(); sfx.click(); renderNext(); }));
  el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { S.settings.assist = b.dataset.a === '1'; save(); sfx.click(); renderNext(); }));
  $('go').onclick = () => startMatch();
}
const TABS = [['team', 'Team'], ['market', 'Free Agents'], ['table', 'Standings'], ['cups', 'Cups'], ['trophy', 'Trophies']];
function renderTabs() {
  const cupsOpen = L.CUPS.filter((c) => L.cupStatus(S, c).ok).length;
  $('tabs').innerHTML = TABS.map(([k, n]) => `<button data-k="${k}" class="${k === tab ? 'sel' : ''}">${n}${k === 'cups' && cupsOpen ? `<i>${cupsOpen}</i>` : ''}</button>`).join('');
  $('tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { tab = b.dataset.k; ui.subId = null; sfx.click(); renderTabs(); renderTab(); $('tab').scrollTop = 0; }));
}
const stars = (p) => { const s = potStars(p); return '★'.repeat(Math.floor(s)) + (s % 1 ? '½' : '') + '<span class="dim">' + '☆'.repeat(5 - Math.ceil(s)) + '</span>'; };
function statCells(p, buy, fresh) {
  return `<div class="stats">${statsOf(p).map((k) => {
    const v = p[k]; let btn = '';
    if (buy) { const can = canUpgrade(p, k), cost = L.trainingCost(p, k); btn = v >= MAX_STAT ? '<button class="up" disabled>MAX</button>' : !can ? '<button class="up" disabled title="This player has reached his ceiling">CEILING</button>' : `<button class="up" data-up="${p.id}:${k}" ${S.money < cost ? 'disabled' : ''}>+ ${money(cost)}</button>`; }
    return `<div class="stat" title="${STAT_HELP[k]}"><label><span>${STAT_NAMES[k].toUpperCase()}</span><b>${v}</b></label><div class="pips">${Array.from({ length: MAX_STAT }, (_, i) => `<i class="${i < v ? 'on' : ''} ${fresh === p.id + ':' + k && i === v - 1 ? 'new' : ''}"></i>`).join('')}</div>${btn}</div>`;
  }).join('')}</div>`;
}
function seasonLine(p) {
  if (p.isPitcher) { const s = p.pseason; return s && s.outs ? `${(s.outs / 3).toFixed(1)} IP · ${s.k} K · ${s.r} R` : `throws ${p.throws}`; }
  const s = p.season; return s && s.ab ? `.${String(Math.round((s.h / s.ab) * 1000)).padStart(3, '0')} · ${s.hr} HR · ${s.rbi} RBI` : `bats ${p.bats}`;
}
function playerRow(p, group, i, fresh) {
  let acts = '';
  if (group === 'lineup') acts = `<div class="rowb"><button data-mv="${p.id}:-1" title="Move up the order">▲</button><button data-mv="${p.id}:1" title="Move down the order">▼</button></div>`;
  if (group === 'bench') acts = `<button data-sub="${p.id}">${ui.subId === p.id ? 'Cancel' : 'Sub in'}</button><button class="rel" data-rel="${p.id}">Release</button>`;
  if (group === 'pit') acts = `<button class="rel" data-rel="${p.id}">Release</button>`;
  const pick = ui.subId && group === 'lineup';
  return `<div class="prow ${pick ? 'pick' : ''}" ${pick ? `data-into="${p.id}"` : ''}>
    <div class="pos">${group === 'lineup' ? p.pos : p.isPitcher ? p.pos : 'BN'}</div>
    <div class="id"><b>${group === 'lineup' ? i + 1 + '. ' : ''}${esc(p.name)} ${p.prospect ? '<span class="tag">PROSPECT</span>' : ''}</b><small>${seasonLine(p)}</small><div class="stars" title="Ceiling: how far training can take him">${stars(p)} <span class="dim tiny">${p.pot - statSum(p)} left</span></div></div>
    <div class="ov">${overall(p)}</div>${statCells(p, true, fresh)}<div class="acts">${acts}</div></div>`;
}
function renderTab(fresh) {
  const el = $('tab'), t = S.team; const keepScroll = el.scrollTop;
  if (tab === 'team') {
    const P = (id) => getPlayer(t, id);
    el.innerHTML = (ui.subId ? `<div class="note">Pick the starter that <b>${esc(P(ui.subId).name)}</b> replaces. He takes over that position.</div>` : '') +
      `<div class="grp"><span>BATTING ORDER</span><span class="dim">Stars = room left to train</span></div>${t.lineup.map((id, i) => playerRow(P(id), 'lineup', i, fresh)).join('')}
       <div class="grp"><span>BENCH</span></div>${t.bench.map((id, i) => playerRow(P(id), 'bench', i, fresh)).join('') || '<div class="dim tiny" style="padding:4px">Nobody on the bench.</div>'}
       <div class="grp"><span>PITCHERS</span></div>${t.rotation.map((id, i) => playerRow(P(id), 'pit', i, fresh)).join('')}`;
  } else if (tab === 'market') {
    const c = L.rosterCounts(S);
    el.innerHTML = `<div class="note">New faces show up after every game. Hitters: ${c.hitters}/${L.MAX_HITTERS} · Pitchers: ${c.pitchers}/${L.MAX_PITCHERS}. A signed hitter starts on your bench.</div><div class="mk">${S.market.map((p) => { const ok = L.canSign(S, p); return `<div class="prow"><div class="pos">${p.pos}</div><div class="id"><b>${esc(p.name)} ${p.prospect ? '<span class="tag">PROSPECT</span>' : ''}</b><small>${p.isPitcher ? 'throws ' + p.throws : 'bats ' + p.bats}</small><div class="stars">${stars(p)}</div></div><div class="ov">${overall(p)}</div><div class="price"><b>${money(p.price)}</b><button class="btn small" data-sign="${p.id}" ${ok.ok ? '' : 'disabled'} title="${ok.why || ''}">Sign</button>${ok.ok ? '' : `<div class="tiny dim">${ok.why}</div>`}</div>${statCells(p, false)}</div>`; }).join('') || '<div class="dim">Nobody available right now.</div>'}</div>`;
  } else if (tab === 'table') {
    const st = L.standings(S);
    el.innerHTML = `<div class="note">${S.season.stage === 'league' ? `Finish in the top two after ${L.SEASON_GAMES} games to play for the title${S.tier < 5 ? ' and move up to the ' + L.TIERS[S.tier + 1].name : ''}.` : S.season.stage === 'final' ? 'Championship game is next!' : 'Season complete.'}</div>
      <table class="std"><tr><th></th><th>TEAM</th><th>W</th><th>L</th><th>T</th><th>RUNS</th><th>ALLOWED</th><th>RATING</th></tr>${st.map((r, i) => `<tr class="${r.i === 0 ? 'me' : ''} ${i === 1 ? 'cut' : ''}"><td>${i + 1}</td><td><span class="chip" style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${r.team.color};margin-right:6px"></span>${esc(r.team.name)}</td><td>${r.w}</td><td>${r.l}</td><td>${r.t}</td><td>${r.rf}</td><td>${r.ra}</td><td>${teamOverall(r.team)}</td></tr>`).join('')}</table>
      ${S.season.last.length ? `<div class="grp" style="margin-top:14px"><span>AROUND THE LEAGUE</span></div>${S.season.last.map((x) => `<div class="dim" style="padding:2px 6px">${esc(x.a)} ${x.sa}, ${esc(x.h)} ${x.sh}</div>`).join('')}` : ''}`;
  } else if (tab === 'cups') {
    el.innerHTML = `<div class="note">Cups are three-game knockouts: pay the entry fee, win all three, take the prize. One try at each cup per season.${S.cup ? ' <b class="gold">You are in a cup right now.</b>' : ''}</div>` + L.CUPS.map((c) => { const s = L.cupStatus(S, c); return `<div class="cup"><div class="t">🏆</div><div><b>${c.name}</b><div class="dim tiny">${L.TIERS[c.tier].short} level opposition</div></div><div class="r"><div>Prize <b class="gold">${money(c.prize)}</b></div><div class="tiny dim">Entry ${money(c.entry)}</div></div><button class="btn small" data-cup="${c.id}" ${s.ok ? '' : 'disabled'}>${s.ok ? 'Enter' : 'Locked'}</button>${s.ok ? '' : `<div class="tiny dim" style="width:150px">${s.why}</div>`}</div>`; }).join('');
  } else {
    const c = S.career;
    el.innerHTML = `<div class="note">Career: ${c.w} wins, ${c.l} losses${c.t ? ', ' + c.t + ' ties' : ''} · ${c.hr} home runs · ${money(c.earned)} earned · Dynasty score <b class="gold">${L.dynastyScore(S)}</b></div>` + (c.trophies.length ? c.trophies.slice().reverse().map((tr) => `<div class="cup"><div class="t">${tr.cup ? '🏆' : '👑'}</div><div><b>${tr.name}${tr.cup ? '' : ' champions'}</b><div class="dim tiny">Season ${tr.season}</div></div></div>`).join('') : '<div class="dim" style="padding:20px;text-align:center">The trophy case is empty. Go fill it.</div>');
  }
  el.scrollTop = keepScroll;
  el.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const [id, k] = b.dataset.up.split(':'); if (L.train(S, +id, k)) { sfx.upgrade(); save(); renderTop(true); renderNext(); renderTab(id + ':' + k); } else sfx.deny(); }));
  el.querySelectorAll('[data-mv]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const [id, d] = b.dataset.mv.split(':'); if (L.moveInOrder(S, +id, +d)) { sfx.click(); save(); renderTab(); } }));
  el.querySelectorAll('[data-sub]').forEach((b) => (b.onclick = () => { ui.subId = ui.subId === +b.dataset.sub ? null : +b.dataset.sub; sfx.click(); renderTab(); if (ui.subId) $('tab').scrollTop = 0; }));
  el.querySelectorAll('[data-into]').forEach((b) => (b.onclick = (e) => { if (e.target.closest('button')) return; L.swapIn(S, +b.dataset.into, ui.subId); ui.subId = null; sfx.upgrade(); save(); renderHub(); }));
  el.querySelectorAll('[data-rel]').forEach((b) => (b.onclick = async () => { const p = getPlayer(S.team, +b.dataset.rel), ok = L.canRelease(S, p); if (!ok.ok) { sfx.deny(); await modal(`<h2>Can't do that</h2><p>${ok.why}.</p>`, [{ label: 'OK' }]); return; } if ((await modal(`<h2>Release ${esc(p.name)}?</h2><p>He leaves for good. You get ${money(L.releaseValue(p))} back.</p>`, [{ label: 'Keep him', cls: 'dark', value: 0 }, { label: 'Release', cls: 'red', value: 1 }])) === 1) { L.release(S, p.id); if (ui.starter === p.id) ui.starter = L.suggestStarter(S.team).id; sfx.cash(); save(); renderHub(); } }));
  el.querySelectorAll('[data-teach]').forEach((b) => (b.onclick = async () => { const p = getPlayer(S.team, +b.dataset.teach), cost = Math.round(L.pitchCost(p) / 10) * 10, opts = L.learnable(p); const pick = await modal(`<h2>Teach ${esc(p.name)} a pitch</h2><p>A new pitch gives hitters one more thing to guess at. Cost: <b class="gold">${money(cost)}</b>${S.money < cost ? ' (you cannot afford it yet)' : ''}.</p>`, [...opts.map((t) => ({ label: PITCH_INFO[t].name, value: t, cls: S.money < cost ? 'dark' : '' })), { label: 'Never mind', cls: 'dark', value: 0 }]); if (pick && L.teachPitch(S, p.id, pick)) { sfx.upgrade(); save(); renderHub(); } else if (pick) sfx.deny(); }));
  el.querySelectorAll('[data-sign]').forEach((b) => (b.onclick = () => { if (L.sign(S, +b.dataset.sign)) { sfx.cash(); save(); renderHub(); } else sfx.deny(); }));
  el.querySelectorAll('[data-cup]').forEach((b) => (b.onclick = async () => { const c = L.CUPS.find((x) => x.id === b.dataset.cup); if ((await modal(`<h2>${c.name}</h2><p>Three knockout games against ${L.TIERS[c.tier].short}-level clubs. Win them all for <b class="gold">${money(c.prize)}</b>. Lose once and you are out. Entry costs ${money(c.entry)}.</p>`, [{ label: 'Not yet', cls: 'dark', value: 0 }, { label: 'Pay and enter', value: 1 }])) === 1 && L.enterCup(S, c.id)) { sfx.cash(); save(); renderHub(); } }));
}

// ---------- game day ----------
function startMatch() {
  const m = L.nextMatch(S); if (!m) return;
  sfx.click();
  const away = m.home ? m.opp : S.team, home = m.home ? S.team : m.opp, us = m.home ? 1 : 0;
  const oppStart = m.opp.rotation[m.opp.nextStarter % m.opp.rotation.length];
  const g = newGame(away, home, { innings: S.settings.innings, seed: (Math.random() * 2 ** 31) | 0, park: m.park, noTies: m.noTies, aiSkill: m.aiSkill, starters: m.home ? [oppStart, ui.starter] : [ui.starter, oppStart] });
  show('s-match'); audio.music('game');
  match = new Match({ canvas: cv, g, us, info: m, settings: S.settings, onSettings: save, onEnd: (gg) => postGame(gg, m, us) });
}
function postGame(g, m, us) {
  match.destroy(); match = null; ui.starter = null;
  const rec = L.recordGame(S, g, m); save(); postScore();
  show('s-post'); audio.music(rec.won ? 'victory' : 'clubhouse');
  const n = Math.max(g.line[0].length, g.line[1].length, g.innings);
  const lsRow = (s) => `<tr><td><span style="display:inline-block;width:12px;height:12px;background:${g.teams[s].color};border-radius:3px;margin-right:8px"></span>${esc(g.teams[s].name)}</td>${Array.from({ length: n }, (_, i) => `<td>${g.line[s][i] ?? (s === 1 && i === n - 1 && g.over ? 'x' : '')}</td>`).join('')}<td class="tot">${g.score[s]}</td><td>${g.hits[s]}</td><td>${g.errors[s]}</td></tr>`;
  const hitters = S.team.lineup.map((id) => getPlayer(S.team, id)).map((p) => ({ p, b: g.box[p.id] || { ab: 0, h: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0 } }));
  const pit = S.team.rotation.map((id) => getPlayer(S.team, id)).filter((p) => g.pbox[p.id] && g.pbox[p.id].pitches > 0);
  // the best day anybody on your club had
  let star = null;
  for (const p of S.team.players) {
    const b = g.box[p.id], pb = g.pbox[p.id]; let sc = 0, line = '';
    if (pb && pb.pitches > 0) { sc = pb.outs * 0.6 + pb.k * 1.2 - pb.r * 2.2 - pb.h * 0.4; line = `${Math.floor(pb.outs / 3)}.${pb.outs % 3} innings, ${pb.k} strikeout${pb.k === 1 ? '' : 's'}, ${pb.r} run${pb.r === 1 ? '' : 's'} allowed`; }
    else if (b && b.ab + b.bb > 0) { sc = b.h * 1.6 + b.hr * 3 + b.rbi * 1.3 + b.r + (b.sb || 0) * 1.2 + b.bb * 0.6 - b.k * 0.4; line = [`${b.h}-for-${b.ab}`, b.hr ? (b.hr > 1 ? b.hr + ' home runs' : 'a home run') : '', b.rbi ? b.rbi + ' RBI' : '', b.r ? b.r + (b.r > 1 ? ' runs' : ' run') : '', b.sb ? b.sb + (b.sb > 1 ? ' steals' : ' steal') : ''].filter(Boolean).join(', '); }
    if (line && sc > 2.5 && (!star || sc > star.sc)) star = { p, sc, line };
  }
  $('post').innerHTML = `<h1 style="color:${rec.won ? 'var(--gold)' : rec.tie ? '#fff' : '#ff6b5a'}">${rec.won ? 'VICTORY!' : rec.tie ? 'TIE GAME' : 'DEFEAT'}</h1>
    <table class="ls"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr>${lsRow(0)}${lsRow(1)}</table>
    <div class="cols"><div><div class="grp"><span>PAYDAY</span></div><div class="pay">${rec.pay.lines.map((l) => `<div><span>${l.label}</span><b>${money(l.amt)}</b></div>`).join('')}<div class="sum"><span>TOTAL</span><span>+${money(rec.pay.total)}</span></div></div>${rec.goals.some((q) => !q.ok) ? `<div class="goals pg"><h4>GOALS MISSED</h4>${rec.goals.filter((q) => !q.ok).map((q) => `<div class="${q.ok ? 'ok' : 'no'}"><span>${q.ok ? '✔' : '✘'} ${q.text}</span><b>${q.ok ? '+' + money(q.amt) : '—'}</b></div>`).join('')}</div>` : ''}${star ? `<div class="potg"><em>PLAYER OF THE GAME</em><b>${esc(star.p.name)}</b><span>${star.line}</span></div>` : ''}<p class="dim tiny" style="margin-top:6px">You now have ${money(S.money)}. Spend it in the clubhouse.</p></div>
    <div class="scroll"><div class="grp"><span>YOUR BOX SCORE</span></div><table class="bx"><tr><th>BATTER</th><th>AB</th><th>R</th><th>H</th><th>HR</th><th>RBI</th><th>BB</th><th>K</th><th>SB</th></tr>${hitters.map(({ p, b }) => `<tr><td>${esc(p.name)} <span class="dim">${p.pos}</span></td><td>${b.ab}</td><td>${b.r}</td><td>${b.h}</td><td>${b.hr}</td><td>${b.rbi}</td><td>${b.bb}</td><td>${b.k}</td><td>${b.sb || 0}</td></tr>`).join('')}</table>
    <table class="bx" style="margin-top:8px"><tr><th>PITCHER</th><th>IP</th><th>H</th><th>R</th><th>BB</th><th>K</th><th>PIT</th></tr>${pit.map((p) => { const s = g.pbox[p.id]; return `<tr><td>${esc(p.name)}</td><td>${Math.floor(s.outs / 3)}.${s.outs % 3}</td><td>${s.h}</td><td>${s.r}</td><td>${s.bb}</td><td>${s.k}</td><td>${s.pitches}</td></tr>`; }).join('')}</table></div></div>
    <div style="text-align:center"><button class="btn big" id="p-go">TO THE CLUBHOUSE</button></div>`;
  rec.won ? sfx.cash() : 0;
  $('p-go').onclick = async () => {
    sfx.click();
    for (const e of rec.events) {
      if (e.kind === 'finalset') await modal(`<h2>${e.place === 1 ? 'First place!' : 'Second place!'}</h2><p>The regular season is done and you are in the <b class="gold">${L.TIERS[S.tier].name} Championship</b>. One game for the title${S.tier < 5 ? ', and either way you have earned a move up to the ' + L.TIERS[S.tier + 1].name : ''}.</p>`, [{ label: 'Bring it on' }]);
      if (e.kind === 'cupadvance') await modal(`<h2>Through!</h2><p>On to the <b class="gold">${e.round}</b> of the ${e.cup.name}.</p>`, [{ label: 'Next' }]);
      if (e.kind === 'cupwin') { sfx.win(); await modal(`<h2>🏆 ${e.cup.name} champions!</h2><p>Three up, three down. The prize money is in the bank and the cup is in your trophy case.</p>`, [{ label: 'Sweet' }]); }
      if (e.kind === 'cupout') await modal(`<h2>Knocked out</h2><p>The ${e.cup.name} run is over. You can try again next season.</p>`, [{ label: 'OK' }]);
      if (e.kind === 'seasonend') {
        const tierName = L.TIERS[S.tier].name;
        if (e.champion) sfx.win();
        await modal(e.champion ? `<h2>👑 ${tierName} champions!</h2><p>The title is yours.${e.promoted ? ' Next stop: the <b class="gold">' + L.TIERS[S.tier + 1].name + '</b>, where the ballparks are bigger and so are the paydays.' : ' You are at the top of the game. Can you stay there? The league only gets tougher.'}</p>`
          : e.promoted ? `<h2>So close</h2><p>You lost the championship game, but a top-two finish still moves you up to the <b class="gold">${L.TIERS[S.tier + 1].name}</b>.</p>`
          : e.place <= 2 ? `<h2>Runner-up</h2><p>You fell one game short of the ${tierName} title. Run it back.</p>`
          : `<h2>Season over</h2><p>You finished ${['', '1st', '2nd', '3rd', '4th', '5th', '6th'][e.place]} in the ${tierName}. Top two move up. Train up, sign some help and take another run at it.</p>`, [{ label: 'New season' }]);
        L.advanceSeason(S); save();
      }
    }
    hub();
  };
}

// ---------- loop ----------
let titleLo = null;
function drawTitle(t) {
  if (!titleBg) { titleBg = buildDuelBg(4, '#d8452f'); titleLo = document.createElement('canvas'); titleLo.width = LW; titleLo.height = LH; }
  const lx = titleLo.getContext('2d'); lx.drawImage(titleBg, 0, 0);
  if (hasAtlas()) { const set = teamArt({ color: '#d8452f', away: false }); for (const [x, y] of [[112, 52], [208, 52], [40, 86], [280, 86]]) drawArt(lx, set, 'inf', 0, x * K, y * K); const cyc = (t * 0.45) % 1; drawArt(lx, set, 'pit', cyc < 0.6 ? 0 : Math.floor(((cyc - 0.6) / 0.4) * 13), PLATE_X * K, (MOUND_Y + 4) * K); }
  ctx.imageSmoothingEnabled = false; ctx.drawImage(titleLo, 0, 0, W, H);
}
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (match) match.frame(dt, window.__dd.fast || 1); else if ($('s-title').classList.contains('on')) drawTitle(now / 1000);
  requestAnimationFrame(loop);
}
window.__dd = { get S() { return S; }, set S(v) { S = v; }, get match() { return match; }, L, DU, hub, save, startMatch };
(async () => {
  if (params.get('fresh')) localStorage.removeItem(KEY);
  await audio.loadTracks(); await loadAtlas();
  title(); requestAnimationFrame(loop);
})();
