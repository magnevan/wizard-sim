"""Trodden earth at the margins only (tess_layout.py WEAR['weathered'] dirt_in): on the opening's laid weathered roads,
a stone deep inside its floor (past dirt_in + DIRT_FADE u from every edge of the floor, plus a stone's size) is left out
only by the few `loose` holes, never by a patch of earth, so a road's middle and a junction's centre stay whole.
Measured on the compiled opening and its laid stones (no tess_layout import: Pillow isn't in CI).

  python tools/kit/test_trodden_earth.py
"""
import json, os, unittest

import shapely
from shapely.geometry import Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', 'game')
KIT = json.load(open(os.path.join(ROOT, 'packages', 'client', 'src', 'world', 'kit-opening.json'), encoding='utf-8'))
STONES = json.load(open(os.path.join(ROOT, 'content', 'generated', 'layouts', 'opening-stones.json'), encoding='utf-8'))['stones']
DEEP = 2.5 + 1.0 + 0.6   # u: dirt_in + DIRT_FADE + a stone's half-size
LOOSE = 0.012            # WEAR['weathered'] loose


class TroddenEarth(unittest.TestCase):
    def test_no_earth_mid_road(self):
        by_h = {}
        for f in KIT['floors']:
            if f['mat'] == 'weathered': by_h.setdefault(f['h'], []).extend(Polygon(p[0], p[1:]).buffer(0) for p in f['polys'])
        floors = {h: unary_union(ps) for h, ps in by_h.items()}
        deep = holes = 0
        for h, g in floors.items():
            st = [s for s in STONES if s['m'] == 'weathered' and abs(s['h'] - h) < 1e-6]
            if not st: continue
            d = shapely.distance(g.boundary, shapely.points([s['c'] for s in st]))
            for s, di in zip(st, d):
                if di > DEEP: deep += 1; holes += bool(s.get('x'))
        self.assertGreater(deep, 1000)   # the opening's roads have a middle to test
        self.assertLessEqual(holes, max(3, 2.5 * LOOSE * deep), (holes, deep))


if __name__ == '__main__':
    unittest.main()
