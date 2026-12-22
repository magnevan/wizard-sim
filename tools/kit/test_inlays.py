"""Inlays (tess_layout.py inlays(), #281): a big field of a style with `inlay` (stone_styles.py; the battery court's
sandstone setts) is framed and crossed by bands of pale dressed stone (k 1), with a medallion (a ring of k 1 round a k 2
boss) where two bands cross and nothing stands. Measured on the compiled opening and its laid stones (no tess_layout
import: Pillow isn't in CI).

  python tools/kit/test_inlays.py
"""
import json, math, os, unittest

import shapely
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', 'game')
KIT = json.load(open(os.path.join(ROOT, 'packages', 'client', 'src', 'world', 'kit-opening.json'), encoding='utf-8'))
STONES = json.load(open(os.path.join(ROOT, 'content', 'generated', 'layouts', 'opening-stones.json'), encoding='utf-8'))['stones']
MAXV = 12   # kit-stones.ts MAXV: the most corners a stone may have


class Inlays(unittest.TestCase):
    def setUp(self):
        self.field = unary_union([Polygon(p[0], p[1:]).buffer(0) for f in KIT['floors'] if f['mat'] == 'sandsetts' for p in f['polys']])
        self.inlay = [s for s in STONES if s.get('k') in (1, 2)]   # (3 and up are roundels': test_roundels.py)

    def test_battery_court_is_inlaid(self):
        self.assertGreater(self.field.area, 800, 'the battery court is no longer a big sandsetts field: update this test')
        bands = [s for s in self.inlay if s['k'] == 1 and s['m'] == 'sandsetts']
        bosses = [s for s in self.inlay if s['k'] == 2 and s['m'] == 'sandsetts']
        self.assertGreater(len(bands), 60, 'no frame and crossing bands in the battery court')
        self.assertGreaterEqual(len(bosses), 1, 'no medallion where the bands cross')

    def test_inlay_stones_are_sound(self):
        qs = [Polygon(s['q']) for s in self.inlay]
        for s, q in zip(self.inlay, qs):
            self.assertLessEqual(len(s['q']), MAXV, s['c'])
            self.assertTrue(q.is_valid and q.area > 0.02, s['c'])
            self.assertTrue(self.field.buffer(0.05).contains(q), f'an inlay stone off its field at {s["c"]}')
        plain = [Polygon(s['q']) for s in STONES if s['m'] == 'sandsetts' and not s.get('k') and s['q']]
        tree = shapely.STRtree(plain + qs)
        n = len(plain)
        for k, q in enumerate(qs):
            for j in tree.query(q):
                if j == n + k: continue
                self.assertLess(q.intersection((plain + qs)[j]).area, 0.01, f'stones overlap at {self.inlay[k]["c"]}')

    def test_no_medallion_under_a_piece(self):
        standing = [(i['x'], i['y']) for i in KIT['instances'] if str(i['p']).startswith(('setpiece.', 'building.', 'dress.', 'vignette.')) and 'x' in i]
        for s in self.inlay:
            if s['k'] != 2: continue
            near = min(math.hypot(s['c'][0] - x, s['c'][1] - y) for x, y in standing)
            self.assertGreater(near, 2.5, f'a medallion under a piece at {s["c"]}')


if __name__ == '__main__':
    unittest.main()
