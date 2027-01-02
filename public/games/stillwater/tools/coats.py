# The other coats, painted from the slimmed pictures: doe, spotted fawn, white stag. python coats.py <libs> <folder with *.npz, *.png> <out folder>
import sys; sys.path[:0] = [sys.argv[1]]; import numpy as np
from PIL import Image
b, o = sys.argv[2], sys.argv[3]; pic = lambda n: np.asarray(Image.open(b + '/' + n + '.png')).astype(float); save = lambda a, n: Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(o + '/' + n + '.webp', quality=85, method=6)
lum = lambda a: a @ [.3, .59, .11]; d = pic('doe'); w = np.load(b + '/doe.npz')['where']; g = lum(d)[..., None]; soft = d * .78 + g * .22; save(soft * 1.02, 'doe')
r = np.random.default_rng(7); fawn = soft * [1.06, 1.0, .95]; y, z = w[..., 1], w[..., 2]; side = np.sign(w[..., 0] - .11 - 0 * z); s = np.zeros(y.shape)
for sd in (-1, 1):
    for row, yy in enumerate((1.33, 1.25, 1.17, 1.09)):
        for zz in np.arange(-.82, .18, .088): cy, cz, rad = yy + r.normal(0, .012), zz + r.normal(0, .016) + row % 2 * .044, r.uniform(.011, .019); s = np.maximum(s, np.clip((rad - np.hypot(y - cy, z - cz)) / .006, 0, 1) * (side == sd))
save(fawn * (1 - .85 * s[..., None]) + np.array([248, 236, 214]) * .85 * s[..., None], 'fawn')
a = pic('redstag'); w = np.load(b + '/redstag.npz')['where']; g = lum(a)[..., None]; white = 176 + (g - 96) * .75; white = np.clip(white, 118, 238) * [1.0, .975, .925]; horn = np.clip((w[..., 1] - 1.7) / .05, 0, 1)[..., None]; dark = np.clip((64 - g) / 22, 0, 1) * ((w[..., 2] > .95) | ((w[..., 2] > .7) & (w[..., 1] > 1.5) & (w[..., 1] < 1.64)))[..., None]; save((white * (1 - horn) + (g * .7 + a * .3 + 62) * horn) * (1 - dark) + a * dark, 'white')
