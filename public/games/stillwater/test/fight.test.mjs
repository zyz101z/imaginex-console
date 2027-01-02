// Plays thousands of fights with pretend players of different skill.  node test/fight.test.mjs [fights per cell] [lake|river|quarry|big|ice|gear]
import { speciesAt, SPOTS, byId, makeFish } from '../src/data.mjs';
import { Fight, STEP } from '../src/fight.mjs';
import { fightGear } from '../src/gear.mjs';
const N = +process.argv[2] || 300, what = process.argv[3] || 'lake', spot = SPOTS[what] ? what : 'lake', SPECIES = speciesAt(spot), LEG = SPECIES.find(s => s.legend).id;
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
// each player sees the fight as it was `lag` seconds ago, and sometimes does the wrong thing for a moment
const players = {
  expert:  { lag:.22, slip:.02, steer:1,  hot:.72, lets:true },
  decent:  { lag:.36, slip:.14, steer:.8, hot:.78, lets:true },
  beginner:{ lag:.55, slip:.32, steer:.5, hot:.88 },
  nosteer: { lag:.25, slip:.02, steer:0,  hot:.72, lets:true },
  masher:  { mash:true }, idle:{ idle:true }, tapper:{ tap:true },
};
function play(sp, p, seed, rod) {
  const r = rng(seed), f = new Fight(makeFish(sp, r), { dist:11 + 12 * r(), ang:(r() - .5) * .8, hook:r(), rnd:r, snags:SPOTS[sp.at].snags, ...(rod ? { rod } : {}) });
  const past = []; let slipT = 0, wrong = false, out = { reel:false, steer:0 }, pump = 0;
  for (let i = 0; i < 60 * 300 && !f.result; i++) {
    past.push([f.mode, f.dir, f.tension]);
    if (p.mash) out = { reel:true, steer:0 }; else if (p.idle) out = { reel:false, steer:0 };
    else if (p.tap) out = { reel:(i % 30) < 15, steer:0 };
    else {
      const [mode, dir, T] = past[Math.max(0, past.length - 1 - Math.round(p.lag / STEP))];
      if ((slipT -= STEP) < 0) { slipT = .5; wrong = r() < p.slip; }
      let reel, steer = dir ? -dir * p.steer : 0;
      if (mode === 'air') reel = false;
      else if (mode === 'dive' || mode === 'snag') { pump -= STEP; if (pump < -.12 && T < .6) pump = .16; reel = pump > 0; } // short pulls
      else if (mode === 'open') reel = true;
      else if (p.lets && (mode === 'run' || mode === 'jump')) reel = false;
      else reel = T < (mode === 'run' ? p.hot - .1 : p.hot);
      if (wrong) { reel = !reel; steer = -steer; }
      out = { reel, steer };
    }
    f.step(out);
  }
  return f;
}
if (what === 'gear') { // every step of gear must help, and none may make skill pointless
  const at = (g, id, who) => { let w = 0; for (let i = 0; i < N; i++) if (play(byId[id], players[who], 7919 * i + 3, fightGear(g)).result === 'landed') w++; return w / N; };
  const all = n => ({ rod:n, reel:n, line:n }); let worst = 1, best = 0; for (const id of ['pike', 'moonjaw', 'salmon', 'ironback']) { const row = [0, 1, 2, 3, 4].map(n => at(all(n), id, 'decent')), m = at(all(4), id, 'masher'); console.log(id.padEnd(9), 'decent by gear level', row, 'masher with the best', m); worst = Math.min(worst, row[4] - row[0]); best = Math.max(best, m); }
  for (const one of ['rod', 'reel', 'line']) { const s = ['moonjaw', 'salmon', 'ironback'].map(id => at({ ...all(0), [one]:4 }, id, 'decent') - at(all(0), id, 'decent')); console.log(one, 'alone adds', s.map(v => +v.toFixed(2))); if (s.reduce((a, b) => a + b) < .05) { console.log('FAIL', one, 'does nothing'); process.exit(1); } }
  console.log(worst > .15 ? 'ok   the best gear clearly helps with every big fish' : 'FAIL gear helps too little: ' + worst); console.log(best < .3 ? 'ok   the best gear does not fight the fish for you' : 'FAIL gear makes skill pointless: ' + best); process.exit(worst > .15 && best < .3 ? 0 : 1);
}
const res = {}, len = {}; let bad = 0;
for (const [name, p] of Object.entries(players)) for (const sp of SPECIES) {
  let win = 0, time = 0, hv = 0; const why = {};
  for (let i = 0; i < N; i++) { const f = play(sp, p, 7919 * i + sp.id.length * 31 + 5); if (f.result === 'landed') { win++; time += f.time; hv += f.heaves; } why[f.result || 'endless'] = (why[f.result || 'endless'] || 0) + 1; }
  (res[name] ||= {})[sp.id] = win / N; (len[name] ||= {})[sp.id] = time / (win || 1);
  console.log(name.padEnd(9), sp.id.padEnd(9), (100 * win / N).toFixed(0).padStart(4) + '%', win ? (time / win).toFixed(0).padStart(4) + 's ' + (hv / win).toFixed(1).padStart(5) + ' heaves' : '    -', JSON.stringify(why));
}
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
ok(res.expert[LEG] > .55, 'an expert usually lands the legend with the first rod');
ok(res.decent[LEG] < .5, 'a decent player usually loses the legend');
ok(SPECIES.slice(1, -1).every(s => res.decent[s.id] > (s.id === 'salmon' ? .35 : .5)), 'a decent player lands most of the rest');
ok(SPECIES.slice(0, 2).every(s => res.beginner[s.id] > .6), 'a beginner lands the small fish');
ok(SPECIES.every(s => res.expert[s.id] >= res.beginner[s.id]), 'skill always helps');
ok(SPECIES.slice(2).every(s => res.masher[s.id] < .3), 'holding the button does not work past the small fish');
ok(SPECIES.every(s => res.idle[s.id] < .02), 'doing nothing never lands a fish');
ok(SPECIES.slice(spot === 'lake' ? 4 : 5).every(s => res.tapper[s.id] < .45), 'tapping in a fixed rhythm does not beat the big fish');
ok((k => len.nosteer[k] > len.expert[k] * 1.5 || res.nosteer[k] < res.expert[k] - .3)({ lake:'pike', river:'salmon', quarry:'striper', big:'muskie', ice:'sheefish' }[spot]), 'pulling the other way is what beats a runner');
ok(len.expert[SPECIES[0].id] < 22 && len.expert[LEG] > 42 && len.expert[LEG] < 130, 'small fish are quick, the legend takes a while');
process.exit(bad ? 1 : 0);
