"""The moves of the sun cult's high priest ("The spare sun", sim sun.ts): one finished .glb.

  python3 tools/sprites-3d/sun_moves.py <folder> <out folder> [--only=idle,lit]

<folder> has priest-rig/ (Meshy's rigged files). Then node tools/sprites-3d/export-made.mjs <out folder> sun-priest writes the
game's copy. Every move is made here, as keys for oath_rig.py's Doll, but for the legs of the walk and the run, which are Meshy's.
"""
import sys

import numpy as np

from oath_moves import gait, hue
from oath_rig import FPS, Body, Doll


class Robed(Body):
    """A body with no cloak: a robe goes with the legs under it. The sun wheel behind his head turns with the head alone."""

    def __init__(self, folder): super().__init__(folder, lambda rgb, at: np.zeros(len(at)), (), lambda a, *_: a)

    def hang(self, cloth, *_):
        self.chain, self.cloth, self.mixed = {}, cloth > 0, 0; self.W = self.W[:, :len(self.names)]
        P, head, neck = self.P, self.bind['Head'][0], self.bind['neck'][0]; r = np.hypot(P[:, 0], P[:, 1] - 1.23)
        # all of it above his shoulders is one stiff piece: hood, mask and wheel; the collar under it keeps what it had
        self.halo = (P[:, 1] > neck[1] + 0.06) | ((P[:, 2] < head[2] - 0.05) & (P[:, 1] > neck[1] - 0.12) & (r > 0.24))
        self.W[self.halo] = 0; self.W[self.halo, self.names.index('Head')] = 1


# at ease before his people: hands before him, palms half up
CALM = dict(hips=(0, -0.01, 0), hturn=(0, 0, 0), back=(0, 2, 0), head=(0, 0, 0), lf=(0, 0, 0.03, 8, 0), rf=(0, 0, -0.03, -8, 0), knees=(0.03, 0.03),
            r=(-0.33, 0.56, 0.2), rp=(-1, -0.2, -0.6), blade=(-70, 20), cut=(20, -20), l=(0.33, 0.56, 0.2), lp=(1, -0.2, -0.6), lthumb=(70, 20), lhand=(-20, -20))
# open to the light: arms wide and up, palms to it, his face lifted
OPEN = dict(back=(0, -10, 0), head=(0, -20, 0), r=(-0.49, 1.02, 0.1), rp=(-0.6, -1, -0.3), blade=(-60, 55), cut=(-40, -30), l=(0.49, 1.02, 0.1), lp=(0.6, -1, -0.3), lthumb=(60, 55), lhand=(40, -30))
# both arms out before him: the light goes where they point
HOLD = dict(hips=(0, -0.1, 0.02), back=(0, -9, 0), head=(0, 10, 0), lf=(0.05, 0, 0.24, 8, 0), rf=(-0.05, 0, -0.2, -24, 0), knees=(0.05, 0.05), r=(-0.2, 0.9, 0.44), rp=(-1, -0.7, 0), blade=(-60, 50), cut=(0, 20), l=(0.2, 0.9, 0.44), lp=(1, -0.7, 0), lthumb=(60, 50), lhand=(0, 20))
# one arm before his mask, the other out before him, feeling about: it was too bright, and now it is too dark
BENT = dict(hips=(0, -0.07, -0.04), back=(-6, 34, 0), head=(-6, 34, 0), lf=(0.03, 0, 0.08, 8, 0), rf=(-0.03, 0, -0.1, -12, 0), knees=(0.06, 0.06), r=(-0.09, 0.94, 0.44), rp=(-1, -0.6, 0.1), blade=(30, 60), cut=(180, 10), l=(0.24, 0.72, 0.52), lp=(1, -0.6, 0.1), lthumb=(60, 40), lhand=(0, 10))
KNELT = dict(hips=(0, -0.24, -0.02), back=(0, 14, 0), head=(0, 26, 0), lf=(0, 0.03, -0.24, 4, 70), rf=(0, 0.03, -0.24, -4, 70), knees=(0.05, 0.05), r=(-0.3, 0.3, 0.2), rp=(-1, -0.1, -0.6), blade=(-20, 0), cut=(-20, -90), l=(0.3, 0.3, 0.2), lp=(1, -0.1, -0.6), lthumb=(20, 0), lhand=(20, -90))
# on the grass, back on his heels under his robe, hands in his lap, his face to the east (knees drawn up, the robe between them stood out like a board)
SAT = dict(KNELT, hips=(0, -0.3, -0.05), back=(0, 5, 0), head=(0, -10, 0), r=(-0.14, 0.4, 0.27), rp=(-1, -0.1, -0.4), blade=(-70, 20), cut=(30, -20), l=(0.14, 0.4, 0.27), lp=(1, -0.1, -0.4), lthumb=(70, 20), lhand=(-30, -20))


def sways(base, long, by):
    """A loop on the spot: `by` gives what is added to it at (sine, cosine) of its round."""
    def at(t):
        a = 2 * np.pi * t / long; more = by(np.sin(a), np.cos(a)); return {k: np.array(v, float) + np.array(more.get(k, np.zeros_like(np.array(v, float)))) for k, v in base.items()}
    return at


def priest(d):
    both = lambda x, y, z: dict(r=(-x, y, z), l=(x, y, z))
    breathes = sways(CALM, 4, lambda s, c: {'hips': (0.012 * s, -0.004 * c, 0), 'back': (0, 1.2 * c, -1.2 * s), 'head': (5 * s, 0, 2 * s), **both(0, 0.012 * c, 0.01 * c)})
    basks = sways({**CALM, **OPEN}, 4, lambda s, c: {'hips': (0.015 * s, 0, 0), 'back': (3 * s, 1.5 * c, -2 * s), 'head': (0, 3 * c, 3 * s), 'r': (-0.015 * c, 0.035 * s, 0), 'l': (0.015 * c, 0.035 * c, 0)})
    heaves = sways({**CALM, **HOLD}, 1, lambda s, c: {'hips': (0, 0.012 * c, 0.03 * s), 'back': (3 * s, 5 * s, 0), 'head': (0, -4 * s, 0)})
    def strains(t):
        k, a = heaves(t), 2 * np.pi * t; k['r'] += [0, 0.02 * np.sin(6 * a), 0.012 * np.sin(5 * a)]; k['l'] += [0, 0.02 * np.sin(5 * a + 1), 0.012 * np.sin(6 * a)]; return k      # (his arms shake with it)
    gropes = sways({**CALM, **BENT}, 2, lambda s, c: {'hips': (0.05 * s, 0, 0.02 * c), 'back': (12 * s, 3 * c, 4 * s), 'head': (16 * s, 0, 5 * s), 'r': (0, 0.02 * c, 0.01 * s), 'l': (0.13 * s, 0.08 * c, 0.02 * c)})
    hopes = sways({**CALM, **SAT}, 4, lambda s, c: {'hips': (0.01 * s, 0.006 * c, 0), 'back': (3 * s, 3 * c, 2 * s), 'head': (9 * s, -7 * c, 0), **both(0, 0.012 * c, 0)})
    steps = lambda s: {**CALM, 'back': (-5 * s, 6, 2 * s), 'head': (0, 0, 0), 'r': (-0.33, 0.57, 0.17 - 0.06 * s), 'l': (0.33, 0.57, 0.17 + 0.06 * s)}
    runs = lambda s: {**CALM, 'back': (-7 * s, 15, 3 * s), 'head': (0, 4, 0), 'r': (-0.35, 0.63, 0.14 - 0.14 * s), 'l': (0.35, 0.63, 0.14 + 0.14 * s)}
    # the moment all three mirrors light him: his hands gather it at his breast and go up and out
    raise_ = [(0, {}), (0.7, dict(**both(0.12, 0.84, 0.3), back=(0, 14, 0), head=(0, 18, 0), hips=(0, -0.05, 0))), (1.0, dict(back=(0, 15, 0))), (1.75, dict(OPEN, **both(0.3, 1.5, 0.1), back=(0, -13, 0), head=(0, -28, 0), hips=(0, 0.01, 0.02), blade=(-40, 80), lthumb=(40, 80))), (2.6, dict(back=(0, -16, 0))), (3.4, OPEN)]
    # one arm up, and down: light comes where it says
    calls = [(0, {}), (0.45, dict(r=(-0.42, 1.5, 0.12), rp=(-1, -0.2, -0.3), blade=(-20, 80), cut=(0, 60), l=(0.42, 0.7, 0.05), back=(-14, -8, 6), head=(0, -16, 0))), (0.6, dict(r=(-0.41, 1.52, 0.06))), (0.85, dict(r=(-0.24, 0.72, 0.4), rp=(-1, -0.3, 0), blade=(0, 30), cut=(0, -50), back=(12, 12, 0), head=(0, 6, 0), hips=(0, -0.04, 0.03))), (1.1, dict(back=(11, 11, 0))), (1.6, CALM)]
    # the last mirror gone: he looks from one to the other, hands to his head, then to the pit
    lost = [(0, OPEN), (0.45, dict(CALM, head=(38, -4, 0), back=(10, 0, 0))), (0.95, dict(head=(38, -2, 0))), (1.35, dict(head=(-38, -4, 0), back=(-10, 0, 0), **both(0.35, 0.72, 0.18))), (1.7, dict(head=(-36, 0, 0))), (2.1, dict(head=(0, 12, 0), back=(0, 10, 0), hips=(0, -0.04, 0), **both(0.24, 1.06, 0.24), rp=(-1, -0.2, 0), lp=(1, -0.2, 0), blade=(60, 70), lthumb=(-60, 70), cut=(90, 0), lhand=(-90, 0))), (2.6, dict(head=(0, 16, 0))), (3, dict(CALM, head=(0, 14, 0)))]
    gathers = [(0, {}), (0.5, dict(**both(0.42, 0.42, -0.3), hips=(0, -0.17, -0.03), back=(0, 30, 0), head=(0, -8, 0), lf=(0.05, 0, 0.18, 8, 0), rf=(-0.05, 0, -0.12, -16, 0))), (0.75, dict(**both(0.43, 0.4, -0.33))), (0.98, dict(**both(0.42, 0.8, 0.12), blade=(-60, 50), lthumb=(60, 50), cut=(0, 20), lhand=(0, 20), back=(0, 6, 0))), (1.14, dict(HOLD, back=(0, 14, 0), **both(0.2, 0.9, 0.47))), (1.3, HOLD)]
    kneels = [(0, CALM), (0.5, dict(back=(0, 12, 0), head=(0, 8, 0), hips=(0, -0.06, -0.02), **both(0.36, 0.74, 0.24))), (1.2, {**KNELT, 'head': (0, 6, 0)}), (2.2, KNELT), (5.5, dict(back=(0, 18, 0), head=(0, 32, 0)))]
    return {'idle': (d.move(breathes, 4), 0), 'walk': (gait(d, 'walk', steps), 2), 'run': (gait(d, 'run', runs), 2), 'lit': (d.move(basks, 4), 0), 'raise': (d.move(raise_, base=CALM), 0),
            'attack0': (d.move(calls, base=CALM), 0), 'lost': (d.move(lost, base=CALM), 0), 'gather': (d.move(gathers, base=CALM), 0), 'hold': (d.move(strains, 1), 0), 'blind': (d.move(gropes, 2), 0),
            'kneel': (d.move(kneels, base=CALM), 0), 'sit': (d.move(hopes, 4), 0)}


def make(folder, out, only=None):
    rig = Robed(f'{folder}/priest-rig'); wrist = rig.bind['RightHand'][0]; way = wrist - rig.bind['RightForeArm'][0]; way /= np.linalg.norm(way)
    fist = wrist + way * 0.09; palm = np.array([1, 0, 0]) - way * way[0]; palm /= np.linalg.norm(palm)
    # (no fists: `blade` is the way out of the thumb's side, `cut` the way the fingers go)
    thumb = np.cross(way, palm); thumb = thumb if thumb[2] > 0 else -thumb; flip = np.array([-1, 1, 1])
    d = Doll(rig, {'Right': (fist, thumb, way), 'Left': (fist * flip, thumb * flip, way * flip)})
    for name, (keys, kind) in priest(d).items():      # kind: 2 a walk, whose poses are made
        if only and name not in only: continue
        d.twist = {}; rig.add(name, keys if kind == 2 else [d.pose(k) for k in keys])
    rig.save(f'{out}/sun-priest.glb')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    make(args[0], args[1], next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None))
