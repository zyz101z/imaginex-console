# GRIDIRON GM — Changelog / State of the Game

## 2026-10-21 (later) — 🧠 STRATEGY PASS: stars, QBs, gameplan, coaches, talent dial
Why: user — "players who strategize with a good team build, or draft really well, should benefit; sometimes it feels
pretty random" (keep upsets; no easy 17-0s). Measured first with NEW test/strategy.probe.mjs (pass an old src/ dir to
compare engines): talent explained 52% of season wins, +10 QB ≈ +10 CB (~0.3-0.9 wins), the pass-lean slider was linear
(best answer always an extreme), a 3★ coach ≈ +0.5 wins.
- TALENT DIAL: EDGE_SCALE 0.0175 → 0.0201 (+15%).
- QB = biggest lever: 55% of the pass unit (was 45%; WR 25 / TE 8 / OL 12), and QB decision scales the turnover rate
  (TUNE.QB_TO, ×0.75-1.25). +10 QB now ≈ +1.6-1.8 wins.
- STAR POWER (players.mjs): unit ratings past 88 count 1.4× (STAR_KNEE/STAR_BONUS) — elite players and sleeper hits
  matter more. Kicker excluded (it feeds FG range directly).
- OL WEAK LINK: line units = 70% group average + 30% worst starter. Fixing your worst lineman beats upgrading your best.
- GAMEPLAN CURVE (planEdge): lean 0.55 is bit-for-bit the old engine; off it you earn PLAN_GAIN(2)× the pass-vs-run edge
  gap minus a quadratic "they key on it" cost (PLAN_KEY 25, lowered by coach stars) → best lean = bestLean(), different
  per opponent. passMatchupAdj() (WR/CB + pass-rush matchups) shared by sim, AI and UI. AI play-callers (strategy.auto,
  set in aiStrategies) game-plan each opponent via aiLean(): 1★ reads 40% of the ideal, 3★ 90%, scheme tugs the call.
- 📋 OC's READ on THIS WEEK (replaces the one-line hint): pass/run edges + best mix, fogged by your coach's stars
  (±12/±7/±3, seeded per week), USE button, ⚠️ when you're 20+ pts off.
- COACHES: bonus = stars × (0.7 + fit×1.5) (was 0.5 + fit×0.8; max 6.6). A fitting 3★ ≈ +1-1.2 wins; stars also sharpen
  the OC read and disguise lopsided gameplans.
- ANTI-17-0: EDGE_SOFTCAP 16 (C·tanh(x/C) on the drive edge — giant mismatches flatten) + 🎯 BEST SHOT: an unbeaten
  8-0+ team's opponents get +3 all units (season.mjs flags team.bestShot; THIS WEEK card says so).
- Fixes found on the way: touch counting floor→ceil (a fringe WR could log "9 yds, 0 rec"); blitz back-compat test
  leaked game-1 injuries into game 2 (fresh league per game).
- RESULTS (old → new): talent share of wins 0.52 → 0.57; best roster 12.7 → 13.0 avg wins; 17-0 seasons 1/200 →
  2/400; super-team (+6 every starter) 17-0 15.5% → 10%; gap-5 favorite 75% → 79%, gap 0-1 still a coin flip.
  All rng-draw-neutral (no new draws) — Coach's Call replays unaffected.
- Batteries: sim 3,026 / gm 18,709 (coach band 4.5 → 7) / league probe 44 / balance probe 30 (Spearman 0.75 → 0.83).
  Headless season: OC read + USE verified, full season → playoffs → season card, no errors. ?v=20261021b.

## 2026-10-21 — 🏈 2026 ROSTERS + 🎬 MOMENT CARDS + 📇 SHAREABLE SEASON CARD
- ROSTERS → 2026 season (data_rosters.mjs). Research from dated 2026 sources (scratchpad roster_moves.json /
  rookies_2026.json): 221 moves (offseason trades/FA/releases/retirements + in-season trades thru Oct 11), 60 rookies
  (all of Round 1 + notable R2-3; 44 Madden 27 launch ratings, rest estimated), all ages +1. Fixes: Bynum dup (MIN/IND),
  Ragnow/Koo/Moody gone, Pineiro SF K. Starting QBs match reality except season-ending IR (Hurts PHI, Dart NYG) — they stay
  on their team healthy (a new franchise starts fresh). Judgement calls: Tua 84→79 (Penix starts ATL), Cousins 73→76 (starts
  LV over rookie Mendoza 74), Watson added CLE 75, Wentz added MIN backup. 809 → 845 real players. EXISTING SAVES KEEP their
  league; new franchises get 2026 rosters.
- SIM: receiver BRACKET — WR past 1,600 season yds gets a tapering share (×1 → ×0.6 by 2,500). No rng draw (replay-safe).
  Why: Murray→Jefferson produced a 191-catch / 2,301-yd test season after the roster update.
- MOMENT CARDS (#moment, generic showMoment): PLAYOFFS CLINCHED (seed, bye) / Missed the playoffs after week 18;
  "Season over" when your playoff run ends; 🏆 CHAMPIONS after a Gridiron Bowl win. Awards Night waits while a moment is up.
- SEASON CARD at the season verdict (and 📇 button in History + on the fired screen): record, playoff finish
  (playoffFinish()), team leaders, your awards, All-Pros, Dynasty Score; 📋 Copy summary (text + link) and 🖼 Save image
  (1200×630 canvas PNG w/ logo when CORS allows). History rows now store teamId + finish.
- Yearbook fix: category leaders show the category's line (a QB leading in rushing showed his passing line).
- Batteries: sim 3,043 / gm 18,713 / league probe 44 / balance probe 30 — all green. Headless season run: clinch →
  Wild Card loss → season card + PNG verified. ?v=20261021a.

## 2026-10-20 — 🎮 quiet "More free games" link
- Menu footer (under Reset franchise) gets "🎮 More free games", shown ONLY inside the ImagineX console iframe.
  Click → postMessage {type:"imaginex-nav", to:"games"} → console closes the game and shows the shelf. No pop-ups,
  nothing mid-game. Why: every outside player since 10/05 played Gridiron only (arriving via /play/gridiron-gm).
  ?v=20261020a.

## 2026-10-08 (later) — 📺 BROADCAST TICKER (visual item 4; user skipped avatars: "won't look like the real players")
- Score bug: two panels in team colours (text colour picked by luminance, color2 underline), abbr + big tabular score,
  centre pill with quarter/clock and "Away at Home"; a glowing possession dot under the offense. PREGAME / FINAL states.
- Field strip (#field): 100-yd gradient turf, yard numbers, end zones in team colours (away attacks right, home attacks left),
  a translucent DRIVE BAR that grows from `d.start` by `d.yards` (green on TD, red on TO) and a BALL that glides to the
  drive's end; big centre FLASH (TOUCHDOWN / FIELD GOAL / TURNOVER / SAFETY / ONSIDE!) with a 0.35 s shake on TD/TO.
  All CSS transitions — no canvas, no engine changes; the log list stays below. ?v=20261008b. Batteries green.

## 2026-10-08 — 🎨 VISUAL PASS 1 (user: "make it more visually appealing"; items 1/2/5/7 of the audit)
- LAYOUT: content column 1100→1560 px, tables no longer capped at 680 px, coach cards 820 px; standings divisions fill 3-wide.
- TEAM THEME: `applyTheme()` on every render sets CSS vars --team/--team2/--accent/--teamText from TEAM_BY_ID colours
  (color2 used only if its luminance is readable, else gold). Top bar gradient, ADVANCE button, nav active accent, h2 rule,
  th colour and starter-row tint all follow the franchise (Seattle = navy/green, Steelers = black/gold, Raiders = silver/gold).
- AT-A-GLANCE: OVR tier badges (90+ gold, 80 green, 70 blue, 60 grey, <60 dark) + thin rating bars under every attribute
  cell; standings rows get a 5-game form strip (W/L squares) built from the played schedule.
- FIXES: QB "undefined" header (mobility had no label); emoji that render as boxes on some systems replaced with text
  (identity/holdout/offer/call/hall/yearbook/rankings/franchises/backup) + emoji font fallback stack for the ones kept.
- Batteries gm 18,851 / sim 3,016; headless quick-start+slots 9/9. ?v=20261008a. Next visual items: player avatars (3),
  broadcast-style ticker with a field diagram (4), full-screen moment cards (6).

## 2026-10-07 (later) — 🗂 3 SAVE SLOTS + ⚡ QUICK START (first-session design)
- SAVE SLOTS: `gridiron_gm_slot` picks the active slot; slot 1 keeps the legacy key (existing dynasties untouched), slots 2-3 =
  `gridiron_gm_save_v1_s2/_s3`. New nav button 🗂 Franchises opens a chooser (team, season/week, record, seasons, titles,
  Dynasty Score, last saved) with OPEN / NEW FRANCHISE / DELETE (arm-click). save/load/export/import/reset all go through `slotKey()`.
- QUICK START (team picker): picks a rank-9..16 team on a fixed preview league, strict cap, kicks off Week 1 immediately. The
  welcome wall is skipped; after the game a POST-GAME COACH CARD reads the tape (worst unit by league rank + the concrete
  fix + owner goal + job %) with OPEN MY ROSTER — strategy as the answer to what they just watched, not homework first.
  Design call (user): don't speed the game up; the fun is the strategy. Reorder, don't remove.
- Fix: nav-button generic binding also grabbed the new footer button (VIEWS[undefined]) → bind after the nav loop.
- Headless check (scratchpad gm_slots_check.js): 9/9. Batteries gm 18,851 / sim 3,016 green. ?v=20261007b.

## 2026-10-07 — 🏆 DYNASTY SCORE leaderboard (first real players: one 5-hour session, Louisiana/Alabama cluster)
- NEW `dynastyScore()` in app.mjs: 10/win + 100/season + 150/playoff trip + 500/title, summed over `S.history`. Posted to the
  ImagineX console (`imaginex-score`, gameId `gridiron-gm`) after every completed season and on firing; console attaches the
  player's nickname. Shown in Franchise history (🏆 Dynasty Score, tooltip explains the formula) and on the YOU'RE FIRED screen.
- `S.history[]` rows now carry `playoffs: bool` (old saves: undefined → 0 pts for that trip).
- Console: `gridiron-gm` added to KNOWN_GAMES; score label "Dynasty Pts". Cache bump ?v=20261007a. gm battery 18,851 green.

## 2026-09-01 (later) — Same-round picks are distinct trade assets (user follow-up)
Trade UI checkboxes were keyed by ROUND — a team holding two R2s (own + acquired) could only
select one, and execTrade moved "first match" (mid-draft that re-slots the WRONG board slot).
Now: checkboxes key `round:origin` (both boxes selectable, "via TEAM" labels), selections resolve
to exact `{round, from}` entries, `movePk`/`assetValue` accept entry-or-round (legacy AI offers
unchanged), archetypeLean handles both, stale numeric selections in open saves are cleared.
gm battery: exact-entry moves, same-round two-pick swap in one deal, object-form valuation.
Batteries sim 3,016 ✓ gm 18,851 ✓. Cache `?v=20260901b`. Synced.

## 2026-09-01 — Five user reports fixed + "situation coherence" battery doctrine
1. **Losing teams punted their final possession**: the deficit-1-3 late branch only bled
   probability toward the FG — punt mass survived. Now `remaining <= 2 && trailing ⇒ noPunt`
   (desperation reroute; same draw counts).
2. **"Ice the kicker" with nobody kicking**: the ask fired at the TOP of any late one-score
   drive — before anyone knew if it would end in a kick. Ask relocated INSIDE `kickFG()` (fires
   only on an actual attempt, ctx now carries `dist`; panel says "lining up a NN-yard field goal").
   Decisions consume no rng, so the move is draw-neutral.
3. **Dink-and-dunk stat lines (10+ catches < 30 yds; "50 throws + 40 rushes")**: per-drive
   "any yards = a catch/carry" floors inflated touches. New `touches()` accumulator: catches/
   carries = Δfloor(cumYards/rate) — deterministic, no new draws. Rates: WR1 13.5 / WR2 11 /
   WR3 9.5 / TE 9 ypc (role-graded — flat 11.4 gave the leader 186 catches); RB 4.6, QB scramble 6.5.
4. **No trades during the draft (and over-cap lockout)**: `tradesOpen()` now includes the draft
   phase. Mid-draft pick trades re-slot the board via new `gm.resyncDraftSlots()` (same owner rule
   as draft build); spent picks are dead assets (`pickLive()` filters UI + proposal). Salary-shed
   trades were already always-legal — now reachable during the draft, which is exactly when rookie
   deals shove you over.
5. **Backups priced like starters**: new `gm.faAsking()` — FAs ≤74 ovr ask backup money
   (0.55× premium, capped ~$1-3.2M, floored $0.8M); >74 unchanged. Wired into the offseason pool
   (street pool inherits ×0.7 of it).
- **NEW BATTERY DOCTRINE (born from these): "situation coherence + realism bands".** sim battery
  adds: (a) 500-game hooks sweep — every `ask` must match what the drive DID (ice ⇒ FG/FG-MISS
  + sane dist; twopt ⇒ TD; onside ⇒ points) — this catches the whole "call offered in a situation
  that isn't happening" class; (b) reconstructed-situation sweep — no PUNT while trailing on the
  final 2 slots; (c) league-wide touch-rate bands (ypc 8.5-13.5, ypcarry 3.4-5.4, team rec/car
  per game, zero rec≥10-under-5ypc lines, leader receptions ≤165). gm battery adds faAsking
  bands + resyncDraftSlots unit checks. ⚠️ Lesson: stats derived per-drive with "at least 1"
  floors compound 22×/game — accumulate against a rate instead.
- Batteries: sim **3,016** ✓ gm **18,848** ✓ (touch-count changes reshuffle no rng draws; chalk
  bands held without retune). Cache `?v=20260901`. Synced.

## 2026-08-29 (later 4) — Name pools ×4 (user: rookie/FA names repeat too much)
FIRST 50→190, LAST 50→320 (same mixed-origin flavor). Per 1,700 generated players (≈ a decade):
max surname repeats 34→13, 277 distinct surnames in play, ~20 exact full-name coincidences
(realistic; NFL has them). ⚠️ LESSON: tried a global USED_NAMES dedup Set first — it broke
"same seed ⇒ same result" (second same-seed league build collided with the first build's names
→ retry draws → different rosters). genName MUST stay a pure function of the rng; determinism
tests caught it immediately. Existing saves keep their names; new classes/FAs draw from the big
pools. Batteries 3,020/17,537 ✓. Cache `?v=20260829d`. Synced.

## 2026-08-29 (later 3) — Onside ask reveals the score FIRST (user report)
User saw "onside or kick deep?" while the ticker still showed the pre-TD score (the panel paused
BEFORE revealing the scoring drive). Fix in runTicker: drive-row rendering factored into
`rowText(d)`/`renderRow(d)`; an **onside** ask now renders its scoring drive (score + banner)
BEFORE showDecisionPanel — safe because the onside choice never changes that drive's own outcome —
and after the replay the revealed line's text is refreshed from the new log (picks up "ONSIDE
GAMBLE PAYS —" flavor). 4th/2-pt/ice stay pre-reveal (their choice changes the drive; 2-pt panel
already says TOUCHDOWN! + score chips). App-layer only; batteries untouched (3,020/17,537 ✓).
Cache `?v=20260829c`. Synced.

## 2026-08-29 (later 2) — Score-conservation + decade-probe batteries (user greenlit both)
1. **Score conservation** (sim battery, sweep section): every game's drive log replayed ticker-style
   (points→offense, defPoints→other side, OT row) must sum EXACTLY to scoreA/scoreB — locks
   engine↔ticker↔standings together. 600 games, zero drift on first run.
2. **Decade-probe integrity** (gm battery, inside the existing 10-season loop, aggregated per season):
   no duplicate player ids across rosters, p.teamId === roster team, contracts valid
   (salary>0/years≥1/finite), deadMoney finite ≥0, FA-pool leftovers teamless. All clean first run.
- No engine changes needed — both landed green. Batteries: sim **3,020** ✓ gm **17,537** ✓.

## 2026-08-29 (later) — "Impossible football" audit sweep (user: find more 67-yd-FG-class bugs)
Full sim.mjs realism audit; 7 fixes, all engine-level:
1. **Punting from FG range**: the PUNT branch fired from any spot — a turnover gift at the opp 30
   could end in a punt into the end zone. In-range "punts" now convert to FG attempts via a shared
   `kickFG(spot)` helper (used by both the stall branch and the punt branch).
2. **Negative drive yards**: a drive starting at the opp 6 (start 93+) collided with the kick-spot
   clamp (92) → "FG, -2 yds". Stall spot now never falls behind its own start; kickFG clamp 92→97
   so chip shots read as ~20-23 yarders.
3. **Onside recovery gave field position to the WRONG team** (consumed opponent slot got the 45;
   recoverer restarted at 25). Recovering team now starts at its own 45.
4. **Ghost stat lines**: 4th DL earned tackles/sacks with gp=0 (gp slice was top-3) → DL gp now
   top-4; `attributeDefense` pools + star-rusher credit now filter `injuredWeeks===0` (injured
   players could accrue tackles); RB2 could log rush yards with 0 carries (car floor added).
5. **Kneels no longer gain 1-4 yards** (yards: 0).
- NEW permanent battery section "impossible-outcome sweep": 600-game scan (no in-range punts, no
  gaining kneels, yardage 0-99 finite, OT leaves no ties) + full-season scan (stats⇒gp>0,
  yards⇒touches, FGM≤FGA, no negative injuredWeeks). §7 replay assert loosened: a follow-up ask of
  a DIFFERENT type (onside after a go-for-it TD) may mark the same drive.
- Post-fix distributions: FGA 2.9/gm, make 75.5%, dist 20-59 (avg 40.3), punts 9.3/gm, deepest punt
  spot 69 (weak-leg edge). Batteries: sim **3,018** ✓ gm **17,487** ✓. Cache `?v=20260829b`. Synced.

## 2026-08-29 — FG range realism + launch street FAs + clearer Coach's Calls (user reports ×3)
1. **🦵 FG RANGE** (user: "my kicker tried a 67-yarder"): the stall-FG branch attempted from ANY spot
   (baseline audit: 50% league make rate, 31% of attempts from 60+, longest **88 yds**). Now: range
   scales with the leg (`maxDist = 51 + (kicker-70)*0.25`, +6 desperate late), stalls within 5 yds of
   range get pushed to the EDGE and kicked, deeper stalls → PUNT (or a failed 4th-down TO when `noPunt`
   desperation is on). Make curve retuned `1.14 - dist*0.0082`, floor 0.3. RESULT: make% 0.50→**0.71**,
   avg attempt 40.7, longest 58, zero 60+. Chalk retuned: `EDGE_SCALE 0.0168→0.0175` (favorite win rate
   back in the 72-80 band). New sim-battery section: attempts happen / ≤64 cap / 50+ exist / make-rate
   band. **Draw counts changed** → downstream rng reshuffled (expected; batteries re-anchored).
2. **🧾 LAUNCH STREET FAs** (user: "first season there are zero free agents"): `seedStreetFA(rng)` in
   gm.mjs — 27 journeyman vets (ovr 60-74, ages 26-33, cheap 1-yr asks) seeded at `newFranchise` AND
   load-migrated into existing season-1 saves (`seasonNum===1 && !S.fa && streetFA empty`, rng from
   `seed^0x5fa`). gm-battery section added.
3. **🧠 CLEARER COACH'S CALLS** (user: "confusing — how much time is left, where on the field?"):
   every ask ctx in sim now carries `us/them` scores (+`start` for ICE); the decision panel renders a
   `.decChips` strip on ALL four call types — `Q4 · YOU TRAIL 17–20 · 🏈 your ball at THEIR 42 ·
   ⏱ ≈5 min left · 2 possessions` (minutes ≈ remaining×2.5). Headlines simplified per type.
- Batteries: sim **3,010** ✓ gm **17,549** ✓. Cache `?v=20260829a`. Copies synced.

## 2026-08-26 — Coach's Calls ×4 + Power Rankings
1. **Three NEW live decisions** join the 4th-down call (same hooks pattern; every branch draw-count-aligned so pre-decision drives replay identically — the invariant that keeps 3,000 sim checks green):
   - **💪 2-PT CALL** (`type:'twopt'`): when the auto-chart moment hits on YOUR late TD — GO FOR TWO (~48%) or KICK (~96%). Both paths consume exactly one rng draw.
   - **🤯 ONSIDE KICK** (`'onside'`): scored late, still trailing — 18% to steal the next possession (`stealNext` consumes the opponent's slot with an ONSIDE log row + you get the ball at 45); fail hands them midfield. Only a MADE decision draws rng (post-divergence).
   - **🧊 ICE THE KICKER** (`'ice'`): the one DEFENSIVE call — opponent driving to tie/win in the last ~3 drives: icing multiplies FG make-prob ×0.85 (zero extra draws). Cost = it burns one of your 2 call slots. Iced misses get their own ticker line.
   - Decision keys now `drive:type` (sim/season/app aligned); ask marks carry `type`, ticker panel renders per-type buttons; ONSIDE/onside-fail/ICED copy added. sim battery §7 re-anchored on 4th-type asks + NEW §8: 3 full seasons swept with ALL types answered live — no crashes, ≥3 types observed.
2. **📊 Weekly Power Rankings** atop the News view: computed at render (3·wins + diff/25), top 10 with seeded per-team-week blurbs (hot/cold pools), your rank called out when outside. No news-feed spam.
- Batteries: sim **3,000** ✓ gm 17,543 ✓. Copies synced.

## 2026-08-23 (later 3) — backup moved to the nav (user: "why Finances? odd place")
Export/import now lives as "💾 Backup / restore save" in the NAV FOOTER next to Reset franchise (save-level actions together); opens a chooser modal → export/import panels. Finances is clean again. Cache `?v=20260823c`.

## 2026-08-23 (later 2) — iframe modal bug (user: reset did nothing, export invisible)
Root cause: the CONSOLE's game iframe sandbox lacked `allow-modals` → confirm/alert/prompt were SILENT NO-OPS in every game (reset's confirm died; extension confirms have been dead in the iframe all along). Fixes: (1) console `page.tsx` sandbox += allow-modals (helps all games); (2) Gridiron export/import now an in-page `backupModal` with a textarea + copy/apply + inline errors (prompt() also truncates multi-KB saves on some browsers — never use it for save codes); (3) Reset franchise = two-click arm pattern ("⚠️ CLICK AGAIN TO DELETE", 4s window) — no dialog dependency at all. Batteries green.

## 2026-08-23 (later) — Audio pile-up fix (user report: "too many sounds at once")
Cause: crowd.mp3 became the per-score cheer sample ON TOP of airhorns + the new gameday bed, with drive events every ~1.2s. Fix: `setDuck(f)` in sfx (cheer intensity + airHorn gain × duck); ticker sets duck 0.45 while its music bed plays (restored to 1 in both close handlers); gameday vol 0.2→0.14 (bowl 0.3→0.22); `updateMusic` now refuses to switch tracks while the ticker overlay is visible ("the ticker owns the speakers"). Batteries green.

## 2026-08-23 — THE BIG ONE: live decisions + deadline drama + storylines + Suno music
1. **🧠 LIVE COACH'S CALLS** (the ticker is now participatory): simGame gains optional `hooks` — when the USER's team trails by 1-9 in crunch time (lateGame, remaining≥2), the drive is MARKED (`log[].ask`) and the ticker PAUSES before revealing it: **GO FOR IT / TAKE THE POINTS / PLAY IT SAFE** (go = all-out td/to reshape + noPunt; fg = kick-bleed; safe = skip the trailing override entirely — punting stays live). Max 2 calls/game. Architecture: `rng.state()/setState` (new, additive) + `playWeek(..., hooks)` captures rng state + FULL two-roster snapshot (stats/injuries) before the user's game → `replayUserGame` reverts stats/standings/scores, re-sims from the same dice with `decisions{drive:choice}`, re-applies, redoes the weekly heal tick for those rosters. Pre-decision drives replay IDENTICALLY (battery-verified). genWeeklyNews/lastBox/weekly security moved POST-ticker so a flipped result flips everything. Skip abandons the call (auto-coach). **Batteries: hooks default null → engine paths byte-identical; sim battery now 2,995 (§7: mark context, prefix determinism, standings/score/gp conservation incl. bye weeks, replay determinism)**.
2. **🔥 TRADE DEADLINE DRAMA (weeks 7-9)**: `evalTrade(..., discount)` + `genAIOffer(..., opts{preferTeams, premium})` (defaults = old behavior). Buyers: offer rate 0.22→0.5, contenders (±2 record) preferred, premium 1.15-1.35, "🔥 DEADLINE:" news. Sellers (record ≤ -2): accept 20% under value; Trade Center gets a deadline banner + 🏷️ FIRE SALE shelf (vets 29+/expiring, ovr 74+, SHOP button pre-loads the trade UI). Week-6 heads-up news. (Hard week-9 deadline already existed.)
3. **📖 STORYLINES**: 💢 HOLDOUTS — season open, a GREEDY/MERCENARY star (ovr≥82) paid <60% of his ask has a 60% chance to demand a deal; banner on the schedule view: PAY (cap-checked) or LET HIM SIT (3 weeks via injuredWeeks). 🏈 FRANCHISE PLAYER — one tag, set from the player card (ovr≥78): 0.85× extension ask, holdout-immune, green card badge, news. 🕯️ RETIREMENT WATCH — up to 3 league legends (34+, hofScore≥200) flagged at season open.
4. **🎵 SUNO MUSIC**: user-generated mp3s (menu/gameday/bowl/draft/offseason/victory + crowd.mp3 which auto-worked via the existing loader). `playMusic/stopMusic` in sfx.mjs (autoplay-retry on first click, missing files fail silent, mute-integrated); app `updateMusic()` director: menu ↔ draft ↔ offseason, gameday/bowl beds under the ticker, victory fanfare after a championship (pendingVictoryMusic + lock).
- gm battery 17,543 ✓. Copies synced.

## 2026-08-23 — Personalities + save backup + GM legacy
1. **Contract personalities** (app-layer ONLY — engine contract math untouched, batteries hold): `personaOf(p)` hashes player id → 💰 GREEDY (ext ×1.25, FA ×1.15) · 🤝 LOYAL (ext ×0.90; extra ×0.85 on re-signs) · 💍 RING CHASER (reads your recent record via `myRecentWins`: ≥11 wins ×0.85, ≤5 ×1.18) · 🧳 MERCENARY (×1.12/×1.05) · 😐 STEADY. Applied via `askOf` in the FA market/re-sign tables + `userSignFA` charge + `extensionAsk`; icons in FA rows (tooltip blurbs), badge on the player card. Street FAs stay flat (already discounted vets). Deterministic — no save migration.
2. **💾 Franchise backup**: EXPORT (clipboard, prompt fallback) / IMPORT (validated paste → reload) buttons atop Finances.
3. **🏈 GM legacy line** above franchise history: seasons · titles · best record · average wins.
- Batteries green (2,985 + 17,543). Copies synced.

## 2026-08-22 — Yearbook + milestones + HOF plaques (season-narrative pass)
1. **📖 Season Yearbook** (`buildYearbook`, snapshotted at the offseason turn WHILE season stats are live, stored as `S.yearbook` + rendered in the offseason view): signature win / toughest loss / longest streak read from the schedule, team leaders (pass/rush/rec/defense, clickable), **🎓 rookie report card** (A–D grades by production score; "did not play" = —), your hardware + All-Pros.
2. **🎉 Milestone news** (`milestoneNews` weekly before `S.week++`): 4,000 pass yds · 30 pass TD · 1,000 rush · 1,000 rec · 10 sacks · 8 INTs — once per player per season (`p.mstone`, reset in startOffseasonPipeline), "— that's your guy!" for your roster.
3. **🏛️ HOF plaques** (`hofCard`): Hall of Fame names clickable → gold-trimmed career card (career statLine from the archived `totals`, games/seasons, HOF score, retirement season).
- Batteries green (2,985 + 17,543). Copies synced.

## 2026-08-22 — Player cards + Gridiron All-Pro Team
1. **Player cards everywhere**: click any dotted-underlined name (roster, leaders, FA market/street/expiring, awards, All-Pro) → `showPlayerCard` overlay: big ovr, team, attribute BARS (color-coded ≥88/≥75), contract, THIS SEASON + CAREER statlines (shared `statLine(pos, stats)` extracted from computeAwards — tolerant of missing keys for career totals), badges (★ ALL-PRO ×N / ROOKIE / INJURED Nw). Lookup via `findPlayerById` (league + FA pool; **draft prospects excluded on purpose** — the card would leak true ratings past scouting fog). `pn(p)` helper wraps names; `__gm.pcard/pcardByName/closePcard`.
2. **★ GRIDIRON ALL-PRO TEAM** (`computeAllPro` in gm.mjs): 9 spots (QB/RB/WR/TE/DL/LB/CB/S/K) by award-family scoring, locked at week 18 with the awards; winners get persistent `p.allPro` count (card badge). Awards Night gains a finale slide (roster list + "N OF YOURS MADE THE TEAM!"); offseason awards view lists it with clickable names.
- Batteries: sim 2,985 ✓ · gm **17,543** (6 new all-pro/statLine checks). Copies synced.

## 2026-08-22 — "Moments" pass (designer session): the game's payoff beats
1. **Player of the Game** (`playerOfTheGame` in app.mjs): best statline on the WINNING side (whole game on tie), award-family weighting, min score 40 or no honor. Gold ⭐ line atop the drive log at FINAL.
2. **Draft-pick reveal** (`showPickReveal`, user picks only): full-screen "THE PICK IS IN" card over the draft-stage art — round/pick, team, name, pos/age/scouted range/ceiling — with new `sfx.draftPick` (snare roll → horn + pop).
3. **Awards Night ceremony** (`runAwardsNight`): once per season when the offseason begins (guard `S.awardsCeremonySeason`), steps ROY → DPOY → OPOY → MVP (MVP last) over new `img/awards.png` (spotlit golden podium, navy curtains) with `sfx.fanfare`; "⭐ THAT'S YOUR GUY!" when the winner is yours. Offseason view's awards table unchanged (the ceremony is additive).
4. **THIS WEEK narrative lines**: 🏈 division rivalry tag, 😤 revenge game (they beat you earlier — week + score), 🔥/🧊 3+ game win/loss streaks. Flavor only, zero sim impact.
- CSS: `#pickReveal`/`#awardsNight` overlays + `.revealcard`/`.revealbtn`/`.potg`. Batteries green (2,985 + 17,537); copies synced.

## 2026-08-21 — Draft night + Gridiron Bowl scenes (approved follow-up)
- **Draft-day banner**: `viewDraft` header is now a `.draftbanner` div over `img/draft.png` (draft-night stage painting) with scrim + text-shadow — round/pick/on-the-clock line unchanged inside it.
- **Gridiron Bowl scene**: playoff `myGame` carries `bowl: P.stage === 3`; ticker scene picker puts `img/stadium_bowl.png` (fireworks + gold confetti championship stadium) first, plus a "🏆 THE GRIDIRON BOWL — neutral site" line atop the drive log (the Bowl has no weather line otherwise).
- Batteries green (2,985 + 17,537); copies synced.

## 2026-08-21 — Game-day atmosphere pass (Meshy art)
- **Weather-matched stadium backdrops**: 5 Meshy paintings in `img/` (stadium_{clear,snow,rain,cold,dome}.png) shown behind the ticker overlay. `runTicker` picks by `STADIUM.dome` + `myGame.weather.type` (snow/rain; cold+wind share the overcast scene; else clear) and sets a `linear-gradient(.82/.93) + url()` backgroundImage — flat-dark fallback if a file is missing. CSS: `#ticker` got background-size cover.
- **Trophy art**: `.champbox` (champion banner) now layers `img/trophy.png` (confetti trophy painting) under a scrim + text-shadow.
- No sim/gm logic touched; batteries green (2,985 + 17,537). Copies synced (~/GridironGM ↔ console gridiron-gm), pushed `5d465a2`. Deliberately did NOT art up tables/menus — user prefers systems-first UI; art is scoped to game-day + championship moments.

## 2026-07-22 — Autonomous improvement pass (3 features)
1. **Weather & stadium engine** (`sim.mjs`): STADIUM map (11 domes / 14 cold cities / rest mild). `gameWeather(seed, season, week, home)` is hash-deterministic — the THIS WEEK forecast IS the game's weather. Snow (pass −3.5, run +1, kick −10%, TO +1.5%), freezing, rain, wind; cold-city home teams get +1 run in snow/freeze ("built for it"). Ramps weeks 9→17; playoffs use week 18+stage; Gridiron Bowl is neutral/clear. Effects are symmetric so chalk holds. UI: forecast line + tooltip in THIS WEEK card, ❄️ icons on the schedule, conditions line atop the ticker. Season battery now runs weather-ON.
2. **Future draft picks in trades** (`gm.mjs`/`app.mjs`): `S.futurePicks` book; next-year R1–R7 tradeable at `FUTURE_DISCOUNT` 0.6× value. Trade Center has a "Next-year picks" row per side; AI offers sweeten with future 1s–3s when short (`genAIOffer` 5th param). `execTrade(..., futurePicks)` moves them; at `finishOffseason` the future book **conveys** and becomes `S.picks` (slot builder resolves `from` ownership unchanged). Save migration included.
3. **4th-down aggression dial** (`sim.mjs`/`app.mjs`): second gameplan slider (20–80%, Roster view). Riverboat converts punt probability into TDs AND turnovers-on-downs (ticker: "TURNOVER ON DOWNS — the gamble fails!", no INT charged); conservative punts/kicks more and protects the ball. Neutral 0.5 = zero sim change (batteries unaffected). AI coaches: AIR 0.58 / GROUND 0.46 / DEFENSE 0.42. Late-game situational logic still overrides.

Tests: sim battery 2,985 ✓ (new §5 weather + §6 aggression), gm battery 17,537 ✓ (future-pick value/exec/conveyance). No chalk retune needed.

**As of 2026-07-21.** Personal-use browser franchise sim (real NFL teams/players). Feature-complete through P4 + ~15 playtest-feedback rounds. Run: `cd ~/GridironGM && python3 -m http.server 8080` → localhost:8080. Tests: `node test/sim.test.mjs` (2,976 checks) + `node test/gm.test.mjs` (17,531 checks) — keep both green after ANY engine change (chalk/stat bands are regression-locked).

## Core sim engine (`src/sim.mjs`)
- Drive-based game sim, deterministic per seed. Chalky tuning (user pick): big favorites win 72–80% (EDGE_SCALE dial — ⚠️ every big data/logic change shifts it; recalibrate on the 4,000-game battery sample).
- **Field position**: turnovers hand the ball over AT THE SPOT; punts net ~38; missed FGs = spot of kick; TD drive length = actual field crossed; FG distance real (distance+kicker-based make prob).
- **End-game situational logic**: trailing = hurry-up, no punting down 4+ (go-for-it → convert or TO-on-downs), FG-hunting down 1–3; leading = conservative + clock-grind + **kneel-out** ("That's the ballgame", 56% of games). Clock stamped per-drive (hurry ×0.55, milk ×1.45).
- **2-pt conversions**: late game, classic chart (down 2/5/10/16, up 1/4/12), 48% success.
- **Safeties**: pinned ≤ own 8 → ~5.5% (+ vs live pass rush); 2 pts to defense + free-kick field position (~0.12/game).
- **Matchup engine** (`matchupEdges`): WR1 (speed/route) vs CB1 (coverage); top DL passRush vs WEAKEST starting OL passBlock. Capped effects (±2.6 rating pts) + star attribution (mismatch WR1 extra targets, mismatch rusher eats sack reps). Engineered mismatch = ~65% win rate, ~114 ypg for the WR; hard caps prevent cartoons (verified max game: ~200 rec yds, ≤6 sacks).
- Momentum, Q4 clutch variance, OT (points logged correctly), injuries (durability-weighted; +1 offset so short injuries really sit; heal weekly incl. per playoff round).
- Stat attribution coherence (battery-guarded): yards imply catches, TD catches are receptions, TD runs are carries; ~0.93 stat factor (penalties/incompletions).
- **QB mobility** (4th QB attr): generated INDEPENDENT of overall (pocket ~62; ~25 real dual-threats authored — Lamar 96, Daniels 93…). Mobile QBs take scramble share of rushing (Lamar season verified: ~4,200 pass + ~790 rush + rush TDs "TD scramble"), feed the offRun unit (Ground-scheme synergy).

## League / players (`src/players.mjs`, `src/data_*.mjs`)
- All 32 real teams + **809 authored real players** (~2025-26 rosters, Madden-style ovr; editable data file).
- **Position attributes are the real ratings** (OL passBlock/runBlock, RB spd/pow/hnd, etc.); overall is the blend; **teamUnits computes from attributes** → lineup/scheme choices matter (the 80-ovr run-mauler guard genuinely helps a run team).
- Manual **depth chart** (▲ promote; injury-independent order — injured starters return to their slot).
- Aging moves attrs WITH ovr (critical fix — sim reads attrs); dev leaps ≤25, positional decline curves, retirement, careers archived → **Hall of Fame** (threshold 320).

## GM layer (`src/gm.mjs`)
- Contracts (staggered 1–4yr → healthy rolling FA pools), 3 cap modes (strict $250M / soft +15% / none), payroll/dead money (cuts = 30% dead).
- **Free agency**: AI re-signs stars, then 3 market rounds (AI capped 1 hole-fill+1 upgrade per round — pool drains 217→~110, not to zero); leftovers become in-season **street FAs** (1-yr deals).
- **Draft**: 224-prospect classes with scouting fog + **~10 hidden sleepers** (true 76-88 hiding late) + ~7 busts (top-board frauds); pick trading with real slot conveyance ("via TEAM"); rookie-pool cap projection warning.
- **Scouting**: +2 pts/week (cap 24, start 8); 1 pt tightens range (re-centers on TRUTH — the sleeper-reveal moment), 2nd = exact + ceiling read; class browsable all season w/ position filters.
- **Trades**: full-roster picker, picks R1–7, AI valuation (age/upside/injury-discounted), depth-gutting guards both sides, **salary-shedding trades always legal** (cap-hell escape); **AI-initiated offers** (~22%/wk ≤ wk8, premium-priced, expiring).
- **Extensions**: expiring players extendable in-season (fixed seeded ask, 1.15 premium).
- **Coaches = team identity**: AIR/GROUND/DEFENSE/BALANCED schemes, 1–3★, roster-fit-scaled unit bonuses; hire market each offseason; AI teams play their schemes (pass-lean) and churn coaches.
- **Training focus** 🎯: click attrs on roster (max 3); applies at END of offseason (settable through FA/draft, incl. rookies); topbar chip + FA reminder so it can't be missed; ovr recomputes from attrs.

## Living world (`src/app.mjs`)
- Weekly **news feed** (blowouts/upsets/milestones/star injuries/trades/records/playoffs/champion).
- **Owner goals + job security** → firings (grace season 1) → take over a bottom-10 team.
- Awards (MVP/OPOY/DPOY/ROY) + **Records Book** — locked at week 18 (regular season only, playoff stats excluded).
- **Steppable playoffs**: one round per click, YOUR games on the ticker, live Playoff Picture (preview matchups w/ records + ⭐, scored results, 🎉/💔), champion banner FIRST in History view + news headline.
- Weekly **THIS WEEK card**: opponent units, coach scheme, gameplan hint + 🔥/⚠️ **matchup intel** both directions.
- Gameplan **pass-lean slider** (30–75%) feeding the sim.
- Leaders view with **NFL/NFC/AFC filters**; per-game **box scores** (carries/ypc included) via ticker button + nav.

## Presentation
- Ticker ~30s, clock + quarter, scorer names, SHORT FIELD/backed-up/HURRY-UP/grinding-clock tags, kneel-outs, safety calls, 2-pt callouts.
- Procedural WebAudio SFX: tackle thud (punt/kneel), boot+flight (FG, roar/groan), catch-smack vs footsteps+smash (pass/run TD), whistle (TO/safety), **air horns** on scores, vocal-chorus crowd (⚠️ noise-based crowds failed twice: white=static, brown=wind — pitched voices only), optional `crowd.mp3` auto-detect, 🔊/🔇.
- Real logos (ESPN CDN), team-color topbar, zebra tables, clickable (?) tooltips, onboarding card.
- **NFL-formula schedule**: 6 div (only repeats) + 4 rotating same-conf + 3 other same-conf + 4 rotating cross-conf; zero non-division repeats, zero back-to-back rematches (whole-week-reorder spreader).

## Parked ideas
Pro Bowl, save slots/export, deeper glossary, per-quarter box lines, multi-team trades, future-year picks.

## 2026-08-26 — Balance audit + negotiating moods
- NEW test/balance.probe.mjs (30 checks): draft-class health (size/quartiles/sleepers/busts/fog/late gems/scout reveals), power-rankings predictiveness (5-season Spearman 0.751, top5→top10 4.7/5), trade fairness (boundary, seller discount, AI-offer premium spread), draft-day AI behavior (32/32 top-of-board), mood band characterization.
- NEW trade negotiating moods (app.mjs only, engines untouched): each partner's front office prices trades 0.90x–1.12x per week, seeded on seed+partner+season+week (no reroll-scumming). 🔥 motivated / 😐 by-the-book / 💎 premium shown next to the partner picker; verdicts explain mood. ~13% of partner-weeks are true steal windows — shop around or wait a week.
- Probe fix: aiPick returns a board INDEX (caller splices) — earlier probe misread it as a player.
- Batteries green: sim 3,000 / gm 17,543. Cache bump ?v=20260826b (both copies synced).

## 2026-08-26 (later) — League probe (audit round 2)
- NEW test/league.probe.mjs (44 checks): game realism (scoring/home-field/OT/margins), season stat realism (schedule shape, leader bands, W-L bookkeeping), injuries (volume/heal-cap/rehab), playoff integrity (seeding rules, champion quality over 12 seasons), awards/All-Pro sanity, and a 10-season league-drift run through the REAL offseason pipeline (talent/age stability, cap legality, retirement flow, draft absorption, save-size growth, records, HOF). All pass; no game-code changes needed.

## 2026-08-26 (later) — BLITZ DIAL: defensive identity
- NEW "Blitz rate" gameplan slider (20-80%, roster view, next to pass lean / 4th-down aggression). 50% = the old base four-man rush, bit-for-bit. High: more sacks + forced turnovers, and sacks funnel to your best-Blz LBs — but a cool veteran QB (Dec rating) punishes over-blitzing with chunk TDs. Low = bend-don't-break: fewer big plays traded both ways. The payoff scales with YOUR blitzers (LB Blz + DL Rush), so a "blitzing team" is now a real roster build.
- AI defenses play their coach's identity: Defense First schemes blitz at 62%, Ground teams sit back at 46%.
- Engine changes are draw-count-neutral (probability shifts only) — replay determinism for Coach's Calls unaffected. sim battery now 3,006 (new §9: legacy-exact at 50%, +15% sacks when hot, INTs up, points-allowed cost vs bend, LB sack-share up ≥8pts).

## 2026-08-26 (later) — Draft-day trades + identity strip + playoff picture
- 📞 DRAFT-DAY TRADE-DOWN OFFERS: in rounds 1-4, rivals coveting the board's top name sometimes call to trade up into your slot — you get their later pick in the round PLUS an extra later-round pick. Deterministic per slot (seeded hash — leaving the screen can't reroll it); offer banner with ACCEPT/STAY PUT; deal logged in draft ticker + news.
- 🏷 TEAM IDENTITY STRIP (roster view): coach scheme + star quality, live roster-fit %, what to build to raise it, and your Blitz unit number (LB Blz + DL Rush) so the blitz dial's payoff is visible while you build.
- 👑 PLAYOFF PICTURE (standings, week 6+): live 7-seed table per conference "if the season ended today", division champs marked, bye noted, first-team-out row; your team highlighted.
- All app-layer; batteries untouched at 3,006 / 17,543. Cache ?v=20260826d.

## 2026-08-26 (later) — Rival GM personalities + award races
- 🧑‍💼 RIVAL GM ARCHETYPES: every AI front office has a persistent, seeded personality shown in the Trade Center — 🏆 win-now (pays up for proven vets), 🌱 rebuilder (covets picks + U25 players), 🧮 cap hawk (prices trades by salary direction), 🎲 gambler (weekly moods swing harder). The archetype shifts the acceptance threshold ±15% based on WHAT you're offering, stacking with weekly mood and deadline fire sales — so shopping the right package to the right buyer is now real strategy. Verdicts explain it.
- 🏅 AWARD RACES: from week 4, League Leaders shows the live MVP/OPOY/DPOY/ROY leaders.
- App-layer only; batteries 3,006 / 17,543 green. Cache ?v=20260826e.

## 2026-12-14 — Front door + phone layout + Coach's Call sound
Why: about 30 outside players so far; 18 left within 7 minutes while those who got past the opening stayed for hours. First-run walkthrough found a broken phone layout, a bare team grid, and a hidden error on every Coach's Call.
- 🚪 FRONT DOOR (no franchise yet): stadium title art, one-line pitch, big QUICK START, fact chips, then all 32 teams grouped AFC/NFC > division. Team colours are a stripe, never the text (dark-on-dark abbreviations were unreadable for NO/CAR/PIT/TB/ATL). Menu and top bar are hidden until a team exists (`body.door`; NOT `.pick`, which is the old team-button class). "Saved franchises" / "Restore a backup" links sit under the grid.
- 📱 PHONE LAYOUT (`@media (max-width: 760px)`, first ever): bottom tab bar `#mnav` (Schedule / Roster / Standings / News / More); More slides the full menu up as a sheet (`body.navopen`); header wraps to team line + full-width ADVANCE button; tables scroll sideways inside themselves so the page never does; compact scoreboard, field and Coach's Call. Tab bar sits under the live-game overlay (z-index 8 < ticker 10).
- 🔔 `sfx.count()` did not exist: every Coach's Call threw after drawing its box (call still worked, no sound). Added a two-ping alert.
- NEW test/browser.front.mjs (67 checks at 390 / 320 / 1280 wide: front door, no clipped team names, Quick Start, no sideways scroll on any of the 12 screens, tab bar + More sheet, and every `sfx.x()` the app calls exists). Needs a local server on :8098 and puppeteer-core (PPT_DIR).
- App/layout only; batteries 3,026 / 18,709 green. Cache ?v=20261214a.
- Not done (offered, user picked 1/2/4 only): guided first week after game one; drop-off funnel tracking.
- 2026-12-14 Coach's Call audit (user got a TD after TAKE THE POINTS). NEW test/calls.probe.mjs (13 checks; replays ~4,000 call moments with every choice on the same dice). No mechanical bug: calls land on the right drive, nothing before a call changes, odds match the buttons (2-pt 48.7%, XP 96.9%, onside 17.4%, ice 83% -> 66% makes). But the crunch-time call is asked at the START of the drive and only tilts it: GO = TD 35 / TO 49 / never punts; TAKE THE POINTS = FG try 26 / TD 22 / punt 35 / TO 17; PLAY IT SAFE = punt 57 / TD 18 / FG try 13. Wording reads like a 4th-down kick decision. Also seen: PLAY IT SAFE ("punt") offered with the ball at the opponent's 12; "crunch time" asked in Q3 with 6 possessions left. Open: user to choose between rewording and a true 4th-down call.

## 2026-12-14 (later) — REAL 4TH-DOWN CALLS + the moment after every call
User: "I selected take the points which I thought meant field goal, then I got a TD" -> chose the engine change; "these should be big and important plays... show the results after the decisions".
- 🏈 4TH-DOWN CALL is now asked when the user's drive has ACTUALLY STALLED (4th quarter, score between down 9 and up 3), with the real spot and distance: GO FOR IT / KICK THE FIELD GOAL / PUNT. What you pick is what happens: a kick always kicks from that spot, a punt always punts, going for it is one snap (70% on 4th & 1 down to 39% on 4th & 6); a conversion keeps the drive alive (TD more likely the closer you are, else a later kick or punt), a stop hands them the ball right there. Buttons show the true odds (probe: kicks 77.5% made vs 77.5% shown; conversions 54.6% vs 54.5%). Kick only offered within the kicker's range +6 yds; punt not offered past the opponent's 35 or on a last chance while behind; no ask if there is only one option.
- Engine (sim.mjs): old drive-start "go / fg / safe" tilt removed; `fourthDown(spot)` hooks every stall branch; `scoreTD()` / `turnoverOnDowns()` / `fgMakeP()` factored out with identical draw order. Undecided moments use no dice and change nothing (probe: same score with hooks off), so the batteries and chalk are untouched: sim 3,026 / gm 18,709 green. Log rows carry `fourth: {call, spot, toGo, dist, good, pin}`.
- 🎬 THE MOMENT (all four call types): after a pick the box says what is happening ("The kicking unit is on. 54 yards — the kick is up…"), holds 1.5 s, then shows the result big in green or red (IT'S GOOD! / NO GOOD! / FIRST DOWN! / STOPPED! / TWO POINTS — GOOD! / RECOVERED! / HE MISSED IT!) as the drive's row and sounds land. Ball marker moves to the 4th-down spot while you decide. Skip still abandons a pending call.
- Onside-kick offers limited to the last three possessions (they were asked with most of a quarter left and used up one of the two calls per game).
- test/calls.probe.mjs now 18 checks (literal kick / punt / go, spot handover, odds calibration, marking changes nothing). Cache ?v=20261214b.
- User report: "it said they are lining up for a 50 yard field goal but it was like a 42 yard field goal". Could not reproduce a real mismatch (655 calls replayed through playWeek + replayUserGame incl. 31 ice asks: announced distance always equals the kick; probe check added, 19 checks). Likely cause: the row read "42 yd drive, Field goal is GOOD — Folk, 50-yd attempt" (drive length first). Row now reads "42 yd drive, 50-yard field goal is GOOD — Folk". If it recurs, get the exact row text. Cache ?v=20261214c.

## 2026-12-14 (later) — 💬 Player feedback
- "💬 Send feedback" in the menu (and under the team grid on the front door): Bug / Idea / Other + up to 1,000 characters. Sends JSON to the site's new `/api/feedback` with game version (from app.mjs `?v=`), screen size and season/week/screen. Typed text is never written back into the page as HTML. 20 s gap between sends on the client; the server holds the real limits.
- Site side (console repo, not this folder): `src/lib/feedback.ts` (pure filter, `node scripts/feedback.test.mjs` 19 hostile-input checks), `src/app/api/feedback/route.ts` (same-site only, 3 per 10 min + 10 per day per visitor, 300 per day site-wide, newest 500 kept, no address stored), owner-only inbox at `/feedback` (same key as /stats).
- test/browser.front.mjs now 75 checks (form with a stand-in server, markup typed into the box is not run). Cache ?v=20261214d. NOTE: any other game can use the same endpoint by posting its own gameId.

## 2026-12-18 — 💬 Season card asks "what would you change?"
Why: the feedback inbox had zero player messages in its first 4 days (only 2 visits ever reached the form). The season card is the one screen every player who finishes a season sees.
- Season card (end of season, History, fired screen) gets a quiet link under the share buttons: "💬 One season down. What would you change about this game?" It opens the feedback form on top of the card, set to 💡 Idea, with its own title/prompt; the message's context says "season card" so these can be told apart in the inbox.
- `showFeedback()` now takes `{ kind, title, lead, placeholder, tag }` (all optional; the menu and front-door buttons are unchanged).
- test/browser.front.mjs now 79 checks (ask is on the card and fits a phone, form opens on top as Idea, message sent with the season-card tag, card still there after sending). WSL note: Chrome needs libasound (`apt-get download libasound2t64`, `dpkg -x`, LD_LIBRARY_PATH). Cache ?v=20261218a.

## 2026-12-18 (later) — 🎚 DIFFICULTY + 🤝 SMARTER TRADES + 🛡 DEFENSIVE FOCUS + 🧠 HALFTIME CALL
Why: user asked for more fun through "more strategy or better trades or difficulty levels" and took all three. Everything is off by default in the engine: a strategy with no `edge`/`focus` and no halftime decision plays bit-for-bit the old game (sim 3,026 / gm 18,709 unchanged, no retune needed).
- 🎚 DIFFICULTY: Rookie / Pro / Legend. Front door radio (Pro preselected; Quick Start = Pro), changeable under Finances. `DIFFS` table in app.mjs: `edge` +2/0/-2 on all four of the user's units (sim reads `strategy.edge`; measured 9.7 / 8.5 / 7.3 wins for an average team), `trade` 0.93/1/1.08 on what rivals demand, `offer` 1.06/1/0.94 on what they bid, `fog` 0.5/1/1.5 on the OC and DC reads, `sec` 0.6/1/1.35 on security LOSSES, `scout` 3/2/1 points a week, `mult` 0.75/1/1.5 on Dynasty Score. History rows store `diff` = the EASIEST level used that season (`S.diffLow`), so dipping down mid-season cannot be hidden. Old saves load as Pro.
- 🤝 TRADES: `teamNeeds()` / `tradeFit()` in gm.mjs (need = last starting spot under 75; fills a need and starts = up to +25%, depth = -10%). `evalTrade(..., opts.needs)` prices the user's players by fit (opt-in: batteries call it without). Trade Center shows "They need:" and marks the user's players that are worth more to this partner (🎯). COUNTER-OFFERS: `judgeTrade()` (pure, factored out of tradePropose) + `findCounter()`: on a value shortfall the partner names the smallest single add (pick, next-year pick or player, capped at ~2.5x the gap) or one of his own assets to drop; every candidate is re-judged so a counter always closes. TRADE BLOCK: 📣 button on each of your players (max 3), `genBlockOffers()` gives up to three bids from teams he would start for (70-90% of book x fit x difficulty x 1.08 in deadline weeks; measured 103% of book from teams that need the position, 83% from the rest), seeded on season/week/FA round so a second look cannot reroll. `takeOffer()` now carries out both phone-call offers and block bids. Mid-draft, bids are players and next-year picks only.
- 🛡 DEFENSIVE FOCUS: `strategy.focus` none / wr1 / qb / run. `focusShift()` in sim.mjs shifts the OTHER offense's pass and run units before the AI play-caller reads the matchup (no dice): wr1 scales with the drop-off from their WR1 to WR2 (others see single coverage), qb with QB mobility over 70 (costs a man in coverage), run is a flat trade. `TUNE.FOCUS_SCALE` 1.6. Doubled WR1s get fewer targets, spied QBs scramble less (same draw count). Select on My Roster; 🛡 DC's read on This Week (`defenseRead()`), fogged by coach stars and difficulty, with USE. Measured: best answer by matchup none 25% / wr1 37% / qb 31% / run 6%; right call -0.5 points allowed (+0.3 wins a season), wrong call +0.3 allowed.
- 🧠 HALFTIME ADJUSTMENT: new Coach's Call type `half`, asked on the first second-half drive when the user is tied or behind by up to 24. open (`TUNE.OPEN_TD` 1.20 / `OPEN_TO` 1.60 on your drives), house (`HOUSE_TO` 0.45 x blitz-talent factor 0.4-1.6 more takeaways, `HOUSE_TD` 1.06 more TDs allowed; the button shows your blitz unit), mix (lean jumps to `bestLean`), stay. Undecided or stay = no dice, same game. Does not count against the two crunch-time calls. Measured (12,000 games): open +0.6 win pts when behind, -1.8 when tied; house pays with 81+ blitzers, costs under 76; nothing is a must-pick.
- NEW test/depth.probe.mjs (19 checks: difficulty worth, focus picked per opponent, base defense = old game, needs, block bids real/legal/repeatable). test/calls.probe.mjs now 27 checks (halftime section; `OPEN_TO=1.5 node test/calls.probe.mjs` style env overrides for tuning). test/browser.front.mjs now 119 checks (new "depth" pass at desktop and phone widths: difficulty at the door and in Finances, DC's read, counter accepted, block bids stable and accepted, block max 3, halftime call shown, announced and not repeated).
- Tuning notes for next time: in this league pass edges dwarf run edges, so anything that gives up pass coverage is expensive and "stack the box" is rarely right; the first cut of "double WR1" was right 94% of the time until it keyed on the WR1-to-WR2 drop-off. Cache ?v=20261218b.
- 🐛 QUICK START ON A BYE (old bug, found by a flaky browser check): 5.8% of schedules give a team a Week 1 bye, so 1 Quick Start in 17 promised "kick off Week 1 right now" and showed no game at all. quickStart() now redraws the franchise until Week 1 has an opponent. Checked: 40 Quick Starts in a row all reach the live game.

## 2026-12-18 (night) — Bug sweep of the day's features
User asked for one more check. Line-by-line review of the diff plus a new soak bot.
- 🐛 A trade-block bid (and a phone-call offer) could be accepted even when it left YOUR depth chart below a position minimum (shop your only kicker, accept). Trades you propose already refused that; `takeOffer()` now applies the same `legalAfterLoss` rule with a plain message.
- Tidy: taking a new job after being fired reset the gameplan to a bare `{ passLean }` and kept the old team's trade block ids. Now a full default gameplan and an empty block (no visible bug: both were filtered or defaulted downstream).
- NEW test/browser.soak.mjs: 3 difficulties x 2-3 seasons each, about 60 halftime calls, 70 crunch-time calls, 20 counters and 40 accepted bids per run. Clean: no page errors, never stuck, league totals add up, rosters never over 60, every season row carries its difficulty.
- Also checked by hand script: a save from before today (no diff / block / focus, history rows without diff) loads as Pro, keeps its Dynasty Score, and plays on; fired -> new job renders every screen and keeps the difficulty.
- Cache ?v=20261218c.
