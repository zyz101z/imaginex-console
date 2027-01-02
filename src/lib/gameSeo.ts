// Per-game SEO landing-page copy for /play/[slug]. Server-rendered so search
// engines see real text (the console itself is a client-side SPA — one URL).
// Keyed by game id; ONLY publicly launched games belong here (this list, not
// games.ts, drives generateStaticParams — local/unreleased registry entries
// never leak into the sitemap or the built pages).

export interface GameSeo {
  id: string;
  seoTitle: string; // <title> — long-tail search phrase
  metaDescription: string; // ~155 chars for the SERP snippet
  tagline: string; // h1 subtitle on the page
  about: string[]; // body paragraphs (real content, not fluff)
  features: string[];
  howToPlay: string[];
  keywords: string[];
}

export const gameSeo: GameSeo[] = [
  {
    id: "gridiron-gm",
    seoTitle: "Gridiron GM — Free NFL-Style Football Franchise Simulator Game",
    metaDescription:
      "Run a pro football franchise free in your browser: draft, trade, sign free agents, call clutch plays, and chase the Gridiron Bowl. No download needed.",
    tagline: "The front office is yours. Build a dynasty.",
    about: [
      "Gridiron GM is a free browser-based football general manager simulator. You take over one of 32 teams and run the whole franchise: set the gameplan, watch games unfold drive by drive on a live ticker, and make the calls that swing a season — go for it on 4th down, try the 2-point conversion, ice the opposing kicker with the game on the line.",
      "The offseason is the deep end: scout a fog-of-war draft class full of sleepers and busts, work the trade deadline against rival GMs with real personalities, survive holdouts, hand out extensions, hire coaches whose schemes reshape your identity, and keep an impatient owner happy. Every season ends with awards night, All-Pro teams, a record book, and a Hall of Fame that remembers.",
      "Weather changes games, injuries test your depth chart, and a living news feed turns every league into its own story. Saves live in your browser — pick your team and start building.",
    ],
    features: [
      "Full franchise loop: 18-week season, playoffs, draft, free agency, trades, training camp",
      "Live Coach's Calls — 4th downs, 2-point tries, onside kicks, icing the kicker",
      "Scouting with sleepers and busts, draft-day pick trades, rival GM archetypes",
      "Player personalities, holdouts, franchise tags, retirements and a Hall of Fame",
      "Weather, injuries, awards, records, yearbooks — a league that feels alive",
    ],
    howToPlay: [
      "Pick a franchise and a salary-cap mode, then advance week by week.",
      "Your game plays on a drive ticker — pause moments let you make the big calls.",
      "Between weeks: adjust the gameplan sliders, work trades, and manage the roster.",
      "In the offseason, re-sign your stars, shop free agency, and draft the future.",
    ],
    keywords: ["football gm game", "free nfl franchise simulator", "browser football manager game", "football general manager sim"],
  },
  {
    id: "divided-states",
    seoTitle: "Divided States — Free Risk-Style Strategy Game on the US Map",
    metaDescription:
      "Conquer all 49 states in this free Risk-style browser war game. Dice battles, team mode, and 2-6 players — humans or AI. Play instantly, no download.",
    tagline: "One nation. Six armies. Zero mercy.",
    about: [
      "Divided States is a free Risk-style conquest game played on the real map of the continental United States. Reinforce your borders, attack neighboring states with dice, and fortify your lines until one commander controls all 49 states.",
      "Play solo against cunning AI commanders, pass-and-play with up to six players, or split into teams and coordinate a coast-to-coast war. Region bonuses reward holding the West, the South, New England and more — stretch too thin and your empire cracks.",
      "Alternate win modes keep matches fresh: Region Rush races to control key regions, and Blitz mode delivers a fast, aggressive war for shorter sessions. Save mid-match and resume any time.",
    ],
    features: [
      "The real US map — 49 states, region bonuses, choke points that matter",
      "2-6 commanders: any mix of humans and AI, plus full Team Mode",
      "Classic conquest rules plus Region Rush and Blitz win variants",
      "Dice-battle combat with visible odds, match stats, and elimination drama",
      "Save and resume; plays great with mouse or touch",
    ],
    howToPlay: [
      "Each turn: place reinforcements, attack neighboring states, then fortify.",
      "Attacks roll dice — bigger armies help, but luck writes headlines.",
      "Hold whole regions for bonus troops each turn.",
      "Eliminate every rival (or complete your win variant's goal) to take the map.",
    ],
    keywords: ["risk style game free", "usa map strategy game", "free browser war game", "states conquest game online"],
  },
  {
    id: "pig-merge-tycoon",
    seoTitle: "Pig Merge Tycoon — Free Merge & Idle Farm Game Online",
    metaDescription:
      "Merge pigs, dig truffles, and build a farm empire in this free idle merge game. 30 pig tiers, mystery crates, rebirths and ribbons. Play in your browser.",
    tagline: "Merge two pigs. Discover something fancier.",
    about: [
      "Pig Merge Tycoon is a free merge-and-idle farm game. Buy piglets, let them snuffle up truffles that sell for coins at the market stand, then drag two matching pigs together to merge them into something bigger, stranger, and far more profitable.",
      "The ladder runs 30 tiers deep, and every new pig is a surprise — first-time discoveries get a full celebration. Mystery crates surface from the mud with the odds shown before you pay, upgrades speed the farm up, and when you reach the deep tiers you can sell the whole thing to rebirth with permanently doubled profits.",
      "Earn Blue Ribbons for farm milestones, dress the farm in winter, night, and beach styles, name your favorite pigs, and collect while you're away — your herd keeps digging even when the tab is closed.",
    ],
    features: [
      "Drag-to-merge pigs across 30 discoverable tiers",
      "Mystery crates with the pull odds shown up front",
      "Rebirth system: trade the farm for permanent double profits",
      "41 Blue Ribbon milestones, farm themes, pig naming and tricks",
      "Offline earnings — the pigs work while you're gone",
    ],
    howToPlay: [
      "Tap BUY PIGLET and let your pigs dig truffles for coins.",
      "Drag one pig onto a matching pig to merge them up a tier.",
      "Spend coins on upgrades, pen expansions, and Prize Breeds stock.",
      "Reach the deep tiers, then SELL THE FARM to rebirth stronger.",
    ],
    keywords: ["merge game free", "idle tycoon game browser", "pig farm game online", "free merge idle game"],
  },
  {
    id: "tank-wars",
    seoTitle: "Tank Wars — Free Online Tank Battle Game with Co-op",
    metaDescription:
      "Bouncing-shell tank battles in your browser: campaign, daily challenges, boss rush, and online co-op survival with a friend. Free, no download.",
    tagline: "Every wall is a weapon.",
    about: [
      "Tank Wars is a free arcade tank battle game built around one delicious rule: shells bounce off walls. Every arena is a geometry puzzle — line up bank shots, set traps, and dodge your own ricochets in duels where the smarter tank wins.",
      "Battle through a 20-mission campaign with scripted boss fights, then take on Tank Storm survival waves, a shared Daily Storm seeded fresh every day, all-boss Boss Rush runs, and weekly rule twists that reshape the meta. Earn scrap to unlock a garage of tanks with wildly different weapons — from spread shots to shells that phase through walls.",
      "Grab a friend for online co-op storm survival or head-to-head versus over a direct connection, or share one keyboard for local duels. Streaks, medals, quests, and a real daily leaderboard keep the scrap flowing.",
    ],
    features: [
      "Ricochet combat across 10 arenas with hazards like crusher pads",
      "11-tank garage — every tank changes how you fight",
      "Campaign with boss fights, survival storms, Daily Storm and Boss Rush",
      "Online co-op and versus plus local same-keyboard duels",
      "Daily leaderboards, medals, play streaks and weekly twists",
    ],
    howToPlay: [
      "Drive with WASD or arrows; aim and fire with the mouse.",
      "Shells bounce — use walls for trick shots, and respect your own rebounds.",
      "Earn scrap from every mode to unlock new tanks and upgrades.",
      "In co-op, revive your partner between waves and split the perk drafts.",
    ],
    keywords: ["free tank game online", "tank battle browser game", "co-op tank game", "ricochet tank arcade game"],
  },
  {
    id: "freight-nation",
    seoTitle: "Freight Nation — Free Trucking & Logistics Strategy Game",
    metaDescription:
      "Build a trucking empire on a real US highway map: plan routes, manage drivers and fuel, dodge wildfires, and collect freeway shields. Free browser game.",
    tagline: "You dispatch. They drive. The map is real.",
    about: [
      "Freight Nation is a free logistics strategy game where you run a trucking company across a real map of the United States — 66 cities connected by genuine interstates, with routes planned on actual highway geometry.",
      "You never touch a steering wheel. Your job is the dispatch board: pick contracts, route trucks around rush hour, wildfires, and wrecks, keep drivers inside their legal hours, and make sure nobody runs the tank dry in the desert. Every decision compounds as one rusty van grows into a national fleet.",
      "Reputation unlocks eight regions of the country, drivers level up and develop traits, depots extend your reach, and a passport fills with 51 freeway shields as your trucks cross the map. Emergencies hit about once a day — a good dispatcher turns chaos into profit.",
    ],
    features: [
      "Real US highway map: 66 cities, 8 unlockable regions, time zones",
      "Route planning with traffic, weather, wildfires and lane premiums",
      "Driver management: hours-of-service, fatigue, XP and traits",
      "Company building — depots, fleet upgrades, emergency calls",
      "Freeway Passport: collect all 51 interstate shields",
    ],
    howToPlay: [
      "Accept contracts and assign them to trucks and drivers.",
      "Plot routes on the highway map — fastest isn't always safest.",
      "Refuel and rest drivers before the law (or the desert) does it for you.",
      "Reinvest profits in trucks, drivers, and depots to reach new regions.",
    ],
    keywords: ["trucking game free", "logistics game browser", "dispatch simulator game", "free strategy trucking game"],
  },
  {
    id: "creature-cove",
    seoTitle: "Creature Cove — Free Creature Breeding & Collection Game",
    metaDescription:
      "Breed and collect 15 fantasy creatures, hunt rare variants, and grow a magical gold-earning cove. A free monster-breeding browser game, no download.",
    tagline: "Two creatures walk in. Something new walks out.",
    about: [
      "Creature Cove is a free creature-breeding idle game. Combine creatures across four elements to discover all 15 species — from humble Gnomes up to the legendary Dragon — while your cove hums along earning gold day and night.",
      "Every species hides shimmering Rare and Epic variants for collectors to chase. Send teams on timed expeditions, complete quests, crack open the reward chest, and expand a cove that shifts between day and night as you build it out.",
      "Breeding combos are the puzzle at the heart of it: some pairings are obvious, some are secrets the wiki-minded will love hunting down. Your progress saves in the browser, so the cove is always waiting.",
    ],
    features: [
      "15 breedable species across 4 elements, with hidden combo recipes",
      "Rare and Epic variants of every creature",
      "Expeditions, quests, and a daily reward chest",
      "Idle gold economy with shrines and upgrades",
      "Day/night cove that grows with your collection",
    ],
    howToPlay: [
      "Place two creatures in the breeding den and see what emerges.",
      "Sell or house the results — housed creatures earn gold over time.",
      "Experiment with element pairings to uncover every species.",
      "Spend gold on habitats, shrines, and expedition gear.",
    ],
    keywords: ["creature breeding game free", "monster collecting browser game", "free breeding idle game", "creature collector online"],
  },
  {
    id: "x-bros",
    seoTitle: "X-Bros — Free 2-Player Platform Fighter Game in Your Browser",
    metaDescription:
      "A free Smash-style platform fighter: 8 fighters, 5 stages, items, and one-on-one battles against a friend or the computer. Play right in the browser.",
    tagline: "Knock 'em off the stage. Style points optional.",
    about: [
      "X-Bros is a free Smash-style platform fighter starring characters from across the ImagineX games. Fights are one-on-one. Every hit raises your opponent's damage percent, and the higher it gets, the farther they fly. Knock them off the screen to take one of their three stocks; the first fighter to run out loses.",
      "The eight fighters each have their own weight, speed and special move. Berserker hits slow and heavy with a Rage Lunge. John lobs tankards. Froggo is the fastest on foot and pulls opponents in with his tongue. Steve bulldozes forward. Bully Chad fires tennis serves. Jimmy is the lightest and throws gliding paper planes. Wilson sprays paint blobs. Bigfoot is the heaviest of all and lunges in a blur.",
      "There is more to a fight than mashing attack. Hold the attack button to charge a smash, tilt attacks up or down, raise a shield, roll out of trouble or dodge in mid-air. Items drop during the match: a star powers up your hits for eight seconds, a taco heals 35 percent, and a bomb is a trap for whoever touches it without shielding.",
      "Play against the computer on Easy, Normal or Hard, or share one keyboard with a friend for a local two-player match. Each match is set on one of five stages chosen at random, from the flat Sunset Flats to the platforms of Twin Peaks and Crystal Cavern. Player one can also play with on-screen touch buttons.",
    ],
    features: [
      "8 fighters with distinct weights, speeds and special moves",
      "5 stages: Sky Plains, Twin Peaks, Sunset Flats, Neon Rooftop, Crystal Cavern",
      "Percent-based knockback with three stocks each",
      "Charged smashes, tilts, shields, rolls and air dodges",
      "Items: power star, healing taco and a bomb trap",
      "Local 2-player on one keyboard, or the computer on three difficulties",
    ],
    howToPlay: [
      "Player one: arrow keys to move and jump, Z to attack, X for your special, C to shield.",
      "Player two: A and D to move, W to jump, F to attack, G for your special, H to shield.",
      "Build up your opponent's percent, then launch them off the screen near an edge.",
      "Take all three of their stocks to win the match.",
    ],
    keywords: ["platform fighter browser", "free smash style game", "2 player fighting game online", "local multiplayer browser game", "same keyboard fighting game"],
  },
  {
    id: "froggo-adventure",
    seoTitle: "Froggo Adventure — Free Retro Platformer Game Online",
    metaDescription:
      "A 16-bit style speed platformer: run, roll and spin-dash as Froggo through three zones, smash Bugbots and beat three robot bosses. Free in your browser.",
    tagline: "One small frog. Three zones. Zero fear.",
    about: [
      "Froggo Adventure is a free retro platformer in the fast, momentum-driven style of the 16-bit classics. You play Froggo, a small frog with a big run-up, racing through levels full of springs, slopes and robot enemies called Bugbots.",
      "There are three zones of two acts each. Lily Pond is the gentle start, in morning and sunset light. Cyber Swamp is Dr. Slither's lab, with plasma turrets, Shockbots, spikes and moving saws. Crazy Mountain climbs a snowy peak and drops into a temple, and it is the only zone where Froggo can cling to walls, climb them and wall-jump. Each zone ends with a robot boss: the Bogmech, the Slithertron and the Yeti Mech.",
      "Froggo's moves are simple to learn and reward practice. Hold jump for a higher leap, roll to smash through enemies, and hold down and tap jump to charge a spin dash. Golden droplets are both your score and your health: take a hit and they scatter, and you have a few seconds to grab them back. Get hit with none and you go back to the last checkpoint.",
      "Every act scores you on droplets collected, Bugbots smashed and time taken, and your zone score goes on the ImagineX leaderboard. Zones stay unlocked once you reach them. The game plays with a keyboard or with on-screen buttons on phones and tablets.",
    ],
    features: [
      "Fast 16-bit style platforming with rolls and a spin dash",
      "Three zones, six acts: Lily Pond, Cyber Swamp and Crazy Mountain",
      "Three robot bosses: Bogmech, Slithertron and Yeti Mech",
      "Wall climbing and wall jumps on Crazy Mountain",
      "Golden droplets that act as your health, plus checkpoints",
      "Pixel art, a music track for each zone, keyboard or touch controls",
    ],
    howToPlay: [
      "Move with the left and right arrows or A and D; jump with Up, W or Space. Hold jump to go higher.",
      "Press Down or S while running to roll through enemies.",
      "Hold Down and tap jump to charge a spin dash, then let go.",
      "Keep at least one droplet: a hit with none sends you back to the checkpoint.",
    ],
    keywords: ["free platformer browser game", "retro platform game online", "16 bit style game free", "frog platformer game", "speed platformer browser"],
  },
  {
    id: "tennis-world",
    seoTitle: "Tennis World — Free Tennis RPG Adventure Game Online",
    metaDescription:
      "A pixel-art tennis RPG: explore elemental zones, beat four gym leaders, win the Elemental Olympics and sail out to face the Darklord. Free in your browser.",
    tagline: "Serve. Rally. Take on the world.",
    about: [
      "Tennis World is a free pixel-art tennis RPG. You walk around a large overworld, talk to the people you meet and challenge them to matches. It starts with Bully Chad, who hands you your first racket after a tutorial match, and grows into a journey across the whole map.",
      "Matches are quick arcade rallies on a vertical court. You move left and right to get behind the ball and your character returns it, with the angle set by where the ball meets your racket. Every hit fills a special meter, and when it is full your next return becomes an Elemental Smash at double speed. Short matches are first to three points, and the big ones go to eleven.",
      "Four elemental gyms stand between you and the title, in order: Plant, Ice, Water and Fire, each with its own leader and its own court. Ice makes you slide, water slows the ball, and fire makes returns harder. Beat all four to enter the Elemental Olympics, a three-match run for the gold medal.",
      "After that the map opens up. Buy the Row Boat and sail out to meet Captain Peg the pirate, the Darklord, and a volcano island where you must win before it erupts. Wins and treasure chests earn REP, which you spend on suits that make you faster and rackets that hit harder or reach wider. There are 22 achievements and three save slots, and it plays with a keyboard or on-screen touch buttons.",
    ],
    features: [
      "Arcade tennis rallies inside an explorable pixel-art world",
      "Four elemental gyms with court effects: sliding ice, slow water, fierce fire",
      "The Elemental Olympics, a pirate captain, the Darklord and a volcano island",
      "Elemental Smash special shot that charges as you rally",
      "Suits and rackets that change your speed, power and reach",
      "22 achievements, hidden treasure chests, three save slots",
    ],
    howToPlay: [
      "Move with the arrow keys or WASD; press Space to talk, challenge and serve.",
      "In a match, get behind the ball: returns are automatic, and hitting off-centre angles the shot.",
      "Rally to fill the special meter for an Elemental Smash.",
      "Win matches and open chests to earn REP, then buy better gear in town.",
    ],
    keywords: ["tennis game free online", "tennis rpg game", "pixel art sports game", "free browser tennis game", "sports adventure game"],
  },
  {
    id: "bloot",
    seoTitle: "Bloot — Free Race-to-the-Top Platformer Game in Your Browser",
    metaDescription:
      "Race a rival stick figure to the star at the top of a mountain, a skyscraper and a volcano. Ladders, TNT, cannons, portals. Free browser game, no download.",
    tagline: "First to the star wins. The loser keeps nothing.",
    about: [
      "Bloot is a free retro platformer race. You and a computer rival start at the bottom of the same level, and the first one to touch the star at the top wins. You run along platforms, climb ladders and jump gaps while the clock counts down from 90 seconds, so a whole race is over in a minute and a half.",
      "The levels are full of shortcuts that can go either way. TNT bounces you upward, cannons fire you across the map and portals drop you somewhere new. There are three maps: the Mountain is open from the start, the Skyscraper unlocks after 10 wins, and the Volcano after 20. On the Volcano, lava sends you back to the start and a vent erupts every few seconds and throws you upward.",
      "Coins and gems are scattered along the way, but you only keep what you picked up if you win the race. Spend them in the shop on one-race potions for speed, jump height or a guaranteed gem, or on new characters. There are eight characters to play as, five of them free from the start.",
      "Pick Easy, Medium or Hard before each race: a faster rival also means a better chance of gems. Three daily quests pay out extra coins and gems, and your total wins go on the ImagineX leaderboard. Progress saves in your browser, and the game plays with a keyboard or with an on-screen stick and jump button on phones and tablets.",
    ],
    features: [
      "Head-to-head race to the top against a computer rival, 90 seconds a round",
      "Three maps: Mountain, Skyscraper and an erupting Volcano",
      "Ladders, TNT, cannons, portals and lava",
      "Eight characters, a potion shop, coins and gems",
      "Easy, Medium and Hard rivals, plus three daily quests",
      "Win-count leaderboard; keyboard or touch controls",
    ],
    howToPlay: [
      "Run with the left and right arrows or A and D, and press Space to jump.",
      "Climb ladders with up and down or W and S.",
      "Use TNT, cannons and portals to gain height faster than your rival.",
      "Touch the star first to win and keep the coins and gems you collected.",
    ],
    keywords: ["race platformer browser game", "free platformer game online", "stick figure race game", "retro arcade game no download", "climbing race game"],
  },
  {
    id: "wilson",
    seoTitle: "Wilson's Spray World — Free Drawing & Graffiti Game Online",
    metaDescription:
      "Skate the streets as Wilson the zombie kid and spray real freehand graffiti on every wall. Draw, earn coins, unlock paints. Free creative browser game.",
    tagline: "Every wall is a canvas. Every tag is yours.",
    about: [
      "Wilson's Spray World is a free creative game about actually drawing. Wilson is a zombie skater kid with a spray can, rolling through a night city of neon signs and brick walls. Every blank wall asks for something, and then you paint it freehand with your mouse or finger.",
      "There are 23 things a wall can ask for, from a skull, a cat or a ghost to a crown, an alien, a zombie hand and Wilson's own drip-smiley tag. Two walls in every district are Freestyle: draw anything you want and Wilson guesses what it is. You cannot fail a wall and there is no countdown. You tap Done when you are happy, and each mural gets a grade from F up to S for how well it matches the subject.",
      "Better grades pay more coins, with a bonus for using three or more colours and another for finishing quickly. Between walls you skate: collect street coins, grind rails, and jump twice for a kickflip, a 360 spin or one of three other tricks. Finish all ten walls in a district and a new district opens.",
      "Coins go to the shop: seven extra paints including neon pink, toxic, gold and chrome, three extra caps including a splatter cap, and new colours for your tag. A dashed trace guide helps in the first district, and undo, eraser and peek buttons are always there. Your last 24 murals are kept in a gallery, three rotating goals pay extra coins, and your best single wall goes on the ImagineX leaderboard. It saves in your browser and plays on phones and tablets.",
    ],
    features: [
      "Real freehand drawing on every wall, with mouse or touch",
      "23 subjects to paint, plus Freestyle walls where Wilson guesses your drawing",
      "No way to fail a wall and no countdown; murals are graded F to S",
      "14 paints, 6 spray caps and 4 tag colours to unlock",
      "Skating between walls: street coins, rail grinds and five tricks",
      "A gallery of your last 24 murals, rotating goals and a best-wall leaderboard",
    ],
    howToPlay: [
      "Skate with the arrow keys or A and D; jump with Space, and jump again in the air for a trick.",
      "Roll up to a blank wall and press E or Enter (or tap Paint) to start.",
      "Draw the subject with your mouse or finger, switching paints and caps as you like, then tap Done.",
      "Spend your coins in the shop and finish all ten walls to open the next district.",
    ],
    keywords: ["drawing game free online", "graffiti game browser", "creative game for kids free", "free painting game no download", "spray paint game"],
  },
  {
    id: "crazy-golf-kingdom",
    seoTitle: "Crazy Golf Kingdom — Free 3D Mini Golf Game in Your Browser",
    metaDescription:
      "Play free 3D mini golf online: windmills, bumpers, cannons, portals, whirlpools and jump pads across six wild kingdoms, with new holes every time. No download, works on iPad.",
    tagline: "Six kingdoms. Endless holes. Zero sensible obstacles.",
    about: [
      "Crazy Golf Kingdom is a free browser mini-golf game rendered in real 3D. A round is nine holes. The first eight are generated fresh from a seed and proven playable before you see them, so no two rounds are the same, and the ninth is a hand-built finale. There are six kingdoms: Meadow, Candy, Dino Swamp, Haunted Castle, Space Station and Pirate Cove.",
      "Aim by dragging anywhere on the screen, watch the preview dots, and let go. Bumpers add speed, windmills and moving walls need timing, boost pads push you on, portals teleport and cannons launch you across the map. Sand, syrup and ice change how the ball rolls. The Space Station plays in half gravity, and Pirate Cove adds tide pools, whirlpools and rolling barrels.",
      "Each finale has its own signature obstacle, from The Gauntlet in the Meadow to a sweeping dinosaur tail, a UFO tractor beam and The Kraken. Seven trick-shot bonuses reward things like bank shots, long bombs and holing out off a jump pad, and a run of holes at par or better multiplies your points up to three times.",
      "Career mode earns stars and kingdom crowns; 14 stars in one kingdom unlock the next. You level up for coins, mulligans and titles, and spend coins on 11 ball skins and 8 clubs. There are three daily quests, 21 achievements, a Daily Course, a two-player mode where you take turns on one device, and Shot of the Day: one hole, three balls, and a daily leaderboard. An easy mode for kids allows 20 strokes a hole with no water penalty. Saves live in your browser.",
    ],
    features: [
      "Real 3D mini golf with a shot preview",
      "Six themed kingdoms, generated holes and six hand-built finales",
      "Windmills, bumpers, cannons, portals, jump pads, turntables, whirlpools and barrels",
      "Career stars and crowns, 40 levels, daily quests, 21 achievements, ball skins and clubs",
      "Daily Course and Shot of the Day leaderboards, plus a two-player mode",
      "Easy mode for kids; touch controls for iPad and phones",
    ],
    howToPlay: [
      "Press anywhere and drag away from the hole (slingshot), then release. Longer drag = harder hit.",
      "Right-drag or use two fingers to look around; pinch or scroll to zoom.",
      "Water and the void cost a stroke; eight strokes max per hole. Under par earns more points, coins and stars.",
      "Clear a kingdom's finale in Career to earn its crown, and collect 14 stars to unlock the next kingdom.",
    ],
    keywords: ["mini golf game", "free mini golf online", "3D mini golf browser", "crazy golf game", "putt putt game online", "golf game for kids", "browser game no download"],
  },
  {
    id: "last-bastion",
    seoTitle: "Last Bastion — Free Fantasy Tower Defense Game in Your Browser",
    metaDescription:
      "Play a free fantasy tower defense online: 20 levels, 10 towers with 20 mastery upgrades, a hero, spells and five boss fights. No download, works on iPad.",
    tagline: "Hold the gate. Twenty roads lead to it.",
    about: [
      "Last Bastion is a free browser tower defense game with hand-painted fantasy art. Monsters march down the road from their cave to your castle gate, and you build towers on the stone sites beside it: archers, bombards, mage spires, frost obelisks, poison groves, ballistae, storm totems, dragon braziers, barracks whose soldiers block the road, and sun shrines that empower everything around them.",
      "Every tower climbs three ranks and then specialises into one of two masteries with its own look and power, from Sharpshooters and the Great Mortar to the chain-lightning Tempest and the armor-melting Corrosive Brew. Your Commander fights on the road and goes wherever you send him, and three spells — Meteor, Militia and the War Horn — turn a wave that is about to break through.",
      "The campaign crosses five regions: Greenwood, the Gloomfen swamp, the frozen Frostpeak, the volcanic Ashlands and the cursed Dreadmarch. Twenty-eight kinds of monster bring their own problems: armored knights that shrug off arrows, magic-proof imps, wraiths no soldier can block, shamans that heal, warlocks that shield, thieves that run off with your gold, and five bosses that silence or burn your towers. Earn stars to buy permanent upgrades, then replay any map in Hard Mode or Endless mode and post your best score.",
    ],
    features: [
      "20 hand-built levels across five fantasy regions, with five boss fights",
      "10 tower types, 3 ranks each, and 20 mastery specialisations with unique art",
      "Three heroes to unlock (knight, ranger, battle mage), blocking soldiers with a rally flag, and 3 spells",
      "A new Daily Challenge every day with its own leaderboard, plus boons to draft in Endless",
      "28 monsters: flyers, armored, magic-resistant, healers, summoners, shield casters",
      "Star upgrades, 20 medals to earn, a Hard Mode for every map, and Endless mode with an online leaderboard",
      "Mouse, keyboard and touch controls: plays on PC, iPad and phones",
    ],
    howToPlay: [
      "Tap a stone build site beside the road and choose a tower. Tap a tower to upgrade it, set its target or sell it.",
      "Start the wave when you are ready. Call the next wave early for bonus gold.",
      "Match towers to monsters: magic and poison beat armor, arrows beat magic resistance, and only some towers can hit flyers.",
      "Move your Commander and cast spells where the line is breaking. Finish with most of your lives for three stars.",
    ],
    keywords: ["tower defense game", "free tower defense online", "fantasy tower defense", "browser tower defense no download", "tower defense for ipad", "td game with heroes", "strategy game browser"],
  },
  {
    id: "dugout-dynasty",
    seoTitle: "Dugout Dynasty — Free Retro Baseball Game with a Team You Build",
    metaDescription:
      "Play free pixel-art arcade baseball in your browser: pitch, bat, field and steal, then spend your winnings training a ball club up through six leagues. No download.",
    tagline: "From the sandlot to the Legends League, one win at a time.",
    about: [
      "Dugout Dynasty is a free browser baseball game in the classic 8-bit arcade style, with a team that is yours to build. You play the games yourself: set up on the rubber, choose a fastball or a slow one and steer the pitch on its way to the plate; slide your batter in the box and time the swing; then run your fielder to the ball and make the throw.",
      "Winning pays prize money, and money builds the club. Train a hitter's Power, Contact or Speed, sharpen a pitcher's Velocity, Break and Control, sign free agents and promising prospects, and set your batting order and starting pitcher before every game. Finish in the top two and you move up a league, to bigger ballparks, tougher opponents and bigger paydays.",
      "There is plenty of baseball in it: power swings and bunts, stolen bases and hit-and-run plays, diving stops and leaping catches, double plays, sacrifice flies, hit batters and walk-off home runs with fireworks. Every game also sets three bonus goals for extra cash, and knockout cups offer a big prize if you can win three in a row.",
    ],
    features: [
      "Play every pitch: steer your pitches, time your swings, and run the fielders yourself",
      "Six leagues to climb, from the Sandlot to the Legends League, each with its own ballpark",
      "Build the club with prize money: train any stat, sign free agents and prospects, set the lineup",
      "Trade players with other clubs, draft a youngster every winter, and manage ageing, retirements and injuries",
      "Season awards, league leaders and a club record book; day, evening and night games with wind and rain",
      "Power swings, bunts, stolen bases, dives, jumps and double plays",
      "Three bonus goals every game, knockout cups, season titles and a Dynasty Score leaderboard",
      "Games of 3, 5 or 9 innings, an easy batting mode and automatic fielding for younger players",
      "A crowd that reacts, slow-motion replays, player portraits, umpires who make the call, and a landmark at every ballpark",
      "Keyboard and touch controls, with pixel-art players and ballparks",
    ],
    howToPlay: [
      "Batting: move in the box with the arrow keys and press Space to swing as the ball reaches the plate. X is a power swing, Down + Space bunts, and Up sends a runner to steal.",
      "Pitching: aim with the arrow keys and press Space. Hold Down for a fastball or Up for a slow ball, then steer the pitch left or right in the air.",
      "Fielding: run the fielder with the yellow arrow to the ball. Press Space to dive or jump for it, then a direction + Space to throw to a base.",
      "After the game, spend your prize money in the clubhouse on training and new players, then play the next one.",
    ],
    keywords: ["free baseball game online", "retro baseball game browser", "8-bit baseball game", "arcade baseball no download", "baseball team building game", "pixel baseball game", "baseball game for kids"],
  },
  {
    id: "crown-of-the-heartland",
    seoTitle: "Crown of the Heartland — Free Fantasy RPG and Kingdom Builder in Your Browser",
    metaDescription:
      "Play a free fantasy RPG in your browser: raid dungeons in turn-based fights, win over towns, build them up, hire companions and work your way to the crown. No download.",
    tagline: "Raid the dark places. Mend the towns. Wear the crown.",
    about: [
      "Crown of the Heartland is a free browser RPG with a kingdom to build. You arrive with a rusty sword and twenty gold in a land with no ruler. Each week you take one big action: raid a dungeon, or spend the week in a town.",
      "Dungeons are chains of rooms with a boss at the end. Fights are turn-based, and every enemy shows its next move and how hard it will hit, so you can block the big blow, stun the one winding up, or finish the wounded first. Elite enemies carry traits such as Plated, Vampiric or Volatile, each with its own answer, and every boss has a trick of its own.",
      "Between raids you win towns over by solving their problems, then build them up with inns, smithies, markets and workshops. Towns pay tax, open trade routes and lend you companions, each with talents, a personal quest and partners they fight best beside. Hold enough towns, raise a city, and you can be crowned, just in time to defend the realm.",
    ],
    features: [
      "Turn-based fights where every enemy shows its next move",
      "23 dungeons across three regions, plus an endless one that goes as deep as you dare",
      "Four hero classes, with talents, paths, skill ranks and six gear slots",
      "Six companions who grow, hold grudges against bosses and fight better in pairs",
      "Twelve towns to win over, buy, found or capture, each with buildings, problems and trade",
      "Rival lords, seasons, and a final war shaped by the kingdom you built",
      "A narrated, painted opening and a guide through your first raid and first town",
      "Four difficulty levels, from Story to Brutal",
      "Plays on phones and computers, and saves in your browser",
    ],
    howToPlay: [
      "Pick a place on the map and press Raid. In a fight, read the red line under each enemy, choose a skill, then choose a target.",
      "Take the Rest room before a boss if you are hurt. Win and the loot comes home with you.",
      "Solve a town's problems and spend weeks there until it swears to you. Then open the town and build.",
      "Hire companions at an Inn: harder dungeons expect a party of three.",
      "The What next? box on the map always has a suggestion.",
    ],
    keywords: ["free rpg browser game", "kingdom builder game online", "turn-based rpg no download", "fantasy rpg browser", "dungeon crawler browser game", "town building rpg", "free fantasy game online"],
  },
  {
    id: "stillwater",
    seoTitle: "Stillwater: Free 3D Fishing Game in Your Browser, Build Your Own Lake",
    metaDescription:
      "Play a free, relaxing 3D fishing game in your browser. Cast to fish you can see, win the fight, then stock and build your own lake. No download.",
    tagline: "Catch them. Keep them. Build your own lake.",
    about: [
      "Stillwater is a free 3D fishing game that runs in your browser. It starts on a wooden dock at a quiet mountain lake. You can see the fish as shadows under the water, so you choose the one you want, cast in front of it, and wait for the bobber to go under.",
      "Landing a fish takes skill. Each one runs, dives, jumps and shakes its head in its own way, and you answer by reeling, letting go, or pulling against it before the line snaps. There are 40 kinds of fish across a lake, a river, a flooded quarry, a frozen lake and a big lake you explore by boat, rare colors to find, and a legend hiding in each water.",
      "Then there is your own lake. Sell a catch to a buyer in town, or keep it and put it in your water, where fish grow and may have young. Visitors pay to fish there, and the money builds docks, a waterfall, an island, a footbridge and a lodge, plus decorations you place where you like.",
      "There is no music, on purpose. You hear birds at dawn, frogs at dusk, crickets and owls at night, water on the shore, and the click of the reel.",
    ],
    features: [
      "Fish you can see: learn each kind by its shadow, and pick the bait it likes",
      "A fish of the day and three daily goals, with keepsakes to earn for your lake",
      "Skill-based fights, with a guided lesson to teach you",
      "40 kinds of fish, rare colors, trophies and five legends",
      "A lake, a river and a deep quarry where you choose how far down your bait hangs",
      "Ice fishing on Lantern Lake: pick a hole, let your line down, and watch for a tug",
      "Farwater, a big lake with your own boat: follow the gulls and the fish finder to schools on the move",
      "Your own lake to name, stock, build up and decorate, with a trophy board and visitors who pay to fish",
      "Rods, reels and lines to upgrade, and town buyers who pay extra for the fish they want",
      "Day and night, with fish that feed at different hours",
      "Biggest-fish leaderboards for every kind, all time and this week",
      "Real nature sounds instead of music",
      "Made for computers and tablets, and saves in your browser",
    ],
    howToPlay: [
      "Press Fishing lesson for a short guided start, or Go fishing to start right away.",
      "Point at the water, hold to set the distance, and let go to cast. Land the bait in front of a shadow.",
      "Ignore the small nibbles. When the bobber goes under, click to strike.",
      "In the fight, hold to reel while the fish rests, let go when it runs or jumps, and keep the line out of the red.",
      "After a catch, sell it or put it in your own lake. Open My lake to build.",
    ],
    keywords: ["free fishing game online", "relaxing fishing game", "3d fishing game browser", "fishing game no download", "cozy fishing game", "build your own lake game", "fishing simulator free", "calm games online"],
  },
];

export const gameSeoById = (id: string) => gameSeo.find((g) => g.id === id);
