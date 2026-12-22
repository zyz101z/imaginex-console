# Dugout Dynasty — game design

**Status (2026-12-19):** LIVE on imaginex.games (user said to add it to the shelf and the history page). `available` in
`src/lib/games.ts`, a `gameSeo` entry (its /play page), the sitemap, `KNOWN_GAMES` in the leaderboard route and a launch
entry in `history.ts`. Cover art `cover.png` is the user's. **Bump `DD_BUILD` in index.html on every release.**

## The idea
Arcade baseball where the team is the long game. You pitch and bat; winning pays prize money; money trains players,
teaches pitches and signs free agents; a better club climbs six leagues. Original teams, players, look and rules of
progression — inspired by the play-then-build loop of 8-bit baseball games, not a copy of any of them.

## Playing a game (v2, 2026-12-18: classic 8-bit style)
The user's verdict on v1 (behind-the-plate view, contact ring, pitching meter, watch-only fielding, code-drawn
figures) was "graphics and game play are terrible". They chose: retro pixel art, classic 8-bit style play, and
control of the fielders. v1's views were deleted; v2 is below.

- **Look.** Everything in the match renders at 320x180 and is scaled 4x with no smoothing. Sprites are authored as
  character grids in `src/ui/sprites.js` and coloured per team; ballparks are generated per pixel in `pixscene.js`
  with a palette per league. The menus are still ordinary HTML.
- **Batting (high view behind the plate).** ← → slide the batter in the box, Space / click / A swings. Contact needs
  the ball within reach of the bat's sweet spot (reach from **Contact**) and a swing inside the timing window (also
  Contact). Early pulls, late goes the other way; out on the end of the bat lifts the ball, in on the hands beats it
  into the ground. Exit speed from **Power**. A pitch that misses the plate is a ball.
  **Contact is judged on the bat as drawn** (user, 2026-12-19: "it says perfect timing and I swing right through it").
  The sweet spot sits on the barrel; `BAT_TIP` / `BAT_HANDLE` (duel.js) are where the drawn bat ends and where his hands
  are. With an on-time swing, any ball the bat is drawn over is contact: inside the Contact reach it plays normally,
  outside it is a mishit (foul, or a weak grounder / pop-up). A miss means bad timing, a ball beyond the end of the bat,
  or one in on the hands, and the note under the call says which. On an on-time swing the animation is snapped to the
  contact frame (frame 4, bat flat across the plate) at the instant the ball is judged, so the picture is the verdict.
  **`test/browser.contact.mjs` proves it**: thousands of swings, both hands, measuring the bat pixels on screen against
  the ball. Re-run it after ANY change to the batter art, `batterHomeX`, `BALL_H` or the swing timing, and re-fit the
  constants it reports. A person at the controls gets `HUMAN_EASE` (1.3x timing window and barrel); the computer's
  batters do not, and their timing error (`aiBatPlan.tErr`) is what gives the user strikeouts.
  The batter sheet is baked with the camera on the plate side of him (yaw 30 in bakeall.mjs) so he reads as a batter from
  behind the plate; while waiting he waggles between frames 0 and 1.
  Help for the person batting shrinks by league (`humanEase(tier)`: 1.3 at the sandlot to 1.05 in Legends). The computer's
  batters are mostly on time and now and then fooled outright (`aiBatPlan.tErr`), more often after a change of speed and
  with low Contact: that is where the user's strikeouts come from, so mixing speeds pays.
  `node test/arcade.human.mjs` models novice / average / sharp human batters per league (win rate, AVG, K%).
- **Sound**: the crowd bed is a quiet low-passed murmur that swells and fades, scaled by the ballpark's crowd level
  (none at the sandlot). It was a steady band of hiss the user heard as running water (2026-12-19).
- **Stale files** (2026-12-19): the user saw "hit a batter and nothing happens, no ball or strike". Cause: their browser
  ran the new match.js with an old cached game.js. index.html now builds an import map that stamps every script
  (`DD_FILES`, `DD_V`: per page load on localhost, `DD_BUILD` on the live site) and atlas.js stamps the sprite sheets.
  **Add new script files to `DD_FILES`** (arcade.test.mjs fails if the list is wrong) and **bump `DD_BUILD` on every
  release**. `applyEvent` now throws on a pitch result it does not know instead of doing nothing.
- **Hit by pitch** (user request 2026-12-19): a pitch nobody swings at that crosses where the batter stands
  (`hitsBatter`, `BODY_NEAR`/`BODY_FAR` in duel.js) hits him: `applyEvent(g, 'hbp')`, he takes first, forced runners
  move up. Swing at it and it is just a strike. Computer pitchers lose one inside now and then (more with poor Control:
  `aiPitchPlan` `wild`); you can slide away from it. Computer batters freeze on a pitch at their hands or body, so the
  user can plunk one by steering inside (a slow ball bends furthest).
- **Power swing** (X / B button): `POWER` in duel.js. Narrower timing window and less barrel for a harder, higher ball.
- **Feel and looks added 2026-12-19** (user asked for more appeal and fun while away): ground shadows under every
  player, runners shown standing on their bases in the batting view (`DUEL_BASES`), a fading trail behind the pitch and
  the batted ball, hit-stop and screen shake scaled by how well the ball was hit, dust at landings / outs / safe calls,
  camera flashes in the crowd, and call-outs for big moments (`situation()`: bases loaded, tying / winning run at the
  plate, full count).
- **Dives and jumps** (user pick 2026-12-19): with the ball loose, the button makes your fielder dive the way you push
  (or at the ball) or, if the ball is in the air over him, jump. Constants `DIVE_*` / `JUMP_*` in fieldsim.js; sprites
  `dive_s` / `jump_f` are hand-posed in the baker (poses `dive`, `jump`). A catch off his feet is a "GREAT CATCH / STOP".
  Computer fielders do not leave their feet.
- **Bunting** (user pick): ↓ + Space squares round (the contact frame is held), ← / → at contact aims it down a line.
  `resolveBunt` in duel.js: soft roller, foul or pop-up chance grows toward the ends of the bat; a foul bunt with two
  strikes is a strikeout; batter out at first with a runner moved up is a sacrifice (no at-bat). Computer batters do
  not bunt yet.
- **Home run moment** (user pick): a distance counter while the ball is in the air, then `startTrot` / `stepTrot`:
  everybody jogs home (score ticks up as each crosses), fireworks if it is yours, A skips.
- **Fielding / running bugs fixed while building those (all found by tracing and the fuzz):** a catcher with good
  hands "fielded" any grounder at the instant of contact (nobody may glove a ball before his reaction time now);
  throws went to bases nobody was covering yet (`coverTime`: computer holds the ball a beat, your throw double-clutches;
  `recover` hands a bag to the nearest free infielder when its man goes after the ball); a runner sent back after a
  caught fly could stick on the wrong base; two runners could end a play on one base and one vanished (`finish` now
  seats one per base). The catcher fix lifted hitting in the top leagues (Legends AVG about .28 -> .40): retune there
  if it feels too hot.
- **Polish pass 2026-12-19** (user asked for a more professional look): `buildLight` lays a vignette and a tint for the
  hour over every frame (warm at the evening park, cool with pools of floodlight at the two night parks); grass is mown
  in a check (bands + a fan in the batting view, rings + wedges from above); dirt has a paler lip and a dark cut line
  where it meets the grass, and the mound is lit on top; the crowd is drawn as seated figures (head over shirt, empty
  seats, colours pulled toward the stand) instead of bright static; the ball is round and shaded with a seam; a 0.22 s
  dissolve between the batting view and the field (`xf`, `snapCv`); everybody breathes (a 1 px bob, each in his own
  time) and standing fielders turn to watch the ball (`idle_b`); the ball streaks off the bat during the hit-stop; a
  ring where a ball is gloved; runners go head first into a base when a play is coming (the dive sprite); the score
  bumps, the newest count dot pops and the batter / pitcher cards slide in when they change (CSS in index.html).
- **Session of 2026-12-19 evening** (user away, "improve the game even more"):
  - **Stealing.** While you bat, ↑ sends the runner(s) (`callSteal`; second with third open, first with second open, or
    both). He breaks when the pitcher moves; if the pitch is not put in play the catcher throws (`resolveSteal` in duel.js:
    `stealRun` by Speed against `catcherTime` by the catcher's Fielding + Arm, and the head start, which is longer on a slow
    pitch). Roughly: an average runner against an average catcher is 10% on a fastball, 50% on a breaking ball, 95% on a
    slow ball; +2 Speed makes it close to safe. A foul sends him back; ball four / hit batter cancel it; put in play, it is
    a hit and run (`leads` in `createPlay` gives him a running start). Quick computer runners steal on you
    (`aiSteal`, margin from `stealMargin`); a toast warns you and a fastball is the answer. The keys panel rates the
    chance in words. `applySteal` in game.js keeps the book (SB / CS in the box score). Not yet: pick-offs, pitch-outs,
    stealing home, steals in simulated games.
  - **Bonus goals.** Three per game from `GOALS` in league.js (home run, hits, runs, strikeouts, steal, score first, win
    by 3, hold them, few strikeouts, no errors), each paying 8-15% of the purse, fixed by the career game number
    (`gameGoals`) so they do not re-roll. Shown in the clubhouse, the time-out menu and the payday; "live" ones toast the
    moment they are met. Counts scale with game length.
  - **Player of the game** on the post-game screen; SB column in the box score.
  - **Switch fielder**: X / B hands control to the next-nearest of the three men closest to the ball (`input.switch`,
    `ctrlLock` stops the game switching straight back).
  - **Balance.** Legends hitting ran hot (.39). Two levers added: `STUFF_K` (duel.js: a pitcher's Velocity + Break above 3
    fools computer batters more often, so training your arms now buys strikeouts) and `RANGE_SPD` / `RANGE_GLOVE`
    (fieldsim.js: Fielding above 4 covers extra ground). Now: sandlot .270 / K 17% / 1.8 runs a team, county .319 / 13% /
    2.6, Legends .342 / 13% / 3.2.
  - The next-game panel scrolls if it has to and PLAY BALL sticks to its foot.
  - **Infielder first** (user, after launch: "a ground ball I think I could get with an infielder but it defaults to an
    outfielder"). The game used to hand you whoever the computer's fielder model said would get there, and that model has a
    reaction delay and cannot dive, so anything through the infield gave you the outfielder. Now, on a ball that is not a
    fly, `createPlay` hands a person the infielder who comes within `TRY_GAP` (16 ft, running flat out from contact) of
    cutting it off (`P.ctrlTry`); the outfielder behind still charges by himself, and control passes to him once the ball
    is 5 ft beyond the infielder. A perfect bot turns those into outs about 90% of the time (hits on grounders 23% -> 4%
    at the sandlot, 22% -> 17% in the top leagues), so watch that fielding has not become too easy.
  - "RUN!" is no longer shouted when a runner crosses with two out and the ball in the air; a run wiped by a third out
    gets "Third out: the run does not count" on the banner.
- **Outfield wall** (pixscene.js): a wall face with panel seams, a cap, a shadow on the track, distance signs and foul
  poles in both views; trees beyond it at the sandlot, banked rows of seats in the higher leagues.
- **Controls panel** (`#keys`, right edge, keyboard only): shows the keys for the current job (batting / pitching /
  fielding / running), filled by `setKeys()` in match.js. **Ball-in-play pace**: `FIELD_PACE` 1.3x in match.js
  (x0.88 of that when fielding by hand); the user found real-time fielding too slow (2026-12-19).
  "Timing only" (easy batting) lines the batter up for you.
- **Pitching.** ← → set up on the rubber, Space pitches; hold ↓ for a fastball or ↑ for a slow ball at release, then
  steer the ball in flight with ← →. **Velocity** = speed, **Break** = how hard it bends, **Control** = how little it
  wanders on its own, **Stamina** = pitches before fatigue. Pitch types from v1 are gone (data kept, unused).
- **Fielding (overhead, real time).** You control the fielder under the yellow arrow (the game picks the one best
  placed and switches if the ball gets by him). Run to the ball; a cross-hair shows where a fly is coming down.
  With the ball: direction + Space throws (→ first, ↑ second, ← third, ↓ home), Space alone picks the sensible base.
  Hands off the stick, he drifts toward the ball at 60% speed. Force outs, tags, fly outs, tag-ups, doubled-off
  runners and errors are all live. Play runs at 82% speed while you field. "Auto fielding" in the pause menu hands
  it all to the computer.
- **Running.** Your runners decide for themselves; Space sends them for an extra base, X calls them back.
- **Touch.** On-screen stick plus A and B buttons (shown on touch devices).
- 3 / 5 / 9 innings (default 3). League games can tie after 3 extra innings; cup and championship games always
  produce a winner. 10-run mercy rule after the halfway inning. DH always on.

## Session of 2026-12-19 night: the club through the years (user picked 1, 2, 3, 4, 6, 11 from a list)
All of it lives in `league.js` (pure data) and `main.js` (screens); `test/club.test.mjs` covers it.
- **Ages.** Every player has an `age`, read off how much ceiling he has left (no extra dice, so a seed still makes the
  same roster). Shown on every player row. Each winter (`advanceSeason` → `winter`) everybody is a year older: 23 and
  under have a 60% chance of +1 in a stat for free; from 31 (`FADE_AGE`) a rising chance of -1 in a stat, and the
  ceiling drops with it; from 35 (`RETIRE_AGE`) a 25/50/75/100% chance to retire. A retired starter is replaced by the
  best bench man, or by a free call-up if the bench is empty; the staff is topped up to two pitchers. Only your club
  ages: the computer clubs are still made fresh each season.
- **The draft.** After every season `S.draft` holds three youngsters (two hitters, a pitcher, 18-20, flagged PROSPECT),
  free. The lower you finished, the better their ratings and ceilings. If the roster is full you choose who is
  released. You can pass. The pick waits in the save until it is made.
- **Trades** (new Trades tab). One of yours for one of theirs from any of the five league clubs: hitter for hitter or
  pitcher for pitcher, the incoming man takes the outgoing man's spot. `tradeValue` = training value x age factor
  (1.1 young, 0.8 at 31-33, 0.55 at 34+) x 0.7 if hurt. They ask 1.15x for a normal player and 1.4x for their two best
  (`STAR`); if yours is worth more they pay back half the difference, capped at 1.5 win bonuses. They refuse injured
  players and anyone 35+. Three trades a season, none after game 7. Free-agent prices now use `tradeValue` too.
- **Injuries.** After each game at most one new injury on your club (hitter 0.5% + age, pitcher 0.8%, +3% if he
  started tired, +8% if worn out): out 1-5 games. A hurt man can still play, with every rating 2 lower
  (`gameTeam` hands the match a marked-down copy; the real roster is never touched) and a 15% chance of making it
  worse. PLAY BALL asks "Rest them / Play hurt"; resting subs in the best fit bench man. Cleared every winter.
  Computer clubs do not get hurt.
- **Season awards.** Stat lines are now kept for every player in the league (played and simulated games). At season's
  end: MVP, Batting Champion, Home Run King, Pitcher of the Year. Each one your club wins pays half a win bonus. The
  Standings tab shows the league leaders all season. Awards are kept in `S.career.awards` (last 80).
- **Record book** (Trophies tab renamed Records). `S.book`: career leaders for everyone who has played for you
  (kept after they leave), best in a season, best in a game, longest winning streak, best season.
- **Weather and the hour.** `gameWeather` (seeded per game, shown before you play): day / evening / night (night only
  from the County League up, where there are lights), clear / overcast / light rain, and wind in or out at 6-16 mph.
  Wind changes how far a ball hit in the air carries, up to 7% (`ballPath` carry; liners are left alone); rain takes
  2% off and makes fumbles 1.6x as likely (`SLICK`). The same park is relit for the hour (`buildLight`), rain is drawn
  over the frame, and a chip under the scoreboard shows the wind.
- Winter flow on the clubhouse screen: awards → "Over the winter" news → the draft. `S.offseason` holds the news until
  it has been read, so closing the game mid-way loses nothing. Old saves load: `rehydrate` gives everybody an age.
- Follow-up the same night: **stealing has to be meant.** ↑ only sends the runner if it is pushed from a stick at rest
  (within 0.4 s), not within 0.35 s of sliding the batter sideways, and held 0.12 s (`STEAL_HOLD/REST/SIDE` in
  match.js). A stick still held up from pitching or fielding, a drift up while sliding and a brush no longer steal.
  **Bonus goals re-measured:** 11-20% of pay by league, about 37% of goals met by the computer, and no measurable
  change in how fast a club climbs (16 careers, goals on vs off) → left as they are. "Rest them" on the Walking
  wounded prompt now also swaps a hurt starting pitcher for a fit one.
- Not done: rain delays, crosswinds, trades between computer clubs, injuries for computer clubs, multi-player trades.

### Session of 2026-12-21: a day at the ballpark (visuals)
The user liked the look so far and asked how to make it better; picked items 1-6 of a list of 8 (crowd, TV
presentation, ball feel, player variety, more animation, parks). Nothing here changes the rules or the balance.

- **Sprites are now three atlases plus one** (`art/reg.png`, `slim.png`, `stocky.png`, `extra.png`, laid out by
  `art/manifest.json`: `{ images, sheets: { name: { x, y, w, h, frames, ax, ay, src, pts? } } }`). The three body atlases
  hold the same sheets in the same places for three builds; `extra.png` holds the catcher (`cat`, `c_*`), the umpire
  (`u_f`, `u_b`: frames stand / SAFE / OUT) and the portrait (`face`). Sheets with a `g_` prefix have a glove on (fielders,
  pitcher); bare ones are batters and runners.
  **Baked by `D:\ImagineX\dugout_art\bake\bakeall.mjs`** (outside the repo; needs `python3 -m http.server 8099` in
  `dugout_art` and puppeteer): `node bakeall.mjs <outdir>`, then copy the five files into `art/`. `bake.html` holds the
  hand-made poses (`swing`, `dive`, `jump`, `slide`, `cheer`, `pump`, `crouch`, `ump`), the gear hung on bones (`GEAR`:
  glove, catcher's helmet / mask / chest protector / shin guards / mitt) and the builds (`BUILDS`: the skin is pushed
  out or in along its normals, weighted by bone, so the skeleton and the bat do not move; slim is also drawn 4.5% bigger,
  stocky 2.5% smaller, except the batter, who is never rescaled). The bat is baked a yellower wood so its hue cannot be
  mistaken for skin.
- **Looks come from the player, not the save** (`lookOf(p)` in atlas.js, hashed from id + name): skin (4 tones), build
  (sluggers run stocky, speedsters slim), hair, face (stubble / moustache / beard / eye black / glasses, on the portrait
  only) and a squad number (`teamNumbers` makes them unique in a club). `tint()` recolours a sheet the first time it is
  drawn: kit red -> club colour, skin by hue 6-28 and saturation .28-.62, hair by dark brown, white pants greyed for the
  visitors, everything darkened for the umpire. Batter sheets are big, so only the last eight tinted ones are kept.
- **Numbers on backs**: on the batter when his back comes round in the follow-through (`pts.back` baked per frame: where
  it is and how squarely it faces the camera), and on every `idle_b` / `run_b` sprite in the field.
- **Catcher and umpires.** The catcher squats at the bottom of the batting view (`cat`), his mitt drawn in code: it goes
  to the ball, which disappears into it with a puff. In the field he wears his gear and starts in a crouch. Four umpires
  stand in the field view (`UMPS` in match.js) and the one at the base signals SAFE or OUT (`umpSig`).
- **The crowd reacts.** `pixscene.js` builds three see-through layers of fans on their feet with arms up (20% / 35% /
  45% of the crowd: `crowdLayers`, from a mask of seat pixels made while the park is painted). `Match.cheer(v)` (every
  `sfx.cheer` goes through it) stands up one, two or all three, the keen ones first, and they bob. With two out and two
  strikes on the other side the keen ones are up already. Camera flashes come from real seats (`crowd.sparks`), more at
  night and many more after a big moment. Nothing visible marks a groan: that is still sound only.
- **Television.** A card slides up for every new batter and every new pitcher (`Match.intro`: portrait, number, season
  AVG / HR / RBI or ERA / K / innings, falling back to ratings before he has played). The two corner cards have
  portraits. The score bug carries each club's colour down the side of its row. A line score (runs by inning, R H E)
  shows between half-innings and at the end (`Match.lines`). The scoreboard painted in centre field shows the score too
  (`bg.board`, digits drawn by the match).
- **Replays.** Every frame of a pitch and its play is kept as a record of where everything was (`capture()`, about 9
  seconds: `tape`), not as pictures. Home runs (swing at 0.28x, flight at 0.5x) and dives / leaping catches (0.4x) are
  drawn again from that record after the result banner, with a REPLAY tag and black bars; Space skips. `draw()` steps
  into the record for one picture and steps back out, so nothing in the game state is touched. Off switch in Time out
  (`settings.replays`). No replay when the play ended the game.
- **Ball and contact.** Sparks and a star at the crack of the bat, a white flash on the hardest hits, a blur behind the
  barrel (from baked `batTip` / `batKnob` points), seams that turn over. In the field the ball grows as it climbs and its
  shadow shrinks and fades, then both come back together; the wake is longer and warmer the harder it was hit; a home
  run leaves glitter. Dust: a bounce, a grounder skipping over the dirt, spikes on the base paths, a ball off the wall,
  a slide (`groundFx`).
- **Animation.** Feet-first slides (`slide_s`; men with Speed 7+ still go head first), throws in three directions with
  six frames and a follow-through (`threwDy` added in fieldsim.js), a fist pump from the pitcher after a strikeout
  (`pump`: the STRIKEOUT banner is now 1.0 s so it clears the mound first), team-mates trotting out to meet a home-run
  hitter (`mates`), the winners throwing their arms up where they stand when a game ends on the field (`party`), and the
  whole bench mobbing the plate after a win in the last at-bat (`mob`, from `DUGOUT`).
- **Parks.** Each league has its own skyline in the batting view (`skyline()`; `STAND_TOP` is where the seats begin):
  houses behind the fence at the vacant lot, a water tower and steeple at Founders Park, the big wheel and tents at the
  County Fairgrounds, a suspension bridge at Riverside Stadium, downtown and the station clock at Union Park, downtown
  and a crown of arches and pennants at the Grand Coliseum. Skies are graded, with clouds by day and stars by night;
  light towers from the County League up. Mowing differs by park (none at the sandlot, where the grass is rough with
  bare patches and dandelions and the chalk is half scuffed away; bands; fans; a check; diamonds; rings). Dirt is worn
  dark round the bases and in the batter's boxes and pale where the infielders stand. The small-town parks have
  advertising boards on the wall; the sandlot has a plank fence. Dugouts (a plank bench at the sandlot) sit outside
  both foul lines with the clubs' caps in them, and a scoreboard stands behind the centre-field wall.
  The outfield wall moved down two rows (`WY = 21`) to give the sky room.
- Not done from the list of 8: drifting clouds / long evening shadows / puddles (item 7) and the clubhouse trophy shelf
  and crest (item 8), though the roster rows did get portraits and numbers. Also not done: a visible groan, a separate
  home-run trot sheet (the baked one did not read; the trot is the run at a slower cadence with a hop), batting helmets,
  left-handed gloves (a lefty's sprite is the mirror image, glove and all).

## Stats (1-10)
Hitters: Power, Contact, Speed, Fielding, Arm. Pitchers: Velocity, Break, Control, Stamina, plus 2-5 pitch types
(Fastball, Sinker, Slider, Curveball, Changeup).
Every player has a **ceiling** (`pot`, shown as stars): the most total stat points training can reach. Capped players
are why the free-agent market matters.

## Career
- Six leagues: Sandlot → Town → County → State → Pro → Legends. Ballparks get bigger as you climb
  (fence scale 0.78 → 1.04), so home runs stay possible early.
- A season is 10 league games (6 teams, double round robin; the other games are simulated with the same engine).
  Top two play a championship game. **Top two = promoted**; winning the final adds the title bonus and a trophy.
  At Legends, each title makes the league a little stronger.
- **Cups:** three-game knockouts with an entry fee and a big prize, one try per cup per season. A cup one league above
  yours is open as a stretch goal.
- **Money:** win bonus per game (25% for a loss, 50% for a tie), plus home runs, shutout and walk-off bonuses.
- **Spending:** train a stat (cost rises steeply with level: `8 * level^2.5`), sign one of six free
  agents (refreshed after every game, always one high-ceiling PROSPECT), release players for a small refund.
  Roster limits: 12 hitters, 5 pitchers.
- Pitchers who worked last game start tired; pick your starter before each game.
- Leaderboard score ("Dynasty score") = wins×10 + titles×300 + cups×150 + league×200, posted to the console.

## Code map
```
index.html                 page shell, all CSS, DOM for every screen, touch pad
src/main.js                screens (title, new team, clubhouse, post-game), save file, main loop
src/ui/match.js            the playable game: phases, HUD, drawing both pixel views
src/ui/sprites.js          the ball, pixel line helpers (the character grids are no longer used in the match)
src/ui/atlas.js            the baked sprite atlases: loading, per-club and per-man tinting, looks, portraits
src/ui/pixscene.js         per-pixel ballpark backgrounds (duel view, overhead field), league palettes
src/ui/input.js            keyboard + touch stick / buttons
src/ui/audio.js            procedural sound effects; music files via music/tracks.json
src/engine/duel.js         PLAYABLE pitch/bat model: steering, contact, computer pitcher and batter brains
src/engine/fieldsim.js     PLAYABLE ball in play: real-time fielders, throws, runners, outs, computer brains
src/engine/arcade.js       computer-vs-computer driver for the playable model (tests, balance)
src/engine/atbat.js        statistical pitch/contact model (simulated league games, "sim to the end")
src/engine/play.js         ball flight, fences, and the statistical play resolver
src/engine/game.js         count / outs / innings / box score (applyEvent is shared by both models)
src/engine/league.js       leagues, schedule, cups, payouts, training, market, roster moves
src/engine/players.js      player and team generation, costs, names
```
Two baseball models on purpose: the playable one is stepped in real time; other teams' league games and
"sim to the end" use the faster statistical one. They share stats, ball flight, parks and the box score.

## Balance (measured, computer vs computer)
Playable model (`node test/arcade.calib.mjs`): averages about .265-.380, strikeouts 8-15%, almost no walks (the
computer pitcher is accurate; fits the style), 2-4 runs per team per nine, a one-point stat edge wins about 75%.
Economy (`node test/career.mjs`, statistical model): about 150-200 games to reach Legends, roughly two seasons per
league. Nobody has measured a human against the computer yet.

## Music
Drop mp3s into `music/` and list them in `music/tracks.json` (slots: `title`, `clubhouse`, `game`, `victory`).

## Open questions for the next playtest
1. Does the pixel look land? (Sprites are small and simple; more frames and detail are cheap to add.)
2. Batting: is the timing window right? (`timingWindow`, `batReach`, pitch time in `newPitch`, all in duel.js.)
3. Fielding: too fast, too slow, is the 60% drift assist welcome? (`0.82` play speed in match.js, drift in fieldsim.js.)
4. Is the computer pitcher/batter too easy or too hard to beat?

## Ideas not built yet
Pick-offs and pitch-outs, computer bunts, per-runner control, pinch hitters, player traits, season awards, more
sprite frames (side-on running, slides), a proper cover, daily challenge, home-run derby for cash.

### Follow-up the same day (build 2026-12-21b): playtest notes from the user

- **Dots on chins and on dark-skinned arms** were one bug: the skin recolouring missed the brightest and the most shaded skin pixels, which stayed pale. `isSkinHSV` in `atlas.js` is now the single rule (used by the sprite tint and the portrait). Pink pixels where red kit met white pants are now recoloured to a pale club colour too.
- **Portraits:** stubble is an even shade, not a checker (it read as a mask); eye black removed.
- **Batter's stance:** hands up by the back shoulder, back elbow up, and hands half-turned along the handle and shrunk to read as fists (`SWING` keys at u 0 and 0.18, `grip` default in `bake.html`). Contact frame and later keys untouched; contact test still agrees on every swing.

### Build 2026-12-21c: real motion instead of hand poses

- **The swing is motion capture**: CMU Graphics Lab Motion Capture Database, subject 124 trial 07 "Baseball Swing" (free to use;
  BVH conversion by B. Hahne), retargeted onto the Meshy player in the baker. Frame 4 (the contact frame) still has the bat
  pinned by hand exactly where the game judges contact, and the bat's direction after contact is keyed. The crouch sits wider
  than the old pose, so `BODY_FAR` in `engine/duel.js` went 37.5 -> 41.5, then 39 in build d (measured by `test/browser.contact.mjs`).
- **From Meshy's animation library** (fetched with `get_anims.py`, 3 credits each): feet-first slide (`slide_s`, 4 frames),
  belly-flop dive (`dive_s`, 3 frames: runners going head first and fielders diving), two-handed leaping catch (`jump_f`, 3
  frames), scooping a grounder on the move (`scoop_s`, 3 frames, new). Frames are chosen from play state only (slide progress,
  `f.dive.t1`, `f.jumpT0`, and the new `f.gotAt` / `f.gotLow` set in `fieldsim.js` when a ball is gathered), so replays match.
- **Baking** is now the `sprite-baker` skill (`~/.claude/skills/sprite-baker`): no server or environment variables.
  `node ~/.claude/skills/sprite-baker/tools/bakeall.example.mjs <outdir> /mnt/d/ImagineX/dugout_art`. It reproduces `art/` byte for byte.
- Not used yet: `head_pain` (hands on head, for a strikeout or an error), `cheer_up`, `throw_over`, CMU 124_08 "Baseball Bunt".

- **Build 2026-12-21d:** in the stance the captured bat stood upright in front of the chest and ran through the big head's neck. Frames 0-2 now have the hands moved to the rear shoulder and the bat tipped back over it (`batDirs`/`fix` in the bake list). `BODY_FAR` re-measured: 39.
