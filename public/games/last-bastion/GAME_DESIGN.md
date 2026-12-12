# LAST BASTION — Fantasy Tower Defense (ImagineX)

(Working title was "Last Bastion" until 2026-12-10; folder, ids and save key were renamed the same day.)

**Status 2026-12-10: v1 built in one session, headless + browser tested, registered `coming_soon`, NOT committed/pushed.**
Next step: user playtest -> fixes -> flip `status` to `available` in `src/lib/games.ts`, add a `gameSeo.ts` entry, commit + push.
(When committing games.ts / route.ts, remember the BREACH + route-dispatcher entries stay local — use the clean-copy trick.)

## What it is
Fixed-site tower defense on hand-painted maps. Monsters walk a road from a cave to your gate; build on stone sites beside the road.
20 campaign levels in 5 biomes, 10 towers (3 ranks + a choice of 2 masteries each = 20 masteries), 28 monster types incl. 5 bosses, a hero,
soldiers that block the road, 3 player spells, stars -> permanent upgrades, Heroic mode, Endless mode with the console leaderboard.

## Run / test
    cd public/games/last-bastion && python3 -m http.server 8097 --bind 127.0.0.1    -> http://localhost:8097
    node test/sim.test.mjs ; node test/tune.mjs          (see test/README.md for the browser tests)

## Files
- `index.html` — stage (1280x720 logical, CSS-scaled), all DOM UI + CSS.
- `src/main.js` — boot, screens (title/map/upgrades/bestiary/HUD), popups, input, tutorial hints, end-of-level flow.
- `src/engine/sim.js` — the whole simulation (`World`), no DOM. Fixed 1/60 step. Emits `world.events` for the renderer.
- `src/engine/path.js` — Catmull-Rom roads, even resampling, automatic build-site placement (`genPlots`).
- `src/render.js` — backdrop pre-render (texture + roads + scattered props), actors, particles, effects.
- `src/data/{towers,enemies,levels}.js` — all content + the wave generator. `src/save.js` — save + star upgrades. `src/audio.js` — procedural SFX + music slots.
- `tools/` — Meshy art pipeline: `manifest.mjs` (prompts), `art.mjs gen|cut|list`, `sheet.mjs` (contact sheets), `cover.mjs`.
  Raw originals live in `D:\ImagineX\last_bastion_art_raw\` (never shipped). `node tools/art.mjs cut` re-cuts for free.

## Towers (unlock level in brackets)
Archer [1] fast, hits air · Bombard [1] splash, ground only · Barracks [2] 3 soldiers block · Mage Spire [2] magic, ignores armor ·
Frost Obelisk [3] area slow · Venom Grove [4] poison cloud (pure damage) · Ballista [5] long range line pierce · Storm Totem [6] chain lightning ·
Dragon Brazier [7] short-range cone + burn · Sun Shrine [8] buffs nearby towers. Masteries (rank 4, pick 1 of 2) unlock after level 4.
Damage types: physical (reduced by armor), magic (reduced by resistance), pure (poison, smite, meteor).
Spells: Meteor [1], Militia [2], War Horn [5].

## Monsters
goblin, wolf (fast), orc, ironshield (armor), skeleton, slime (splits), broodmother (spawns spiderlings), troll (regen), shaman (heals),
necromancer (summons), wraith (physical-proof, unblockable), dread knight, ogre, magma golem (unslowable), fire imp (magic-proof),
ratling thief (steals gold), bat/harpy/gargoyle/wyvern (flying). Bosses: Gorrak (war cry, enrage), The Rotwood (regen, roots towers),
Lich King Varn (curses towers, summons), Pyraxis (flying, burns towers, unslowable).

## Balance method (important)
`level.hpMul` and `level.bossMul` are NOT hand-picked: `node test/tune.mjs tune` scans them against a greedy bot (`test/bot.mjs`,
no spells) so the bot finishes each level with >=16 lives and kills each boss, then keeps a safety margin. Humans also have spells,
so Normal should feel fair-to-easy; Heroic (+40% hp, 5 lives) is the hard mode. Three levels were nudged by hand afterwards (2, 4, 11).
`HP_SCALE` in levels.js is the global toughness knob. Endless ignores per-level tuning (hp x1.055/wave, budget x1.1/wave, boss every 10).
After ANY change to tower/enemy numbers: rerun `tune.mjs` (report) and decide whether to re-tune.

## Art
~57 Meshy text-to-image pieces (nano-banana-pro, 9 cr each; textures nano-banana 3 cr) ≈ 500 credits. Sprites are generated on a flat
magenta/green screen and cut out by `art.mjs` (border flood fill + despill + despeckle). The style anchor sentence in
`manifest.mjs` (`STYLE.anchor`) is reused verbatim — keep it when adding art. Lessons: ground textures came back as framed swatches
(crop them, then mirror-tile in `render.js` `seamless()`); a drifting background colour needs the border-median estimate.
Enemies are animated in code (hop, sway, squash, flip) — there are no sprite sheets.

## Music
User supplies tracks: drop mp3s in `music/` and list them in `music/tracks.json` (slots: title, map, battle, boss, victory, defeat).

## Pass 2 (2026-12-10, after the user added music and asked to "make it even better")
- Music wired: `tracks.json` slots title / battle (Greenwood+Frostpeak) / battle_dark (Gloomfen+Ashlands) / boss / victory.
- 20 mastery sprites (`m_<tower>_<0|1>.png`) made by Meshy image-to-image from each base tower (`ref:` in the manifest) — a
  specialised tower now changes its look. ~180 credits.
- Movable barracks rally flag (`World.setRally`), tap-a-monster info card, per-tower kills/damage in the tower popup,
  boss name banner on spawn, death fade, ambient biome particles (pollen / fireflies / snow / embers).

## Pass 3 (2026-12-10, user away, asked for search indexing, more levels and more exciting towers)
- **20 levels / 5 regions.** One new level per old region (Old Mill Spiral, Witchlight Crossing, Glacier Stair, Obsidian Fork) and a
  new final region, the Dreadmarch (Blighted Road, Hall of Chains, The Black Gate, Throne of Malgrath). Level ids were renumbered;
  `V1_LEVEL_MAP` + save v2 migrate old saves. `progress()` is now "highest level cleared + 1".
- **New monsters:** hellhound, pit demon, warlock (rune shields: `ward` → `e.shield` soaks damage first), shadow fiend (flyer),
  boss Malgrath the Demon King. 28 monster types, 5 bosses.
- **Commander hero** (`opts.hero`, off for the bot/tuner): one strong soldier with a cleave, moved by tapping his portrait then the
  road (`World.moveHero`), respawns 14 s after dying. Level = 1 + stars/8 (max 10). Garrison upgrade also boosts him.
- **Firing effects:** every tower fires from its muzzle height (`mz` in towers.js) with a flash, recoil kick, glow and its own
  particles; cannon smoke and dirt, scorch and frost decals, forked lightning, flame colour ramp, ballista impact sparks, idle glows.
- **Unlock schedule:** towers at levels 1,1,2,3,4,5,7,9,11,13; War Horn + masteries after level 5. Upgrades have 4 ranks
  (8 tracks x 10 stars = all 80 stars).
- **World map** is the square `bg_map5.jpg` (Meshy image-to-image from the old map), centred with a dimmed copy behind it.
- **Search:** `gameSeo.ts` entry (/play/last-bastion landing page + /games hub), sitemap.xml line, meta/OG tags in index.html.
  All of it only matters once the game is published.
- All 20 levels re-tuned by `tune.mjs`; Bogwater (id 4) and Twin Calderas (id 13) nudged by hand.

## Pass 4 (2026-12-10/11): bug review + difficulty rework + Hard Mode
- **Bugs fixed:** a spell aimed near the Commander moved him instead of casting; popups were rebuilt on every gold change
  (clicks got swallowed) — now only when affordability changes (`popupSig`); the ✕ on level cards was covered by a sibling
  (z-index); freeze tint stuck after other stuns; intro/tutorial timers were frame-rate based; stale `enemy.blocker` links
  (found by `test/fuzz.test.mjs`, a random-action fuzz over every level and mode).
- **Why the old balance was trivially easy:** it was tuned against a bot with no hero, no spells and no star upgrades.
- **What did NOT work as a difficulty dial:** a flat health multiplier. Outcomes are bistable (survive the opening and the
  economy snowballs), so a flat multiplier makes openings impossible while late waves stay easy.
- **What the dials are now** (levels.js): `hpMul` = opening toughness, tuned so a plain tower build gets through the first
  5 waves; `ramp` = extra health along a cubic curve to the final wave (`lateFactor`), tuned on the PLAYER bot (hero + spells +
  expected star upgrades); `bossMul` = boss fight length (bosses take only sqrt of the ramp; boss escorts are lighter).
  Monster melee scales with monster toughness (`meleeMul`); spells scale with campaign progress (`spellScale`), not with tuning.
- Hero, Meteor, Militia and War Horn were nerfed (they made towers irrelevant early).
- `node test/tune.mjs tune` walks UP from easy and stops at the first setting that costs lives; `test/tune.fine.mjs` does a grid
  on swingy levels and tunes bosses. Several levels still have a cliff (e.g. Obsidian Fork: ramp 5.9 flawless, 7.5 total loss),
  so expect to adjust from real play.
- **Hard Mode** (was "Heroic"; internal id still `heroic`): HARD_HP 1.15, HARD_LIVES 10, shown on every level card.

## Pass 5 (2026-12-11): three replay systems (user: "top 3 ways to make it more fun for people who come back")
All data lives in `src/data/extras.js`.
1. **Daily Challenge** — `dailySetup(YYYYMMDD)` picks a map + 2 rules (`DAILY_RULES`), same for everyone: no star upgrades, hero
   level 5, every tower, fixed seed, 15 waves from the open-ended generator (`mode: 'daily'`, growth `DAILY_GROWTH` 1.105/wave),
   boon draft every 3 waves. Score = `World.dailyScore()` (win + speed bonus + lives + kills + gold). Board id
   `last-bastion-daily-YYYYMMDD` (route.ts `DAILY_ID`), posted straight to /api/leaderboard with the console nickname.
   Streak in `save.daily`. Entry point: the world-map sidebar.
2. **Boons** — `BOONS`: pick 1 of 3 every 3 waves in Endless and Daily (`World.draft` / `takeBoon`); the UI pauses for the pick.
   New mods: haste, crit, execute, interest. Campaign and Hard Mode have no boons (their balance is tuned without them).
3. **Medals + heroes** — 20 `ACHIEVEMENTS` over the save + lifetime counters (`save.life`), checked at level end. Two medals unlock
   heroes: Marksman (12 stars) → Wren the ranger; Scholar of War (beat level 12) → Ilsa the battle mage. Ranged heroes shoot
   (flyers too) and never block (`stepRangedHero`). Hero is chosen on the world map.
Also: in Endless/Daily a boss that leaks costs 10 lives, not 20. `test/browser.meta.mjs` covers all of this with real clicks.

## Ideas not built yet
per-level special rules · hero unit · more maps per biome · daily challenge seed ·
tower-specific kill counters · achievements · separate endless leaderboards per map (currently one board, long maps score highest).
