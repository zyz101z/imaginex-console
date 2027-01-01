// Rod, reel and line. Pure numbers.
const more = (k, l) => Math.round(100 * k / (1 + k * l)); // what the next level adds to what you have now
export const GEAR = [
  { id:'rod', name:'Rod', costs:[150, 800, 4000, 15000], names:['Old bamboo rod', 'Ash rod', 'Glass rod', 'Carbon rod', 'Master rod'], does:'Casts farther and turns fish sooner', next:l => `Casts 8 ft farther and turns fish ${more(.17, l)}% faster` },
  { id:'reel', name:'Reel', costs:[120, 650, 3400, 13000], names:['Rusty reel', 'Brass reel', 'Ball bearing reel', 'Deep sea reel', 'Clockwork reel'], does:'Makes your big pulls stronger', next:l => `Big pulls tire the fish ${more(.17, l)}% more` },
  { id:'line', name:'Line', costs:[100, 550, 3000, 11000], names:['Old string', 'Braided line', 'Strong line', 'Silk steel line', 'Spider silk'], does:'Frays more slowly and takes more pull', next:l => `Lasts ${more(.12, l)}% longer before it snaps` },
];
export const newGear = () => ({ rod:0, reel:0, line:0 });
export const gearCost = (g, id) => GEAR.find(x => x.id === id).costs[g[id]] ?? null;
export const fightGear = g => ({ strength:1 + .028 * g.line, tough:1 + .12 * g.line, reel:1.9 + .08 * g.reel, heave:1 + .17 * g.reel, turn:1 + .17 * g.rod });
export const castMax = g => 31 + 2.5 * g.rod;
