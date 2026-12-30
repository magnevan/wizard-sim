"""Makes every face that moves in the game (client art/face-look.ts): python3 tools/faces/make.py [slug ...]

Reads measures.json and the shipped models; writes content/assets/faces/<look>.webp (the face seen flat from the front) and faces.json (where its
lids, brows and lips are in that picture, 0..1 across and down, every face at the same size between the eyes). How to measure one: README.md.
"""
import hashlib, json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from glb import SIDE, Front, Glb

HERE = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(HERE, '../../game/content/assets'); MODELS = os.path.join(A, 'models'); OUT = os.path.join(A, 'faces')
# between the eyes' middles, in every picture, and the looks nobody has a line in
EYES, PX = 300, 512


def dot(im, box):
    """A plain dark eye: its outline at five steps across, from the paint."""
    x0, y0, x1, y1 = box; lum = im.mean(-1); skin = np.median(np.r_[lum[y1 + 14:y1 + 24, x0:x1].ravel()]); dark = lum[y0 - 12:y1 + 12, x0 - 12:x1 + 12] < skin * .6
    lab, n = nd.label(dark); mid = lab[lab.shape[0] // 2, lab.shape[1] // 2]; m = lab == mid if mid else dark
    ys, xs = np.where(m); a, b = xs.min(), xs.max(); up, low = [], []
    for u in np.linspace(a + 1, b - 1, 5):
        c = np.where(m[:, int(round(u))])[0]; up.append(c.min() + y0 - 12 - 5); low.append(c.max() + y0 - 12 + 9)
    return dict(x=[int(a + x0 - 12 - 7), int(b + x0 - 12 + 8)], up=[int(v) for v in up], low=[int(v) for v in low])


def line(im, lips, reach=14):
    """The painted line between the lips, near where it was measured."""
    lum = nd.gaussian_filter(im.mean(-1), 1.5); y = []
    for x, y0 in zip(np.linspace(*lips['x'], 5), lips['y']):
        x = int(np.clip(x, lips['x'][0] + 6, lips['x'][1] - 6)); r = np.arange(int(y0) - reach, int(y0) + reach + 1); r = r[r < SIDE]; y.append(int(r[np.argmin(lum[r, x] + .25 * abs(r - y0))]))
    return dict(x=lips['x'], y=y)


def one(slug):
    m = json.load(open(os.path.join(HERE, 'measures.json')))[slug]; g = Glb(os.path.join(MODELS, slug + '.glb')); cx, cy, half = m['at']; im0 = Front(g, m['at']).see(g.paint())
    eyes = m.get('eyes') or [dot(im0, b) for b in m.get('dots', [])]; lips = m.get('lips'); lips = lips if not lips or lips.get('exact') else line(im0, lips)
    mid = m.get('wide') or [sum(e['x']) / 2 for e in eyes]; eye_y = np.mean([e['up'][2] for e in eyes]) if eyes else (lips['y'][2] if lips else m['jaw']) - 300
    mouth = lips['y'][2] if lips else m['jaw']
    # the picture anew, about the face's middle and with the eyes always as far apart
    size = (mid[1] - mid[0]) / EYES; fx, fy = (mid[0] + mid[1]) / 2, (eye_y + mouth) / 2
    X = lambda v: round(((v - fx) / size + SIDE / 2) / SIDE, 4); Y = lambda v: round(((v - fy) / size + SIDE / 2) / SIDE, 4); u = 2 * half / SIDE
    at = [round(cx + (fx - SIDE / 2) * u, 4), round(cy - (fy - SIDE / 2) * u, 4), round(half * size, 4)]
    front = Front(g, at); z = lambda x, y: float(front.dep[int(np.clip(y * SIDE, 0, SIDE - 1)), int(np.clip(x * SIDE, 0, SIDE - 1))])
    spec = dict(at=at, brow=Y(m.get('brow', eye_y - 90)), chin=Y(m['chin']), mouth=[X(sum(lips['x']) / 2) if lips else .5, Y(mouth)], drop=m.get('drop', 1))
    if eyes: spec['eyes'] = [dict(x=[X(v) for v in e['x']], up=[Y(v) for v in e['up']], low=[Y(v) for v in e['low']]) for e in eyes]
    if 'lid' in m: spec['lid'] = [round(v / size / SIDE, 4) for v in m['lid']] + [m.get('front', 9)]
    if lips: spec['lips'] = dict(x=[X(v) for v in lips['x']], y=[Y(v) for v in lips['y']])
    # how far back the face still is the face, and the mouth the mouth
    pts = [z(x, y) for e in spec.get('eyes', []) for x in np.linspace(*e['x'], 9) for y in np.linspace(min(e['up']), max(e['low']), 5)]; jaw = [z(x, spec['mouth'][1]) for x in (spec['lips']['x'] if lips else (.4, .6))]
    pts = [p for p in pts + jaw if p > -1e6]; jaw = [p for p in jaw if p > -1e6]
    spec['back'] = [round(min(pts) - .15 * at[2], 4), round(min(jaw) - .2 * at[2], 4)]
    spec['model'] = hashlib.sha1(open(os.path.join(MODELS, slug + '.glb'), 'rb').read()).hexdigest()[:12]
    if eyes or lips:
        looks = {slug: g.paint()} | {f[:-4]: Image.open(os.path.join(MODELS, f)).convert('RGB') for f in os.listdir(MODELS) if f.startswith(slug + '~') and f.endswith('.jpg')}
        for name, paint in looks.items(): Image.fromarray(front.see(paint).clip(0, 255).astype('uint8')).resize((PX, PX), Image.LANCZOS).save(os.path.join(OUT, name + '.webp'), quality=82, method=6)
    return slug, spec


if __name__ == '__main__':
    path = os.path.join(OUT, 'faces.json'); all_ = json.load(open(os.path.join(HERE, 'measures.json'))); os.makedirs(OUT, exist_ok=True)
    old = json.load(open(path)) if os.path.exists(path) else {}; want = sys.argv[1:] or list(all_)
    with Pool(4) as p: old.update(dict(p.map(one, want, 1)))
    json.dump({k: old[k] for k in all_ if k in old}, open(path, 'w'), separators=(',', ':')); print(len(want), 'faces')
