// Enemy definitions. speed px/s; armor = physical reduction; mres = magic reduction; threat = wave-budget cost.
// melee = damage per hit (1/s) dealt to a soldier that blocks it. scale = draw height in px.
const E = (o) => ({ armor: 0, mres: 0, lives: 1, melee: 5, radius: 13, scale: 46, bob: 1, ...o });
export const ENEMIES = {
  goblin: E({ name: 'Goblin', sprite: 'e_goblin', hp: 34, speed: 46, bounty: 5, threat: 1, melee: 4, scale: 40, gap: 0.55, tip: 'Weak alone, dangerous in mobs.' }),
  wolf: E({ name: 'Dire Wolf', sprite: 'e_wolf', hp: 30, speed: 84, bounty: 5, threat: 1.25, melee: 5, scale: 36, gap: 0.5, bob: 1.5, tip: 'Very fast. Slow it or block it.' }),
  orc: E({ name: 'Orc Brute', sprite: 'e_orc', hp: 100, speed: 36, armor: 0.15, bounty: 10, threat: 2.6, melee: 9, scale: 52, gap: 1.1, tip: 'Tough frontline fighter.' }),
  shieldorc: E({ name: 'Ironshield', sprite: 'e_shieldorc', hp: 160, speed: 30, armor: 0.55, bounty: 16, threat: 4.6, melee: 10, scale: 54, gap: 1.4, tip: 'Heavy armor shrugs off arrows and shot. Use magic or poison.' }),
  skeleton: E({ name: 'Skeleton', sprite: 'e_skeleton', hp: 42, speed: 42, bounty: 3, threat: 1, melee: 5, scale: 44, gap: 0.6, tip: 'Raised in endless numbers.' }),
  slime: E({ name: 'Slime', sprite: 'e_slime', hp: 115, speed: 30, mres: 0.3, bounty: 7, threat: 3.2, melee: 5, scale: 44, gap: 1.2, bob: 2, split: { type: 'slimelet', n: 2 }, tip: 'Splits into two slimelets when slain.' }),
  slimelet: E({ name: 'Slimelet', sprite: 'e_slime', hp: 42, speed: 46, mres: 0.3, bounty: 3, threat: 1, melee: 3, scale: 28, radius: 9, gap: 0.5, bob: 2, hidden: true }),
  spider: E({ name: 'Broodmother', sprite: 'e_spider', hp: 74, speed: 62, bounty: 7, threat: 3, melee: 6, scale: 40, gap: 0.9, split: { type: 'spiderling', n: 3 }, tip: 'Fast. Bursts into spiderlings on death.' }),
  spiderling: E({ name: 'Spiderling', sprite: 'e_spider', hp: 17, speed: 76, bounty: 1, threat: 0.5, melee: 2, scale: 20, radius: 7, gap: 0.3, hidden: true }),
  troll: E({ name: 'Moss Troll', sprite: 'e_troll', hp: 400, speed: 28, bounty: 28, threat: 9, melee: 16, scale: 66, radius: 17, gap: 2.6, regen: 10, tip: 'Regenerates. Burst it down or keep poison and fire on it.' }),
  shaman: E({ name: 'Shaman', sprite: 'e_shaman', hp: 90, speed: 36, bounty: 18, threat: 5, melee: 4, scale: 48, gap: 1.6, heal: { r: 115, amt: 20, every: 1.5 }, tip: 'Heals every enemy around it. Kill it first.' }),
  necro: E({ name: 'Necromancer', sprite: 'e_necro', hp: 135, speed: 30, mres: 0.4, bounty: 24, threat: 7, melee: 5, scale: 52, gap: 2.2, summon: { type: 'skeleton', n: 2, every: 6 }, tip: 'Raises skeletons as it walks.' }),
  wraith: E({ name: 'Wraith', sprite: 'e_wraith', hp: 95, speed: 50, armor: 0.8, bounty: 14, threat: 4.2, scale: 50, gap: 1.0, ghost: true, bob: 0, tip: 'Blades pass through it and soldiers cannot block it. Magic works.' }),
  knight: E({ name: 'Dread Knight', sprite: 'e_knight', hp: 310, speed: 32, armor: 0.65, bounty: 26, threat: 8.5, melee: 18, scale: 58, radius: 15, gap: 2.0, tip: 'Walking fortress. Strip its armor or burn it with magic.' }),
  ogre: E({ name: 'Ogre', sprite: 'e_ogre', hp: 640, speed: 24, armor: 0.1, bounty: 40, threat: 13, melee: 34, scale: 78, radius: 20, gap: 3.2, tip: 'A mountain of health that smashes soldiers flat.' }),
  golem: E({ name: 'Magma Golem', sprite: 'e_golem', hp: 920, speed: 18, armor: 0.75, mres: 0.3, bounty: 55, threat: 18, melee: 30, scale: 80, radius: 21, gap: 4.0, noSlow: true, tip: 'Nearly immune to physical damage and cannot be slowed.' }),
  imp: E({ name: 'Fire Imp', sprite: 'e_imp', hp: 44, speed: 70, mres: 0.7, bounty: 6, threat: 1.6, melee: 4, scale: 34, gap: 0.45, bob: 1.4, tip: 'Fast and resistant to magic. Arrows work best.' }),
  ratling: E({ name: 'Ratling Thief', sprite: 'e_ratling', hp: 64, speed: 92, bounty: 22, threat: 2.4, melee: 3, scale: 38, gap: 1.5, bob: 1.5, steal: 25, tip: 'Carries a fat purse. If it escapes it steals your gold.' }),
  bat: E({ name: 'Cave Bat', sprite: 'e_bat', hp: 24, speed: 78, bounty: 4, threat: 1.3, scale: 34, gap: 0.4, flying: true, tip: 'Flying swarm. Only some towers can hit the air.' }),
  harpy: E({ name: 'Harpy', sprite: 'e_harpy', hp: 82, speed: 56, bounty: 10, threat: 3, scale: 50, gap: 0.9, flying: true, tip: 'Flies over your soldiers.' }),
  gargoyle: E({ name: 'Gargoyle', sprite: 'e_gargoyle', hp: 195, speed: 40, armor: 0.5, bounty: 20, threat: 6.5, scale: 54, gap: 1.6, flying: true, tip: 'Stone-skinned flyer. Bring magic or lightning.' }),
  wyvern: E({ name: 'Wyvern', sprite: 'e_wyvern', hp: 540, speed: 36, mres: 0.3, bounty: 40, threat: 13, scale: 84, radius: 20, gap: 3.0, flying: true, tip: 'A huge flyer. Ballistae and archers bring it down.' }),
  // ---- Dreadmarch ----
  hellhound: E({ name: 'Hellhound', sprite: 'e_hellhound', hp: 72, speed: 88, mres: 0.5, bounty: 8, threat: 2.2, melee: 8, scale: 40, gap: 0.5, bob: 1.5, tip: 'Blazing fast and half-immune to magic. Soldiers and arrows stop it.' }),
  demon: E({ name: 'Pit Demon', sprite: 'e_demon', hp: 560, speed: 27, armor: 0.3, mres: 0.5, bounty: 42, threat: 15, melee: 36, scale: 76, radius: 20, gap: 3.0, tip: 'Resists both steel and sorcery. Poison and holy light ignore its defences.' }),
  warlock: E({ name: 'Warlock', sprite: 'e_warlock', hp: 150, speed: 32, mres: 0.4, bounty: 26, threat: 8, melee: 5, scale: 52, gap: 2.2, ward: { r: 125, frac: 0.3, every: 6 }, tip: 'Wraps nearby monsters in rune shields that soak up damage. Kill it first.' }),
  fiend: E({ name: 'Shadow Fiend', sprite: 'e_fiend', hp: 230, speed: 50, armor: 0.3, mres: 0.4, bounty: 24, threat: 8, scale: 60, gap: 1.4, flying: true, tip: 'A tough flyer that shrugs off a share of every kind of damage.' }),
  // ---- bosses ----
  warlord: E({ name: 'Gorrak the Warlord', sprite: 'b_warlord', hp: 3600, speed: 21, armor: 0.3, bounty: 200, threat: 60, melee: 60, scale: 120, radius: 30, gap: 5, boss: true, lives: 20, noSlow: false, warcry: { r: 170, haste: 0.4, every: 9, t: 4 }, enrage: 0.5, tip: 'His war cry drives nearby monsters into a sprint. He charges when wounded.' }),
  treant: E({ name: 'The Rotwood', sprite: 'b_treant', hp: 6200, speed: 17, armor: 0.4, bounty: 260, threat: 90, melee: 70, scale: 140, radius: 32, gap: 5, boss: true, lives: 20, regen: 26, disable: { r: 200, every: 11, t: 4.5, fx: 'roots' }, tip: 'Regrows constantly and strangles towers with roots. Fire and poison stop the regrowth.' }),
  lich: E({ name: 'Lich King Varn', sprite: 'b_lich', hp: 7600, speed: 19, mres: 0.5, bounty: 320, threat: 120, scale: 130, radius: 28, gap: 5, boss: true, lives: 20, ghost: true, bob: 0, summon: { type: 'skeleton', n: 4, every: 7 }, disable: { r: 230, every: 12, t: 5, fx: 'curse' }, tip: 'Curses towers into silence and raises the dead. Resists magic.' }),
  dragon: E({ name: 'Pyraxis the Red', sprite: 'b_dragon', hp: 11500, speed: 20, armor: 0.25, mres: 0.25, bounty: 500, threat: 180, scale: 190, radius: 36, gap: 5, boss: true, lives: 20, flying: true, noSlow: true, disable: { r: 250, every: 9, t: 5, fx: 'fire', n: 2 }, summon: { type: 'imp', n: 3, every: 10 }, tip: 'Flies over everything, breathes fire on your towers and cannot be slowed.' }),
  demonking: E({ name: 'Malgrath the Demon King', sprite: 'b_demonking', hp: 15000, speed: 18, armor: 0.35, mres: 0.35, bounty: 800, threat: 240, melee: 120, scale: 170, radius: 34, gap: 5, boss: true, lives: 20, enrage: 0.35, disable: { r: 260, every: 8, t: 5, fx: 'fire', n: 2 }, summon: { type: 'hellhound', n: 4, every: 9 }, tip: 'Burns two towers at a time, calls hellhounds, and charges when close to death.' }),
};
// Regeneration is cancelled while burning or poisoned.
