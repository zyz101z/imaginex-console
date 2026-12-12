// Campaign levels + wave generation. Paths are Catmull-Rom control points on the 1280x720 field.
// pool: [enemyType, firstWave, weight]. hpMul / ramp / bossMul are tuned by test/tune.mjs (bot-balanced) — see GAME_DESIGN.md.
import { ENEMIES } from './enemies.js';
import { buildPath, genPlots, mulberry32 } from '../engine/path.js';

export const BIOMES = {
  greenwood: { name: 'Greenwood', tex: 'tex_grass', props: ['p_oak', 'p_oak', 'p_pine', 'p_bush', 'p_bush', 'p_rock'], tint: '#3f7a35', edge: '#3b2a17', fog: 'rgba(255,240,180,0.06)' },
  gloomfen: { name: 'Gloomfen', tex: 'tex_swamp', props: ['p_swamptree', 'p_swamptree', 'p_mushroom', 'p_mushroom', 'p_ruin', 'p_rock'], tint: '#2f5a4c', edge: '#231c14', fog: 'rgba(120,255,200,0.05)' },
  frostpeak: { name: 'Frostpeak', tex: 'tex_snow', props: ['p_snowpine', 'p_snowpine', 'p_snowpine', 'p_icerock', 'p_ruin'], tint: '#c9dcea', edge: '#4c4f5c', fog: 'rgba(200,230,255,0.08)' },
  dreadmarch: { name: 'Dreadmarch', tex: 'tex_dread', props: ['p_obelisk', 'p_thorns', 'p_thorns', 'p_bones', 'p_darkcrystal', 'p_darkcrystal'], tint: '#2a2030', edge: '#120c18', fog: 'rgba(170,90,255,0.07)' },
  ashlands: { name: 'Ashlands', tex: 'tex_ash', props: ['p_deadtree', 'p_deadtree', 'p_lavarock', 'p_lavarock', 'p_ruin'], tint: '#4a3530', edge: '#1c1210', fog: 'rgba(255,120,60,0.07)' },
};

const tail1 = [[640, 360], [770, 330], [900, 210], [1080, 250], [1110, 450], [1320, 520]];
const tail7 = [[640, 360], [640, 470], [440, 540], [420, 650], [700, 655], [1000, 600], [1320, 620]];
const tail4 = [[300, 360], [-40, 360]];
const tail10 = [[1060, 420], [1320, 440]];

export const LEVELS = [
  { id: 0, name: "Miller's Road", biome: 'greenwood', gold: 260, waves: 7, plots: 9, base: 9.0, growth: 0.36, hpMul: 1.42, ramp: 0.72,
    blurb: 'Goblins have been seen on the old mill road. Hold them at the gate.',
    paths: [[[-40, 215], [230, 205], [420, 300], [330, 450], [470, 575], [760, 560], [880, 400], [830, 250], [1010, 170], [1320, 200]]],
    pool: [['goblin', 0, 5], ['wolf', 2, 3], ['orc', 4, 3]] },
  { id: 1, name: 'Twin Fords', biome: 'greenwood', gold: 286, waves: 8, plots: 11, base: 9.6, growth: 0.367, hpMul: 0.89, ramp: 1.22,
    blurb: 'Two roads, one bridge. Bats swarm from the caves at dusk.',
    paths: [[[-40, 150], [250, 160], [430, 260], ...tail1], [[-40, 600], [240, 590], [430, 480], ...tail1]],
    pool: [['goblin', 0, 5], ['wolf', 0, 3], ['orc', 2, 3], ['bat', 3, 3], ['spider', 5, 3]] },
  { id: 2, name: 'Old Mill Spiral', biome: 'greenwood', gold: 312, waves: 9, plots: 12, base: 10.2, growth: 0.374, hpMul: 1.63, ramp: 1.22,
    blurb: "The road winds twice around the mill hill. A thief has been seen with the raiders.",
    paths: [[[-40, 330], [150, 330], [300, 200], [520, 150], [740, 200], [840, 360], [740, 520], [520, 570], [330, 500], [300, 370], [440, 300], [590, 330], [650, 450], [900, 620], [1320, 640]]],
    pool: [['goblin', 0, 5], ['wolf', 0, 3], ['orc', 1, 4], ['bat', 2, 3], ['spider', 4, 3], ['ratling', 5, 2]] },
  { id: 3, name: "Warlord's Crossing", biome: 'greenwood', gold: 338, waves: 10, plots: 13, base: 10.8, growth: 0.381, hpMul: 1.09, ramp: 1.59, boss: 'warlord', bossMul: 0.44,
    blurb: 'Gorrak himself rides at the head of the horde.',
    paths: [[[640, -40], [640, 130], [420, 190], [220, 160], [130, 310], [260, 440], [520, 410], [700, 300], [900, 330], [1010, 480], [860, 610], [560, 600], [300, 640], [130, 760]]],
    pool: [['goblin', 0, 4], ['wolf', 0, 3], ['orc', 0, 4], ['bat', 2, 3], ['spider', 3, 3], ['shieldorc', 4, 4]] },
  { id: 4, name: 'Bogwater', biome: 'gloomfen', gold: 364, waves: 10, plots: 13, base: 11.4, growth: 0.388, hpMul: 0.6, ramp: 0.6,
    blurb: 'The fen is alive. Slimes split, shamans mend. Strike the healers first.',
    paths: [[[1320, 160], [1050, 150], [900, 260], [1020, 410], [900, 550], [640, 530], [560, 360], [400, 230], [220, 300], [240, 480], [120, 600], [-40, 620]]],
    pool: [['goblin', 0, 3], ['slime', 0, 4], ['spider', 1, 3], ['orc', 0, 3], ['shaman', 3, 2], ['shieldorc', 5, 3], ['bat', 4, 3]] },
  { id: 5, name: 'Sunken Causeway', biome: 'gloomfen', gold: 390, waves: 10, plots: 14, base: 12.0, growth: 0.395, hpMul: 0.77, ramp: 2,
    blurb: 'Trolls wade out of the deep fen, and thieves are after the treasury.',
    paths: [[[1320, 130], [1000, 140], [820, 240], [620, 200], [440, 300], ...tail4], [[1320, 610], [1010, 590], [840, 480], [640, 540], [450, 430], ...tail4]],
    pool: [['slime', 0, 3], ['orc', 0, 3], ['spider', 0, 3], ['shaman', 1, 2], ['troll', 2, 2], ['ratling', 3, 2], ['shieldorc', 4, 3], ['harpy', 6, 3]] },
  { id: 6, name: 'Witchlight Crossing', biome: 'gloomfen', gold: 416, waves: 11, plots: 13, base: 12.6, growth: 0.402, hpMul: 0.72, ramp: 3.49,
    blurb: "Two roads cross in the heart of the mire, and each leads to a different gate.",
    paths: [[[-40, 150], [250, 170], [480, 300], [640, 360], [820, 440], [1040, 560], [1320, 600]], [[-40, 600], [240, 570], [470, 430], [640, 360], [810, 280], [1040, 160], [1320, 130]]],
    pool: [['slime', 0, 3], ['spider', 0, 3], ['orc', 0, 3], ['shaman', 1, 2], ['troll', 2, 3], ['harpy', 3, 3], ['shieldorc', 4, 3], ['wraith', 6, 2]] },
  { id: 7, name: 'Rotwood Hollow', biome: 'gloomfen', gold: 442, waves: 12, plots: 15, base: 13.2, growth: 0.409, hpMul: 1.8, ramp: 1.2, boss: 'treant', bossMul: 0.53,
    blurb: 'At the heart of the fen an ancient tree has woken, and it is angry.',
    paths: [[[-40, 125], [400, 115], [1000, 125], [1140, 270], [1090, 520], [800, 615], [400, 605], [190, 480], [240, 300], [480, 250], [780, 265], [870, 400], [720, 470], [570, 420]]],
    pool: [['slime', 0, 3], ['spider', 0, 3], ['orc', 0, 2], ['shaman', 1, 2], ['troll', 2, 3], ['shieldorc', 2, 3], ['harpy', 3, 3], ['ratling', 4, 2]] },
  { id: 8, name: 'Frostpeak Pass', biome: 'frostpeak', gold: 468, waves: 12, plots: 15, base: 13.8, growth: 0.416, hpMul: 1.74, ramp: 3.1,
    blurb: 'The dead walk in the high passes. Blades slide through wraiths like mist.',
    paths: [[[-40, 565], [200, 560], [330, 425], [200, 285], [340, 155], [560, 175], [620, 335], [540, 500], [700, 610], [920, 565], [985, 385], [900, 225], [1060, 135], [1320, 155]]],
    pool: [['skeleton', 0, 5], ['wolf', 0, 3], ['wraith', 1, 3], ['necro', 3, 2], ['harpy', 2, 3], ['shieldorc', 4, 3], ['troll', 5, 2]] },
  { id: 9, name: 'Howling Ridge', biome: 'frostpeak', gold: 494, waves: 12, plots: 15, base: 14.4, growth: 0.423, hpMul: 1.33, ramp: 2.07,
    blurb: 'Dread Knights march under stone wings. Arrows will not be enough.',
    paths: [[[300, -40], [300, 150], [460, 270], ...tail7], [[980, -40], [980, 150], [820, 270], ...tail7]],
    pool: [['skeleton', 0, 4], ['wraith', 0, 3], ['necro', 1, 2], ['knight', 2, 3], ['gargoyle', 3, 3], ['harpy', 0, 3], ['troll', 4, 2]] },
  { id: 10, name: 'Glacier Stair', biome: 'frostpeak', gold: 520, waves: 13, plots: 15, base: 15.0, growth: 0.43, hpMul: 1.52, ramp: 4.54,
    blurb: "A long switchback down the glacier. Long straights are a ballista's dream.",
    paths: [[[1320, 140], [900, 140], [300, 140], [150, 250], [300, 360], [900, 360], [1100, 360], [1150, 470], [1000, 580], [300, 580], [-40, 590]]],
    pool: [['skeleton', 0, 4], ['wolf', 0, 3], ['wraith', 0, 3], ['knight', 1, 3], ['necro', 2, 2], ['gargoyle', 2, 3], ['troll', 3, 2], ['ogre', 6, 2]] },
  { id: 11, name: 'Crypt of Varn', biome: 'frostpeak', gold: 546, waves: 14, plots: 16, base: 15.6, growth: 0.437, hpMul: 1.24, ramp: 5.2, boss: 'lich', bossMul: 0.44,
    blurb: 'The Lich King rises. His curse silences towers. Spread your defence.',
    paths: [[[1320, 360], [1100, 360], [1000, 205], [780, 145], [600, 235], [640, 400], [820, 500], [760, 640], [480, 625], [330, 470], [400, 285], [240, 165], [95, 265], [115, 460], [-40, 560]]],
    pool: [['skeleton', 0, 4], ['wraith', 0, 3], ['necro', 0, 2], ['knight', 1, 3], ['gargoyle', 2, 3], ['ogre', 4, 2], ['harpy', 0, 2], ['ratling', 3, 2]] },
  { id: 12, name: 'Cinder Road', biome: 'ashlands', gold: 572, waves: 14, plots: 16, base: 16.2, growth: 0.444, hpMul: 0.83, ramp: 12.98,
    blurb: 'Fire imps laugh at magic, and golems laugh at steel.',
    paths: [[[-40, 360], [180, 350], [300, 205], [480, 155], [620, 265], [560, 440], [660, 590], [880, 580], [960, 420], [900, 255], [1040, 145], [1200, 235], [1180, 430], [1320, 540]]],
    pool: [['imp', 0, 5], ['orc', 0, 3], ['knight', 0, 3], ['golem', 2, 2], ['ogre', 1, 2], ['gargoyle', 3, 3], ['necro', 4, 2], ['ratling', 2, 2]] },
  { id: 13, name: 'Twin Calderas', biome: 'ashlands', gold: 598, waves: 14, plots: 16, base: 16.8, growth: 0.451, hpMul: 1.02, ramp: 4.2,
    blurb: 'Wyverns circle the calderas. Guard both roads and the sky above them.',
    paths: [[[-40, 140], [260, 140], [420, 250], [640, 200], [860, 150], [1040, 250], ...tail10], [[-40, 620], [240, 600], [400, 480], [640, 520], [860, 600], [1010, 520], ...tail10]],
    pool: [['imp', 0, 4], ['knight', 0, 3], ['ogre', 0, 2], ['golem', 1, 2], ['gargoyle', 0, 3], ['wyvern', 3, 2], ['shaman', 2, 2], ['troll', 4, 2]] },
  { id: 14, name: 'Obsidian Fork', biome: 'ashlands', gold: 624, waves: 15, plots: 15, base: 17.4, growth: 0.458, hpMul: 0.63, ramp: 5.9,
    blurb: "The road splits around a lake of fire and joins again before the gate.",
    paths: [[[-40, 360], [200, 360], [380, 220], [640, 160], [900, 220], [1080, 360], [1320, 360]], [[-40, 360], [200, 360], [380, 500], [640, 560], [900, 500], [1080, 360], [1320, 360]]],
    pool: [['imp', 0, 4], ['knight', 0, 3], ['ogre', 0, 2], ['golem', 1, 2], ['gargoyle', 0, 3], ['wyvern', 2, 2], ['necro', 3, 2], ['shaman', 2, 2]] },
  { id: 15, name: 'Throne of Pyraxis', biome: 'ashlands', gold: 650, waves: 16, plots: 17, base: 18.0, growth: 0.465, hpMul: 0.72, ramp: 9.98, boss: 'dragon', bossMul: 0.26,
    blurb: 'The Red Dragon wakes. Everything you have learned ends here.',
    paths: [[[640, 760], [640, 600], [420, 560], [240, 620], [110, 480], [200, 320], [400, 360], [560, 280], [480, 145], [700, 95], [900, 175], [860, 340], [1020, 440], [1180, 340], [1160, 165], [1320, 105]]],
    pool: [['imp', 0, 4], ['knight', 0, 3], ['ogre', 0, 2], ['golem', 0, 2], ['gargoyle', 0, 3], ['wyvern', 1, 2], ['necro', 2, 2], ['wraith', 0, 2], ['troll', 3, 2], ['ratling', 2, 2]] },
  { id: 16, name: 'Blighted Road', biome: 'dreadmarch', gold: 676, waves: 15, plots: 16, base: 18.6, growth: 0.472, hpMul: 1.33, ramp: 5.91,
    blurb: "Beyond the ash lies the Dreadmarch. Hellhounds run ahead of the demon host.",
    paths: [[[-40, 160], [220, 170], [380, 290], [300, 450], [420, 590], [680, 600], [800, 460], [720, 300], [860, 160], [1080, 170], [1160, 330], [1060, 500], [1140, 640], [1320, 660]]],
    pool: [['hellhound', 0, 4], ['skeleton', 0, 3], ['knight', 0, 3], ['gargoyle', 1, 3], ['warlock', 2, 2], ['wraith', 0, 2], ['demon', 4, 2]] },
  { id: 17, name: 'Hall of Chains', biome: 'dreadmarch', gold: 702, waves: 16, plots: 16, base: 19.2, growth: 0.479, hpMul: 0.55, ramp: 16.87,
    blurb: "Warlocks wrap their monsters in rune shields. Break the warlocks first.",
    paths: [[[400, -40], [400, 150], [250, 280], [320, 440], [540, 480], [640, 360], [760, 250], [960, 280], [1010, 460], [880, 600], [900, 760]], [[-40, 620], [200, 600], [380, 620], [520, 540], [640, 360], [760, 250], [960, 280], [1010, 460], [880, 600], [900, 760]]],
    pool: [['hellhound', 0, 4], ['imp', 0, 3], ['warlock', 0, 2], ['demon', 1, 2], ['fiend', 2, 3], ['knight', 0, 3], ['necro', 3, 2], ['ogre', 2, 2]] },
  { id: 18, name: 'The Black Gate', biome: 'dreadmarch', gold: 728, waves: 16, plots: 17, base: 19.8, growth: 0.486, hpMul: 1.63, ramp: 5,
    blurb: "Shadow fiends darken the sky over the longest road in the realm.",
    paths: [[[1320, 620], [1080, 610], [960, 470], [1060, 320], [960, 170], [740, 130], [600, 240], [660, 400], [560, 560], [340, 610], [180, 500], [240, 340], [400, 280], [380, 140], [200, 110], [-40, 150]]],
    pool: [['hellhound', 0, 3], ['demon', 0, 2], ['warlock', 0, 2], ['fiend', 0, 3], ['golem', 1, 2], ['wyvern', 3, 2], ['wraith', 0, 2], ['ratling', 2, 2]] },
  { id: 19, name: 'Throne of Malgrath', biome: 'dreadmarch', gold: 754, waves: 18, plots: 17, base: 20.4, growth: 0.493, hpMul: 0.83, ramp: 9.98, boss: 'demonking', bossMul: 0.76,
    blurb: "Three roads, one gate, and the Demon King himself. This is the last bastion.",
    paths: [[[-40, 130], [260, 140], [430, 250], [640, 360], [840, 360], [1000, 240], [1150, 330], [1130, 520], [1320, 600]], [[-40, 600], [250, 590], [430, 480], [640, 360], [840, 360], [1000, 240], [1150, 330], [1130, 520], [1320, 600]], [[660, -40], [700, 120], [600, 220], [640, 360], [840, 360], [1000, 240], [1150, 330], [1130, 520], [1320, 600]]],
    pool: [['hellhound', 0, 3], ['demon', 0, 2], ['warlock', 0, 2], ['fiend', 0, 3], ['golem', 0, 2], ['wyvern', 1, 2], ['knight', 0, 3], ['necro', 2, 2], ['troll', 3, 2], ['ogre', 1, 2]] },
];

const ENDLESS_POOL = [['goblin', 0, 4], ['wolf', 0, 3], ['orc', 2, 3], ['bat', 3, 3], ['spider', 4, 3], ['slime', 5, 3], ['shieldorc', 6, 3], ['skeleton', 7, 3], ['shaman', 8, 2], ['harpy', 9, 3],
  ['troll', 10, 2], ['ratling', 11, 2], ['wraith', 12, 3], ['imp', 13, 3], ['necro', 14, 2], ['knight', 15, 3], ['gargoyle', 16, 3], ['ogre', 18, 2], ['hellhound', 19, 3], ['golem', 21, 2], ['warlock', 22, 2], ['wyvern', 23, 2], ['fiend', 24, 3], ['demon', 26, 2]];
const ENDLESS_BOSSES = ['warlord', 'treant', 'lich', 'dragon', 'demonking'];

export const V1_LEVEL_MAP = [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15]; // save v1 level id -> current id
const geoCache = new Map();
export function levelGeo(level) {
  let g = geoCache.get(level.id);
  if (!g) { const paths = level.paths.map(buildPath); g = { paths, plots: genPlots(paths, level.plots, level.id + 1) }; geoCache.set(level.id, g); }
  return g;
}

export const HP_SCALE = 0.6; // global enemy toughness (keeps per-level hpMul near 1)
// hpMul sets how tough the OPENING is (kept fair for a plain tower build). ramp is the main difficulty dial: extra monster
// health that builds up through the level along a cubic curve (almost nothing in the first third, the full amount on the last
// wave). Bounties do not grow with it, so it tests the finished defence instead of strangling the economy at the start.
export function lateFactor(level, w) { const n = Math.max(1, level.waves - 1), x = Math.min(1, w / n); return 1 + (level.ramp || 0) * x * x * x; }
export const DAILY_GROWTH = { v: 1.105 }; // per-wave health growth in the Daily Challenge (15 waves, so it must bite sooner than Endless)
export function waveHpMul(level, w, endless) { return endless === 'daily' ? HP_SCALE * Math.pow(DAILY_GROWTH.v, w) : endless ? HP_SCALE * 0.9 * Math.pow(1.06, w) : HP_SCALE * level.hpMul * (1 + 0.05 * w) * lateFactor(level, w); } // endless ignores per-level tuning

// Deterministic wave: list of groups {type, n, gap, delay, path}.
export function genWave(level, w, endless = false) {
  const rng = mulberry32((level.id + 1) * 10007 + w * 131 + (endless ? 5 : 0));
  const pool = (endless ? ENDLESS_POOL : level.pool).filter((p) => p[1] <= w);
  const nPaths = level.paths.length;
  let budget = endless ? 9 * Math.pow(1.1, w) + w * 4 : level.base * (1 + level.growth * w + 0.02 * w * w);
  const groups = [];
  const last = !endless && w === level.waves - 1;
  const bossType = endless ? ((w + 1) % 10 === 0 ? ENDLESS_BOSSES[(((w + 1) / 10 - 1) | 0) % ENDLESS_BOSSES.length] : null) : last ? level.boss : null;
  if (bossType) { groups.push({ type: bossType, n: 1, gap: 1, delay: 6, path: 0 }); budget *= 0.45; } // the boss is the fight; a lighter escort
  else if (last) budget *= 1.35; // finale wave on non-boss levels
  const fresh = pool.filter((p) => p[1] === w && w > 0);
  const k = Math.min(pool.length, 1 + (w >= 1 ? 1 : 0) + (w >= 4 && rng() < 0.55 ? 1 : 0) + (w >= 9 && rng() < 0.5 ? 1 : 0));
  const picks = fresh.slice(0, 1);
  const bag = pool.filter((p) => !picks.includes(p));
  while (picks.length < k && bag.length) {
    let tot = 0; for (const p of bag) tot += p[2];
    let r = rng() * tot, i = 0; while (i < bag.length - 1 && (r -= bag[i][2]) > 0) i++;
    picks.push(bag.splice(i, 1)[0]);
  }
  const shares = picks.map((p) => (fresh.includes(p) ? 0.9 : 0.6) + rng()); const st = shares.reduce((a, b) => a + b, 0);
  let delay = 0;
  picks.forEach((p, i) => {
    const def = ENEMIES[p[0]]; const share = budget * shares[i] / st;
    let n = Math.max(1, Math.round(share / def.threat));
    const parts = nPaths > 1 && n >= 4 ? nPaths : 1;
    for (let q = 0; q < parts; q++) {
      const nn = Math.max(1, Math.round(n / parts));
      groups.push({ type: p[0], n: nn, gap: def.gap * (0.85 + rng() * 0.3) * (nn > 14 ? 0.7 : 1), delay: delay + q * 0.8, path: parts > 1 ? q : (rng() * nPaths) | 0 });
    }
    delay += 2.5 + rng() * 3.5;
  });
  return groups;
}
export function waveDuration(groups) { let m = 0; for (const g of groups) m = Math.max(m, g.delay + (g.n - 1) * g.gap); return m; }
