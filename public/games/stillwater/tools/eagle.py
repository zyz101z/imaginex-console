# The standing eagle learns to fly: its body is laid level, the head kept looking ahead, the legs drawn up, and wings and tail are built feather by feather.
# python eagle.py <libs> <folder with eagle.npz, eagle.png> <out folder>
import sys, json, struct; sys.path[:0] = [sys.argv[1]]; import numpy as np
from PIL import Image, ImageFilter
b, o = sys.argv[2], sys.argv[3]; M = np.load(b + '/eagle.npz'); v, n, f, uv = M['v'].copy(), M['n'].copy(), M['f'], M['uv'] * .75; rng = np.random.default_rng(5)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
legs = (v[:, 1] < .225) & (v[:, 2] > .0) & (v[:, 1] < .225); f = f[~legs[f].any(1)]
S = np.array([0, .36, .06]); ax = np.array([0, .7071, .7071]); along = (v - S) @ ax; h = smooth(.2, .36, along); ang = np.radians(46) * (1 - h * .92); c, s = np.cos(ang), np.sin(ang); neck = S + ax * .27
def turn(p): y, z = p[:, 1], p[:, 2]; return np.c_[p[:, 0], c * y - s * z, s * y + c * z]
p = v - S; flat = turn(p); base = np.array([[0, neck[1] - S[1], neck[2] - S[2]]]); cb, sb = np.cos(np.radians(46)), np.sin(np.radians(46)); nk = np.array([0, cb * base[0, 1] - sb * base[0, 2], sb * base[0, 1] + cb * base[0, 2]]); head = turn(p - base) + nk; w = h[:, None]; v = flat * (1 - w) + head * w; n = turn(n)
v[:, 0] *= 1 - .22 * (1 - h); v[:, 1] = np.where(v[:, 1] < 0, v[:, 1] * .8, v[:, 1]); use = np.unique(f); remap = np.full(len(v), -1); remap[use] = np.arange(len(use)); f = remap[f]; v, n, uv = v[use], n[use], uv[use]; hw = h[use]; print('body', v.min(0).round(2), v.max(0).round(2))
BONES = [['body', -1, [0, 0, 0]], ['head', 0, (nk).tolist()], ['wing.L', 0, [.07, .07, .16]], ['hand.L', 2, [.47, .1, .2]], ['tip.L', 3, [.78, .1, .1]], ['wing.R', 0, [-.07, .07, .16]], ['hand.R', 5, [-.47, .1, .2]], ['tip.R', 6, [-.78, .1, .1]], ['tail', 0, [0, .0, -.3]]]
V, N, U, FF, W = [v], [n], [uv], [f], [np.c_[1 - hw, hw, np.zeros((len(hw), 7))]]; total = [len(v)]
def add(P, nn, t, F, w): V.append(P); N.append(nn); U.append(t); FF.append(np.array(F) + total[0]); W.append(w); total[0] += len(P)
COL = dict(dark=0, covert=1, white=2, lead=3) # strips at the right edge of the picture
def feather(root, d, l, wide, kind, wt, up=np.array([0, 1., 0]), droop=.05, tip=.16, seg=6):
    d = np.array(d, float); d /= np.linalg.norm(d); side = np.cross(up, d); side /= np.linalg.norm(side); P, T, WT = [], [], []
    for i in range(seg + 1): t = i / seg; r = wide * min(1, .55 + 2.2 * t) * (1 if t < 1 - tip else np.sqrt(max(.03, 1 - ((t - 1 + tip) / tip) ** 2))) / 2; q = np.array(root) + d * l * t - up * droop * l * t * t; [(P.append(q + side * r * e + up * (.012 * l if e == 0 else 0)), T.append((.76 + .06 * COL[kind] + .027 * (1 + e * .9) , .01 + .97 * t)), WT.append(wt(q))) for e in (-1, 0, 1)]
    F = [x for i in range(seg) for a in (0, 1) for x in ([3*i+a, 3*i+a+1, 3*i+a+3], [3*i+a+1, 3*i+a+4, 3*i+a+3])]; add(np.array(P), np.tile(up, (len(P), 1)), np.array(T), F, np.array(WT))
for s, k in ((1, 2), (-1, 5)):
    def wt(q, k=k, s=s): r = np.zeros(9); x = q[0] * s; a, e = float(smooth(.38, .56, x)), float(smooth(.66, .95, x)); r[k] = 1 - a; r[k + 1] = a * (1 - e); r[k + 2] = a * e; return r
    arm = lambda t: np.array([s * (.05 + .75 * t), .075 + .03 * np.sin(t * 3), .17 + .1 * np.sin(min(1, t * 1.25) * 2.6) - .1 * t * t]) # the bony front edge
    for i in range(10): t = i / 9; a = np.radians(8 + 74 * t ** .9); feather(arm(.58 + .42 * t) - [0, .004 * i * .3, .015], [s * np.sin(a), .03, -np.cos(a)], .36 + .13 * np.sin(t * 2.4), .066 - .014 * t, 'dark', wt, droop=-.06, tip=.3)
    for i in range(15): t = i / 14; feather(arm(.58 * t) - [0, .004, .02], [s * (.02 + .12 * t), -.02, -1], .33 + .03 * np.sin(t * 3), .072, 'dark', wt, tip=.12)
    for row, (l, wide, lift, back, m) in enumerate(((.2, .05, .012, .012, 26), (.13, .042, .02, .008, 30), (.08, .036, .026, .002, 32))):
        for i in range(m): t = i / (m - 1) * .97; a = np.radians(4 + 62 * max(0, t - .5) * 1.7); feather(arm(t) + [0, lift, -back], [s * np.sin(a), -.06, -np.cos(a)], l * (1 - .3 * t) * rng.uniform(.9, 1.08), wide * (1 - .2 * t), 'covert', wt, tip=.3, seg=4)
    for l, lift, m in ((.19, -.016, 24), (.11, -.022, 26)):
        for i in range(m): t = i / (m - 1) * .97; a = np.radians(4 + 62 * max(0, t - .5) * 1.7); feather(arm(t) + [0, lift, -.01], [s * np.sin(a), .03, -np.cos(a)], l * (1 - .3 * t), .05, 'covert', wt, up=np.array([0, -1., 0]), tip=.3, seg=3)
    P, NN, T, WT, F = [], [], [], [], []; R = 8
    for i in range(15): # the edge itself, round and tapering
        t = i / 14; q = arm(t); r = .034 * (1 - .75 * t) + .004
        for j in range(R): a = j / R * 6.2832; d = np.array([0, np.sin(a), np.cos(a)]); P.append(q + d * r * [1, 1, .9] + [0, .002, -.006]); NN.append(d); T.append((.967 + .02 * np.sin(a), .02 + .95 * t)); WT.append(wt(q)); F += [[i*R+j, i*R+(j+1)%R, (i+1)*R+j], [i*R+(j+1)%R, (i+1)*R+(j+1)%R, (i+1)*R+j]] if i < 14 else []
    add(np.array(P), np.array(NN), np.array(T), F, np.array(WT))
tw = np.eye(9)[8]
for i in range(11): a = (i - 5) / 5 * .62; feather([.012 * (i - 5), -.005 + .003 * abs(i - 5) * -1, -.28], [np.sin(a), -.02, -np.cos(a)], .31, .062, 'white', lambda q: tw, tip=.14)
V, N, U, W, FF = map(np.concatenate, (V, N, U, W, FF)); Z = 1024; im = Image.open(b + '/eagle.png').resize((768, 768), Image.LANCZOS); a = np.asarray(im).astype(float); a = 255 * (a / 255) ** .86; C = np.zeros((Z, Z, 3)) + 60; C[:768, :768] = a
for k, (col, edge, hi) in dict(dark=((50, 36, 27), (96, 74, 56), 20), covert=((74, 53, 38), (128, 99, 72), 30), white=((236, 232, 222), (252, 250, 244), 10), lead=((84, 61, 44), (110, 84, 60), 34)).items(): # paint each kind of feather: shaft, barbs, paler rim
    x0 = int((.76 + .06 * COL[k]) * Z); wd = int(.054 * Z); y, x = np.mgrid[0:Z, 0:wd]; e = np.abs(x / (wd - 1) * 2 - 1); barb = np.sin((y + e * 46) * .55 + np.sin(y * .03) * 3) * .5 + np.sin((y + e * 46) * 1.7) * .3; rim = smooth(.72, 1, np.maximum(e, smooth(.9, 1, y / Z))) * .75; c = np.array(col)[None, None] * (1 - rim[..., None]) + np.array(edge) * rim[..., None] + (barb * hi * .35)[..., None] + rng.normal(0, 2.5, (Z, wd, 1)); c[e < .07] = c[e < .07] * .7 + np.array((150, 128, 104)) * .3; C[:, x0:x0 + wd] = c; C[:, x0 + wd:x0 + int(.06 * Z)] = c[:, -1:]
Image.fromarray(np.clip(C, 0, 255).astype('uint8')).save(o + '/eagle.webp', quality=86, method=6)
flip = np.array([-1, 1, -1]); blob = b''
def put(a):
    global blob; blob += b'\0' * (-len(blob) % 4); r = len(blob); blob += a.tobytes(); return r
top = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, top, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); N = N / np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True)); K = len(V)
head = dict(bones=[[a, u, (np.array(q) * flip).round(4).tolist()] for a, u, q in BONES], clips={}, soles=[], n=K, i=FF.size, pos=put((V * flip).astype('<f4')), nor=put(np.c_[np.round(N * flip * 127), np.zeros(K)].astype('i1')), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype('<u2')), si=put(top.astype('u1')), sw=put(wq.astype('u1')), idx=put(FF.ravel().astype('<u2')))
j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(o + '/eagle.bin', 'wb').write(struct.pack('<I', len(j)) + j + blob); print('eagle', len(j) + len(blob), 'bytes', K, 'points', len(FF), 'triangles, span', round(float(np.ptp(V[:, 0])), 2))
