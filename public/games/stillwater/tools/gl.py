import json, struct, io, numpy as np
from PIL import Image
CT = {5121:np.uint8, 5123:np.uint16, 5125:np.uint32, 5126:np.float32}; NC = {'SCALAR':1, 'VEC2':2, 'VEC3':3, 'VEC4':4, 'MAT4':16}
class GLB:
    def __init__(s, f):
        d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; s.g = json.loads(d[20:20+n]); s.b = d[28+n:]; s.par = {c:i for i, x in enumerate(s.g['nodes']) for c in x.get('children', [])}
    def acc(s, i):
        a = s.g['accessors'][i]; v = s.g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or c * t().itemsize
        r = np.ndarray((a['count'], c), t, s.b, o, (st, t().itemsize)).copy(); return r.astype(np.float32) / np.iinfo(t).max if a.get('normalized') else r
    def img(s, i): v = s.g['bufferViews'][s.g['images'][i]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(s.b[o:o+v['byteLength']]))
    def local(s, i, pose={}):
        n = {**s.g['nodes'][i], **pose.get(i, {})}
        if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
        x, y, z, w = n.get('rotation', [0, 0, 0, 1]); R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]); M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    def world(s, i, pose={}): M = s.local(i, pose); return s.world(s.par[i], pose) @ M if i in s.par else M
    def pose(s, a, t):
        an = s.g['animations'][a]; out = {}
        for c in an['channels']:
            S = an['samplers'][c['sampler']]; T = s.acc(S['input'])[:, 0]; V = s.acc(S['output']); k = np.clip(np.searchsorted(T, t) - 1, 0, max(0, len(T) - 2)); f = np.clip((t - T[k]) / (T[k+1] - T[k]), 0, 1) if len(T) > 1 else 0; p, q = V[k], V[min(k+1, len(T)-1)]
            if c['target']['path'] == 'rotation' and np.dot(p, q) < 0: q = -q
            v = p * (1 - f) + q * f; out.setdefault(c['target']['node'], {})[c['target']['path']] = (v / np.linalg.norm(v) if c['target']['path'] == 'rotation' else v).tolist()
        return out
