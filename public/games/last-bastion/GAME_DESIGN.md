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

## Pass 6 (2026-12-11): first human feedback — "the first boss fight seems really hard"
Cause: bosses were tuned against the keen bot (star upgrades spent, Meteor saved for the boss, Militia, hero repositioned);
anyone playing more casually watched the boss walk through for an instant loss. Now `test/tune.boss.mjs` tunes every boss
level against a CASUAL profile (hero left in place, no Militia, half the star upgrades). Warlord's Crossing was eased further
by hand (ramp 1.0, bossMul 0.3) so even a no-spells player wins it; Glacier Stair and Obsidian Fork ramps cut 20%. Boss enrage
speed 1.7x -> 1.35x. Boss intro cards now warn that a boss reaching the gate ends the battle.
LESSON: tune against the casual profile, not the keen one; the keen bot is a ceiling, not a typical player.

## Pass 7 (2026-12-12): veteran towers + in-game leaderboards (user picked these two from six suggestions)
- **Veteran towers**: a tower ranks up at 10 / 30 / 70 kills (Bronze / Silver / Gold), +4% damage per rank (`VET_KILLS`, `VET_BONUS` in sim.js; applied in `dmgOf` and to barracks soldiers). Rank survives upgrades and masteries, is lost on sell. `vet` event -> ring + floating text + chime; chevrons drawn left of the rank pips; popup line shows rank, bonus and next threshold. Hero and spell kills never rank anything. Shrines never rank (no kills).
- Balance effect measured with tune.mjs (bonus on vs off): keen player +0 to 3 lives on most levels; the lazy profile gains more on late levels (e.g. L12 7 -> 15 lives, L18 8 -> 16). No level retuned for it.
- **Leaderboards screen**: map sidebar button -> modal with today's Daily top 10 and the all-time Endless top 10 (`fetchBoard` in save.js; own row appended if outside the top 10). Shows "unavailable" when there is no API (local static server).
- Not done: splitting the Endless board per map (needs new board ids in the console's leaderboard route).
- Tests: sim 529, browser.meta 23.

- **First boss, second playtest (2026-12-12): "a tad too easy"** at ramp 1.0 / bossMul 0.3 (the too-hard original was 1.59 / 0.44). Then ramp 1.2 / bossMul 0.35 (73% of the original boss health); the user then asked for 90% -> ramp 1.2 / bossMul 0.43 (2,177 health vs 2,417 original), shipped. `test/probe.boss1.mjs` shows four player profiles on a (ramp, bossMul) grid; note the cliff: a boss that survives to the gate is an instant loss, so bossMul has a sharp edge near 0.36-0.38 for a no-spells player.

## Pass 8 (2026-12-12): sound and feel polish (user: "make the gameplay smooth and more addictive... cool sounds... polish")
- **Audio engine v2** (`src/audio.js`): every effect goes panner (by map x, set with `sfx.x`) -> bus -> compressor, with a shared
  generated-impulse reverb send; primitives `tone / noise / fm / thump / horn / arp`; random pitch on shots; a voice cap that sheds
  cheap sounds under load; per-effect `TRIM` table tuned from measurements. 51 effects (was 39): new `meteor_fall, swing, vet, streak,
  waveclear, flawless, heartbeat, buy, herolevel, hover, open, close, speed, pause, page`. `coin(n)` climbs a pentatonic scale with the
  kill chain. Region ambience beds (`setAmbience(biome)`, follows the sound toggle). Music cross-fades and `duck()`s under big moments.
- Nobody can listen in CI, so `test/browser.audio.mjs` renders every effect through an OfflineAudioContext and fails on silence,
  clipping, NaN or an effect that never ends. First run showed the whole mix far too quiet (median peak 0.02); bus raised and trimmed
  to a median peak of about 0.11 with the biggest moment (boss horn) at 0.45.
- **Smooth motion**: the sim stores previous positions each step; `main.js` swaps interpolated positions in for the draw and restores
  them (`lerpIn / lerpOut`), so 120/144 Hz screens no longer see 60 Hz stepping. The simulation itself is untouched (fixed 1/60).
- **Feel** (all in `main.js`, none of it changes balance): kill-streak chain (kills within 1.5 s) with callouts at 5/10/20/35/50/75/100/150
  and rising coin pitch; FLAWLESS WAVE callout + count; slow motion on a boss kill and on the winning blow; 55 ms hit-stop on meteor
  impact; rolling gold counter; red danger vignette + heartbeat at 25% lives or less; green/gold "you can afford this" arrows over
  towers; best streak and flawless waves on the result card; pop-in for cards and popups, screen fades, pulsing wave button; hover ticks.
- Bug caught by the browser tests: `#hud > * { pointer-events: auto }` made the new full-screen overlays swallow every map click.
- Tests: `browser.audio.mjs` (51 effects), `browser.feel.mjs` (11 checks + a frame-time measurement under 160 monsters).
- NOT judged by ear. The levels are measured; whether the sounds are pleasant is the user's call.

- **Stuck on the loading screen (reported by the user the same day).** Cause: only `main.js` carried `?v=N`; its imports did not, so a
  browser with an older cached `audio.js` hit "does not provide an export named 'duck'" and never booted (the local python server
  sends no Cache-Control; the live site sends must-revalidate, so it was local-only, but the design was fragile). Fix: an import map
  in `index.html` versions every module; **release with `node tools/version.mjs [N]`** instead of editing the number by hand. Also a
  boot guard: if the modules fail, the loading screen says so and offers a reload that refreshes every module in the cache.
  `test/browser.stale.mjs` reproduces both cases.

## Ideas not built yet
per-level special rules · hero unit · more maps per biome · daily challenge seed ·
separate endless leaderboards per map (currently one board, long maps score highest).

## Pass 9 (2026-12-12) — kills you can read, towers that show their rank

User picked three of eight suggestions ("more enjoyable to watch monsters get killed and see progress"). Presentation only: no balance change, simulation results identical (the sim only adds detail to events).

- **Death by damage type** (`deathMode()` / `corpse()` / `drawCorpse()` in render.js). The `die` event now carries `by` (killer tower id, or `meteor`), `sx/sy` (blast centre or tower position) and `st` status bits (1 frozen, 2 burning, 4 poisoned, 8 slowed). Frozen always shatters (sprite breaks into 9 flying ice pieces); cannon / ballista knock the body away from the blast, spinning, lighter monsters fly further; storm flickers then chars; mage / shrine stretch into violet light; poison melts into a puddle; flame and meteor burn black and crumble from the top; anything else topples over. Flyers drop to the ground first. Bosses keep their own explosion.
- **Damage numbers** (`dmg` event, `DMG_SHOW = 32` in sim.js, `num()` in render.js). Direct hits of 32+ after armor get a floating number; crits always do, in orange with "!" (the old "CRIT!" text is gone). Magic is violet, the meteor amber. Burn / poison ticks never show. At most 26 on screen.
- **Towers show their rank.** Rank 2 hangs a banner in the tower's colour, rank 3 adds a second banner and a gold glow at the top, masteries get gold-trimmed banners; a new banner unrolls when you upgrade. Veteran ranks fly a bronze / silver / gold pennant from the roof (replaces the chevrons). All drawn in code, no new art.
- Test: `test/browser.deaths.mjs` (12 checks). Gotcha found: `Renderer.banner` is the wave-banner state, so the cloth method is `cloth()`.
- **The map fills in** (added the same day, `regions()` / `buildMap()` in main.js, `#mapfx` + `#rlabels` in index.html). A region is the run of levels in one biome ending at its boss. Regions you have not reached sit under a dark shroud (0.62), the one you are fighting in is dimmed (0.3), and beating its boss lifts the shroud for good with a warm glow; the first visit to the map afterwards plays the fade once with a toast (`save.mapFreed`). Cleared levels fly a flag (blue, gold for 3 stars; new ones pop up once, `save.mapFlags`), the cleared part of the trail turns gold, a freed boss node turns gold, and each region has a label ("Gloomfen 2/4", "Greenwood freed"). Freed regions mask their neighbours' shrouds so they stay fully bright.
- **Wide scrolling world map** (same day; user: the square map "feels cramped"). The map is now a 3000 x 720 painting, five regions left to right in campaign order (570 px each), inside `#mapscroll` > `#mapworld`. Drag, swipe, mouse wheel, arrow keys or the five region tabs at the bottom (`#rstrip`) move it; it opens centred on the next level; a drag never opens a level (capture-phase click guard). Node positions are per region in `MAP_NODES` (main.js). Shrouds / glows are now blurred bands per region (reached 0.32, unreached 0.6). The sidebar floats over the left edge on a dark fade.
  Art: `tools/worldmap.mjs` paints five 1:1 panels with Meshy text-to-image (9 credits each, one shared style line) and cross-fades them along wavy joins into `sprites/bg_world.jpg` (`gen [n]` / `stitch`). Lessons: image-to-image from the previous panel copies its castle and lakes into the new one, so every panel is independent; without "full-bleed crop ... not a diorama, no margin" two panels came back framed. `sprites/bg_map5.jpg` (old square map) is no longer loaded and can be deleted.
- **Campaign stars leaderboard** (2026-12-13; user asked why the boards stayed empty: only Daily and Endless posted). Third board `last-bastion-stars` = `totalStars()` (max 80; a Hard Mode clear is one more star). `postStars()` in save.js posts directly to `/api/leaderboard` (needs the console nickname) when the map opens, when a campaign level ends and when the Leaderboards screen opens; `save.starsPosted` ("name:total") stops repeats and is only set when the server answers OK. The server route allows the id via `STARS_ID` (kept out of the all-games aggregate). Leaderboards screen is now three columns.
