# Stillwater
Calm first-person fishing with tense fights. Started 2027-01-01. **Not published, not in games.ts.** Owner's picks: relaxing world, real skill, good graphics, not arcade-like.

**The plan:** (1) one lake and a catch that feels good: DONE. (2) Your own lake: each catch is sell it or stock it; visitors pay to fish, rarer and bigger fish bring more of them; they never remove your fish for good: DONE. (3) River, gear, tutorial, bigger lake: built, waiting for playtest. (4) more places (stream, swamp, ice, ocean, cave), 100+ fish, one legend per place.

## How it plays
- Cast: aim, hold, a ring runs out over the water and back, let go. In front of a fish = it notices; on top of it = it flees.
- Bite: small dips are nibbles (striking then scares it), bobber under = strike. Faster strike = fish starts more tired.
- Fight (`src/fight.mjs`, v2 after the owner said fights "could be more fun", 2027-01-01): every move has its own answer, and a right answer opens the fish up for a big pull ("Now!"; within .42 s = Perfect, which also mends the line). Run: let go and pull the other way until it turns. Dive: short pulls. Jump: let go in the air, pull as it lands. Rest: reel. Bass, carp, catfish, pike and the legend may run for a dead tree (`SNAGS`); pike, trout, bass and the legend may double back. Heaves do the tiring: `stam` is about how many it takes.
- The ring beside the fish: pull on top, progress of your answer below, its strength under that. Words show for the first 8 landed fish.
- Baits: worm, bread, minnow (tap to dart). Time of day decides what feeds. 7 fish plus Old Moonjaw (night). Rare colours golden, pearl, midnight (about 1 in 41 altogether).
- Every catch is kept in the save (`catches`, last 400) with size, colour and seed.

## Files
`data` fish and odds, `lake` fish behaviour, `fight` rules (these three are pure and tested), `sky`, `water` (mirror + fish shapes drawn in the shader), `world` scenery, `fishmodel` bodies and painted skins, `rod`, `audio` (all synthesised), `main`. three.js 0.169 is in `vendor/`. `bait` small bait models photographed for the buttons. Everything is code-made: no Meshy, no image files.
Save key `stillwater_save_v1`. `?q=high|mid|low` fixes picture quality (otherwise drops by itself when slow), `?touch` forces touch layout.

## Tests
`node test/fight.test.mjs 300` (pretend players of different skill), `node test/lake.test.mjs`. `test/bot.js`: paste into the page, `__bot()` plays with real mouse events. `window.__sw` exposes the game.
Syntax: `node --input-type=module --check < file`.
Look at it on the real graphics card: Windows Chrome headless with `--remote-debugging-port`, driven from WSL with playwright-core `connectOverCDP`.

## Open
Owner, first playtest: casting feels good, bite wait good, loves the fish shadows and water. Asked for better fights, background and bait icons: done, needs a second playtest. Sound not judged yet. No music. Not tested on a real phone or a weak computer.

Testing note: run one browser page at a time when it matters; several heavy pages side by side can stall each other.

## My lake (step 2, built 2027-01-01)
- After each catch: sell it, or put it in your lake (full lake = swap with the least valuable, which is sold). `save.hand` holds the fish until the choice; if the page closes first it is sold on the next load.
- Rules in `src/park.mjs` (pure, `test/park.test.mjs` plays hours of it): income = visitors x fee, both from `appeal` (value, falling for repeats of a kind, +7% per extra kind, +5% per rare color). Four improvements of four steps: lake size, docks, nice things, sign. Simulated play buys the first after about 9 minutes and the last just under 5 hours.
- Income runs while you fish. Away from the game: 12% of the rate, at most 4 hours' worth.
- `src/parkview.mjs`: own scene, built on the first visit. Ground, piers and props are rebuilt on each purchase; woods stay. Clear water (`clear` in water.mjs) so the real fish models show, drawn larger than life. Visitors walk in from the lane, and one of your fish swims to their bobber before each payout. Tap a fish to follow it.
- Owner after the second playtest: fight challenge "pretty good", but it is confusing what to do and they are not sure they love the mechanic. Do NOT change it yet; they want to learn it more. A TUTORIAL is wanted eventually.

## Step 3, built 2027-01-01 (owner: "Do all 3")
**River.** `SPOTS` in `data.mjs` (zones, snags, baits, `flow`, legal water). Cutbank River costs $600 on the Map. The current moves the bait inside `Lake.step`; a fish within 1.5 m rides the same water, otherwise one chasing from upstream never catches up. Eight kinds: chub, brook, smallmouth, grayling, brown, walleye, salmon, legend Ironback (4 to 9 AM, worm). Fly bait replaces bread there. Scenery `river.mjs` (also exports `waterfall`, used at My Lake). `main.mjs` `travel(id)` builds a place on the first visit and moves sky, camera, rod and ring into its scene; `goSpot` is that plus the fade.
**Gear.** `gear.mjs`: rod (reach, turns fish), reel (big pulls), line (fraying, strength), four steps each. It only changes numbers given to the fight; the fight rules are untouched. Check with `node test/fight.test.mjs 200 gear`: holding the button blindly still fails with the best gear.
**Lake further.** `park.mjs`: `BUILDS` (falls, island, bridge needs island, lodge; +10% pay each), `DECOR` (+2% each, first 12; at most 40), `grow`, `breed`, guest requests (`ask`), all through `tick()` every 5 s of play. Away: growth at half speed and at most one young. Decorations store angle and distance from the shore, so they stay put when the lake grows. Selling one returns half.
**Lesson.** `STEPS` and `teach*` in `main.mjs`. Seven steps, each waits for "Try it". It sets the fish's next move and keeps it from being lost; the fight itself is the normal one. Starts by itself for a new player; replay from the title or the Map. `test/bot.js` casts upstream at the river.
**Bug hunt, same day.** A fresh validator agent reported 15 findings; all fixed and replayed (lesson freezing after 11 AM and having no way out mid-step, double click buying two levels, clicks on the hills placing things elsewhere, builds landing on decorations, graphics memory, quality dropping after tab switches, damaged saves, layouts). `settle()` in `parkview.mjs` moves decorations aside after a build. Lesson steps move on by themselves after 40 s. Not checked: sound by ear, real phone or tablet, Safari, Firefox, two tabs on one save.

**Visitors (third playtest: "very low quality").** Now the six Millbrook characters, slimmed by `tools/slim_people.mjs` to 7,500 triangles with a second look each (`people/`, 4.1 MB, fetched after the game has started; without them the lake still works). `folk.mjs` poses them bone by bone: walking, or both hands on the rod. Tap a visitor to look closer. Special guests carry a golden rod. Owner says the lessons are good and helped a lot.

**Devices (owner decided):** PC and tablets. A phone (touch, short side under 600 px) gets a note with "Play anyway" once. No more work on phone layouts.

**First critic review (2027-01-01): 7/10 from all four.** See `docs/reviews/2027-01-01.md` for what was fixed and what waits on the owner (the lake's money, trophy fights).

**Money, second pass (owner agreed 2027-01-01).** `market.mjs`: after the third catch a buyer turns up, wants 1 to 3 freshly caught fish of one kind, pays 4 or 5 times the price plus 1.5 minutes of lake income, stays 20 minutes of play, and another comes 2.5 minutes after. Fish already in the lake do not count. With a buyer waiting, the catch card marks neither button. `NICE` (Nice things), `BUILDS.pays` (multiplies all income) and `DECOR.pays` (halved for each repeat) set the rest. `test/park.test.mjs` plays nine hours; retune with it.

**Visitors and pond sound (2027-01-01, owner's notes).** The Millbrook villagers looked dated, so visitors are now twelve people in modern clothes from Microsoft's Rocketbox library (MIT: keep `people/LICENSE.md` in the folder). `tools/people.mjs` converts them: 6,000 triangles, one picture each, 3.5 MB for all; its header says how to run it. Children hold the rod lower (`kid` in `folk.mjs`) and never keep the stall. At your own lake the lapping waves are off (`audio.place('pond')`): birds, crickets, a drip now and then, and a soft waterfall once it is built.

**No music; nature instead (owner agreed 2027-01-01).** `src/nature.mjs`: thirteen calls made in code (a bullfrog and a dragonfly were removed: the owner heard a vibrating phone), each with a rate per minute for dawn, day, dusk and night and for lake, river and pond (`WHO`), loudness in `LOUD`, panned left to right, farther ones duller with an echo off the hills. Steady sounds: wind, leaves, crickets, river. Random splashes, drips and geese never play while a line is out or a fight is on; everything drops to under half in a fight. Sound pauses when the tab is hidden. On the big lake a jumping fish also makes a real ring. `tools/sounds.html` plays each sound by itself; `test/nature.test.mjs` checks the schedule. Nobody but the owner has heard it.

Water (owner's call): soft laps with quiet between at Stillwater, rushing water at the river, no waves at the pond. The steady wave sound is kept for a future bigger lake: `audio.place('big')`.

**Fishing sounds (owner, 2027-01-01: rework all but the reel clicks).** `src/foley.mjs`: everything is water, rod, line or reel, plus a brass bell on the rod tip (bite, trophy) and a wooden thumb piano for good news, all in one scale. No buzzes or falling low thumps: the owner hears a vibrating phone or a punch. Loudness and echo in `MIX`. `audio.click()` is the liked reel click: do not change it. The line-stretch warning is a rising, singing hiss (`audio.strain`). `tools/sounds.html` numbers all 24 so the owner can answer by number; keep it in step with `main.mjs`.

**Cover:** the owner's own painting since 2027-01-01 (`cover.png`); it replaced a render made with `tools/cover_*.mjs`.

## Record boards (2027-01-01)
- The site's Leaderboard page has a Stillwater tab: top 5 of each of the 16 fish, all time and this week (Monday, US Eastern), plus the top angler. Owner's choice: other players' fish are NOT shown in the game; the Fish book shows only your own biggest of each.
- `src/records.mjs` sends each landed fish; unsent ones wait in `save.out`. Site side: `src/app/api/stillwater/route.ts`, `src/lib/stillwaterRecords.ts` (fish list + weight limits), `src/app/StillwaterRecords.tsx`, pictures in `fish/`.
- New or resized fish: update the list in `stillwaterRecords.ts`; `node --experimental-strip-types test/records.test.mjs` fails if they differ.
- Only the landed weight counts (fish grown in your own lake do not). Ties go to the earlier catch.

## Something new each day, and more for your lake (2027-01-01, owner picked 1 and 3; a big lake with a boat comes later)
- `src/daily.mjs` (rules, `test/daily.test.mjs`): the date picks a fish of the day (bites at any hour, more of them about, sells for double, also on top of a buyer) and three goals, the same for everyone with the same water. Goals pay at once, all three give a keepsake: eight of them (`KEEPS` in `park.mjs`), then money. The day turns at the player's own midnight. No streaks, nothing lost by skipping. The lesson fish does not count. Hidden until the first fish is landed.
- Shown in the Today button and panel, and one line on the title screen. Goals finished during a catch are cheered after the card closes (`cheer()`).
- Lake name (20 letters) on the sign and as the heading. Saved only in the browser.
- Trophy board (`hang()` in `parkview.mjs`): your biggest of a kind from the Fish book, three places, six with the lodge. It copies the record, so no fish is used up, and a new record replaces the old one. Each adds 1 to 5% to what visitors pay, a legend 8%.
- Wishes of guests: added trophy, three of a kind, a decoration, and the trophy board to the three that were there.
- Buyers (owner, after selling 3 bass in a row: too much money): the 1.5 minutes of lake income is now paid once, with the last fish of an order, not with every fish.

## Baits that matter, shadows you can read, tips that stay (2027-01-01, owner asked for all three)
- The shadow is a real fish, chosen before the cast. Bait only decides whether it comes. Each fish makes up its mind once a cast (`tempted()` in `data.mjs`), instead of rolling every moment, which made every bait work on everything.
- Worm: nearly anything, slowly; kinds that prefer something else refuse it as they grow. Bread: carp and bluegill, from further off. Minnow: hunters, the big ones most; tap to dart. Fly: trout and grayling, only while it drifts. Who likes it is written on each button. Legends are exempt from the size rule.
- Shadows use each kind's own outline (`shadowShapes()` in `fishmodel.mjs`, a small texture read by the water), just as soft as before.
- The words by the ring stay on for good; the Tips button at the top turns them off. The long sentences at the bottom still stop after the first fish.

## Bluestone Quarry (third place, built 2027-01-01, owner's pick over a golf course and a park)
- `src/quarry.mjs` scenery (benches cut in pale stone, drowned crane, truck on the haul road, foreman's hut, spring, swallows by day); `quarryOut`, `quarryDepth`, `PIT` (14 m) in `data.mjs`. $2,500 on the Map. Eight kinds: crappie, cisco, koi, striped bass, char, lake trout, burbot, and the Old Foreman (legend, in the truck, at night).
- New here: depth. Each kind has `deep:[from, to]`. The bait sinks at 1.3 m/s (`SINK`); a click stops it, holding reels in and lifts it. A fish only cares within 2 m (`REACH`) of its own depth, and hardly at all while the bait goes past. Stopping beside the fish: 89% bites, near the top 28%, on the floor 49%. Casting, strike and fight are unchanged.
- Shadows get fainter and softer with depth. The gauge on the right shows the bait, the floor and fish within 5.5 m.
- Sounds: the same birds, fewer, with owls and drips. No new steady sound, no loon, no laps.
- Later ideas: golf course pond (lost balls to hook), ice fishing.

## Rare color page (2027-01-01, owner said yes)
- Fish book has two pages: Your biggest, and Rare colors: 21 kinds (no legends) x golden, pearl, midnight = 63. Rules in `park.mjs` (`found`, `rareCount`, `statues`, `tally`), tested in `test/rare.test.mjs`. It reads `book[kind].colors`, so older finds are already there.
- Fish born in the lake count. All three colors of a kind give a golden statue, listed under Build, placed like a keepsake (id `gold_<kind>`, +4%). Owning one is worked out from the book, not saved.

## Named fish, failed starts, play page pictures (2027-01-01, from an outside review; owner picked these three)
- **Names and stories.** Each lake fish keeps `kg0` (first weight), `since`, `kids`, optional `name` (18 letters), and `late` if it was there before stories existed (then the page says "First weighed"). `Pk.enroll` keeps these clean, called on load, growth and every save. Sheet `one`, opened from My fish or after tapping a fish. A named fish is never the one swapped out of a full lake unless all have names.
- **Failed start.** Plain script in `index.html` (`#oops`): no 3D, a file that did not load, or over 25 s. `main.mjs` calls `__ready()` once the first picture is drawn; later errors never cover the game.
- **Play page.** `shots/*.webp` (1600x900), listed in `src/lib/gameShots.ts`. Retake them when the look changes.
- Turned down: frenzies, tournaments, celebrity anglers, more colors per fish, wind on casts. Weather (light rain, fog) is a good later job.

## The Stillwater Gazette (2027-01-01, owner's idea: show the lake gaining popularity)
- Rules in `src/gazette.mjs` (pure, `test/gazette.test.mjs`), page `#paper` in `main.mjs` (`paper()` prints, `openPaper()` shows). Saved in `save.news`; best title in `save.lake.fame`.
- **Popularity** counts only what is in and around the lake (kinds, size, rare colors, legends, upgrades, builds, decorations, trophies, wishes granted), so time away never lowers it. Selling can. A title is never lost.
- **Titles:** Quiet Pond 0, Local Secret 90 ($150), Town Favorite 240 ($500), Talk of the Valley 480 ($1,500), Famous Lake 780 ($5,000). Each puts its name on the sign, strings a banner, and prints an extra.
- **One issue a real day**, first one when the lake has a fish. Only real news, biggest first (`w`), one story per kind of fish; no news is "A Quiet Day on the Water". Letters name one thing that would help now. Twelve issues and 14 days of the chart are kept.
- Next idea, not built: more people strolling the path as titles rise.
- **Bug check (2027-01-01, before publishing):** births while away are told first; the depth gauge hides at My lake; no new buyer while a fish is on the card; income is worked out again every 5 s; decoration buttons stay off at the limit of 40; the camera leaves the trophy board however it is closed; a legend is "real" only once in the paper; a double click no longer sends a visitor away; a new title waits while a decoration is being placed.

## Light rain and fog (2027-01-01, owner asked)
- `src/weather.mjs` (pure rules, `test/weather.test.mjs`, and the falling drops). Clear about two thirds of the time; spells of 3.5 to 6 minutes with 7 to 12 clear between. It runs on the game clock (`PER_HOUR`), so skipping ahead moves it along. None in the lesson or before the third catch. Saved in `save.weather`; strength now in `WX` (sky.mjs), eased over ~6 s, shared by every place and My lake.
- **Rain:** fish notice a bait sooner (`lake.rain`) and a splash scares them from less far. Ripples in the water shader. **Fog:** a new fish is 3 times as likely to have a rare color (`LUCK`), only for fish that arrive while it is foggy.
- Casting, strike and fight are untouched. Sound: many small drops over a faint hush, steady on purpose (a swell sounds like waves); birds and crickets go quieter.
- Owner: "the fog is not really noticable". Now about twice as thick, the mountains vanish in it (`FOG` uniform), banks drift over the water (water shader, thinner over fish shadows), and night fog is a pale moonlit blue.

## Farwater, the big lake with a boat (built 2027-01-01, owner: "Yes, lets do it")
- Fourth place, $8,000. You start at a jetty in a wooden launch (quiet electric motor, so no engine sound, only water along the hull; waves are saved for this lake). Hold the mouse, Space, W or Go to drive; point, drag or A/D to steer. F or "Fish here" stops her; "Start the boat" sets off again.
- **The trick that keeps fishing unchanged:** the boat is always at 0,0 facing -z, and the whole lake (group `G`) moves and turns under it. `HULL` (data.mjs) is her real place, `toWorld`/`toLocal` convert. Casting, bites and fights are the same code as everywhere. The sky turns through `sky.turn`, the waves through the water's `frame` uniform, rings through `water.slide`.
- `src/voyage.mjs`: pure rules. Eleven schools wander between zones, can be fished out and turn up elsewhere. The finder shows schools within 65 m; gulls circle over fish near the top by day; leaping fish give others away. When you stop, `around()` hands the nearby schools to a normal `Lake` (its `local` mode), and `leave()` gives the rest back. `berth()` turns her to face the fish and keeps her off the shore.
- `src/farwater.mjs`: land, Pine Island, lighthouse (beam at night and in fog), the wrecked steamer, buoys, gulls, mist, the boat, the chart.
- Eight fish: white bass, freshwater drum, kokanee, steelhead, bowfin, tiger muskie, blue catfish, and the legend The Admiral (the steamer, at night).
- States `boat` (driving) and `moor` (1.5 s coming to rest). Loading always starts at the jetty. Tests: `test/voyage.test.mjs`, `node test/fight.test.mjs 300 big`.

## Boats and wildlife at Farwater (2027-01-01, owner asked for boat skins like a bass boat or pontoon, and rare animals)
- **Boats** (`BOATS` in data.mjs, `src/boats.mjs`): wooden launch (free), bass boat $3,500, pontoon $5,000, swan boat $7,500. Looks only, all drive the same. Four free paints each. Bought and changed in the Tackle shop once Farwater is open. Saved as `boat`, `boats`, `paint`. Nothing in the middle of a boat may stand higher than about 2.4 m, because the camera looks over it.
- **Animals** (`src/wildlife.mjs` rules, `src/beasts.mjs` looks): deer (sometimes a fawn or a buck), beaver, otters, bald eagle, grizzly bear (sometimes a cub), moose (Reed Bay only) and the white stag (half dark, more often in fog). One at a time, 5 to 12 minutes apart; the very first comes within about 3. **Keep them rare: the owner wants it to feel special.** A note hints that something is there, and the name comes only once you really look at it. Slow down and the view eases in; come too close and it leaves. Seen ones go in the Fish book under Wildlife (`save.wild`).
- **Realistic animals (published 2027-01-01).** All the sculpted animals are gone. Models are from grab3d.com (license page read 2027-01-01: CC0 1.0, commercial use and games fine, no credit needed); originals (300,000+ triangles) in `D:\ImagineX\stillwater_art\`. Pipeline in `tools/`: `slim.py` (fewer triangles, new 1024 px picture painted from the original; `doe` option takes the stag's antlers and mane off) -> `coats.py` (doe, spotted fawn, white stag) -> `pack.py` (skeleton + idle/walk/run into one small `.bin`). `moose.py` hangs the motionless moose on the stag's skeleton; `eagle.py` lays the standing eagle level and builds wings and tail feather by feather. Result: `beasts/` (4.2 MB, fetched one after another once Farwater opens; no animal is announced before all are there). `src/kin.mjs` loads and moves them, `src/beasts.mjs` places them. Names changed to Red deer and Grizzly bear. The earlier deer and black bear (the owner's own Meshy models) and the sculpted code are kept in `D:\ImagineX\stillwater_art\backup_first_deer_and_bear\`.

## Lantern Lake: ice fishing (published 2027-01-01)
- Fourth place you can buy, $5,000, between the quarry ($2,500) and Farwater ($8,000). Id `ice`. Scene in `src/ice.mjs`, data in `data.mjs` (`iceOut`, `iceDepth`, `HOLES`), ice surface in the water shader (`ice` option of `makeWater`).
- Five drilled holes, each over deeper water from left to right (about 18 to 43 ft). Aiming picks a hole; a click lets the line down, no power cast. The bait sinks with the quarry's depth rules: click to stop it, hold to bring it up (all the way up ends the try).
- The tug: the rod tip nods for a nibble and goes right down for a bite. The little float dips too.
- The fight rules are the same. The line stays in the hole and the fish's shadow circles under the ice; line out is depth + 10 m to start. Nothing here jumps. Every ring and splash happens in the hole (`spray`, `ripple`).
- Eight kinds: smelt, goldeye, sauger, whitefish, cutthroat, Dolly Varden, sheefish, and the legend, the Snow Queen.
- Rain falls as snow here. Clear nights have northern lights (`sky.U.aurora`). Winter is the quietest place on purpose: a few birds by day, an owl by night, no water sounds.

- **Fishing cabin** (`src/cabin.mjs`, published 2027-01-02): $4,500 in the Tackle shop once Lantern Lake is yours (`CABIN` in data.mjs), four free paints. `save.cabin = { paint, hole }`. It stands at the right of the holes; "Go inside" (F) fades you in, and it then stands over one hole. "Next hole" (G) pulls it along, so depth is still your choice. Same fish, same fight: looks and comfort only.
- Inside: stove with a flickering glow, kettle, lantern, bench, string of bulbs, a wide window, and a glass roof at the front so the northern lights show. The picture on the wall is your best fish from this lake. The rod is half size in there (`tackle.k`) so it does not go through the wall. No snow falls inside (`room` in `makeSnow`). Outdoor sounds drop to 40% and a very quiet stove crackles now and then (`hearth` in nature.mjs). Keep the crackle soft and uneven, never a hum.

## What floats on the water (published 2027-01-02)
- Worm, bread and minnow hang under the bobber. The fly has no bobber: on shallow water you see the fly itself, and in deep water, where it sinks, a tuft of orange yarn marks the line (`floater()` in main.mjs, `floatFly` and `floatYarn` in rod.mjs). Tips say "fly", "yarn" or "bobber" to match. The first lesson always uses the bobber.

## The camera (published 2027-01-01)
- On Farwater only, where the animals are: the Camera button or C. It turns to the animal if one has been noticed. Mouse or drag to look, wheel or + and − to zoom, click or "Take it" to take the picture.
- `src/photo.mjs` judges: size 40, place 26, moment 19, light 15. Partly out of the picture is never more than 3 stars. An animal showing its back scores a low moment. It always says what would help most.
- The best picture of each animal is kept (`save.photos` holds the stars, the pictures are in `stillwater_photos_v1`, about 40 KB each). It shows in the Fish book under Wildlife, on the Picture board you can place at your lake (+6%, free once you have a picture), and 4 or 5 stars can make the Gazette.
- The animal waits while you look at the picture you just took.

## The silver wolf, the steamer's story and treasure (built 2027-01-02, owner: "Let's do 2 and I also like the idea of the old steamers story. and treasure as long as the treasure is rare"; published 2027-01-02)
- **Wolf** (`src/wolf.mjs` rules, `makeWolf` in `beasts.mjs`, `prowl()` in `kin.mjs`): only at Lantern Lake and only between 7:30 PM and 6 AM. First visit after 80 to 140 seconds of dark, later ones 15 to 30 minutes of dark apart (`save.wolfWait` keeps the count between visits to the game). It never starts while a fish is on. It comes out of the trees on the side you are not facing, stops about 18 m away in front of you (or of the middle pane of the cabin window), looks, howls once or twice, and trots off. Three times in ten it has a mate. The howl is very soft (a third of the owl) with a fainter answer. The model is the owner's own file, packed by `tools/wolf.py`; it has no movements, and a neck bone was added. The camera works at Lantern Lake too, also through the window.
- **The Marigold** (`src/finds.mjs`): six pieces in a fixed order, a star on the chart for the next one, and 3 landed fish between them. Nobody was hurt: all 43 and the dog got home. It explains Lantern Lake's name and The Admiral. Do not make it sadder.
- **Treasure**: six one-time things. First after 12 to 20 minutes on Farwater, then 30 to 55 minutes apart, never on the chart. It pays no coins. After six there are no more.
- Stop beside the glint (9.5 m) and press Pull it up (E). Fish book has a Farwater finds page (`findsPage`). Table of finds (`finds` in `park.mjs`) goes on your lake from Build and pays 7. The Gazette reports the bell, the logbook and each treasure.
- `test/finds.test.mjs` covers rarity, order, reachable places and damaged saves. Objects are drawn in code (`src/findsview.mjs`).

## Only one of each legend (built 2027-01-02, owner asked after two of the same were caught; published 2027-01-02)
- `absent()` and `sold()` in `src/lake.mjs`. In your lake or on the catch card: not in the wild. Sold or swapped out: it is back in the wild after 12 more landed fish (`save.left`). Saves that already hold two keep both.

## Regulars and feeding (built 2027-01-02, owner picked both; published 2027-01-02)
- **Regulars** (`src/regulars.mjs`: words and rules): Old Hobb, Juniper, Wendell, Mr. Pell, Captain Rusk. Five parts each, at least 10 minutes apart; some parts wait for something at your lake (shown as "Would like"), never with a deadline. One regular at a time, a name label over them (`#hello`), and the talk panel (`#reg`, `meet()`). Juniper draws your real fish (`crayon()`). The last part brings a present (`GIFTS` in `park.mjs`, 5% each) and a Gazette story. Their faces are kept for them (`guests.not`). Captain Rusk needs Farwater and the steamer's story.
- **Feeding**: Feed button at My lake, then click the water. Free, never needed, no penalty. Fish come up (`toss`, `dine` in `parkview.mjs`), named ones and legends always, legends last. A meal is 5 minutes of growing, at most once in 20 minutes for each fish (`Pk.feed`).
- `test/regulars.test.mjs`.
