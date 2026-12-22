"""Ribbons (ribbons.py): a walk's two inlaid bands are whole, turn their corners, stop at a roundel, and the compiler
refuses one it can't lay.

  python tools/kit/test_ribbons.py
"""
import json, math, os, unittest

import compile as kc
import ribbons, roundels
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game')
BEND = dict(pts=[[0, 0], [0, 30], [-30, 30]], w=4.6, r=12.0)


def scene(*objs):
    terr = [dict(id='t-m', glyph='M', name='meadow', h=0, mat='meadow', edge='open'), dict(id='t-r', glyph='R', name='paving', h=0, mat='flags', edge='open')]
    rows = ['M' * 20] * 2 + ['M' + 'R' * 18 + 'M'] * 8 + ['M' * 20] * 2
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows, objects=[dict(kind='ribbon', id=f'r{i}', **o) for i, o in enumerate(objs)])


def codes(r): return [f['code'] for f in r['findings']]


class Bands(unittest.TestCase):
    def test_a_turn_too_tight_is_refused(self):
        for pts in ([[6, 3], [6, 4.5], [7.5, 4.5], [7.5, 3]], [[5, 3], [5, 8], [5.5, 3]]):
            self.assertIn('ribbon-turn', codes(kc.compile_scene(scene(dict(pts=pts)))), pts)

    def test_a_turn_is_round(self):
        ln = ribbons.line(BEND)
        self.assertAlmostEqual(ln.length, 18 + 18 + math.pi / 2 * 12, 0)
        self.assertGreater(ln.distance(Point(0, 30)), 4.5)
        self.assertLess(ln.distance(Point(-12 + 12 * math.sqrt(0.5), 18 + 12 * math.sqrt(0.5))), 0.05)

    def test_stones_are_sound(self):
        st = ribbons.stones('flags', 0, BEND); P = [Polygon(s['q']) for s in st]; u = unary_union(P)
        for s, p in zip(st, P): self.assertTrue(3 <= len(s['q']) <= roundels.MAXV and p.is_valid, s['c'])
        self.assertAlmostEqual(u.area, sum(p.area for p in P), 2)
        self.assertLess(ribbons.bands(BEND).difference(u.buffer(0.1)).area, 0.3, 'a stone is missing')
        self.assertLessEqual(roundels.crowded(st), roundels.CANDS)

    def test_stops_at_a_roundel(self):
        c = Point(0, 0).buffer(5)
        self.assertLess(unary_union([Polygon(s['q']) for s in ribbons.stones('flags', 0, BEND, c)]).intersection(c).area, 1e-6)


class Compiled(unittest.TestCase):
    def test_places_one(self):
        r = kc.compile_scene(scene(dict(pts=[[4, 5.5], [14, 5.5]])))
        self.assertEqual(r['ribbons'], [dict(src='r0', pts=[[8, 11.0], [28, 11.0]], w=ribbons.W, r=ribbons.R, h=0)])

    def test_refuses_what_it_cannot_lay(self):
        for o, code in ((dict(pts=[[4, 5.5]]), 'ribbon-point'), (dict(pts=[[4, 5.5], [40, 5.5]]), 'ribbon-point'), (dict(pts=[[4, 2.2], [14, 2.2]]), 'ribbon-floor')):
            self.assertIn(code, codes(kc.compile_scene(scene(o))))


class Laid(unittest.TestCase):
    def test_the_paving_stops_at_the_bands(self):
        rs = json.load(open(os.path.join(GAME, 'packages', 'client', 'src', 'world', 'kit-opening.json'), encoding='utf-8')).get('ribbons', [])
        st = json.load(open(os.path.join(GAME, 'content', 'generated', 'layouts', 'opening-stones.json'), encoding='utf-8'))['stones']
        self.assertTrue(rs)
        for r in rs:
            band = ribbons.bands(r).buffer(-0.05); near = [s for s in st if len(s['q']) > 2 and band.distance(Point(s['c'])) < 3]
            self.assertGreater(sum(s.get('k', 0) > 2 for s in near), 50)
            self.assertFalse([s['c'] for s in near if s.get('k', 0) <= 2 and Polygon(s['q']).buffer(0).intersection(band).area > 0.01])


if __name__ == '__main__':
    unittest.main()
