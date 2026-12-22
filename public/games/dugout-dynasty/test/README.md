# Dugout Dynasty tests

Pure logic (no browser):

    node test/arcade.test.mjs     # ~320,000 checks on the PLAYABLE model: pitch steering, contact, real-time fielding
                                  # (incl. fielding and throwing "by hand"), whole games with the computer on both sides
    node test/sim.test.mjs        # ~75,000 checks on the statistical model (used for simulated league games), money, careers
    node test/club.test.mjs       # ~22,000 checks on trades, the draft, ageing, injuries, awards, the record book, weather
    node test/arcade.calib.mjs [games] [innings]   # balance of the playable model, computer vs computer
    node test/arcade.human.mjs [games]             # what a novice / average / sharp PERSON batting should expect in each league
    node test/arcade.diag.mjs [level]              # pitch-by-pitch breakdown (zone %, chases, whiffs, fouls)
    node test/calib.mjs / short.mjs / career.mjs   # balance and pacing of the simulated games and the economy

Browser (headless Chrome via puppeteer-core; WSL needs libasound on LD_LIBRARY_PATH):

    python3 -m http.server 8098 --bind 127.0.0.1      # from this folder
    PPT_DIR=<dir with node_modules/puppeteer-core> LD_LIBRARY_PATH=<dir with libasound.so.2> node test/browser.flow.mjs out/ 2
        # new career > train > N full games played by an in-page bot through the real controls (it pitches, steers,
        # slides, swings, runs fielders and throws) at 8x speed > post-game > clubhouse; fails on any page error
    ... node test/browser.season.mjs out/   # 40 checks: sign / sub in / reorder / release, a cup, a whole season to promotion, save + reload
    ... node test/browser.touch.mjs out/    # 8 checks on an emulated iPad: on-screen stick and A button pitch, slide and swing
    ... node test/browser.contact.mjs [swings]   # picture vs call: the bat on screen against the ball, both hands, every kind of swing
    ... node test/browser.swing.mjs out/    # frame-by-frame screenshots of batting, pitching and a play in the field
    ... node test/browser.shot.mjs out/     # screenshots of the menus
    ... node test/make.cover.mjs cover.jpg  # stand-in cover rendered from the title screen

`browser.contact.mjs` also checks that the bat reaches exactly as far in all three builds of the batter (`art/reg.png`,
`slim.png`, `stocky.png`). The browser tests take longer since replays and celebrations were added: allow `browser.flow.mjs`
about two minutes.

Handy: `?fresh=1` wipes the save. `window.__dd` exposes `S` (save), `match`, `L` (league), `DU` (duel maths);
`__dd.fast = 8` runs the match at 8x. Headless Chrome on WSL has no emoji font, so emoji show as boxes in screenshots only.
