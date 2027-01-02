// The rare color page: what counts as found, statues, fish born in the lake.  node test/rare.test.mjs
import * as P from '../src/park.mjs';
let bad = 0; const ok = (v, m) => { console.log(v ? 'ok  ' : 'FAIL', m); if (!v) bad++; };
const book = { bass:{ n:3, colors:['golden', 'midnight'] }, koi:{ n:1, colors:[] }, perch:{ n:1 }, moonjaw:{ n:1, colors:['golden', 'pearl', 'midnight'] } };
ok(P.PAIRS.length === 35 && P.rareCount(book) === 2, 'legends do not count, and old saves do'); ok(!P.statues(book).length, 'two colors are not enough');
const fish = [{ sp:'bass', color:'pearl' }, { sp:'bass', color:'pearl' }, { sp:'koi', color:'normal' }, { sp:'perch', color:'golden' }, { sp:'pike', color:'golden' }];
ok(JSON.stringify(P.tally(book, fish)) === '[["bass","pearl"],["perch","golden"]]' && !P.tally(book, fish).length, 'born in the lake counts, once'); ok(P.statues(book).join() === 'gold_bass', 'the third color brings the statue');
ok(P.bitOf('gold_bass').name === 'Golden Largemouth Bass' && P.charm([{ id:'gold_bass' }]) > 0, 'it can stand at the lake'); ok(['gold_moonjaw', 'gold_', 'gold_toString', 'gold_nope', null, 5].every(id => !P.bitOf(id)), 'nothing else passes for one'); ok(P.rareCount({}) === 0 && !P.statues({}).length, 'a new player has none');
process.exit(bad ? 1 : 0);
