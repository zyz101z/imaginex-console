// The camera: how good a picture of a wild animal is (pure, tested), and the album it goes into.
import { ANIMALS, animal } from './wildlife.mjs';
export const WIDE = 46, CLOSE = 11, SHAPE = 1.5; // the view in degrees, all the way out and all the way in; the picture is half as wide again as it is high
// how big each one stands in the picture, in metres, and how far above its feet (or the water) its middle is
export const BODY = { deer:[2.3, 1.25], stag:[2.9, 1.5], bear:[2.2, 1], moose:[3.3, 1.5], beaver:[1.1, .1], otter:[1.7, .1], eagle:[2.8, 0], wolf:[1.9, .95] };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const GREAT = { howl:'Caught in the middle of its song', look:'It looked right at you', drink:'Caught in the middle of a drink', dunk:'Caught with its head in the water plants', catch:'Caught at the very moment', dive:'Caught just as it went under', flee:'Caught on the run' };
/** f: { id, x, y: where the middle is in the picture (-1 to 1), fill: its height over the picture's, act, faces: 1 toward you to -1 away, hour, fog }. null when nobody is in it. */
export function judge(f) {
  if (!f || Math.abs(f.x) > .96 || Math.abs(f.y) > .96 || !(f.fill > .012)) return null;
  const size = f.fill < .5 ? Math.pow(clamp(f.fill / .5), .8) : f.fill < .85 ? 1 : clamp(1 - (f.fill - .85) * 1.6, .25), off = Math.hypot(f.x * .9, f.y), place = clamp(1.12 - off * 1.1), h = f.hour, gold = Math.max(clamp(1 - Math.abs(h - 6.6) / 1.9), clamp(1 - Math.abs(h - 18.4) / 1.9)), day = h > 7 && h < 18 ? .62 : .25, light = clamp(Math.max(gold, day, f.id === 'stag' || f.id === 'wolf' ? .8 : 0) + .2 * (f.fog || 0));
  const back = (f.faces ?? 1) < -.3 && !['eagle', 'beaver', 'otter'].includes(f.id), act = back ? 'back' : f.act, moment = act === 'catch' || act === 'stoop' ? 1 : act === 'look' || act === 'howl' ? 1 : act === 'dive' ? .9 : act === 'drink' || act === 'dunk' ? .75 : act === 'swim' ? .8 : act === 'circle' ? .6 : act === 'flee' ? .55 : back ? .2 : .45;
  const cut = Math.max(Math.abs(f.x), Math.abs(f.y)) > .74 /* partly out of the picture */, score = Math.min(cut ? 60 : 100, Math.round(40 * size + 26 * place + 15 * light + 19 * moment)), stars = score >= 88 ? 5 : score >= 73 ? 4 : score >= 54 ? 3 : score >= 34 ? 2 : 1;
  const weak = [[(1 - size) * 40, f.fill > .85 ? 'A little too close: zoom out so it fits' : 'Get nearer, slowly, or zoom in more'], [(1 - place) * 26, 'Bring it nearer the middle'], [(1 - light) * 15, f.id === 'wolf' ? 'Moonlight on a clear night is the kindest' : 'Early morning and evening light is the kindest'], [(1 - moment) * 19, back ? 'Wait for it to turn round' : f.id === 'eagle' ? 'Wait for it to dive for a fish' : act === 'swim' || act === 'dive' ? '' : 'Wait for it to look up']].filter(w => w[1]).sort((a, b) => b[0] - a[0])[0];
  return { id:f.id, score, stars, good:stars > 2 && moment > .7 ? GREAT[act === 'stoop' ? 'catch' : act] || '' : '', tip:stars > 4 ? '' : weak[1] };
}
export const WORD = ['', 'A start', 'A fair picture', 'A good picture', 'A lovely picture', 'One for the front page'];
// ---- the album: one picture of each animal, the best. Pictures are big, so they are kept apart from the save
const KEY = 'stillwater_photos_v1';
export const album = {};
export function open(save, box = globalThis.localStorage) { let p = {}; try { p = JSON.parse(box.getItem(KEY)) || {}; } catch { /* none yet */ }
  const notes = save.photos && typeof save.photos === 'object' && !Array.isArray(save.photos) ? save.photos : {}; save.photos = {}; for (const k in album) delete album[k];
  for (const a of ANIMALS) { const n = Object.hasOwn(notes, a.id) ? notes[a.id] : null, im = typeof p === 'object' && p && Object.hasOwn(p, a.id) ? p[a.id] : null; if (n && Number.isFinite(n.score) && n.stars >= 1 && n.stars <= 5 && typeof im === 'string' && im.startsWith('data:image/jpeg;base64,') && im.length < 400000) { album[a.id] = im; save.photos[a.id] = { score:n.score, stars:Math.floor(n.stars), d:Number.isFinite(n.d) ? n.d : 0 }; } } }
/** Returns false when there is no room left on this computer; the picture is then kept until the game closes. */
export function keep(save, j, im, now = Date.now(), box = globalThis.localStorage) { if (!animal[j.id]) return false; album[j.id] = im; save.photos[j.id] = { score:j.score, stars:j.stars, d:now }; try { box.setItem(KEY, JSON.stringify(album)); return true; } catch { return false; } }
export const count = save => Object.keys(save.photos || {}).length;
