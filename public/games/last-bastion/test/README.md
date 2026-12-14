# Last Bastion tests

Pure logic (no browser):
    node test/sim.test.mjs        # ~480 checks: geometry, waves, economy, every tower + mastery, soldiers, flyers, spells, bosses, endless, heroic
    node test/tune.mjs            # balance report: how the bot fares on each level (2 seeds) + an archers-only strategy
    node test/tune.mjs tune       # RE-DERIVE hpMul/bossMul from the bot and write them into src/data/levels.js (review the report after)

Browser (headless Chrome via puppeteer-core; WSL needs libasound on LD_LIBRARY_PATH):
    python3 -m http.server 8097 --bind 127.0.0.1      # from this folder
    PPT_DIR=<dir with node_modules/puppeteer-core> LD_LIBRARY_PATH=<dir with libasound.so.2> node test/browser.flow.mjs out/    # 37 checks, real clicks: title > map > level > build/upgrade/sell/spell > victory > upgrades > bestiary > defeat
    ... node test/browser.touch.mjs out/     # iPad emulation: tap-select / tap-build, tap-to-aim spells, target sizes
    ... node test/browser.shot.mjs out/ 4 70 # screenshots of level index 4 after 70 simulated seconds
    ... node test/browser.levels.mjs out/    # every level's backdrop with all monsters on the road (layout review)

Handy URL params: ?level=N (0-19) &mode=normal|heroic|endless jumps straight into a level; ?fresh=1 wipes the save (tests use it).
`window.__eh` exposes the live world, save and startLevel for scripted checks.
Headless Chrome on WSL has no emoji font, so emoji show as boxes in screenshots only.
    ... node test/browser.masteries.mjs out.png 12   # every mastery built on level index 12 + a 7 s live effects soak (fails on any page error)
    ... node test/browser.meta.mjs out/        # 27 checks: map sidebar, Daily Challenge, boon draft, hero picker, medals, campaign stars board (stand-in score server)

More pure-logic tools:
    node test/fuzz.test.mjs [runs]   # random actions on every level in normal / hard / endless / daily; fails on exceptions, NaN, runaway counts
    node test/tune.fine.mjs          # grid search for swingy levels + boss health (add `write` to save)
    ... node test/browser.audio.mjs            # renders all 51 sound effects offline; fails on silence, clipping or runaway length
    ... node test/browser.feel.mjs out/        # streak / flawless callouts, danger vignette, slow motion, hit-stop, interpolation, frame time under load
    ... node test/browser.stale.mjs old_audio.js  # a stale cached module must not stop the game; a real load failure must show the reload message
    ... node test/browser.deaths.mjs out/      # death animation per damage type, damage numbers, tower banners / veteran pennants, the scrolling world map filling in (24 checks)

Releasing: run `node tools/version.mjs` (bumps the version on every module through the import map in index.html). Never hand-edit ?v=.
