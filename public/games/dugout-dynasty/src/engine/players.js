// Players, stats, upgrade costs and team generation.
import { clamp } from './rng.js';

export const MAX_STAT = 10;
export const HIT_STATS = ['pow', 'con', 'spd', 'fld', 'arm'];
export const PIT_STATS = ['vel', 'brk', 'ctl', 'sta'];
export const STAT_NAMES = { pow: 'Power', con: 'Contact', spd: 'Speed', fld: 'Fielding', arm: 'Arm', vel: 'Velocity', brk: 'Break', ctl: 'Control', sta: 'Stamina' };
export const STAT_HELP = {
  pow: 'How hard the ball comes off the bat. Home runs live here.',
  con: 'More of the bat makes contact and the timing window is longer.',
  spd: 'Faster on the bases and more range in the field.',
  fld: 'Quicker jumps and fewer errors with the glove.',
  arm: 'Harder throws: more outs on close plays.',
  vel: 'Pitch speed. Less time for the batter to react.',
  brk: 'How sharply the ball bends when you steer it.',
  ctl: 'The ball goes where you steer it instead of wandering.',
  sta: 'How many pitches before the arm gets tired.',
};
export const FIELD_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
export const LINEUP_POS = [...FIELD_POS, 'DH'];
export const PITCH_INFO = {
  FB: { name: 'Fastball', speed: 1.0, bx: -1.5, bz: 2.5, color: '#ff5a4a' },
  SI: { name: 'Sinker', speed: 0.95, bx: -5, bz: -5, color: '#ff9c3a' },
  SL: { name: 'Slider', speed: 0.88, bx: 7.5, bz: -3, color: '#4fb0ff' },
  CU: { name: 'Curveball', speed: 0.79, bx: 3.5, bz: -11, color: '#a77bff' },
  CH: { name: 'Changeup', speed: 0.83, bx: -3.5, bz: -6, color: '#52d273' },
};

const FIRST = ['Ace', 'Benny', 'Cal', 'Dusty', 'Eli', 'Frankie', 'Gus', 'Hank', 'Iggy', 'Jax', 'Kit', 'Lefty', 'Mack', 'Nico', 'Otis', 'Pepper', 'Quinn', 'Rusty', 'Sal', 'Tito', 'Ugo', 'Vince', 'Wes', 'Xavi', 'Yogi', 'Zeke', 'Buck', 'Chip', 'Duke', 'Earl', 'Flip', 'Griff', 'Hoss', 'Jojo', 'Koa', 'Lou', 'Moose', 'Ned', 'Ollie', 'Pax', 'Ray', 'Skip', 'Tank', 'Bo', 'Cruz', 'Dash', 'Finn', 'Hugo', 'Ivan', 'Jett', 'Kenji', 'Leo', 'Mateo', 'Nash', 'Omar', 'Remy', 'Sonny', 'Theo', 'Wade', 'Ziggy'];
const LAST = ['Malone', 'Barlow', 'Cortez', 'Dugan', 'Ellery', 'Fontaine', 'Garza', 'Hollis', 'Ito', 'Jardine', 'Kowalski', 'Lombard', 'Mercer', 'Nakata', 'Okafor', 'Pruitt', 'Quimby', 'Rooney', 'Santoro', 'Tuttle', 'Underhill', 'Vasquez', 'Whitlock', 'Yoder', 'Zamora', 'Abbott', 'Brisco', 'Calloway', 'Delgado', 'Easton', 'Farrow', 'Gentry', 'Hatcher', 'Ibarra', 'Jessup', 'Kessler', 'Larkin', 'Montoya', 'Novak', 'Oakes', 'Pagano', 'Reyes', 'Sutter', 'Tran', 'Upton', 'Vance', 'Winslow', 'Yamada', 'Bixby', 'Crane', 'Dobbs', 'Flores', 'Hobbs', 'Marsh', 'Pike', 'Stubbs', 'Kim', 'Okoye', 'Lindqvist', 'Duarte'];
const SKIN = ['#f1c9a0', '#e3b083', '#c68f5e', '#a06b40', '#7a4d2b', '#f6d7b8'];

let uid = 1;
export function setUid(n) { uid = Math.max(uid, n); }
export function nextUid() { return uid++; }

export function upgradeCost(level) { return Math.max(10, Math.round((8 * Math.pow(level, 2.5)) / 10) * 10); }
export function statSum(p) { return (p.isPitcher ? PIT_STATS : HIT_STATS).reduce((s, k) => s + p[k], 0); }
export function statsOf(p) { return p.isPitcher ? PIT_STATS : HIT_STATS; }
export function overall(p) { const ks = statsOf(p); return Math.round((statSum(p) / (ks.length * MAX_STAT)) * 100); }
export function canUpgrade(p, k) { return p[k] < MAX_STAT && statSum(p) < p.pot; }
export function potStars(p) { const ks = statsOf(p); const frac = p.pot / (ks.length * MAX_STAT); return clamp(Math.round(frac * 5 * 2) / 2, 1, 5); }
export function playerValue(p) {
  let v = 0;
  for (const k of statsOf(p)) for (let l = 1; l < p[k]; l++) v += upgradeCost(l);
  const room = p.pot - statSum(p);
  return Math.round((v * 0.6 + room * 18 + 60) / 10) * 10;
}
// Age. A young player has room to grow, so his age is read off how much ceiling he has left (no extra dice: the
// roster a seed makes stays the roster it always made). Clubs pay more for youth and less for a man near the end.
function ageOf(p, opts) {
  if (opts.age != null) return opts.age;
  if (opts.potBonus != null) return 17 + (p.num % 3);
  const room = p.pot - statSum(p), big = p.isPitcher ? 13 : 16;
  return clamp(Math.round(33 - (room / big) * 13 + (p.num % 5) - 2), 18, 34);
}
export const ageFactor = (age = 26) => (age <= 23 ? 1.1 : age <= 30 ? 1 : age <= 33 ? 0.8 : 0.55);
export function tradeValue(p) { return Math.round((playerValue(p) * ageFactor(p.age) * (p.hurt ? 0.7 : 1)) / 10) * 10; }
export const HURT_PENALTY = 2;

function spread(rng, avg, n, lo = 1, hi = MAX_STAT) {
  // n stats that average close to `avg` with some personality
  const out = [];
  for (let i = 0; i < n; i++) out.push(clamp(Math.round(avg + rng.gauss(0, 1.25)), lo, hi));
  return out;
}

export function makeHitter(rng, avg, pos, opts = {}) {
  const s = spread(rng, avg, 5);
  const p = { id: nextUid(), name: rng.pick(FIRST) + ' ' + rng.pick(LAST), isPitcher: false, pos, bats: rng.chance(0.3) ? 'L' : 'R', skin: rng.pick(SKIN), num: rng.int(1, 99),
    pow: s[0], con: s[1], spd: s[2], fld: s[3], arm: s[4] };
  // light position flavour
  if (pos === 'C' || pos === '1B' || pos === 'DH') { p.spd = clamp(p.spd - 1, 1, 10); p.pow = clamp(p.pow + 1, 1, 10); }
  if (pos === 'SS' || pos === 'CF' || pos === '2B') { p.fld = clamp(p.fld + 1, 1, 10); p.pow = clamp(p.pow - 1, 1, 10); }
  const sum = statSum(p);
  p.pot = clamp(Math.round(sum + (opts.potBonus ?? rng.int(4, 16))), sum, 50);
  p.age = ageOf(p, opts);
  return p;
}
export function makePitcher(rng, avg, role, opts = {}) {
  const s = spread(rng, avg, 4);
  const pool = rng.shuffle(['SI', 'SL', 'CU', 'CH']);
  const p = { id: nextUid(), name: rng.pick(FIRST) + ' ' + rng.pick(LAST), isPitcher: true, pos: role, bats: 'R', throws: rng.chance(0.28) ? 'L' : 'R', skin: rng.pick(SKIN), num: rng.int(1, 99),
    vel: s[0], brk: s[1], ctl: s[2], sta: s[3], pitches: ['FB', ...pool.slice(0, avg >= 5 ? 3 : 2)], tired: 0 };
  if (role === 'RP') { p.sta = clamp(p.sta - 2, 1, 10); p.vel = clamp(p.vel + 1, 1, 10); }
  const sum = statSum(p);
  p.pot = clamp(Math.round(sum + (opts.potBonus ?? rng.int(3, 13))), sum, 40);
  p.age = ageOf(p, opts);
  return p;
}

const PLACES = ['Maple Street', 'Riverbend', 'Cedar Hollow', 'Dry Gulch', 'Foggy Harbor', 'Pine Ridge', 'Copper Flats', 'Bayou Bend', 'Iron Valley', 'Sunset Point', 'Granite Falls', 'Prairie View', 'Lakeshore', 'Red Mesa', 'Windy Gap', 'Old Mill', 'Harbor City', 'Summit Park', 'Thunder Bay', 'Silver Creek', 'Port Calder', 'Midtown', 'Canyon City', 'Northgate', 'Saltwater', 'Elm Grove', 'Capital City', 'Bridgewater', 'Kingsport', 'Golden Coast', 'Starlight', 'Empire City', 'Crown Heights', 'Meridian', 'Titan Bay', 'Aurora'];
const MASCOTS = ['Mudcats', 'Jackrabbits', 'Woodchucks', 'Fireflies', 'Gulls', 'Lumberjacks', 'Prospectors', 'Gators', 'Hammers', 'Comets', 'Otters', 'Bison', 'Loons', 'Scorpions', 'Kites', 'Millers', 'Anchors', 'Climbers', 'Thunder', 'Foxes', 'Admirals', 'Owls', 'Condors', 'Wolves', 'Stingrays', 'Badgers', 'Senators', 'Engineers', 'Monarchs', 'Suns', 'Rockets', 'Titans', 'Knights', 'Captains', 'Krakens', 'Lights'];
const COLORS = [['#c0392b', '#f4e9d0'], ['#1f6fb5', '#f5f1e6'], ['#2e8b57', '#f7e9a8'], ['#e08a1e', '#2a2018'], ['#6b3fa0', '#f1e6ff'], ['#16817a', '#fff2d0'], ['#b5306e', '#fdeef4'], ['#3b4a5a', '#ffd35c'], ['#8a5a2b', '#f6e2c0'], ['#d4b12a', '#20242c'], ['#274690', '#f9c74f'], ['#7a1f2b', '#e8d8b0']];

export function makeTeam(rng, avg, idx, opts = {}) {
  const hitters = LINEUP_POS.map((pos) => makeHitter(rng, avg, pos, opts));
  const bench = [makeHitter(rng, avg - 0.6, 'BN', opts), makeHitter(rng, avg - 0.6, 'BN', opts)];
  const pitchers = [makePitcher(rng, avg + 0.3, 'SP', opts), makePitcher(rng, avg, 'SP', opts), makePitcher(rng, avg - 0.3, 'SP', opts), makePitcher(rng, avg, 'RP', opts)];
  // batting order: best contact up top, power in the middle
  const order = hitters.slice().sort((a, b) => (b.con + b.spd * 0.5) - (a.con + a.spd * 0.5));
  const byPow = hitters.slice().sort((a, b) => b.pow - a.pow);
  const lineup = [];
  const take = (p) => { if (p && !lineup.includes(p)) lineup.push(p); };
  take(order[0]); take(order[1]); take(byPow[0]); take(byPow[1]); take(byPow[2]);
  for (const p of order) take(p);
  const col = COLORS[idx % COLORS.length];
  return {
    id: 't' + nextUid(), name: opts.name || (PLACES[idx % PLACES.length] + ' ' + MASCOTS[idx % MASCOTS.length]), short: opts.short || MASCOTS[idx % MASCOTS.length],
    abbr: opts.abbr || MASCOTS[idx % MASCOTS.length].slice(0, 3).toUpperCase(), color: opts.color || col[0], trim: opts.trim || col[1],
    lineup: lineup.map((p) => p.id), bench: bench.map((p) => p.id), rotation: pitchers.map((p) => p.id), nextStarter: 0,
    players: [...hitters, ...bench, ...pitchers],
  };
}
export const TEAM_COLORS = COLORS;
export function getPlayer(team, id) { return team.players.find((p) => p.id === id); }
export function fielderAt(team, pos) { return team.lineup.map((id) => getPlayer(team, id)).find((p) => p.pos === pos); }
export function teamOverall(team) {
  const hs = team.lineup.map((id) => getPlayer(team, id)); const ps = team.rotation.map((id) => getPlayer(team, id));
  const h = hs.reduce((s, p) => s + overall(p), 0) / hs.length; const pi = ps.reduce((s, p) => s + overall(p), 0) / ps.length;
  return Math.round(h * 0.6 + pi * 0.4);
}
