// Replay systems: heroes, boons (draft perks for Endless + Daily), daily-challenge rules, achievements.

// ---- heroes. hp/dmg = [base, per hero level]. Ranged heroes shoot instead of blocking the road.
export const HEROES = {
  knight: { name: 'Sir Aldric', title: 'Knight Commander', sprite: 'u_hero', atk: 'u_hero_atk', hp: [220, 45], dmg: [9, 2.5], armor: 0.3, rate: 1, cleave: true,
    desc: 'Holds the road in melee. Every swing cleaves the monsters around his target.', unlock: null },
  ranger: { name: 'Wren', title: 'Elven Ranger', sprite: 'u_ranger', atk: 'u_ranger_atk', hp: [150, 30], dmg: [12, 3.2], armor: 0.1, rate: 0.65, range: 170, dtype: 'phys', fx: 'archer', air: true,
    desc: 'A fast, long-range archer who shoots flyers too. She does not block the road.', unlock: 'marksman' },
  mage: { name: 'Ilsa', title: 'Battle Mage', sprite: 'u_mage', atk: 'u_mage_atk', hp: [140, 28], dmg: [17, 4.5], armor: 0.05, rate: 1.3, range: 150, dtype: 'magic', fx: 'mage', air: true, slow: 0.25, slowT: 2, splash: 46,
    desc: 'Arcane bursts that ignore armor, splash and chill everything they hit. Does not block the road.', unlock: 'scholar' },
};
export const HERO_ORDER = ['knight', 'ranger', 'mage'];

// ---- boons: pick 1 of 3 every few waves in Endless and the Daily Challenge. They stack.
const B = (name, icon, desc, apply) => ({ name, icon, desc, apply });
export const BOONS = {
  sharp: B('Whetstones', '🏹', 'Physical damage +15%', (w) => { w.mods.phys += 0.15; }),
  arcane: B('Ley Line', '🔮', 'Magic damage +15%', (w) => { w.mods.magic += 0.15; }),
  venom: B('Black Lotus', '⚗️', 'Poison and holy damage +25%', (w) => { w.mods.dot += 0.25; }),
  eagle: B('Eagle Eyes', '🔭', 'All tower range +8%', (w) => { w.mods.range += 0.08; w.refreshBuffs(); }),
  haste: B('Drill Sergeant', '⚡', 'All towers attack 10% faster', (w) => { w.mods.haste += 0.1; }),
  bounty: B('Bounty Board', '💰', 'Monsters pay 20% more gold', (w) => { w.mods.bounty += 0.2; }),
  treasure: B('Buried Chest', '🎁', 'Gain a pile of gold right now', (w) => { const g = 200 + 30 * Math.max(0, w.wave); w.gold += g; w.stats.earned += g; }),
  mend: B('Stonemasons', '❤️', 'Repair the gate: +4 lives', (w) => { w.lives += 4; w.maxLives += 4; }),
  veteran: B('Veterans', '🛡️', 'Soldiers and your hero gain 40% health', (w) => { w.mods.soldier += 0.4; w.mods.hero += 0.4; for (const s of w.soldiers) { s.maxhp *= 1.4; s.hp *= 1.4; } }),
  quickcast: B('Spell Scrolls', '📜', 'Spells recharge 20% faster', (w) => { w.mods.cd = Math.min(0.7, w.mods.cd + 0.2); }),
  crit: B('Lucky Charm', '🍀', 'Every tower hit has +10% chance to deal double damage', (w) => { w.mods.crit += 0.1; }),
  execute: B('Headsman', '🪓', 'Monsters below 10% health die instantly (not bosses). Stacks.', (w) => { w.mods.execute += 0.1; }),
  interest: B('Royal Bank', '🏦', 'Earn 5% interest on your gold at the start of each wave (max 80)', (w) => { w.mods.interest += 0.05; }),
};
export const BOON_ORDER = Object.keys(BOONS);

// ---- daily challenge rules (two per day). `rules` is merged into the World.
const R = (name, icon, desc, rules) => ({ name, icon, desc, rules });
export const DAILY_RULES = {
  swift: R('Forced March', '💨', 'Monsters move 20% faster', { speed: 1.2 }),
  horde: R('The Horde', '👥', '40% more monsters, each a little weaker', { count: 1.4, hp: 0.85 }),
  armored: R('Iron Tide', '🛡️', 'Every monster has extra armor', { armor: 0.2 }),
  rich: R('War Chest', '💰', 'Start with 60% more gold, but monsters are 20% tougher', { gold: 1.6, hp: 1.2 }),
  frugal: R('Lean Times', '🪙', 'Start with 30% less gold, but bounties are 35% larger', { gold: 0.7, bounty: 1.35 }),
  nospell: R('Silence', '🔇', 'Spells are disabled', { noSpells: true }),
  glass: R('Cracked Gate', '💔', 'Only 8 lives', { lives: 8 }),
  arcanetide: R('Arcane Tide', '🔮', 'Magic damage +30%, physical damage -25%', { magic: 0.3, phys: -0.25 }),
  steeltide: R('Age of Steel', '⚔️', 'Physical damage +30%, magic damage -25%', { phys: 0.3, magic: -0.25 }),
  windfall: R('Windfall', '🎁', 'Choose a boon every 2 waves instead of every 3', { drafts: 2 }),
};
export const DAILY_RULE_ORDER = Object.keys(DAILY_RULES);
export const DAILY_WAVES = 15;

// Deterministic daily setup from a YYYYMMDD string: a map and two different rules.
export function dailySetup(dateKey, levelCount) {
  let h = 2166136261; for (let i = 0; i < dateKey.length; i++) { h ^= dateKey.charCodeAt(i); h = Math.imul(h, 16777619); }
  const next = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
  next(); next();
  const level = Math.floor(next() * levelCount);
  const pool = DAILY_RULE_ORDER.slice(); const rules = [];
  while (rules.length < 2) { const id = pool.splice(Math.floor(next() * pool.length), 1)[0]; if (rules.includes('arcanetide') && id === 'steeltide') continue; if (rules.includes('steeltide') && id === 'arcanetide') continue; if (rules.includes('rich') && id === 'frugal') continue; if (rules.includes('frugal') && id === 'rich') continue; rules.push(id); }
  return { level, rules, seed: (h >>> 0) % 100000 };
}

// ---- achievements. test(save, life) -> [done, progressText]. `life` = lifetime counters in the save.
const A = (id, name, icon, desc, test, reward) => ({ id, name, icon, desc, test, reward });
const stars = (s) => { let n = 0; for (const k in s.levels) n += (s.levels[k].stars || 0) + (s.levels[k].heroic ? 1 : 0); return n; };
const cleared = (s) => Object.values(s.levels).filter((l) => l.stars > 0).length;
const hard = (s) => Object.values(s.levels).filter((l) => l.heroic).length;
const three = (s) => Object.values(s.levels).filter((l) => l.stars >= 3).length;
const prog = (v, n) => [v >= n, `${Math.min(v, n)} / ${n}`];
export const ACHIEVEMENTS = [
  A('first', 'First Blood', '⚔️', 'Win your first level', (s) => prog(cleared(s), 1)),
  A('marksman', 'Marksman', '🏹', 'Earn 12 stars', (s) => prog(stars(s), 12), 'Unlocks the hero Wren, Elven Ranger'),
  A('scholar', 'Scholar of War', '📘', 'Clear the Frostpeak (beat level 12)', (s) => [!!(s.levels[11] && s.levels[11].stars), s.levels[11] && s.levels[11].stars ? 'done' : 'not yet'], 'Unlocks the hero Ilsa, Battle Mage'),
  A('greenwood', 'Warden of the Greenwood', '🌲', 'Beat Gorrak the Warlord', (s) => [!!(s.levels[3] && s.levels[3].stars), '']),
  A('savior', 'Saviour of the Realm', '👑', 'Beat Malgrath the Demon King', (s) => [!!(s.levels[19] && s.levels[19].stars), '']),
  A('perfect5', 'Not a Scratch', '🌟', 'Earn 3 stars on 5 levels', (s) => prog(three(s), 5)),
  A('perfect20', 'Flawless Realm', '💎', 'Earn 3 stars on all 20 levels', (s) => prog(three(s), 20)),
  A('hard1', 'Tempered', '🔥', 'Win a level in Hard Mode', (s) => prog(hard(s), 1)),
  A('hard10', 'Forged in Fire', '🌋', 'Win 10 levels in Hard Mode', (s) => prog(hard(s), 10)),
  A('slayer', 'Monster Slayer', '💀', 'Slay 2,500 monsters', (s, l) => prog(l.kills || 0, 2500)),
  A('legion', 'Legion Breaker', '☠️', 'Slay 15,000 monsters', (s, l) => prog(l.kills || 0, 15000)),
  A('bosses', 'Giant Killer', '🐉', 'Defeat 10 bosses', (s, l) => prog(l.bosses || 0, 10)),
  A('endless15', 'Still Standing', '🏰', 'Reach wave 15 in Endless', (s, l) => prog(l.bestEndlessWave || 0, 15)),
  A('endless30', 'Unbreakable', '🗿', 'Reach wave 30 in Endless', (s, l) => prog(l.bestEndlessWave || 0, 30)),
  A('daily1', 'Challenger', '📅', 'Finish a Daily Challenge', (s, l) => prog(l.dailies || 0, 1)),
  A('streak3', 'Regular', '🔥', 'Play the Daily Challenge 3 days in a row', (s, l) => prog(l.bestStreak || 0, 3)),
  A('streak7', 'Devoted', '🗓️', 'Play the Daily Challenge 7 days in a row', (s, l) => prog(l.bestStreak || 0, 7)),
  A('dailywin5', 'Champion of the Day', '🏆', 'Win 5 Daily Challenges', (s, l) => prog(l.dailyWins || 0, 5)),
  A('boons', 'Blessed', '🍀', 'Collect 25 boons', (s, l) => prog(l.boons || 0, 25)),
  A('rich', 'Dragon\'s Hoard', '💰', 'Earn 100,000 gold in total', (s, l) => prog(l.gold || 0, 100000)),
];
