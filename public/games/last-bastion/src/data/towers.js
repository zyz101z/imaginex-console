// Tower definitions. tiers[0..2] = levels 1-3; specs[0|1] = the level-4 mastery choice (replaces listed stats).
// kind: bolt | pierce | splash | chain | cloud | cone | barracks | support
// dtype: phys (reduced by armor) | magic (reduced by resistance) | true
export const TOWERS = {
  archer: {
    name: 'Archer Tower', sprite: 't_archer', mz: 50, kind: 'bolt', dtype: 'phys', air: true, ground: true, cost: 70, unlock: 0,
    role: 'Fast single target · hits air',
    desc: 'Quick, cheap and reliable. Arrows are blunted by heavy armor.',
    up: [90, 150], specCost: 230,
    tiers: [
      { dmg: 9, rate: 0.8, range: 150 },
      { dmg: 16, rate: 0.7, range: 165 },
      { dmg: 27, rate: 0.6, range: 180 },
    ],
    specs: [
      { name: 'Sharpshooters', desc: 'Huge range. 25% of shots are deadly crits that ignore armor.', dmg: 46, rate: 0.75, range: 250, crit: 0.25, critMul: 3 },
      { name: 'Volley Nest', desc: 'Looses three arrows at once at different foes.', dmg: 28, rate: 0.55, range: 185, multi: 3 },
    ],
  },
  cannon: {
    name: 'Bombard', sprite: 't_cannon', mz: 62, kind: 'splash', dtype: 'phys', air: false, ground: true, cost: 120, unlock: 0,
    role: 'Splash damage · ground only',
    desc: 'Lobs iron shot that bursts among packed enemies. Cannot hit flyers.',
    up: [130, 210], specCost: 290,
    tiers: [
      { dmg: 22, rate: 2.2, range: 140, radius: 55 },
      { dmg: 40, rate: 2.1, range: 150, radius: 60 },
      { dmg: 68, rate: 2.0, range: 162, radius: 68 },
    ],
    specs: [
      { name: 'Great Mortar', desc: 'Enormous range and blast.', dmg: 130, rate: 2.8, range: 270, radius: 95 },
      { name: 'Shrapnel Shot', desc: 'Faster shots that shred armor and stun for a moment.', dmg: 82, rate: 1.5, range: 165, radius: 70, stun: 0.45, shred: 0.25, shredT: 4 },
    ],
  },
  barracks: {
    name: 'Barracks', sprite: 't_barracks', mz: 40, kind: 'barracks', dtype: 'phys', air: false, ground: true, cost: 90, unlock: 1,
    role: 'Soldiers block the road',
    desc: 'Trains three footmen who hold enemies in place so your towers can work.',
    up: [110, 180], specCost: 250,
    tiers: [
      { range: 135, n: 3, hp: 70, dmg: 5, armor: 0, respawn: 10 },
      { range: 140, n: 3, hp: 120, dmg: 9, armor: 0.15, respawn: 9 },
      { range: 145, n: 3, hp: 190, dmg: 15, armor: 0.3, respawn: 8 },
    ],
    specs: [
      { name: 'Paladins', desc: 'Armored holy knights that heal themselves while fighting.', range: 150, n: 3, hp: 380, dmg: 22, armor: 0.5, respawn: 9, selfHeal: 12, unit: 'u_knight' },
      { name: 'Warband', desc: 'Five hard-hitting veterans who return to the fight quickly.', range: 150, n: 5, hp: 210, dmg: 30, armor: 0.25, respawn: 5 },
    ],
  },
  mage: {
    name: 'Mage Spire', sprite: 't_mage', mz: 88, kind: 'bolt', dtype: 'magic', air: true, ground: true, cost: 100, unlock: 2,
    role: 'Magic damage · ignores armor',
    desc: 'Arcane bolts pass straight through plate and shields. Weak against the magic-resistant.',
    up: [125, 200], specCost: 270,
    tiers: [
      { dmg: 20, rate: 1.5, range: 140 },
      { dmg: 36, rate: 1.4, range: 152 },
      { dmg: 60, rate: 1.3, range: 165 },
    ],
    specs: [
      { name: 'Arcane Focus', desc: 'A beam that grows stronger the longer it burns one target. Boss killer.', dmg: 34, rate: 0.5, range: 175, ramp: 0.14, rampMax: 2.6 },
      { name: 'Hexweaver', desc: 'Bolts curse the target: slowed and taking 30% more damage from everything.', dmg: 82, rate: 1.2, range: 172, vuln: 0.3, vulnT: 4, slow: 0.2, slowT: 4 },
    ],
  },
  frost: {
    name: 'Frost Obelisk', sprite: 't_frost', mz: 66, kind: 'splash', dtype: 'magic', air: true, ground: true, cost: 90, unlock: 3,
    role: 'Slows groups',
    desc: 'Bursts of cold slow everything they touch. Little damage, huge value.',
    up: [100, 160], specCost: 240, proj: 'frost',
    tiers: [
      { dmg: 5, rate: 1.6, range: 130, radius: 48, slow: 0.3, slowT: 2 },
      { dmg: 9, rate: 1.5, range: 140, radius: 54, slow: 0.38, slowT: 2.2 },
      { dmg: 14, rate: 1.4, range: 150, radius: 60, slow: 0.45, slowT: 2.5 },
    ],
    specs: [
      { name: 'Glacier Heart', desc: 'Every burst has a chance to freeze enemies solid.', dmg: 22, rate: 1.3, range: 160, radius: 66, slow: 0.5, slowT: 2.5, freeze: 0.3, freezeT: 1.3 },
      { name: 'Shatterfrost', desc: 'Chilled enemies become brittle and take 35% more damage.', dmg: 30, rate: 1.2, range: 160, radius: 66, slow: 0.45, slowT: 3, vuln: 0.35, vulnT: 3 },
    ],
  },
  poison: {
    name: 'Venom Grove', sprite: 't_poison', mz: 76, kind: 'cloud', dtype: 'true', air: false, ground: true, cost: 110, unlock: 4,
    role: 'Poison clouds · damage over time',
    desc: 'Hurls flasks that leave a toxic cloud. Poison ignores armor and resistance.',
    up: [125, 190], specCost: 265,
    tiers: [
      { rate: 3.0, range: 140, radius: 50, cloudT: 4, dps: 9, dotT: 3 },
      { rate: 2.8, range: 150, radius: 56, cloudT: 4.5, dps: 16, dotT: 3 },
      { rate: 2.6, range: 160, radius: 62, cloudT: 5, dps: 27, dotT: 3.5 },
    ],
    specs: [
      { name: 'Plaguebloom', desc: 'Poisoned enemies burst into a new cloud when they die.', rate: 2.4, range: 170, radius: 66, cloudT: 5, dps: 40, dotT: 4, plague: true },
      { name: 'Corrosive Brew', desc: 'Acid eats armor: clouds strip most of an enemy\'s armor.', rate: 2.4, range: 170, radius: 66, cloudT: 5, dps: 34, dotT: 4, shred: 0.5, shredT: 5 },
    ],
  },
  ballista: {
    name: 'Ballista', sprite: 't_ballista', mz: 58, kind: 'pierce', dtype: 'phys', air: true, ground: true, cost: 150, unlock: 6,
    role: 'Long range · pierces a line',
    desc: 'A slow, mighty bolt that skewers everything in a line. Best aimed down a straight road.',
    up: [165, 250], specCost: 330,
    tiers: [
      { dmg: 46, rate: 2.8, range: 215, pierce: 3 },
      { dmg: 82, rate: 2.6, range: 232, pierce: 4 },
      { dmg: 138, rate: 2.4, range: 250, pierce: 5 },
    ],
    specs: [
      { name: 'Siege Bolt', desc: 'Colossal damage that ignores armor. Double damage to bosses.', dmg: 420, rate: 3.0, range: 280, pierce: 3, ignoreArmor: true, bossMul: 2 },
      { name: 'Repeater', desc: 'A rapid-fire mechanism that never stops cranking.', dmg: 120, rate: 0.95, range: 250, pierce: 4 },
    ],
  },
  storm: {
    name: 'Storm Totem', sprite: 't_storm', mz: 86, kind: 'chain', dtype: 'magic', air: true, ground: true, cost: 140, unlock: 8,
    role: 'Chain lightning',
    desc: 'Lightning leaps from foe to foe. Devastating against swarms and flyers.',
    up: [155, 230], specCost: 310,
    tiers: [
      { dmg: 16, rate: 1.5, range: 135, chain: 3, falloff: 0.75, jump: 90 },
      { dmg: 28, rate: 1.4, range: 145, chain: 4, falloff: 0.78, jump: 95 },
      { dmg: 46, rate: 1.3, range: 155, chain: 5, falloff: 0.8, jump: 100 },
    ],
    specs: [
      { name: 'Tempest', desc: 'The bolt leaps to nine enemies and never weakens.', dmg: 58, rate: 1.2, range: 165, chain: 9, falloff: 1, jump: 120 },
      { name: 'Thunderlord', desc: 'One mighty strike that stuns whatever it hits.', dmg: 210, rate: 1.6, range: 175, chain: 2, falloff: 0.6, jump: 100, stun: 0.9 },
    ],
  },
  flame: {
    name: 'Dragon Brazier', sprite: 't_flame', mz: 56, kind: 'cone', dtype: 'magic', air: false, ground: true, cost: 130, unlock: 10,
    role: 'Short range · burns everything',
    desc: 'A roaring gout of flame that sets all enemies in front of it alight.',
    up: [145, 220], specCost: 295,
    tiers: [
      { dmg: 5, rate: 0.25, range: 98, arc: 0.7, burn: 5, burnT: 3 },
      { dmg: 9, rate: 0.25, range: 108, arc: 0.75, burn: 9, burnT: 3 },
      { dmg: 15, rate: 0.25, range: 118, arc: 0.8, burn: 15, burnT: 3 },
    ],
    specs: [
      { name: 'Inferno Ring', desc: 'Flames pour in every direction at once, and reach the sky.', dmg: 20, rate: 0.25, range: 128, arc: 3.2, burn: 22, burnT: 3, air: true },
      { name: 'Wildfire', desc: 'Burning enemies explode when they die, spreading the fire.', dmg: 24, rate: 0.25, range: 125, arc: 0.85, burn: 26, burnT: 4, wildfire: true },
    ],
  },
  shrine: {
    name: 'Sun Shrine', sprite: 't_shrine', mz: 78, kind: 'support', dtype: 'true', air: true, ground: true, cost: 120, unlock: 12,
    role: 'Empowers nearby towers',
    desc: 'Does not attack. Every tower in its light deals more damage.',
    up: [135, 210], specCost: 285,
    tiers: [
      { range: 130, buff: 0.15 },
      { range: 142, buff: 0.22 },
      { range: 155, buff: 0.3 },
    ],
    specs: [
      { name: 'Sun\'s Wrath', desc: 'Also calls down a searing beam on the strongest enemy in range.', range: 165, buff: 0.35, smite: 150, rate: 2.2 },
      { name: 'Golden Tithe', desc: 'Towers in its light attack faster, and kills nearby pay 30% more gold.', range: 165, buff: 0.3, haste: 0.2, tithe: 0.3 },
    ],
  },
};
export const TOWER_ORDER = ['archer', 'cannon', 'barracks', 'mage', 'frost', 'poison', 'ballista', 'storm', 'flame', 'shrine'];
export const SPEC_UNLOCK_LEVEL = 5; // masteries (tier 4) become available from this campaign level index
export const SELL_REFUND = 0.7;

export const SPELLS = {
  meteor: { name: 'Meteor', icon: '☄️', unlock: 0, cd: 28, desc: 'Call down a meteor: heavy damage in an area.', dmg: 190, radius: 80, delay: 0.7 },
  reinforce: { name: 'Militia', icon: '🛡️', unlock: 1, cd: 22, desc: 'Two militia hold the road for 20 seconds.', n: 2, hp: 110, dmg: 9, life: 20 },
  horn: { name: 'War Horn', icon: '📯', unlock: 5, cd: 45, desc: 'All towers attack 60% faster for 8 seconds.', haste: 0.6, t: 8 },
};
export const SPELL_ORDER = ['meteor', 'reinforce', 'horn'];
