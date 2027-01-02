# Slims a very detailed animal (.glb, 300,000+ triangles) to a few thousand, with a new small picture painted from the original. Keeps skeleton weights.
# python slim.py <libs folder> <in.glb> <out.npz> <triangles> <picture size> [smooth rounds] [doe]      needs numpy scipy pillow xatlas fast-simplification
import sys, os; sys.path[:0] = [sys.argv[1], os.path.dirname(os.path.abspath(__file__))]
import numpy as np, xatlas, fast_simplification, time
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from PIL import Image
from gl import GLB
src, out, want, Z = sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); rounds = int(sys.argv[6]) if len(sys.argv) > 6 else 0; t0 = time.time()
G = GLB(src); p = G.g['meshes'][0]['primitives'][0]; A = p['attributes']; P, N, UV = (G.acc(A[k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); F = G.acc(p['indices'])[:, 0].astype(int).reshape(-1, 3)
tx = G.g['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; T = np.asarray(G.img(G.g['textures'][tx]['source']).convert('RGB')).astype(np.float32); H = T.shape[0]
q, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); f = inv[F]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
links = lambda f, n: (lambda i, j: coo_matrix((np.ones(len(i) * 2), (np.r_[i, j], np.r_[j, i])), (n, n)).tocsr())(np.r_[f[:, 0], f[:, 1], f[:, 2]], np.r_[f[:, 1], f[:, 2], f[:, 0]])
stub = neck = None
if 'doe' in sys.argv[7:]: # a red deer stag becomes a doe: antlers off, the stumps smoothed away, the mane and thick neck slimmed
    from scipy.sparse.csgraph import connected_components
    J, W = G.acc(A['JOINTS_0']).astype(int), G.acc(A['WEIGHTS_0']); sk = G.g['skins'][0]['joints']; nm = [G.g['nodes'][j]['name'] for j in sk]; full = np.zeros((len(P), len(sk)), np.float32); [np.add.at(full, (np.arange(len(P)), J[:, k]), W[:, k]) for k in range(4)]; fw = np.zeros((len(q), len(sk)), np.float32); fw[inv] = full
    hi = f[(q[f][:, :, 1] > 1.72).all(1)]; lab = connected_components(links(hi, len(q)))[1]; big = np.argsort(-np.bincount(lab))[:2]; off = np.isin(lab, big); ring = [q[f[(off[f].sum(1) > 0) & (off[f].sum(1) < 3) & (lab[f] == b).any(1)].ravel()] for b in big]; mid = np.array([r.mean(0) for r in ring]); print('antlers off at', mid.round(2).tolist())
    cut = f[off[f].any(1) & ~off[f].all(1)]; f = f[~off[f].any(1)]; caps = []
    for b, m in zip(big, mid): # close each hole with a fan
        e = np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1); u, c = np.unique(e, axis=0, return_counts=True); rim = u[c == 1]; rim = rim[np.linalg.norm(q[rim[:, 0]] - m, axis=1) < .12]; q = np.r_[q, q[np.unique(rim)].mean(0)[None]]; fw = np.r_[fw, fw[rim[0, 0]][None]]; caps.append(np.c_[rim, np.full(len(rim), len(q) - 1)])
    f = np.concatenate([f] + caps); d = np.min([np.linalg.norm(q - m, axis=1) for m in mid], 0); stub = mid; ear = np.clip((np.abs(q[:, 0] - .095 + (q[:, 2] - .7) * 1.2) - .17) / .03, 0, 1); soft = (np.clip((.16 - d) / .04, 0, 1) * np.clip((q[:, 1] - 1.62) / .03, 0, 1) * (1 - ear))[:, None]; M = links(f, len(q)); deg = np.maximum(1, np.asarray(M.sum(1)).ravel())[:, None]
    for _ in range(1500): q = q + .6 * soft * (M @ q / deg - q)
    nw = fw[:, [nm.index(n) for n in ('neck_01', 'neck_02', 'neck1', 'neck2')]].sum(1); nw = np.clip(nw, 0, 1)[:, None]
    for _ in range(90): nw = .5 * nw + .5 * (M @ nw / deg); q = q + .6 * nw * (M @ q / deg - q)
    line = np.array([(.09, 1.06, .12), (.08, 1.2, .36), (.08, 1.36, .52), (.1, 1.54, .68)]); near = np.full(len(q), 9.); ax = np.zeros_like(q)
    for a, b in zip(line, line[1:]): t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)[:, None]; c = a + t * (b - a); dd = np.linalg.norm(q - c, axis=1); k = dd < near; near[k] = dd[k]; ax[k] = c[k]
    q = ax + (q - ax) * (1 - .4 * nw); keepf = ~off[inv[F]].any(1); F = F[keepf]; P = q[inv]; neck = (q, nw[:, 0])
if rounds: # calm the modelled tufts of fur, which the painting shows anyway
    i, j = np.r_[f[:, 0], f[:, 1], f[:, 2]], np.r_[f[:, 1], f[:, 2], f[:, 0]]; M = coo_matrix((np.ones(len(i) * 2), (np.r_[i, j], np.r_[j, i])), (len(q), len(q))).tocsr(); d = np.asarray(M.sum(1)).ravel()[:, None]
    for _ in range(rounds): q = q + .5 * (M @ q / d - q); q = q - .52 * (M @ q / d - q)
v, lf = fast_simplification.simplify(q.astype(np.float32), f.astype(np.int32), target_reduction=1 - want / len(f), agg=5); v = v.astype(float); print('slimmed to', len(lf), round(time.time() - t0, 1), 's')
def normals(v, f): n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v); [np.add.at(o, f[:, k], n) for k in range(3)]; return o / np.maximum(1e-12, np.linalg.norm(o, axis=1, keepdims=True))
vn = normals(v, lf); at = xatlas.Atlas(); at.add_mesh(v.astype(np.float32), lf.astype(np.uint32), vn.astype(np.float32)); co = xatlas.ChartOptions(); co.max_iterations = 1; po = xatlas.PackOptions(); po.resolution = Z; po.padding = 4; at.generate(co, po); vm, li, luv = at[0]; print('unwrapped', len(vm), 'points', at.chart_count, 'pieces', round(time.time() - t0, 1), 's'); luv = luv * [at.width, at.height] / max(at.width, at.height) if luv.max() <= 1.001 else luv / max(at.width, at.height)
# paint: every dot of the new picture asks the nearest spot on the original, facing the same way
rng = np.random.default_rng(1); S, SN, SC = [], [], []
for k in range(5): r = rng.dirichlet([1, 1, 1], len(F)) if k else np.full((len(F), 3), 1 / 3); m = lambda a: np.einsum('ij,ijk->ik', r, a[F]); u = m(UV); S.append(m(P)); SN.append(m(N)); SC.append(T[np.clip((u[:, 1] * H).astype(int), 0, H - 1), np.clip((u[:, 0] * H).astype(int), 0, H - 1)])
S, SN, SC = map(np.concatenate, (S, SN, SC)); pos = np.zeros((Z, Z, 3)); nor = np.zeros((Z, Z, 3)); hit = np.zeros((Z, Z), bool)
for t in li:
    a = luv[t] * Z; lo = np.clip(np.floor(a.min(0)).astype(int) - 1, 0, Z - 1); hi = np.clip(np.ceil(a.max(0)).astype(int) + 1, 0, Z - 1); X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); e = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
    if abs(e) < 1e-9: continue
    l0 = ((a[1, 1] - a[2, 1]) * (X + .5 - a[2, 0]) + (a[2, 0] - a[1, 0]) * (Y + .5 - a[2, 1])) / e; l1 = ((a[2, 1] - a[0, 1]) * (X + .5 - a[2, 0]) + (a[0, 0] - a[2, 0]) * (Y + .5 - a[2, 1])) / e; l2 = 1 - l0 - l1; k = np.minimum(np.minimum(l0, l1), l2) > -.02; L = np.stack([l0[k], l1[k], l2[k]], 1); pos[Y[k], X[k]] = L @ v[vm[t]]; nor[Y[k], X[k]] = L @ vn[vm[t]]; hit[Y[k], X[k]] = True
d, n = cKDTree(S).query(pos[hit], k=6, workers=4); face = np.einsum('ijk,ik->ij', SN[n], nor[hit]); w = np.where(face > .15, 1, .002) / (d + 1e-4); w /= w.sum(1, keepdims=True); img = np.zeros((Z, Z, 3)); img[hit] = np.einsum('ij,ijk->ik', w, SC[n])
from scipy.ndimage import distance_transform_edt
if stub is not None: # fur over the stumps, the coat's own brown over the mane
    here = pos[hit]; c = img[hit]; d = np.min([np.linalg.norm(here - m, axis=1) for m in stub], 0); fore = c[(d > .1) & (d < .14) & (here[:, 1] > 1.6) & (here[:, 2] > .7)].mean(0); k = (np.clip((.15 - d) / .03, 0, 1) * np.clip((here[:, 1] - 1.64) / .02, 0, 1))[:, None]; c = c * (1 - k) + k * (fore + (c - c.mean(0)) * .15); nk = neck[1][cKDTree(neck[0]).query(here, workers=4)[1]][:, None]; coat = c[(here[:, 1] > 1.1) & (here[:, 2] < 0) & (here[:, 2] > -.5)].mean(0); dark = c[nk[:, 0] > .8].mean(0); c = c * (1 - .85 * nk) + .85 * nk * np.minimum(255, c * .55 * coat / dark + coat * .45); img[hit] = c
ix = distance_transform_edt(~hit, return_distances=False, return_indices=True); img = img[ix[0], ix[1]]; Image.fromarray(np.clip(img, 0, 255).astype('uint8')).save(out.replace('.npz', '.png'))
keep = dict(v=v[vm], n=vn[vm], uv=luv, f=li, where=np.where(hit[..., None], pos, np.nan)[ix[0], ix[1]].astype(np.float32))
if 'JOINTS_0' in A:
    J, W = G.acc(A['JOINTS_0']).astype(int), G.acc(A['WEIGHTS_0']); nj = len(G.g['skins'][0]['joints']); full = np.zeros((len(P), nj), np.float32); [np.add.at(full, (np.arange(len(P)), J[:, k]), W[:, k]) for k in range(4)]; d, n = cKDTree(P).query(v, k=12); w = 1 / (d + 2e-3); w /= w.sum(1, keepdims=True); keep['w'] = np.einsum('ij,ijk->ik', w, full[n])[vm]
np.savez_compressed(out, **keep); print(os.path.basename(src), 'done', round(time.time() - t0, 1), 's')
