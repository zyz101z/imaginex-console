// Fish, baits and places. Pure data: no drawing, no browser.
// bait: how much each kind likes worm / bread / minnow (0..1).  hours: [from,to] when it feeds (wraps midnight).
// fight: str = pull, stam = how long it lasts, speed = m/s on a run, moves = how often it picks each move.
export const SPECIES = [
  { id:'bluegill', name:'Bluegill', len:[11,17,29], kgMax:0.9, rarity:26, zones:['pads','reeds'], hours:[5,20],
    bait:{worm:1,bread:.8,minnow:.04}, nibbles:[1,3], window:.95, value:6,
    fight:{str:.42,stam:2.4,feint:0,speed:1.6,moves:{run:5,dive:1,jump:0,shake:3}},
    note:'Small, round and brave. Circles instead of running straight.' },
  { id:'perch', name:'Yellow Perch', len:[14,22,38], kgMax:1.1, rarity:24, zones:['reeds','rocks'], hours:[6,19],
    bait:{worm:1,bread:.3,minnow:.3}, nibbles:[1,2], window:.9, value:8,
    fight:{str:.46,stam:3.2,feint:0,speed:1.9,moves:{run:4,dive:2,jump:0,shake:4}},
    note:'Travels in groups near the rocks. Where there is one, there are more.' },
  { id:'trout', name:'Rainbow Trout', len:[22,38,74], kgMax:5.4, rarity:17, zones:['rocks','deep'], hours:[4,11],
    bait:{worm:.6,bread:.1,minnow:.8}, nibbles:[0,2], window:.62, value:22,
    fight:{str:.62,stam:8,feint:.2,speed:3.2,moves:{run:5,dive:1,jump:4,shake:2}},
    note:'Feeds in the cool of the morning. Jumps, and jumps again.' },
  { id:'bass', name:'Largemouth Bass', len:[24,38,66], kgMax:5.8, rarity:14, zones:['pads'], hours:[5,22],
    bait:{worm:.5,bread:.03,minnow:1}, nibbles:[0,1], window:.7, value:26,
    fight:{str:.7,stam:8,feint:.1,cover:.6,speed:2.7,moves:{run:4,dive:2,jump:3,shake:4}},
    note:'Waits under the lily pads for something to swim by.' },
  { id:'carp', name:'Common Carp', len:[32,55,98], kgMax:17, rarity:11, zones:['reeds','deep'], hours:[10,20],
    bait:{worm:.35,bread:1,minnow:0}, nibbles:[2,5], window:.85, value:30,
    fight:{str:.8,stam:11,feint:0,cover:.25,speed:2.5,moves:{run:7,dive:3,jump:0,shake:1}},
    note:'Tests the bait over and over before it commits. Then it does not stop.' },
  { id:'catfish', name:'Channel Catfish', len:[35,58,110], kgMax:19, rarity:8, zones:['deep'], hours:[18,6],
    bait:{worm:1,bread:.4,minnow:.5}, nibbles:[1,3], window:.8, value:38,
    fight:{str:.9,stam:10.5,feint:0,cover:.35,speed:1.8,moves:{run:2,dive:8,jump:0,shake:2}},
    note:'Comes up from the deep after dark. Dives and sulks on the bottom.' },
  { id:'pike', name:'Northern Pike', len:[45,72,125], kgMax:16, rarity:6, zones:['reeds','pads'], hours:[5,21],
    bait:{worm:.1,bread:0,minnow:1}, nibbles:[0,0], window:.5, value:55,
    fight:{str:.95,stam:11,feint:.5,cover:.35,speed:4.2,moves:{run:7,dive:1,jump:2,shake:4}},
    note:'No nibble, no warning. Sudden, very fast runs.' },
  { id:'moonjaw', name:'Old Moonjaw', len:[138,150,172], kgMax:39, rarity:.5, zones:['deep'], hours:[19,5], legend:true,
    bait:{worm:.1,bread:0,minnow:1}, nibbles:[2,3], window:.48, value:900,
    fight:{str:1.08,stam:24,feint:.55,cover:.45,speed:3.9,moves:{run:5,dive:3,jump:3,shake:3}},
    note:'A muskie older than the dock. Only ever seen at night.' },
  // ---- the river
  { id:'chub', at:'river', name:'Creek Chub', len:[10,16,28], kgMax:.32, rarity:24, zones:['riffle','boulders'], hours:[5,21],
    bait:{worm:1,fly:0.15,minnow:.1}, nibbles:[1,3], window:.95, value:8,
    fight:{str:.42,stam:2.4,feint:0,speed:1.8,moves:{run:5,dive:1,jump:0,shake:3}},
    note:'Small, hungry and everywhere. A good fish to learn the current on.' },
  { id:'brook', at:'river', name:'Brook Trout', len:[15,24,48], kgMax:1.6, rarity:22, zones:['riffle','boulders'], hours:[5,20],
    bait:{worm:.6,fly:1,minnow:.2}, nibbles:[0,2], window:.8, value:16,
    fight:{str:.5,stam:4.2,feint:.1,speed:2.5,moves:{run:5,dive:1,jump:2,shake:3}},
    note:'Painted like a stained glass window. Loves cold, broken water.' },
  { id:'smallmouth', at:'river', name:'Smallmouth Bass', len:[22,34,58], kgMax:3.6, rarity:15, zones:['boulders'], hours:[6,21],
    bait:{worm:.5,fly:.15,minnow:1}, nibbles:[0,1], window:.68, value:30,
    fight:{str:.74,stam:8.5,feint:.25,cover:.3,speed:3,moves:{run:4,dive:2,jump:4,shake:3}},
    note:'Sits behind a boulder, out of the current, and lets dinner come to it.' },
  { id:'grayling', at:'river', name:'Arctic Grayling', len:[22,34,56], kgMax:2.1, rarity:14, zones:['riffle','pool'], hours:[9,20],
    bait:{worm:.3,fly:1,minnow:.05}, nibbles:[0,1], window:.62, value:32,
    fight:{str:.6,stam:7,feint:.15,speed:2.9,moves:{run:5,dive:1,jump:3,shake:2}},
    note:'The fin on its back is a sail. It rises for flies all afternoon.' },
  { id:'brown', at:'river', name:'Brown Trout', len:[28,45,88], kgMax:9, rarity:11, zones:['pool','undercut'], hours:[17,9],
    bait:{worm:.5,fly:.8,minnow:.8}, nibbles:[1,3], window:.62, value:44,
    fight:{str:.8,stam:10,feint:.25,cover:.5,speed:3.3,moves:{run:5,dive:4,jump:2,shake:2}},
    note:'Old, careful, and always next to something to hide under.' },
  { id:'walleye', at:'river', name:'Walleye', len:[30,48,90], kgMax:8, rarity:9, zones:['pool'], hours:[18,7],
    bait:{worm:.5,fly:0,minnow:1}, nibbles:[1,3], window:.72, value:48,
    fight:{str:.84,stam:10,feint:.1,cover:.2,speed:2.6,moves:{run:5,dive:5,jump:0,shake:3}},
    note:'Its eyes are made for the dark. So are its habits.' },
  { id:'salmon', at:'river', name:'King Salmon', len:[60,85,135], kgMax:32, rarity:5, zones:['pool','undercut'], hours:[5,13],
    bait:{worm:.35,fly:.7,minnow:.9}, nibbles:[0,1], window:.55, value:115,
    fight:{str:.98,stam:13.5,feint:.35,cover:.2,speed:4.3,moves:{run:7,dive:1,jump:4,shake:2}},
    note:'On its way somewhere, and very annoyed about the delay.' },
  { id:'ironback', at:'river', name:'Old Ironback', len:[210,232,270], kgMax:148, rarity:.5, zones:['undercut'], hours:[4,9], legend:true,
    bait:{worm:1,fly:0,minnow:.2}, nibbles:[2,4], window:.55, value:2200,
    fight:{str:1.14,stam:28,feint:.2,cover:.3,speed:3.1,moves:{run:6,dive:6,jump:1,shake:2}},
    note:'A sturgeon with a back like a castle wall. It was here before the road.' },
  // ---- the quarry. deep: how far down it lives, in metres
  { id:'crappie', at:'quarry', name:'Black Crappie', len:[14, 24, 46], kgMax:2.2, rarity:24, zones:['ledge', 'open'], hours:[5, 21], deep:[1.5, 4.5],
    bait:{worm:.8,bread:.2,minnow:.9}, nibbles:[1, 2], window:0.9, value:18,
    fight:{str:.5,stam:4,feint:0,speed:2,moves:{run:5,dive:2,jump:0,shake:3}},
    note:'Hangs in the shade like a thrown handful of leaves. Its mouth tears easily, so be kind.' },
  { id:'cisco', at:'quarry', name:'Silver Cisco', len:[20, 30, 52], kgMax:1.9, rarity:20, zones:['open', 'wall'], hours:[4, 20], deep:[3, 7],
    bait:{worm:.7,bread:.1,minnow:.6}, nibbles:[0, 2], window:0.72, value:26,
    fight:{str:.56,stam:5.5,feint:.1,speed:3,moves:{run:6,dive:1,jump:2,shake:2}},
    note:'Bright as a coin dropped in the water. Travels in the middle, never near the floor.' },
  { id:'koi', at:'quarry', name:'Runaway Koi', len:[28, 46, 86], kgMax:12, rarity:13, zones:['ledge'], hours:[9, 20], deep:[0.6, 2.6],
    bait:{worm:.35,bread:1,minnow:0}, nibbles:[2, 4], window:0.85, value:58,
    fight:{str:.72,stam:9,feint:0,cover:.2,speed:2.6,moves:{run:7,dive:2,jump:0,shake:1}},
    note:'Somebody let a few go here years ago. They have done very well for themselves.' },
  { id:'striper', at:'quarry', name:'Striped Bass', len:[38, 62, 112], kgMax:22, rarity:13, zones:['open', 'wall'], hours:[5, 21], deep:[4, 8.5],
    bait:{worm:.3,bread:0,minnow:1}, nibbles:[0, 1], window:0.66, value:72,
    fight:{str:.86,stam:10.5,feint:.25,speed:3.9,moves:{run:7,dive:2,jump:1,shake:3}},
    note:'Seven stripes and no patience. It hits the bait and is already leaving.' },
  { id:'char', at:'quarry', name:'Arctic Char', len:[30, 48, 90], kgMax:11, rarity:11, zones:['wall', 'hole'], hours:[4, 17], deep:[7, 11],
    bait:{worm:.6,bread:0,minnow:.85}, nibbles:[0, 2], window:0.64, value:84,
    fight:{str:.82,stam:10,feint:.25,speed:3.3,moves:{run:5,dive:4,jump:2,shake:2}},
    note:'Red as a stove below, green as ice above. Likes the cold where the sun gives up.' },
  { id:'laker', at:'quarry', name:'Lake Trout', len:[45, 70, 128], kgMax:27, rarity:8, zones:['hole', 'wall'], hours:[4, 20], deep:[9, 13],
    bait:{worm:.4,bread:0,minnow:1}, nibbles:[1, 2], window:0.62, value:105,
    fight:{str:.94,stam:12,feint:.15,cover:.2,speed:3,moves:{run:5,dive:7,jump:0,shake:2}},
    note:'Older than it looks, and it looks old. Everything about it is slow except the first run.' },
  { id:'burbot', at:'quarry', name:'Burbot', len:[35, 55, 104], kgMax:11, rarity:8, zones:['hole'], hours:[19, 7], deep:[10.5, 13.5],
    bait:{worm:1,bread:.1,minnow:.7}, nibbles:[1, 3], window:0.78, value:98,
    fight:{str:.88,stam:10.5,feint:0,cover:.35,speed:2,moves:{run:2,dive:8,jump:0,shake:4}},
    note:'Half cod, half eel, and up all night. Found lying on the very bottom.' },
  { id:'foreman', at:'quarry', name:'The Old Foreman', len:[168, 188, 220], kgMax:104, rarity:0.5, zones:['hole'], hours:[20, 5], legend:true, deep:[12, 13.6],
    bait:{worm:.25,bread:0,minnow:1}, nibbles:[2, 3], window:0.5, value:3200,
    fight:{str:1.16,stam:28,feint:.3,cover:.45,speed:3.2,moves:{run:5,dive:7,jump:0,shake:3}},
    note:'A catfish as long as a door, living in the cab of the drowned truck. It has never once clocked out.' },
  // ---- Lantern Lake, under the ice
  { id:'smelt', at:'ice', name:'Rainbow Smelt', len:[13, 20, 32], kgMax:.3, rarity:24, zones:['near', 'mid'], hours:[0, 24], deep:[.8, 5],
    bait:{worm:1,minnow:.15,fly:.7}, nibbles:[1, 3], window:1.05, value:20,
    fight:{str:.26,stam:3,feint:0,speed:2.8,moves:{run:6,dive:3,jump:0,shake:3}},
    note:'Smells of fresh cucumber. Nobody knows why, and everybody checks.' },
  { id:'goldeye', at:'ice', name:'Goldeye', len:[22, 32, 52], kgMax:1.9, rarity:20, zones:['near', 'mid'], hours:[6, 21], deep:[.9, 4.5],
    bait:{worm:.7,minnow:.4,fly:1}, nibbles:[1, 2], window:.9, value:36,
    fight:{str:.42,stam:4.5,feint:.05,speed:3.2,moves:{run:8,dive:2,jump:0,shake:2}},
    note:'Its big yellow eyes are made for the dark under the ice.' },
  { id:'sauger', at:'ice', name:'Sauger', len:[24, 38, 62], kgMax:3.4, rarity:16, zones:['mid', 'deep'], hours:[15, 9], deep:[5, 10],
    bait:{worm:.35,minnow:1,fly:0}, nibbles:[1, 3], window:.8, value:48,
    fight:{str:.58,stam:6.5,feint:.05,speed:2.7,moves:{run:5,dive:6,jump:0,shake:3}},
    note:'The little cousin of the walleye, and much more awake in winter.' },
  { id:'whitefish', at:'ice', name:'Lake Whitefish', len:[30, 48, 78], kgMax:6.5, rarity:15, zones:['mid', 'deep'], hours:[5, 19], deep:[6, 11.5],
    bait:{worm:1,minnow:.1,fly:.6}, nibbles:[2, 4], window:.78, value:60,
    fight:{str:.66,stam:8,feint:.1,speed:3,moves:{run:6,dive:5,jump:0,shake:2}},
    note:'A tiny mouth and very good manners. It asks twice before it bites.' },
  { id:'cutthroat', at:'ice', name:'Cutthroat Trout', len:[28, 46, 84], kgMax:8.5, rarity:13, zones:['near', 'mid'], hours:[6, 20], deep:[1.2, 6],
    bait:{worm:.5,minnow:.6,fly:1}, nibbles:[0, 2], window:.7, value:72,
    fight:{str:.76,stam:9,feint:.2,speed:3.7,moves:{run:8,dive:2,jump:0,shake:3}},
    note:'Named for the red slash under its chin. It is really quite friendly.' },
  { id:'dolly', at:'ice', name:'Dolly Varden', len:[34, 54, 98], kgMax:12, rarity:11, zones:['deep', 'mid'], hours:[4, 18], deep:[6, 11],
    bait:{worm:.5,minnow:1,fly:.2}, nibbles:[0, 2], window:.66, value:88,
    fight:{str:.82,stam:10,feint:.25,speed:3.5,moves:{run:6,dive:5,jump:0,shake:3}},
    note:'Called after a pink-spotted dress in an old book. It wears it better.' },
  { id:'sheefish', at:'ice', name:'Sheefish', len:[58, 88, 142], kgMax:25, rarity:7, zones:['deep'], hours:[7, 19], deep:[7, 12.5],
    bait:{worm:.15,minnow:1,fly:0}, nibbles:[0, 1], window:.62, value:128,
    fight:{str:.92,stam:12,feint:.3,speed:4,moves:{run:8,dive:4,jump:0,shake:3}},
    note:'A silver giant from the far north. It came down one cold winter and liked it here.' },
  { id:'queen', at:'ice', name:'The Snow Queen', len:[150, 172, 205], kgMax:84, rarity:.4, zones:['deep'], hours:[19, 6], legend:true, deep:[10.5, 13],
    bait:{worm:.1,minnow:1,fly:.2}, nibbles:[1, 3], window:.5, value:4200,
    fight:{str:1.17,stam:28,feint:.35,speed:3.8,moves:{run:7,dive:6,jump:0,shake:3}},
    note:'A trout as white as the ice above it. On still nights you can see it pass under the lanterns.' },
  // ---- Farwater, the big lake
  { id:'whitebass', at:'big', name:'White Bass', len:[20, 30, 46], kgMax:2.4, rarity:24, zones:['deep', 'isle', 'light'], hours:[5, 21], deep:[.8, 4],
    bait:{worm:.5,fly:.2,minnow:1}, nibbles:[0, 2], window:.8, value:30,
    fight:{str:.6,stam:6,feint:.1,speed:3,moves:{run:6,dive:2,jump:1,shake:3}},
    note:'Hunts in packs and chases little fish to the top. Find the gulls and you have found them.' },
  { id:'drum', at:'big', name:'Freshwater Drum', len:[28, 44, 82], kgMax:14, rarity:20, zones:['bay', 'wreck'], hours:[6, 21], deep:[2, 8],
    bait:{worm:1,fly:0,minnow:.3}, nibbles:[1, 3], window:.85, value:46,
    fight:{str:.6,stam:7,feint:0,speed:2.4,moves:{run:4,dive:6,jump:0,shake:3}},
    note:'It grunts like a drum when you lift it out. Nobody has told it that fish are quiet.' },
  { id:'kokanee', at:'big', name:'Kokanee Salmon', len:[24, 36, 62], kgMax:3.4, rarity:15, zones:['deep', 'light'], hours:[4, 20], deep:[5.5, 10.5],
    bait:{worm:.35,fly:1,minnow:.3}, nibbles:[0, 2], window:.7, value:64,
    fight:{str:.66,stam:7.5,feint:.15,speed:3.3,moves:{run:6,dive:2,jump:3,shake:2}},
    note:'A salmon that never goes to sea. Turns bright red in autumn, and it is always autumn here.' },
  { id:'steelhead', at:'big', name:'Steelhead', len:[45, 68, 112], kgMax:16, rarity:14, zones:['light', 'isle', 'deep'], hours:[5, 20], deep:[1, 5],
    bait:{worm:.35,fly:.9,minnow:.6}, nibbles:[0, 1], window:.62, value:88,
    fight:{str:.84,stam:10.5,feint:.3,speed:4.1,moves:{run:7,dive:1,jump:5,shake:2}},
    note:'A rainbow trout that grew up in big water and came back as something else.' },
  { id:'bowfin', at:'big', name:'Bowfin', len:[38, 58, 98], kgMax:9.6, rarity:13, zones:['bay'], hours:[17, 10], deep:[.6, 3],
    bait:{worm:.9,fly:0,minnow:.8}, nibbles:[1, 2], window:.74, value:92,
    fight:{str:.84,stam:10.5,feint:.2,cover:.3,speed:2.8,moves:{run:4,dive:4,jump:1,shake:6}},
    note:'Its kind is older than most mountains. It still has not learned to let go.' },
  { id:'muskie', at:'big', name:'Tiger Muskie', len:[62, 92, 142], kgMax:24, rarity:8, zones:['bay', 'isle'], hours:[5, 21], deep:[.9, 4.5],
    bait:{worm:.1,fly:0,minnow:1}, nibbles:[0, 1], window:.54, value:165,
    fight:{str:.9,stam:11.5,feint:.35,cover:.3,speed:4.2,moves:{run:7,dive:1,jump:2,shake:4}},
    note:'Striped like a tiger and about as friendly. Follows the bait and thinks it over.' },
  { id:'bluecat', at:'big', name:'Blue Catfish', len:[60, 95, 168], kgMax:66, rarity:8, zones:['wreck', 'deep'], hours:[18, 8], deep:[8, 13],
    bait:{worm:.9,fly:0,minnow:.8}, nibbles:[1, 3], window:.76, value:180,
    fight:{str:.91,stam:12,feint:.05,cover:.25,speed:2.3,moves:{run:3,dive:8,jump:0,shake:2}},
    note:'The biggest thing on the bottom of the lake, and it knows it. Bring a strong line.' },
  { id:'admiral', at:'big', name:'The Admiral', len:[198, 218, 252], kgMax:112, rarity:.2, zones:['wreck'], hours:[19, 6], legend:true, deep:[6, 12],
    bait:{worm:.1,fly:.2,minnow:1}, nibbles:[1, 3], window:.5, value:4800,
    fight:{str:1.18,stam:30,feint:.4,cover:.35,speed:4,moves:{run:7,dive:4,jump:3,shake:2}},
    note:'A giant taimen that took command of the steamer the night it went down. It still makes its rounds.' },
];
export const byId = Object.fromEntries(SPECIES.map(s => [s.id, s]));

export const BAITS = [
  { id:'worm', name:'Worm', likes:'A bit of all', at:{ ice:'Smelt, whitefish', quarry:'Burbot, crappie', big:'Drum, bowfin' }, tip:'Nearly anything takes a worm, slowly. Big hunters and carp want something better' },
  { id:'bread', name:'Bread', likes:'Carp, bluegill', at:{ quarry:'Koi' }, tip:'Carp and bluegill come from far away for bread. Keep it still' },
  { id:'fly', name:'Fly', likes:'Trout, grayling', at:{ ice:'Goldeye, cutthroat', big:'Steelhead, kokanee' }, tip:'Trout and grayling rush to a fly, as long as it drifts. Do not pull it' },
  { id:'minnow', name:'Minnow', likes:'Bass, pike', at:{ ice:'Sauger, the big ones', river:'Bass, walleye', quarry:'The big ones', big:'White bass, muskie' }, tip:'For hunters, and the big ones most of all. Tap to make it dart' },
];
// How much this very fish wants this bait, 0 to about 1.2. The bait never changes what a fish is, only whether it comes.
export function keen(sp, size, kind) {
  const love = sp.bait[kind] || 0; if (sp.legend) return love;
  if (kind === 'worm') return love * (love < 1 ? 1 - .85 * Math.max(0, Math.min(1, (size - .35) / .4)) : 1) * .6; // those that prefer something else get choosy as they grow
  if (kind === 'minnow') return love * Math.min(1.25, .4 + 1.3 * size); // a big mouth wants a real meal
  return love;
}
export const tempted = (sp, size, kind) => Math.min(1, 1.25 * keen(sp, size, kind) / (kind === 'worm' && !sp.legend ? .6 : 1)); // the chance it cares at all: it makes up its mind once a cast
export const adores = (sp, kind) => kind !== 'worm' && sp.bait[kind] >= .8; // sees it from further off, and hurries

// Player stands at 0,0 on the end of the dock and looks toward -z. Metres.
export const ZONES = {
  pads:  { x:-12, z:-11, r:5.5, name:'the lily pads' },
  reeds: { x:15,  z:-9,  r:5,   name:'the reeds' },
  rocks: { x:10,  z:-21, r:5,   name:'the rocks' },
  deep:  { x:-4,  z:-25, r:7,   name:'the deep water' },
};

// dead trees lying in the water: a fish that reaches one rubs the line on it
export const SNAGS = [{ x:-4.5, z:-15.5, r:.6 }, { x:5.2, z:-12.5, r:-.9 }, { x:-16, z:-21, r:1.9 }, { x:3, z:-27, r:.2 }];

// ---- the river: it runs from left to right. You stand at 0,0 on the near bank.
export const riverMid = x => -21 + 3.2 * Math.sin(x * .045 + .4);
export const riverHalf = x => 19.3 + 1.6 * Math.sin(x * .09 + 2);
export const riverOut = (x, z) => Math.abs(z - riverMid(x)) - riverHalf(x); // metres outside the water, negative = in it
export const riverFlow = (x, z) => { const k = Math.min(1, Math.abs(z - riverMid(x)) / riverHalf(x)), v = .2 + .5 * (1 - k * k), s = .144 * Math.cos(x * .045 + .4), l = Math.hypot(1, s); return [v / l, v * s / l]; };
export const BOULDERS = [[-10, -13.5, 1.9], [-6.6, -16.4, 1.15], [-13, -17, 1.4], [4.6, -19.5, 1.5], [15, -14, 1.1], [13, -27, 1.8], [-17, -28, 2.1], [0.5, -33.5, 1.2]];
// ---- the quarry: a square pit with stone walls, filled to the brim. You stand at 0,0 on the loading side.
export const PIT = 14; // metres to the floor
export const quarryOut = (x, z) => { const a = Math.abs(x + 1) / 30, b = Math.abs(z + 23) / 22.4, k = Math.pow(a ** 5 + b ** 5, .2); return (k - 1) * 23 + .5 * Math.sin(x * .55) * Math.cos(z * .41); };
export const LEDGE = { x:11.5, z:-10, r:6.5 }; // where the first cut stopped: shallow
export function quarryDepth(x, z) { const d = -quarryOut(x, z); if (d <= 0) return 0; const t = Math.min(1, d / 6), wall = PIT * t * t * (3 - 2 * t), l = Math.hypot(x - LEDGE.x, z - LEDGE.z), s = Math.max(0, Math.min(1, (l - LEDGE.r + 1) / 2.6)); return Math.max(.05, Math.min(wall, 2.9 + (PIT - 2.9) * s)); }
// ---- Farwater: a real lake, half a kilometre long, crossed by boat. World metres; the boat's own place is HULL.
export const ISLES = [{ id:'pine', x:58, z:-52, r:25 }, { id:'rock', x:-64, z:-84, r:9.5 }, { id:'wreck', x:150, z:22, r:7.5 }, { id:'stone', x:-34, z:74, r:12 }];
export function bigOut(x, z) { // metres outside the water, negative in it
  const a = Math.atan2(z, x / 1.35), R = 150 * (1 + .13 * Math.sin(2 * a + .6) + .1 * Math.sin(3 * a + 2) + .05 * Math.sin(5 * a + 1) + .016 * Math.sin(13 * a)); let d = (Math.hypot(x / 1.35, z) - R) * 1.1;
  for (const i of ISLES) { const b = Math.atan2(z - i.z, x - i.x); d = Math.max(d, i.r * (1 + .16 * Math.sin(2 * b + i.x) + .09 * Math.sin(5 * b + i.z)) - Math.hypot(x - i.x, z - i.z)); } return d; }
export const BAY = { x:-168, z:34, r:52 }; // shallow and full of reeds
export function bigDepth(x, z) { const d = -bigOut(x, z); if (d <= 0) return 0; const t = Math.min(1, d / 30), b = Math.max(0, Math.min(1, (Math.hypot(x - BAY.x, z - BAY.z) - BAY.r + 12) / 34)), hill = .84 + .16 * Math.sin(x * .031 + 1) * Math.cos(z * .037); return Math.max(.05, Math.min(13.8, (.35 * t + .65 * t * t * (3 - 2 * t)) * 14 * hill * (.2 + .8 * b))); }
export const HULL = { x:0, z:0, h:0 }; // where the boat is, and which way she points. Her own frame looks toward -z
export const toWorld = (x, z) => { const c = Math.cos(HULL.h), s = Math.sin(HULL.h); return [HULL.x + x * c + z * s, HULL.z - x * s + z * c]; };
export const toLocal = (x, z) => { const c = Math.cos(HULL.h), s = Math.sin(HULL.h), a = x - HULL.x, b = z - HULL.z; return [a * c - b * s, a * s + b * c]; };
// Lantern Lake: you sit on the ice, and five holes are already drilled, each over deeper water than the last
export const iceOut = (x, z) => (Math.hypot(x / 74, (z + 30) / 46) - 1) * 46 + 2.4 * Math.sin(Math.atan2(z + 30, x) * 5 + 1) + 1.5 * Math.sin(Math.atan2(z + 30, x) * 9);
export const iceDepth = (x, z) => { const d = -iceOut(x, z); if (d <= 0) return 0; const t = Math.max(0, Math.min(1, (x + 7) / 13)); return Math.max(.05, Math.min(d * .7, 4.6 + 9 * t * t * (3 - 2 * t))); };
export const HOLES = [-.6, -.3, 0, .3, .6].map(a => ({ a, x:Math.sin(a) * 8.6, z:.2 - Math.cos(a) * 8.6, r:.4 }));
export const SPOTS = {
  lake:{ id:'lake', name:'Stillwater', sub:'The quiet lake where it all starts', cost:0, zones:ZONES, snags:SNAGS, baits:['worm', 'bread', 'minnow'], reach:[3, 31] },
  river:{ id:'river', name:'Cutbank River', sub:'Moving water. Cast upstream and let the bait drift past the fish', cost:600, flow:riverFlow, out:riverOut, baits:['worm', 'fly', 'minnow'],
    zones:{ riffle:{ x:9, z:-9.5, r:4.5, name:'the riffle' }, boulders:{ x:-8.5, z:-15, r:5, name:'the boulders' }, pool:{ x:1, z:-25, r:5.5, name:'the deep pool' }, undercut:{ x:7, z:-35.5, r:4, name:'the far bank' } },
    snags:[{ x:-3.5, z:-20.5, r:.4 }, { x:14, z:-20, r:-.5 }, { x:10.5, z:-32, r:2.6 }] },
  quarry:{ id:'quarry', name:'Bluestone Quarry', sub:'Clear water, a very long way down. Let the bait sink, and stop it beside the fish', cost:2500, out:quarryOut, deep:quarryDepth, baits:['worm', 'bread', 'minnow'],
    zones:{ ledge:{ ...LEDGE, r:4.6, name:'the ledge' }, open:{ x:-3, z:-16, r:6.5, name:'the open water' }, wall:{ x:-15, z:-24, r:5.5, name:'the west wall' }, hole:{ x:6, z:-29, r:6, name:'the deep hole' } },
    snags:[{ x:-9.5, z:-20.5, r:.3 }, { x:13, z:-27, r:2.2 }, { x:-1, z:-33, r:1.2 }] },
  ice:{ id:'ice', name:'Lantern Lake', sub:'Frozen over, and clear as glass. Pick a hole, let the line down, and watch for a tug', cost:5000, ice:true, out:iceOut, deep:iceDepth, baits:['worm', 'fly', 'minnow'], snags:[], zones:{ near:{ x:-4.6, z:-8.6, r:4.4 }, mid:{ x:.3, z:-9.6, r:4.8 }, deep:{ x:4.8, z:-8.8, r:4.2 } } },
  big:{ id:'big', name:'Farwater', sub:'A big lake, and a boat of your own. Look for gulls and jumping fish, stop beside them, and cast', cost:8000, boat:true, out:(x, z) => bigOut(...toWorld(x, z)), deep:(x, z) => bigDepth(...toWorld(x, z)), baits:['worm', 'fly', 'minnow'], snags:[],
    zones:{ bay:{ ...BAY, r:40, name:'Reed Bay' }, isle:{ x:58, z:-52, r:52, name:'Pine Island' }, light:{ x:-64, z:-84, r:38, name:'the lighthouse' }, wreck:{ x:150, z:22, r:32, name:'the old steamer' }, deep:{ x:0, z:6, r:52, name:'the deep middle' } } },
};
for (const s of SPECIES) s.at ||= 'lake';
export const speciesAt = spot => SPECIES.filter(s => s.at === spot);

export const COLORS = { // rare colourings
  normal:{ name:'', odds:0, mult:1 },
  golden:{ name:'Golden', odds:1/90, mult:6 },
  pearl:{ name:'Pearl', odds:1/160, mult:9 },
  midnight:{ name:'Midnight', odds:1/160, mult:9 },
};

export const inHours = ([a,b], t) => a < b ? t >= a && t < b : t >= a || t < b;

export const worth = (sp, size, color) => Math.max(1, Math.round(sp.value * (.5 + 2.6 * size) * COLORS[color].mult));
export function makeFish(sp, rnd, luck = 1) { // luck: how many times as likely a rare color is
  const [lo, mode, hi] = sp.len;
  // most fish sit near the usual size, with a long thin tail of big ones
  const r = rnd();
  const len = r < .6 ? lo + (mode - lo) * Math.sqrt(r / .6) : mode + (hi - mode) * Math.pow((r - .6) / .4, 2.4);
  let color = 'normal', c = rnd();
  for (const k of ['golden','pearl','midnight']) { if (c < COLORS[k].odds * luck) { color = k; break; } c -= COLORS[k].odds * luck; }
  if (sp.legend) color = 'normal';
  const kg = sp.kgMax * Math.pow(len / hi, 3) * (.94 + .12 * rnd());
  const size = (len - lo) / (hi - lo); // 0..1
  const value = worth(sp, size, color);
  return { sp:sp.id, len:+len.toFixed(1), kg:+kg.toFixed(2), size:+size.toFixed(3), color, value, seed:Math.floor(rnd() * 1e9) };
}
export const medal = f => byId[f.sp].legend ? 'Legend' : f.size > .78 ? 'Trophy' : f.size > .55 ? 'Big one' : f.size > .28 ? 'Good size' : 'Small';

// the cabin for Lantern Lake: it changes where you sit, not how the fish bite
export const CABIN = { name:'Fishing cabin', cost:4500, text:'Fish from the warm side of the glass: a stove, a big window, and a hatch in the floor. Pull it over any of the five holes', paints:[['Barn red', '#9c3a2e'], ['Pine green', '#3f6350'], ['Lake blue', '#3f6784'], ['Honey', '#b98a4a']] };
// boats for Farwater: looks only, they all drive the same. The first one comes with the lake
export const BOATS = [
  { id:'launch', name:'Wooden launch', cost:0, text:'The old lake boat that came with the place', paints:[['Teal', '#2f6b70'], ['Barn red', '#8a3428'], ['Navy', '#27406b'], ['Cream', '#d9cfb4']] },
  { id:'bass', name:'Bass boat', cost:3500, text:'Low, sleek and sparkly, with a fishing chair up front', paints:[['Red flake', '#b3201c'], ['Blue flake', '#1d4fa8'], ['Green flake', '#1d7a3c'], ['Black flake', '#23262e']] },
  { id:'pontoon', name:'Pontoon boat', cost:5000, text:'Couches, a table, and little lights that come on at dusk', paints:[['Navy', '#2b4470'], ['Burgundy', '#7a2538'], ['Seafoam', '#4f9c8c'], ['Sunset', '#d9772e']] },
  { id:'swan', name:'Swan boat', cost:7500, text:'Very graceful. The real birds are not sure about it', paints:[['White', '#f4f2ea'], ['Pink', '#f0a6bd'], ['Black', '#2c2c33'], ['Gold', '#dcae42']] },
];
