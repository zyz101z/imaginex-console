// The regulars: five people who keep coming back to your lake, each with a small story in five parts. Pure rules and words, no drawing.
// A part with `ok` waits until your lake (or you) can answer it; until then they say `ask`. Nobody is ever cross and nothing runs out.
import { medal } from './data.mjs';
const kinds = l => new Set(l.fish.map(f => f.sp)).size, top = l => [...l.fish].sort((a, b) => b.kg - a.kg)[0] || null;
export const REGULARS = [
  { id:'hobb', name:'Old Hobb', look:'grandad', gift:'chair', from:c => c.l.fish.length > 0, parts:[
    { say:'So this is the place. I’m Hobb. I fished here as a boy, before the trees got so tall. Don’t mind me, I only came to look at the water.' },
    { say:'My brother Walt and I shared one rod. One of us fished and the other gave advice. I gave a great deal of advice.' },
    { ask:'There was a catfish in here once that pulled Walt clean off the dock. I would like to see a catfish in this lake again.', want:'A catfish in your lake', ok:c => c.l.fish.some(f => /cat/.test(f.sp)), say:'There it is, a catfish! One like that pulled Walt clean off the dock. He went in with his boots on and came up laughing. He still says he let go on purpose.' },
    { say:'I wrote to Walt about your catfish. He wrote back one word: “Bigger?”' },
    { ask:'Walt won’t believe any of it until there is a real trophy in here. You know how he is. Well, you don’t. But he is.', want:'A trophy fish in your lake', ok:c => c.l.fish.some(f => ['Trophy', 'Legend'].includes(medal(f))), say:'I told Walt about your big one. He is coming in the spring, and he is bringing the rod. This was our chair. It ought to be by the water.' }],
    chat:['Nothing is biting. Lovely, isn’t it?', 'I always sit on this side. The other side is for people in a hurry.', 'Walt says hello. He also says I am holding the rod wrong.'], news:['Old Hobb Expects His Brother', 'The two of them last fished here as boys. There will be one rod and a great deal of advice.'] },
  { id:'juniper', name:'Juniper', look:'girl', gift:'easel', from:c => c.l.fish.length > 2, parts:[
    { say:'Hi! I draw fish. I don’t catch them, because then they wiggle. Can I draw yours?' },
    { draw:c => top(c.l), say:'I did your biggest one! The fins are the hard part. You can look, but don’t touch, it’s still wet.' },
    { ask:'I always write the name at the bottom. But your fish don’t have names! Could you name one? Any one. Just tap a fish.', want:'A fish with a name', ok:c => c.l.fish.some(f => f.name), draw:c => c.l.fish.find(f => f.name), say:'That is a perfect name. I wrote it in my best letters.' },
    { ask:'I have used up all my blue, and I have a special pencil and no special fish. Do you know any that are gold, or pearl, or really, really dark?', want:'A fish with a rare color in your lake', ok:c => c.l.fish.some(f => f.color !== 'normal'), draw:c => c.l.fish.find(f => f.color !== 'normal'), say:'I got to use the special pencil! Look! LOOK!' },
    { draw:c => top(c.l), say:'My teacher put all my fish on the wall. Somebody asked if I had been to the sea. I said no, somewhere better. You can have my easel, I got a new one.' }],
    chat:['Shh. I’m doing the scales. There are a lot of scales.', 'That one has a funny face. I like that one.', 'I tried to draw the water. It keeps moving.'], news:['Young Artist’s Fish Go on the Wall', 'Every one of them was drawn from life, at the edge of the same quiet lake.'] },
  { id:'wendell', name:'Wendell', look:'boy', gift:'boot', from:c => c.l.fish.length > 3 && c.of('hobb').n > 0, parts:[
    { say:'I’m Wendell. I’ve been fishing for two whole years. So far I’ve caught a hat, a branch and my own sleeve. No fish.' },
    { say:'I got something today! It was a boot. It isn’t even the same size as the last boot.' },
    { ask:'Maybe they just aren’t hungry when I come. Do you ever feed them?', want:'Feed your fish', ok:c => c.l.feeds > 0, say:'I heard you feed them, and they all come up! One of them looked at me. Right at me!' },
    { ask:'I think you need more kinds of fish. One of them has to like me. Maybe six kinds?', want:'Six kinds of fish in your lake', ok:c => kinds(c.l) > 5, say:'I had a bite! A real one! It got away, but it was MY bite.' },
    { say:'I CAUGHT ONE! It was this long! I let it go again, because it looked like it had somewhere to be. You can have my boots now. I put flowers in them.' }],
    chat:['Don’t tell me. I know. The hook is in my sleeve again.', 'Was that a bite? That was a bite. That was the wind.', 'Captain Rusk says patience is half of it. What is the other half?'], news:['Wendell Catches a Fish', 'It took two years. Witnesses say he told it thank you.'] },
  { id:'pell', name:'Mr. Pell', look:'cap', gift:'birdbath', from:c => kinds(c.l) > 3, parts:[
    { say:'Pell. I don’t care for fishing. I count things. So far today: eleven birds, four clouds, and you.' },
    { say:'I have counted your fish. Then one of them came up twice, and I had to start again.' },
    { ask:'Most lakes have about six kinds of fish. I count them on one hand, and a thumb. If you had ten kinds, I would need both hands.', want:'Ten kinds of fish in your lake', ok:c => kinds(c.l) > 9, say:'Ten kinds of fish. Both hands. I have written it down in ink.' },
    { ask:'A lake should have things to count on dry land, too. Half a dozen nice ones, say. I am not fussy about which.', want:'Six decorations at your lake', ok:c => c.l.decor.length > 5, say:'I counted my way right round the lake today, and there was something to look at the whole way. Then I sat down. I believe I enjoyed myself.' },
    { say:'I caught a fish today. It was an accident, I was only holding the rod for somebody. Please don’t tell anyone. I brought you a bath for the birds, so that they will stay still.' }],
    chat:['Nineteen. No. Eighteen. That one was a leaf.', 'Somebody has moved a duck.', 'You have been very quiet. I appreciate that in a lake.'], news:['Mr. Pell Seen Smiling', 'He says it was the sun in his eyes. There were four witnesses. He counted them.'] },
  { id:'rusk', name:'Captain Rusk', look:'jacket', gift:'wheel', from:c => !!c.save.spots?.big, parts:[
    { say:'Captain Rusk. I run the mail boat on Farwater. It’s nice to sit by some water that doesn’t need steering.' },
    { say:'Have you seen the old steamer out there? My grandmother was aboard, the night she went down. She never told it the same way twice.' },
    { ask:'Her name was Elsie. She lost a music box that night, and she hummed the tune all her life. If you ever pull one up from the bottom of Farwater, I would dearly like to hear it.', want:'The music box from Farwater', ok:c => c.save.finds?.ch > 2, say:'You found a music box? “Elsie, age 7.” That’s my grandmother. And that is the tune she always hummed. Give me a minute, would you? It’s only the wind in my eyes.' },
    { ask:'Somebody must know how that night ended. Her captain would have kept a logbook. A good captain always does.', want:'The logbook from Farwater', ok:c => c.save.finds?.ch > 5, say:'So it’s in the logbook: all 43, and Biscuit. Grandmother had it right after all. She always said that the dog was the bravest one aboard.' },
    { say:'I have painted a new name on the mail boat: Marigold. It was time somebody rang that bell again. This is the wheel from my old boat. I think it should have a good view.' }],
    chat:['Wind from the west tomorrow. You didn’t ask, but now you know.', 'The mail can wait. It’s mostly catalogs.', 'You keep a tidy lake. I notice these things.'], news:['A New Marigold on Farwater', 'The mail boat has a new name and a very old bell. It rings at every landing.'] },
];
export const regular = Object.fromEntries(REGULARS.map(r => [r.id, r]));
export const GAP = 10 * 60e3; // between two parts of the same story
const blank = () => ({ n:0, t:0, a:-1, c:0 }), num = (v, hi) => Number.isFinite(v) && v >= 0 ? Math.min(hi, v) : 0;
export function mend(o, now = Date.now()) { const out = {}; if (!o || typeof o !== 'object' || Array.isArray(o)) return out; for (const r of REGULARS) { const q = Object.hasOwn(o, r.id) ? o[r.id] : null; if (q && typeof q === 'object') out[r.id] = { n:Math.floor(num(q.n, r.parts.length)), t:num(q.t, now), a:Number.isInteger(q.a) ? Math.min(q.a, r.parts.length) : -1, c:Math.floor(num(q.c, 1e6)) }; } return out; }
const of = (l, id) => l.regs?.[id] || blank(), ctx = save => ({ save, l:save.lake, of:id => of(save.lake, id) });
export const known = l => REGULARS.filter(r => of(l, r.id).n > 0);
export const finished = l => REGULARS.filter(r => of(l, r.id).n >= r.parts.length);
/** has this one something new to say now? */
export function ready(save, id, now = Date.now()) { const r = regular[id], q = of(save.lake, id), p = r.parts[q.n], c = ctx(save); if (!p || (q.n && now - q.t < GAP)) return false; if (!q.n && !r.from(c)) return false; return !p.ok || p.ok(c) || q.a !== q.n; }
/** who walks in next: a regular's id, or null for somebody passing through */
export function next(save, rnd = Math.random, now = Date.now()) { const c = ctx(save), can = REGULARS.filter(r => of(c.l, r.id).n || r.from(c)), news = can.filter(r => ready(save, r.id, now)); if (!known(c.l).length) return can.some(r => r.id === 'hobb') ? 'hobb' : null; if (rnd() > (news.length ? .6 : .2)) return null; const list = news.length && rnd() < .85 ? news : can; return list[Math.floor(rnd() * list.length)].id; }
/** you say hello. Returns what they say, and what changed */
export function talk(save, id, now = Date.now()) {
  const l = save.lake, r = regular[id], c = ctx(save), q = (l.regs ||= {})[id] ||= blank(), p = r.parts[q.n];
  if (p && (!q.n || now - q.t >= GAP)) { if (!p.ok || p.ok(c)) { q.n++; q.t = now; const last = q.n === r.parts.length; return { text:p.say, fresh:true, part:q.n, draw:p.draw?.(c) || null, gift:last ? r.gift : null }; } if (q.a !== q.n) { q.a = q.n; return { text:p.ask, fresh:true, want:p.want }; } }
  const wish = p?.ok && q.a === q.n && !p.ok(c) ? p.want : null; if (wish && q.c % 2 === 0) { q.c++; return { text:p.ask, want:wish }; } return { text:r.chat[(q.c++ + q.n) % r.chat.length], want:wish };
}
/** for the list: where each story is */
export function tale(save, id) { const r = regular[id], q = of(save.lake, id), p = r.parts[q.n]; return { r, n:q.n, of:r.parts.length, last:q.n ? r.parts[q.n - 1].say : '', want:p?.ok && q.a === q.n && !p.ok(ctx(save)) ? p.want : '', done:!p }; }
