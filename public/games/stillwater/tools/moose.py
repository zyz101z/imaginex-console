# Gives the (motionless) slimmed moose the stag's skeleton: stands it straight, finds its joints by slicing the legs, and decides which bone moves which bit of skin.
# python moose.py <libs> <stag.glb> <moose.npz> <out.npz>
import sys, os; sys.path[:0] = [sys.argv[1], os.path.dirname(os.path.abspath(__file__))]
import numpy as np; from gl import GLB
from scipy.sparse import coo_matrix
G = GLB(sys.argv[2]); sk = G.g['skins'][0]['joints']; nm = [G.g['nodes'][j]['name'] for j in sk]; up = [sk.index(G.par[j]) if G.par.get(j) in sk else -1 for j in sk]; M = dict(np.load(sys.argv[3])); v, n = M['v'].copy(), M['n'].copy()
a = np.arctan2(.33, 1.13); R = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); v = v @ R.T; n = n @ R.T; legs = v[v[:, 1] < .5]; f = legs[:, 2] > -.5; v[:, 0] -= (legs[f][:, 0].max() + legs[f][:, 0].min()) / 2; v[:, 2] += .45
def leg(s, front, y, h=.05): m = (np.abs(v[:, 1] - y) < h) & (v[:, 0] * s > 0) & ((v[:, 2] > -.05) == front); return v[m].mean(0) * [1, 0, 1] + [0, y, 0]
def mid(z, y): m = (np.abs(v[:, 2] - z) < .06) & (np.abs(v[:, 1] - y) < .25); return np.array([np.median(v[m][:, 0]), y, z])
J = dict(root=(0, 1.45, -.1), spine_06=(0, 1.35, -.1), spine_02=(0, 1.5, -.05), spine_03=(0, 1.5, .25), chest=(0, 1.35, .5), neck_01=(0, 1.5, .7), neck_02=(0, 1.55, .85), neck1=mid(.95, 1.6), neck2=mid(1.03, 1.68), head=mid(1.13, 1.75), spine_07=(0, 1.5, -.35), hips=(0, 1.35, -.5), tail1=(0, 1.55, -.74), tail3=(0, 1.45, -.8), tail4=(0, 1.38, -.82), tail_04=(0, 1.32, -.82))
for s, e in ((1, '.L'), (-1, '.R')):
    k, fe = leg(s, True, .58), leg(s, True, .17); J['clavicle' + e] = (k[0] * .7, 1.55, .5); J['frontUpr' + e] = (k[0] * .95, 1.22, .68); J['frontLwr' + e] = (k[0], 1.0, k[2] - .06); J['frontHorselink' + e] = k; J['frontFoot' + e] = fe; J['frontToe' + e] = fe * [1, 0, 1] + [0, .05, .06]
    k, fe = leg(s, False, .7), leg(s, False, .17); J['rearUpr' + e] = (k[0] * .9, 1.35, k[2] + .1); J['rearLwr' + e] = (k[0], 1.02, k[2] + .24); J['rearHorselink' + e] = k; J['rearFoot' + e] = fe; J['rearToe' + e] = fe * [1, 0, 1] + [0, .05, .06]
rest = np.zeros((len(sk), 3)); [rest.__setitem__(i, J[x] if x in J else rest[up[i]]) for i, x in enumerate(nm)]
q, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); inv = inv.ravel(); w = np.zeros((len(q), len(sk))); ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1); x, y, z = q.T
def near(a, b): a, b = np.array(a, float), np.array(b, float); t = np.clip((q - a) @ (b - a) / max(1e-9, (b - a) @ (b - a)), 0, 1)[:, None]; return np.linalg.norm(q - a - t * (b - a), axis=1)
def give(bone, to, ok=1., p=4): w[:, nm.index(bone)] = ok / (near(J[bone], to) + .03) ** p
trunk = ramp(y, .9, 1.12); give('spine_02', J['spine_03'], trunk); give('spine_03', J['chest'], trunk); give('chest', J['neck_01'], trunk); give('spine_07', J['hips'], trunk); give('hips', (0, 1.4, -.65), trunk); give('neck_01', J['neck_02'], trunk); give('neck_02', J['neck1'], trunk); give('neck1', J['neck2'], trunk); give('neck2', J['head'], trunk); give('head', tuple(np.array(J['head']) + [0, -.15, .4]), ramp(z, .9, 1.1) * trunk); give('tail1', J['tail4'], ramp(-z, .74, .78) * ramp(y, 1.2, 1.3) * 3)
for s, e in ((1, '.L'), (-1, '.R')):
    side = ramp(x * s, -.02, .05); fr, re = ramp(z, -.1, .05) * side, ramp(-z, -.0, .12) * side; low = 1 - ramp(y, 1.1, 1.45)
    give('frontUpr' + e, J['frontLwr' + e], fr * low * .6); give('frontLwr' + e, J['frontHorselink' + e], fr * (1 - ramp(y, .95, 1.2)) * 1.5); give('frontHorselink' + e, J['frontFoot' + e], fr * (1 - ramp(y, .6, .75))); give('frontFoot' + e, J['frontToe' + e], fr * (1 - ramp(y, .18, .3)))
    give('rearUpr' + e, J['rearLwr' + e], re * low * .8); give('rearLwr' + e, J['rearHorselink' + e], re * (1 - ramp(y, .95, 1.2)) * 1.5); give('rearHorselink' + e, J['rearFoot' + e], re * (1 - ramp(y, .7, .85))); give('rearFoot' + e, J['rearToe' + e], re * (1 - ramp(y, .18, .3)))
w /= np.maximum(1e-9, w.sum(1, keepdims=True)); hx = J['head'][0]; top = np.clip(ramp(np.abs(x - hx), .3, .34) * ramp(y, 1.72, 1.8) * ramp(z, .5, .6) + ramp(y, 1.96, 2.02) + ramp(z, 1.14, 1.22), 0, 1)[:, None]; H = np.eye(len(sk))[nm.index('head')]
f = inv[M['f']]; i, j = np.r_[f[:, 0], f[:, 1], f[:, 2]], np.r_[f[:, 1], f[:, 2], f[:, 0]]; L = coo_matrix((np.ones(len(i) * 2), (np.r_[i, j], np.r_[j, i])), (len(q),) * 2).tocsr(); d = np.maximum(1, np.asarray(L.sum(1)).ravel())[:, None]
for _ in range(10): w = w * (1 - top) + top * H; w = .5 * w + .5 * (L @ w / d)
w = w * (1 - top) + top * H; M.update(v=v, n=n, w=w[inv].astype(np.float32), rest=rest); np.savez_compressed(sys.argv[4], **M); print('moose hung on', len(sk), 'bones; box', v.min(0).round(2), v.max(0).round(2))
