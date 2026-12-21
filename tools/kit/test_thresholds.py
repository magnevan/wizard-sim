"""Threshold courses (tess_layout.py thresholds): where two laid materials meet at one height (the yard gates' dark
setts and the roads' weathered cobble), a course of long dressed stones lies along the meeting line, so the change is
not one hard straight line. Measured on the compiled opening and its laid stones (no tess_layout import: Pillow isn't
in CI).

  python tools/kit/test_thresholds.py
"""
import json, os, unittest

import shapely
from shapely.geometry import Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', 'game')
KIT = json.load(open(os.path.join(ROOT, 'packages', 'client', 'src', 'world', 'kit-opening.json'), encoding='utf-8'))
STONES = json.load(open(os.path.join(ROOT, 'content', 'generated', 'layouts', 'opening-stones.json'), encoding='utf-8'))['stones']
DEPTH = 0.9   # tess_layout.py COURSE_D


class Thresholds(unittest.TestCase):
    def test_course_where_setts_meet_weathered(self):
        def floor(m):
            by = {}
            for f in KIT['floors']:
                if f['mat'] == m: by.setdefault(f['h'], []).extend(Polygon(p[0], p[1:]).buffer(0) for p in f['polys'])
            return {h: unary_union(ps) for h, ps in by.items()}
        setts, weathered = floor('setts'), floor('weathered')
        # A course stone: unworn, a band deep, painted in the plainer side's own stone (weathered gives way to setts).
        course = [s for s in STONES if s['m'] == 'weathered' and s.get('w') == 0.0 and abs(s['b'] - DEPTH / 2) < 1e-6 and s['q']]
        self.assertFalse([s for s in STONES if s['m'] == 'setts' and s.get('w') == 0.0 and abs(s['b'] - DEPTH / 2) < 1e-6
                          and any(Polygon(s['q']).distance(weathered.get(s['h'], Polygon())) < 0.05 for _ in [0])],
                         'the setts side gave up a course: the plainer side (weathered) should')
        for s in course:   # every course stone lies on the weathered floor, and none overlaps another
            q = Polygon(s['q'])
            self.assertTrue(weathered[s['h']].buffer(0.05).contains(q), s['c'])
        qs = [Polygon(s['q']) for s in course]
        tree = shapely.STRtree(qs)
        for k, q in enumerate(qs):
            for j in tree.query(q):
                if j != k: self.assertLess(q.intersection(qs[j]).area, 1e-4, (course[k]['c'], course[j]['c']))
        meetings = 0
        for h, a in setts.items():
            b = weathered.get(h)
            if b is None: continue
            line = a.boundary.intersection(b.buffer(0.5))
            for ln in getattr(line, 'geoms', [line]):
                if ln.geom_type != 'LineString' or ln.length < 3: continue
                meetings += 1
                near = sum(1 for s in course if abs(s['h'] - h) < 1e-6 and ln.distance(shapely.Point(s['c'])) < 1.5)
                self.assertGreaterEqual(near, int(ln.length / 1.5 * 0.6), (h, ln.length, near))
        self.assertGreater(meetings, 0)   # the yard gates: the opening has meetings to test


if __name__ == '__main__':
    unittest.main()
