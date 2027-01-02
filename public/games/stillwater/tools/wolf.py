# The wolf of Lantern Lake. Its model has a skeleton but no movements, so only its shape is packed here; prowl() in src/kin.mjs moves it.
# python wolf.py <libs> <wolf_clean.glb> <wolf.npz and wolf.png folder (from slim.py)> <beasts folder>
import sys, os, json, struct; sys.path[:0] = [sys.argv[1], os.path.dirname(os.path.abspath(__file__))]
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from gl import GLB
G = GLB(sys.argv[2]); M = np.load(sys.argv[3] + '/wolf.npz'); flip = np.array([-1, 1, -1]); sk = G.g['skins'][0]['joints']; name = [G.g['nodes'][j]['name'] for j in sk]; up = [sk.index(G.par[j]) if G.par.get(j) in sk else -1 for j in sk]; rest = np.array([G.world(j)[:3, 3] for j in sk])
# the file has no neck, and its head bone drags the whole chest along: put a neck in between, and share the skin out again by where it is
W = M['w'].copy(); ch, hd = name.index('chest'), name.index('head'); name.append('neck'); up.append(ch); up[hd] = len(name) - 1; rest = np.r_[rest, [[0, .7, .4]]]; rest[hd] = (0, .8, .58); sk = name
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
loose = W[:, hd] + W[:, name.index('headend')]; W[:, [hd, name.index('headend')]] = 0; t = ((M['v'] - [0, .62, .34]) @ np.array([0, .6, .8])) / .36; h = ss(.5, .95, t); nk = ss(0, .5, t) * (1 - h); W = np.c_[W, loose * nk]; W[:, hd] += loose * h; W[:, ch] += loose * (1 - h - nk)
order = []; [order.append(i) for d in range(40) for i in range(len(sk)) if i not in order and (up[i] < 0 or up[i] in order)]; new = {o:k for k, o in enumerate(order)}
blob = b''
def put(a):
    global blob; blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
v, nn, uv, fx, w = M['v'], M['n'], M['uv'], M['f'], W[:, order]; top = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, top, 1); ww = ww / ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); L = len(v); soles = []
for s in (-1, 1):
    for lo, hi in ((-2, 0), (0, 2)): # the lowest point of each paw
        m = (v[:, 0] * s > .02) & (v[:, 2] > lo) & (v[:, 2] < hi) & (v[:, 1] < .06); p = v[m][np.argmin(v[m][:, 1])]; i = int(np.argmin([np.linalg.norm(rest[k] - p) for k in range(len(sk))])); soles.append([new[i], (p * flip).round(4).tolist()])
head = dict(bones=[[name[i], new[up[i]] if up[i] >= 0 else -1, (rest[i] * flip).round(4).tolist()] for i in order], clips={}, soles=soles, n=L, i=fx.size, pos=put((v * flip).astype('<f4')), nor=put(np.c_[np.round(nn * flip * 127), np.zeros(L)].astype('i1')), uv=put(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')), si=put(top.astype('u1')), sw=put(wq.astype('u1')), idx=put(fx.ravel().astype('<u2')))
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(sys.argv[4] + '/wolf.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print('wolf.bin', len(h) + len(blob), soles)
# the coat: silver over the back and neck, pale below, with the grain of fur
a = np.asarray(Image.open(sys.argv[3] + '/wolf.png').convert('RGB')).astype(float); q = M['where']; x, y, z = q[..., 0], q[..., 1], q[..., 2]; r = np.random.default_rng(5); step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def grain(fx, fy, fz, s): # soft noise in space, long along the body
    N = 48; g = gaussian_filter(r.random((N, N, N)), 1, mode='wrap'); g = (g - g.min()) / (g.max() - g.min()); return g[(x * fx * N).astype(int) % N, (y * fy * N).astype(int) % N, (z * fz * N).astype(int) % N]
n = .6 * grain(2.2, 1.9, .7, 1) + .4 * grain(5, 4.2, 1.5, 2); back = step(.56, .8, y + (n - .5) * .22) * step(.16, .05, np.abs(x) * (1 - .25 * step(.7, .9, y))) ; body = step(.74, .6, z); tail = step(-.58, -.66, z) * step(.5, .3, y); ear = step(.9, .96, y) * step(.5, .55, z); brow = step(.8, .86, y) * step(.56, .62, z) * .45
k = np.clip(np.maximum.reduce([back * body * .95, tail * .8, ear * .6, brow]), 0, 1)[..., None]; lum = (a @ [.3, .59, .11])[..., None]; dark = np.clip((90 - lum) / 30, 0, 1); silver = np.array([128, 130, 136]) * (.62 + .75 * n[..., None]); pale = np.array([226, 222, 212]) * (.86 + .2 * n[..., None]) * np.clip(lum / 225, .3, 1.05); out = (pale * (1 - k) + (silver * .9 + pale * .1) * k) * (1 - dark) + a * dark
Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(sys.argv[4] + '/wolf.webp', quality=84, method=6)
