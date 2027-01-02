// The fish of Stillwater, for its record boards. `max` is the heaviest the game can make (kg);
// public/games/stillwater/test/records.test.mjs checks this list against the game's own data.
export type FishRow = { id: string; name: string; at: "lake" | "river" | "quarry" | "ice" | "big"; max: number; legend?: boolean };
export const FISH: FishRow[] = [
  { id: "bluegill", name: "Bluegill", at: "lake", max: 0.96 },
  { id: "perch", name: "Yellow Perch", at: "lake", max: 1.17 },
  { id: "trout", name: "Rainbow Trout", at: "lake", max: 5.73 },
  { id: "bass", name: "Largemouth Bass", at: "lake", max: 6.15 },
  { id: "carp", name: "Common Carp", at: "lake", max: 18.02 },
  { id: "catfish", name: "Channel Catfish", at: "lake", max: 20.14 },
  { id: "pike", name: "Northern Pike", at: "lake", max: 16.96 },
  { id: "moonjaw", name: "Old Moonjaw", at: "lake", max: 41.34, legend: true },
  { id: "chub", name: "Creek Chub", at: "river", max: 0.34 },
  { id: "brook", name: "Brook Trout", at: "river", max: 1.7 },
  { id: "smallmouth", name: "Smallmouth Bass", at: "river", max: 3.82 },
  { id: "grayling", name: "Arctic Grayling", at: "river", max: 2.23 },
  { id: "brown", name: "Brown Trout", at: "river", max: 9.54 },
  { id: "walleye", name: "Walleye", at: "river", max: 8.48 },
  { id: "salmon", name: "King Salmon", at: "river", max: 33.92 },
  { id: "ironback", name: "Old Ironback", at: "river", max: 156.88, legend: true },
  { id: "crappie", name: "Black Crappie", at: "quarry", max: 2.33 },
  { id: "cisco", name: "Silver Cisco", at: "quarry", max: 2.01 },
  { id: "koi", name: "Runaway Koi", at: "quarry", max: 12.72 },
  { id: "striper", name: "Striped Bass", at: "quarry", max: 23.32 },
  { id: "char", name: "Arctic Char", at: "quarry", max: 11.66 },
  { id: "laker", name: "Lake Trout", at: "quarry", max: 28.62 },
  { id: "burbot", name: "Burbot", at: "quarry", max: 11.66 },
  { id: "foreman", name: "The Old Foreman", at: "quarry", max: 110.24, legend: true },
  { id: "smelt", name: "Rainbow Smelt", at: "ice", max: 0.32 },
  { id: "goldeye", name: "Goldeye", at: "ice", max: 2.01 },
  { id: "sauger", name: "Sauger", at: "ice", max: 3.6 },
  { id: "whitefish", name: "Lake Whitefish", at: "ice", max: 6.89 },
  { id: "cutthroat", name: "Cutthroat Trout", at: "ice", max: 9.01 },
  { id: "dolly", name: "Dolly Varden", at: "ice", max: 12.72 },
  { id: "sheefish", name: "Sheefish", at: "ice", max: 26.5 },
  { id: "queen", name: "The Snow Queen", at: "ice", max: 89.04, legend: true },
  { id: "whitebass", name: "White Bass", at: "big", max: 2.54 },
  { id: "drum", name: "Freshwater Drum", at: "big", max: 14.84 },
  { id: "kokanee", name: "Kokanee Salmon", at: "big", max: 3.6 },
  { id: "steelhead", name: "Steelhead", at: "big", max: 16.96 },
  { id: "bowfin", name: "Bowfin", at: "big", max: 10.18 },
  { id: "muskie", name: "Tiger Muskie", at: "big", max: 25.44 },
  { id: "bluecat", name: "Blue Catfish", at: "big", max: 69.96 },
  { id: "admiral", name: "The Admiral", at: "big", max: 118.72, legend: true },
];
export type RecordRow = { nickname: string; kg: number; date: number };
export type Board = Record<string, RecordRow[]>;
export type Records = { all: Board; week: Board };

// Weeks start on Monday at midnight US Eastern standard time.
const DAY = 86_400_000, EAST = 5 * 3_600_000;
export const weekOf = (ms: number) => Math.floor((Math.floor((ms - EAST) / DAY) + 3) / 7);

// One sortable number per catch: the weight first, then whoever was earlier. Because an equal weight sent
// later scores lower, a "greater only" write keeps the first date, and one write per catch is enough.
const SPAN = 1e10;
export const pack = (kg: number, ms: number) => Math.round(kg * 100) * SPAN + (SPAN - Math.floor(ms / 1000));
export const unpack = (score: number) => {
  const grams = Math.floor(score / SPAN);
  return { kg: grams / 100, date: (SPAN - (score - grams * SPAN)) * 1000 };
};
