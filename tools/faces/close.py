"""Closes a mouth that was modelled open: python3 tools/faces/close.py farmhand [...]   (then make.py for the same people)

`open` in measures.json is the opening's upper and lower edge, `lips` the line that the closed mouth gets. Everything inside is laid flat on a smooth
face from cheek to chin, the skin above and below is drawn over it to the line, and the line is painted. Changes the shipped .glb (and its looks'
textures) in place, so it runs once on a model as it was exported: `git show <commit>:<file>` has it open again.
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
from glb import SIDE, Front, Glb, raster

HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.path.join(HERE, '../../game/content/assets/models')
EDGE, REACH = 12, 90


def one(slug):
    m = json.load(open(os.path.join(HERE, 'measures.json')))[slug]; o, lips = m['open'], m['lips']; path = os.path.join(MODELS, slug + '.glb'); g = Glb(path); f = Front(g, m['at'])
    x0, x1 = o['x']; xs = np.linspace(x0, x1, 5); X = np.arange(SIDE); Y = np.mgrid[0:SIDE, 0:SIDE][0].astype(float)
    curve = lambda x, y: PchipInterpolator(x, y)(np.clip(X, x[0], x[-1]))
    up, low = curve(xs, o['up']) - EDGE, curve(xs, o['low']) + EDGE; mid = curve(np.r_[x0, np.linspace(*lips['x'], 5), x1], np.r_[(o['up'][0] + o['low'][0]) / 2, lips['y'], (o['up'][-1] + o['low'][-1]) / 2])
    # at the corners the opening ends
    ends = np.clip(np.minimum(X - x0 + EDGE, x1 + EDGE - X) / 24, 0, 1); up, low = mid + (up - mid) * ends, mid + (low - mid) * ends
    hole = (Y > up) & (Y < low)
    # where each pixel's paint comes from: the skin over and under the opening, stretched to the line
    src = np.where(Y <= mid, up - (mid - Y) * REACH / (REACH + np.maximum(mid - up, 0)), low + (Y - mid) * REACH / (REACH + np.maximum(low - mid, 0)))
    far = np.where(Y <= mid, up - REACH, low + REACH); src = np.where(np.where(Y <= mid, Y < far, Y > far), Y, src)

    def closed(im):
        new = np.stack([nd.map_coordinates(im[..., c], [src, np.mgrid[0:SIDE, 0:SIDE][1]], order=1, mode='nearest') for c in range(3)], -1)
        soft = nd.gaussian_filter(new, (14, 14, 0)); k = np.exp(-((Y - mid) / 26) ** 2)[..., None] * np.clip(nd.gaussian_filter(hole.astype(float), 8) * 1.5, 0, 1)[..., None]; new = new * (1 - .8 * k) + soft * .8 * k
        t = np.clip((X - lips['x'][0]) / (lips['x'][1] - lips['x'][0]), 0, 1); wide = 1.2 + 4.2 * np.sqrt(np.clip(4 * t * (1 - t), 0, 1)); on = (X > lips['x'][0]) & (X < lips['x'][1])
        ink = np.clip(1 - (abs(Y - mid) - wide * .5) / 2.5, 0, 1) * on; under = np.exp(-((Y - mid - 13) / 9) ** 2) * on * np.clip(4 * t * (1 - t), 0, 1) * .16
        return new * (1 - under[..., None] * np.array([.7, 1.3, 1.3])) * (1 - ink[..., None]) + new * np.array([.46, .27, .25]) * ink[..., None]

    # one smooth surface over the opening, from what is round it
    k = 4; grow = nd.binary_dilation(hole, iterations=10); d = f.dep.copy(); d[~f.m] = np.nan
    s = d[::k, ::k].copy(); h = grow[::k, ::k] | np.isnan(s); near = nd.distance_transform_edt(h, return_distances=False, return_indices=True); s = s[near[0], near[1]]
    for _ in range(4000): s[1:-1, 1:-1] = np.where(h[1:-1, 1:-1], (s[:-2, 1:-1] + s[2:, 1:-1] + s[1:-1, :-2] + s[1:-1, 2:]) / 4, s[1:-1, 1:-1])
    face = nd.zoom(s, k, order=1); face = nd.gaussian_filter(face, 3)
    q = f.px(g.P); xi, yi = (np.clip(q[:, i].round().astype(int), 0, SIDE - 1) for i in (0, 1)); half = m['at'][2]
    inside = (q[:, 0] > 0) & (q[:, 0] < SIDE) & (q[:, 1] > 0) & (q[:, 1] < SIDE) & grow[yi, xi] & (g.P[:, 2] > face[yi, xi] - .75 * half)
    # (and the far corners of whatever is still seen in there, a hair under the skin that hides them)
    seen = np.zeros(len(g.P), bool); seen[g.F[np.unique(f.fid[hole & f.m])]] = True; seen &= ~inside & (g.P[:, 2] < face[yi, xi])
    P, N = g.P.copy(), g.N.copy(); P[inside, 2] = face[yi, xi][inside]; P[seen, 2] = face[yi, xi][seen] - .015 * half; inside |= seen
    px = 2 * half / SIDE; gy, gx = np.gradient(face, px); n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    N[inside] = n[yi, xi][inside]; g.put('POSITION', P); g.put('NORMAL', N); g.P = P

    def lay(paint):
        T = np.asarray(paint).astype(float); H, W = T.shape[:2]; im = closed(f.see(paint)); touched = grow | (abs(src - Y) > .5); F = g.F
        fid, bar, _ = raster(np.c_[g.U * [W, H], np.zeros(len(g.U))], F, W, H); on = fid >= 0; pos = f.px((P[F[fid[on]]] * bar[on][..., None]).sum(1)); x, y = (np.clip(pos[:, i], 0, SIDE - 1) for i in (0, 1))
        front = touched[y.astype(int), x.astype(int)] & (pos[:, 2] > face[y.astype(int), x.astype(int)] - np.where(grow, .5, .06)[y.astype(int), x.astype(int)] * half) & (pos[:, 0] > 0) & (pos[:, 0] < SIDE)
        c = np.stack([nd.map_coordinates(im[..., i], [y - .5, x - .5], order=1, mode='nearest') for i in range(3)], -1); o = T[on]; o[front] = c[front]; T[on] = o
        near = nd.distance_transform_edt(~on, return_indices=True); T = np.where(((near[0] < 5) & ~on)[..., None], T[near[1][0], near[1][1]], T)
        return Image.fromarray(T.clip(0, 255).round().astype('uint8'))
    g.repaint(lay(g.paint())); g.save(path)
    for look in os.listdir(MODELS):
        if look.startswith(slug + '~') and look.endswith('.jpg'): q_ = os.path.join(MODELS, look); lay(Image.open(q_).convert('RGB')).save(q_, quality=90)
    return f'{slug}: {int(inside.sum())} points laid flat'


if __name__ == '__main__':
    with Pool(4) as p: print('\n'.join(p.map(one, sys.argv[1:], 1)))
