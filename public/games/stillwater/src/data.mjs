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
];
export const byId = Object.fromEntries(SPECIES.map(s => [s.id, s]));

export const BAITS = [
  { id:'worm', name:'Worm', likes:'A bit of all', tip:'Nearly anything takes a worm, slowly. Big hunters and carp want something better' },
  { id:'bread', name:'Bread', likes:'Carp, bluegill', tip:'Carp and bluegill come from far away for bread. Keep it still' },
  { id:'fly', name:'Fly', likes:'Trout, grayling', tip:'Trout and grayling rush to a fly, as long as it drifts. Do not pull it' },
  { id:'minnow', name:'Minnow', likes:'Bass, pike', river:'Bass, walleye', tip:'For hunters, and the big ones most of all. Tap to make it dart' },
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
export const SPOTS = {
  lake:{ id:'lake', name:'Stillwater', sub:'The quiet lake where it all starts', cost:0, zones:ZONES, snags:SNAGS, baits:['worm', 'bread', 'minnow'], reach:[3, 31] },
  river:{ id:'river', name:'Cutbank River', sub:'Moving water. Cast upstream and let the bait drift past the fish', cost:600, flow:riverFlow, out:riverOut, baits:['worm', 'fly', 'minnow'],
    zones:{ riffle:{ x:9, z:-9.5, r:4.5, name:'the riffle' }, boulders:{ x:-8.5, z:-15, r:5, name:'the boulders' }, pool:{ x:1, z:-25, r:5.5, name:'the deep pool' }, undercut:{ x:7, z:-35.5, r:4, name:'the far bank' } },
    snags:[{ x:-3.5, z:-20.5, r:.4 }, { x:14, z:-20, r:-.5 }, { x:10.5, z:-32, r:2.6 }] },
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
export function makeFish(sp, rnd) {
  const [lo, mode, hi] = sp.len;
  // most fish sit near the usual size, with a long thin tail of big ones
  const r = rnd();
  const len = r < .6 ? lo + (mode - lo) * Math.sqrt(r / .6) : mode + (hi - mode) * Math.pow((r - .6) / .4, 2.4);
  let color = 'normal', c = rnd();
  for (const k of ['golden','pearl','midnight']) { if (c < COLORS[k].odds) { color = k; break; } c -= COLORS[k].odds; }
  if (sp.legend) color = 'normal';
  const kg = sp.kgMax * Math.pow(len / hi, 3) * (.94 + .12 * rnd());
  const size = (len - lo) / (hi - lo); // 0..1
  const value = worth(sp, size, color);
  return { sp:sp.id, len:+len.toFixed(1), kg:+kg.toFixed(2), size:+size.toFixed(3), color, value, seed:Math.floor(rnd() * 1e9) };
}
export const medal = f => byId[f.sp].legend ? 'Legend' : f.size > .78 ? 'Trophy' : f.size > .55 ? 'Big one' : f.size > .28 ? 'Good size' : 'Small';
