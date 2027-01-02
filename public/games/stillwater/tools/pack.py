# Packs a slimmed animal (slim.py) with its skeleton and movements into one small file the game reads (src/kin.mjs).
# python pack.py <libs> <rig.glb> <slim.npz> <out.bin> <scale> <clip:frames,clip:frames,...> [feet of the rig follow it: 'stance']
import sys, os, json, struct; sys.path[:0] = [sys.argv[1], os.path.dirname(os.path.abspath(__file__))]
import numpy as np
from gl import GLB
rig, slim, out, S, clips = sys.argv[2], sys.argv[3], sys.argv[4], float(sys.argv[5]), sys.argv[6]; G = GLB(rig); M = np.load(slim); sk = G.g['skins'][0]['joints']; name = [G.g['nodes'][j]['name'] for j in sk]; flip = np.array([-1, 1, -1]); up = [sk.index(G.par[j]) if G.par.get(j) in sk else -1 for j in sk]
order = []; [order.append(i) for d in range(40) for i in range(len(sk)) if i not in order and (up[i] < 0 or up[i] in order)]; new = {o:k for k, o in enumerate(order)}
def rot(m): u, _, v = np.linalg.svd(m[:3, :3]); return u @ v
def quat(R):
    K = np.array([[R[0,0]-R[1,1]-R[2,2], 0, 0, 0], [R[0,1]+R[1,0], R[1,1]-R[0,0]-R[2,2], 0, 0], [R[0,2]+R[2,0], R[1,2]+R[2,1], R[2,2]-R[0,0]-R[1,1], 0], [R[2,1]-R[1,2], R[0,2]-R[2,0], R[1,0]-R[0,1], R.trace()]]) / 3; v = np.linalg.eigh(K)[1][:, 3]; return v if v[3] >= 0 else -v
own = 'rest' in M # another animal's shape, hung on this skeleton (moose.py)
# where the skin is when the file is at rest may differ from the joints' rest: use the binding pose
ib = G.acc(G.g['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); bind = [np.linalg.inv(m.astype(float)) for m in ib]; rest = np.array([b[:3, 3] for b in bind]); R0 = [rot(b) for b in bind]
blob = b''
def put(a):
    global blob; blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
srest = rest
if own: rest = M['rest'].astype(float)
def aim(a, b): a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); k = np.cross(a, b); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + K + K @ K / (1 + a @ b)
S0 = [np.eye(3)] * len(sk)
if own: # its legs start from a different stance: first bring them to the stag's
    for i, n in enumerate(name):
        kid = [j for j in range(len(sk)) if up[j] == i]
        if n.split('.')[0] in ('frontUpr', 'frontLwr', 'frontHorselink', 'rearUpr', 'rearLwr', 'rearHorselink') and kid: S0[i] = aim(rest[kid[0]] - rest[i], srest[kid[0]] - srest[i])
feet = [i for i, n in enumerate(name) if 'Toe' in n]; out_clips = {}
for c in clips.split(','):
    n, fr = c.split(':'); fr = int(fr); a = next(i for i, x in enumerate(G.g['animations']) if x['name'] == n); dur = max(G.g['accessors'][s['input']]['max'][0] for s in G.g['animations'][a]['samplers']); Q = np.zeros((fr, len(sk), 4)); root = np.zeros((fr, 3)); toe = np.zeros((fr, len(feet), 3))
    for f in range(fr):
        ps = G.pose(a, dur * f / fr); W = [G.world(j, ps) for j in sk]; D = [rot(W[i]) @ R0[i].T @ S0[i] for i in range(len(sk))]; r = up.index(-1); root[f] = (W[r][:3, 3] - srest[r]) * S * flip; toe[f] = [W[i][:3, 3] * S for i in feet]
        for i in range(len(sk)): x, y, z, w = quat((D[up[i]].T if up[i] >= 0 else np.eye(3)) @ D[i]); Q[f, new[i]] = (-x, y, -z, w)
    v = (np.roll(toe, -1, 0) - toe) * fr / dur; back = [-v[f, k, 2] for f in range(fr) for k in range(len(feet)) if toe[f, k, 1] < np.quantile(toe[:, k, 1], .35)]; out_clips[n] = dict(n=fr, secs=round(dur, 3), speed=round(float(np.median(back)), 3) if n in ('walk', 'run') else 0, q=put(np.round(Q * 32767).astype('<i2')), root=root.round(4).ravel().tolist())
v, nn, uv, fx, w = M['v'] * S, M['n'], M['uv'], M['f'], M['w'][:, order]; top = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, top, 1); ww = ww / ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); L = len(v)
soles = [[new[i], ((v[m][np.argmin(v[m][:, 1])] if (m := M['w'][:, i] > .3).any() else rest[i] * S * [1, 0, 1]) * flip).round(4).tolist()] for i in feet]
head = dict(bones=[[name[i], new[up[i]] if up[i] >= 0 else -1, (rest[i] * S * flip).round(4).tolist()] for i in order], clips=out_clips, soles=soles, n=L, i=fx.size, pos=put((v * flip).astype('<f4')), nor=put(np.c_[np.round(nn * flip * 127), np.zeros(L)].astype('i1')), uv=put(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')), si=put(top.astype('u1')), sw=put(wq.astype('u1')), idx=put(fx.ravel().astype('<u2')))
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out, 'wb').write(struct.pack('<I', len(h)) + h + blob); print(os.path.basename(out), len(h) + len(blob), 'bytes', {k:(c['secs'], c['speed']) for k, c in out_clips.items()}, 'back at', round(float(np.quantile(v[np.abs(v[:, 2]) < .1, 1], .97)), 2), 'box', v.min(0).round(2), v.max(0).round(2))
