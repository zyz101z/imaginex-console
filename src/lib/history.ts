// The story of ImagineX, shown on the hidden /history page (not linked anywhere, not in the sitemap).
// TO MAINTAIN: add one entry here whenever a game launches or gets a major update, or the console itself
// changes in a way worth remembering. Newest or oldest, order does not matter: the page sorts by date.
//   kind "launch"   = a game arrived on the shelf (one per game)
//   kind "update"   = a major update to a game
//   kind "platform" = the console / website itself
// `game` is the id from games.ts (it gives the entry its colour and cover art).
export interface HistoryEntry {
  date: string; // YYYY-MM-DD
  kind: "launch" | "update" | "platform";
  game?: string;
  title: string;
  note?: string;
  when?: string; // shown instead of the exact date when only the rough time is known (e.g. "Late 2025"); `date` then just places it in order
  builtWith?: string; // for launches: the AI model(s) that built the game
}

// The AI models that have worked on ImagineX, in order of arrival (from the model credit on each commit).
export const models: { name: string; from: string; note: string }[] = [
  { name: "Gemini", from: "Before launch", note: "The original designs for Bloot and Tennis World." },
  { name: "Claude Opus 4.6", from: "April 2026", note: "Built the console and the two founding games." },
  { name: "Claude Opus 4.7", from: "April 2026", note: "Online leaderboards and Froggo Adventure." },
  { name: "Claude Fable 5", from: "June 2026", note: "The busiest builder so far: X-Bros, Divided States, Tank Wars, Creature Cove, Gridiron GM, Wilson's Spray World, Pig Merge Tycoon and most of Freight Nation." },
  { name: "Claude Opus 4.8", from: "June 2026", note: "Team Mode for Divided States." },
  { name: "Claude Opus 5", from: "July 2026", note: "Put Freight Nation on the shelf." },
  { name: "Claude Fable 5.1", from: "September 2026", note: "Crazy Golf Kingdom, plus updates to Gridiron GM and Tank Wars." },
  { name: "Claude Opus 5.5", from: "October 2026", note: "Console work and Gridiron GM updates." },
  { name: "Claude Fable 5.2", from: "December 2026", note: "Last Bastion, Dugout Dynasty, Crown of the Heartland and this history page." },
  { name: "Claude Opus 5.6", from: "December 2026", note: "Stillwater, and the later updates to Crown of the Heartland." },
];

export const history: HistoryEntry[] = [
  // ---------- before launch ----------
  { date: "2025-12-01", when: "Late 2025", kind: "platform", title: "ImagineX enters the design phase", note: "The idea for a web gaming console starts taking shape." },

  // ---------- April 2026 ----------
  { date: "2026-04-01", kind: "platform", title: "ImagineX is born", note: "The web gaming console goes live with a shelf of cartridges you click to play, and two founding games." },
  { date: "2026-04-01", kind: "launch", game: "bloot", builtWith: "Claude Opus 4.6, from an original design by Gemini", title: "Bloot", note: "Founding game #1: a mountain race to the top." },
  { date: "2026-04-01", kind: "launch", game: "tennis-world", builtWith: "Claude Opus 4.6, from an original design by Gemini", title: "Tennis World", note: "Founding game #2: a pixel-art tennis RPG." },
  { date: "2026-04-02", kind: "platform", title: "Cartridge sound + phones and tablets", note: "The console gets its cartridge-insert sound, and both games get touch controls and scale to fit mobile screens." },
  { date: "2026-04-03", kind: "platform", title: "Leaderboards with a tab per game", note: "Plus a nickname filter, and one entry per player per game." },
  { date: "2026-04-17", kind: "platform", title: "Leaderboards go worldwide", note: "Scores move to a shared online database, so everyone sees the same boards." },
  { date: "2026-04-20", kind: "launch", game: "froggo-adventure", builtWith: "Claude Opus 4.7", title: "Froggo Adventure", note: "A 16-bit style swamp platformer with a spin dash. Zone 2 arrived the same day." },
  { date: "2026-04-23", kind: "update", game: "froggo-adventure", title: "Zone 3: Crazy Mountain", note: "Froggo learns to climb walls, with a grip meter." },
  { date: "2026-04-25", kind: "update", game: "froggo-adventure", title: "Temple Depths + the Yeti Mech boss", note: "A second act for Zone 3, pre-boss checkpoints and a hidden 1UP." },

  // ---------- June 2026 ----------
  { date: "2026-06-09", kind: "platform", title: "X-Bros announced", note: "The platform fighter appears on the shelf as \"coming soon\"." },
  { date: "2026-06-11", kind: "launch", game: "divided-states", builtWith: "Claude Fable 5", title: "Divided States", note: "A Risk-style war for the US map, with dice, cards and a leaderboard." },
  { date: "2026-06-11", kind: "platform", title: "ImagineX shows up on Google", note: "Sitemap, search verification and preview cards for sharing links." },
  { date: "2026-06-12", kind: "update", game: "divided-states", title: "Draft, army placement and Team Mode", note: "Pick your starting states, name each player, and fight as teams with computer allies that work together." },

  // ---------- July 2026 ----------
  { date: "2026-07-01", kind: "launch", game: "tank-wars", builtWith: "Claude Fable 5", title: "Tank Wars", note: "Launched in the morning as \"Tank Bros\" and renamed Tank Wars the same day." },
  { date: "2026-07-01", kind: "update", game: "tank-wars", title: "Tank Wars v2.0", note: "Scrap money, a 5-tank garage and a 10-battle campaign, still on launch day." },
  { date: "2026-07-02", kind: "update", game: "tank-wars", title: "Online multiplayer", note: "Play a friend with a room code. Also new: realistic tank art, Jungle, City, Snow and Lava arenas, and the Minelayer and Ghost tanks." },
  { date: "2026-07-03", kind: "launch", game: "creature-cove", builtWith: "Claude Fable 5", title: "Creature Cove", note: "A creature-breeding idle game. Designed, built and launched in one day, with expeditions, daily requests and the Great Cove Tree." },
  { date: "2026-07-04", kind: "update", game: "creature-cove", title: "Elemental Shrines", note: "Shrines, premium decorations and a rebuilt island layout." },
  { date: "2026-07-24", kind: "launch", game: "freight-nation", builtWith: "Claude Opus 5 and Claude Fable 5", title: "Freight Nation", note: "Run a trucking company on a real map." },
  { date: "2026-07-25", kind: "update", game: "freight-nation", title: "Freight Nation goes nationwide", note: "All of the lower 48 states, special loads, a garage, driver careers, emergencies and depots." },
  { date: "2026-07-25", kind: "launch", game: "gridiron-gm", builtWith: "Claude Fable 5", title: "Gridiron GM", note: "Run a pro football franchise: draft, trade, and chase a championship." },
  { date: "2026-07-25", kind: "update", game: "tank-wars", title: "Tank Storm", note: "Survival mode: waves of enemies, bosses and perk picks." },

  // ---------- August 2026 ----------
  { date: "2026-08-03", kind: "launch", game: "wilson", builtWith: "Claude Fable 5", title: "Wilson's Spray World", note: "Free-draw graffiti with Wilson the zombie skater kid. Published with its own music the same day." },
  { date: "2026-08-10", kind: "update", game: "wilson", title: "Fairer scoring + real cover art", note: "Scoring retuned for hand-drawn art, and a trace guide to help." },
  { date: "2026-08-20", kind: "launch", game: "x-bros", builtWith: "Claude Fable 5", title: "X-Bros", note: "The platform fighter leaves \"coming soon\" and becomes playable. Wilson and Bigfoot joined the roster the same day." },
  { date: "2026-08-21", kind: "update", game: "x-bros", title: "X-Bros v1.0", note: "Items (Power Star, Taco, Bomb), a melody for every stage, local 2-player and 5 stages." },
  { date: "2026-08-21", kind: "platform", title: "The shelf is reordered", note: "Bloot goes first, as the founding game." },
  { date: "2026-08-22", kind: "update", game: "tank-wars", title: "Online co-op Storm + Campaign Act II", note: "Team up online against the Storm, fight The Phantom at wave 20, play battles 11-20, and earn the Bulwark and Hailstorm tanks." },
  { date: "2026-08-22", kind: "update", game: "x-bros", title: "X-Bros on iPad", note: "Full touch controls." },
  { date: "2026-08-23", kind: "update", game: "gridiron-gm", title: "Live Coach's Calls", note: "Make the big decisions during games, plus trade-deadline drama, storylines, a soundtrack, a Season Yearbook and Hall of Fame plaques." },
  { date: "2026-08-23", kind: "update", game: "tank-wars", title: "Daily Storm, Boss Rush and daily quests", note: "Everyone plays the same Storm each day." },
  { date: "2026-08-24", kind: "update", game: "tank-wars", title: "Streaks, 14 medals and a daily leaderboard" },
  { date: "2026-08-26", kind: "update", game: "tank-wars", title: "The Nexus, The Seraph and Convoy Escort", note: "A teleport arena, a beam boss, a new mode and a co-op duo leaderboard." },
  { date: "2026-08-27", kind: "update", game: "divided-states", title: "Region Rush, Blitz and save & resume", note: "New ways to win, battle forecasts, undo, and match stats." },
  { date: "2026-08-30", kind: "launch", game: "pig-merge-tycoon", builtWith: "Claude Fable 5", title: "Pig Merge Tycoon", note: "Merge pigs, find truffles, build the farm. Shiny pigs were added and removed on launch day." },
  { date: "2026-08-31", kind: "update", game: "pig-merge-tycoon", title: "Blue Ribbons and 30 pig tiers", note: "Milestone ribbons, sell-a-pig, and six more pigs to discover." },

  // ---------- September 2026 ----------
  { date: "2026-09-01", kind: "update", game: "pig-merge-tycoon", title: "Farm customization", note: "Decor shop, fence and barn paint, critters, a music box, and extra farms to visit." },
  { date: "2026-09-01", kind: "platform", title: "Every game gets its own page", note: "A /play page for each launched game, so people can find them by name." },
  { date: "2026-09-26", kind: "launch", game: "crazy-golf-kingdom", builtWith: "Claude Fable 5.1", title: "Crazy Golf Kingdom", note: "3D mini-golf where the holes are built by the computer, across 5 kingdoms. iPad support and Shot of the Day arrived on launch day." },
  { date: "2026-09-27", kind: "update", game: "crazy-golf-kingdom", title: "Levels, quests and finale holes", note: "XP, titles, achievements, five hand-built finale holes, a tutorial, leaderboards, and ball and club skins." },
  { date: "2026-09-27", kind: "platform", title: "New cartridge animation", note: "The cartridge now tilts into the slot in 3D, with a glow and lights." },

  // ---------- October 2026 ----------
  { date: "2026-10-02", kind: "update", game: "crazy-golf-kingdom", title: "Pirate Cove", note: "A sixth kingdom." },
  { date: "2026-10-05", kind: "platform", title: "Play counter and player profiles", note: "The console starts counting plays (and where in the world they come from), and profiles sync." },
  { date: "2026-10-07", kind: "update", game: "gridiron-gm", title: "Dynasty Score leaderboard + three save slots", note: "Followed the next day by a full visual makeover and a TV-style score ticker." },
  { date: "2026-10-21", kind: "update", game: "gridiron-gm", title: "2026 rosters and a deeper strategy game", note: "Plus a season card you can share." },
  { date: "2026-10-24", kind: "platform", title: "The /games catalog", note: "One page that lists every game." },
  { date: "2026-10-31", kind: "platform", title: "Security tune-up", note: "Safer leaderboards, and the stats pages locked to the owner." },

  // ---------- December 2026 ----------
  { date: "2026-12-10", kind: "launch", game: "last-bastion", builtWith: "Claude Fable 5.2", title: "Last Bastion", note: "Fantasy tower defense: 20 levels, 10 towers, a hero and 5 bosses." },
  { date: "2026-12-11", kind: "update", game: "last-bastion", title: "Daily Challenge and two new heroes", note: "Plus boons, medals and a difficulty rework." },
  { date: "2026-12-12", kind: "update", game: "last-bastion", title: "Veteran towers and leaderboards", note: "Bosses retuned after playtests, a new sound engine and kill streaks." },
  { date: "2026-12-13", kind: "update", game: "gridiron-gm", title: "A new front door, and it fits on a phone", note: "A proper title screen with a Quick Start, and a layout made for small screens. On 4th down you now make the real call, go for it, kick or punt, with the true odds in front of you." },
  { date: "2026-12-13", kind: "update", game: "last-bastion", title: "A wide world map", note: "The campaign map fills in as you free each region, towers visibly grow as you upgrade them, and a new leaderboard counts campaign stars." },
  { date: "2026-12-13", kind: "platform", title: "Player feedback inbox", note: "Players can now tell us what they think." },
  { date: "2026-12-18", kind: "update", game: "gridiron-gm", title: "Difficulty levels and a halftime call", note: "Smarter trades and a defensive focus too." },
  { date: "2026-12-19", kind: "launch", game: "dugout-dynasty", builtWith: "Claude Fable 5.2", title: "Dugout Dynasty", note: "Retro arcade baseball where you pitch, bat, field and steal, then spend your winnings building a ball club up through six leagues." },
  { date: "2026-12-19", kind: "platform", title: "The history page opens to everyone", note: "This page gets a link from the home page, and the home page now explains what ImagineX is, with every game and answers to common questions." },
  { date: "2026-12-19", kind: "update", game: "dugout-dynasty", title: "Trades, a draft and the passing years", note: "Swap players with other clubs, draft a youngster each winter, and watch your veterans age and retire. Plus injuries, season awards, a club record book, and wind, rain and night games." },
  { date: "2026-12-21", kind: "update", game: "dugout-dynasty", title: "A day at the ballpark", note: "Crowds that leap to their feet, slow-motion replays of home runs and great catches, and a card with a portrait for every batter. Players now come in different builds and skin tones with numbers on their backs, joined by a catcher in his gear and four umpires, and each league's park has its own landmark behind the outfield. Later the same day the swing, slides, dives and leaping catches were rebuilt from motion capture of real athletes." },
  { date: "2026-12-24", kind: "launch", game: "crown-of-the-heartland", builtWith: "Claude Fable 5.2", title: "Crown of the Heartland", note: "A fantasy RPG with a kingdom to build: raid dungeons in turn-based fights where every enemy shows its next move, win towns over one by one, and climb from a rusty sword to the crown. Before launch it was played and reviewed by four rounds of AI game critics, and reworked after each." },
  { date: "2026-12-24", kind: "update", game: "crown-of-the-heartland", title: "Sharper fights and towns with choices", note: "Enemies now wind up heavy blows you can block or break, every skill has its own picture, and rounds play out one blow at a time. Towns choose what to put first, and a full treasury can commission legendary gear. Shaped by three more rounds of AI game critics." },
  { date: "2026-12-24", kind: "update", game: "crown-of-the-heartland", title: "A smoother climb and a polish pass", note: "The early game now slopes instead of jumping: the second dungeon pushes back, and the first hard one is a fight, not a wall. Towns can be won three ways, raids can be sworn to an oath for richer pay, and choices made in a dungeon come back weeks later. Plus a round of pure polish after an outside review and four more rounds of AI critics." },
  { date: "2026-12-25", kind: "update", game: "crown-of-the-heartland", title: "A late game worth reaching", note: "Great works that change the rules of play, a Bottomless Deep where every floor has a twist and each new record earns a lasting boon, and renown: a reward earned only by hard things. Town troubles now have a second, rougher answer, bosses are shielded by the help they call, and the fight screen keeps the log and every enemy trick in one place." },
  { date: "2026-12-25", kind: "update", game: "crown-of-the-heartland", title: "The kingdom becomes a place", note: "Every town now has its own painting, and a second of the same spot grown rich. Your seat of power gets grander with your rank, and your hero's portrait ages into a veteran and then a monarch. Gold is harder to pile up, losing a dangerous raid has a real price, and the game can play a single careful move for you in any fight. Also fixed: a town steward could stop a week from ending when gold was low." },
  { date: "2026-12-26", kind: "update", game: "crown-of-the-heartland", title: "Faces, not forms", note: "Your hero now stands in a great hall with their gear around them, every companion has a painted scene of their own, and the rival lords glare down from banners until you break them. Buildings show how much gold they bring in, the game names the town closest to becoming a City, and the single careful move it can play for you now sees a heavy blow coming." },

  // ---------- January 2027 ----------
  { date: "2027-01-01", kind: "launch", game: "stillwater", builtWith: "Claude Opus 5.6", title: "Stillwater", note: "A calm 3D fishing game: cast to fish you can see, win the fight on the line, and build your own lake where visitors pay to fish. There is no music, just birds, frogs, crickets and water, and the sounds were tuned one by one by ear." },
  { date: "2027-01-01", kind: "update", game: "stillwater", title: "Stillwater: biggest fish records", note: "The Leaderboard page now shows the five biggest fish of each kind and who caught them, for all time and for this week. In the game, the Fish book shows your own biggest of each." },
  { date: "2027-01-01", kind: "update", game: "stillwater", title: "Stillwater: something new each day", note: "A fish of the day, three small goals, and eight keepsakes to earn for your lake, which you can now name and hang your biggest catches at. Every shadow has its own fish's shape, and the right bait finally matters." },
  { date: "2027-01-01", kind: "update", game: "stillwater", title: "Stillwater: Farwater, a big lake with your own boat", note: "Drive a wooden launch across open water, past a lighthouse and an old wrecked steamer, and follow the gulls and the fish finder to schools on the move. Eight new kinds of fish live out there, one of them a legend." },
  { date: "2027-01-01", kind: "update", game: "stillwater", title: "Stillwater: ice fishing on Lantern Lake", note: "A frozen lake with lantern-lit cabins, snow, and northern lights on clear nights. Pick one of five holes, let your line down, and watch the tip of your rod for a tug. Eight new kinds of fish swim under the ice, one of them a legend." },
  { date: "2027-01-01", kind: "update", game: "stillwater", title: "Stillwater: wild animals and a camera", note: "Now and then a deer, a moose, an eagle or something rarer visits Farwater. Get close without scaring it, take its picture, and hang your best ones at your lake. There are also three new boats to drive, one of them a giant swan." },
  { date: "2027-01-01", kind: "update", game: "stillwater", title: "Stillwater: lifelike wild animals", note: "Every wild animal at Farwater was made again and now looks real: otters swim in a line and pop up to look at you, a bald eagle dives for its dinner, and a moose wades in the reeds. The bear is now a grizzly." },
  { date: "2027-01-02", kind: "update", game: "stillwater", title: "Stillwater: a fishing cabin on the ice", note: "Buy a cabin for Lantern Lake and step inside: the stove glows, your line goes down through a hatch in the floor, and the northern lights shine through the glass roof. And when you fish with a fly, you now see the fly on the river instead of a bobber." },
  { date: "2027-01-02", kind: "update", game: "stillwater", title: "Stillwater: a wolf, an old story and sunken treasure", note: "A silver wolf now crosses Lantern Lake on some nights. Out on Farwater, six lost pieces tell what happened to the old steamer, and very rarely a treasure glints under the water. Each legendary fish is now one of a kind, too." },
  { date: "2027-01-02", kind: "update", game: "stillwater", title: "Stillwater: regulars, and feeding your fish", note: "Five familiar faces now come back to your lake, each with a story to tell. One of them draws your fish. And you can toss food on the water and watch your fish come up for it." },
];
