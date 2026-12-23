"""Checks for compile.py's rounds: the ground really follows the circle, a seam between two terraces at one height included.

  python tools/kit/test_rounds.py      (or python -m pytest tools/kit/test_rounds.py)
"""
import math, os, sys, unittest

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as C  # noqa: E402

N, MID, R = 21, 10, 6


def ground(high, inside_is_paved, R=R, N=N, MID=MID):
    """A disc of one ground in the other, drawn on the grid; the round belongs to the paving, `high` m up."""
    disc, rest = ('P', 'L') if inside_is_paved else ('L', 'P')
    rows = [''.join(disc if math.hypot(x - MID, y - MID) <= R else rest for x in range(N)) for y in range(N)]
    sc = dict(schema=1, name='rounds', G=2, notes='', corners=rows, terraces=[
        dict(id='t-l', glyph='L', name='lawn', h=0, mat='meadow', edge='open'),
        dict(id='t-p', glyph='P', name='paving', h=high, mat='flags', edge='open')],
        objects=[dict(kind='round', id='r', centre=[MID, MID], r=R, terrace='t-p')])
    r = C.compile_scene(sc)
    return {f['id']: unary_union([Polygon(p[0], p[1:]) for p in f['polys']]) for f in r['floors']}, r['findings']


class Rounds(unittest.TestCase):
    def test_the_ground_follows_the_circle(self):
        circle = Point(MID * 2, MID * 2).buffer(R * 2, 64)
        for high in (0, 0.3):
            for paved in (True, False):
                floors, found = ground(high, paved)
                self.assertFalse([f for f in found if f['code'] == 'round'], (high, paved))
                disc = floors['t-p' if paved else 't-l']
                # (sections of about 2 u stand in for the arc: under 1.5% of the disc)
                self.assertLess(disc.symmetric_difference(circle).area, 0.015 * circle.area, (high, paved))
                self.assertLess(floors['t-p'].intersection(floors['t-l']).area, 1e-6, (high, paved))

    def test_every_size_of_circle_is_cut_whole(self):
        for r in (2.25, 3.5, 4.2, 5, 7.5, 8.6, 11.3):
            circle = Point(28, 28).buffer(r * 2, 64)
            for high in (0, 0.3):
                floors, _ = ground(high, True, r, 29, 14)
                self.assertLess(floors['t-p'].symmetric_difference(circle).area, (0.005 + 1.3 * r ** -2 / 6) * circle.area, (r, high))    # (what sections of 2 u leave off a circle this size)

    def test_a_sunk_circle_two_grounds_meet_on_has_no_dent(self):
        # a basin with paving on one side and lawn on the other: the points where they meet lie on the circle too
        rows = [''.join('K' if math.hypot(x - 14, y - 14) <= 8.3 else 'P' if x + y < 24 else 'L' for x in range(29)) for y in range(29)]
        sc = dict(schema=1, name='rounds', G=2, notes='', corners=rows, terraces=[
            dict(id='t-l', glyph='L', name='lawn', h=0, mat='meadow', edge='steps'),
            dict(id='t-p', glyph='P', name='paving', h=0, mat='flags', edge='steps'),
            dict(id='t-k', glyph='K', name='basin', h=-0.9, mat='flags', edge='open')],
            objects=[dict(kind='round', id='r', centre=[14, 14], r=8.6)])
        rim = [i for i in C.compile_scene(sc)['instances'] if i.get('src') == 'r']
        self.assertGreater(len(rim), 40)
        for i in rim: self.assertAlmostEqual(math.hypot(i['x'] - 28, i['y'] - 28), 17.2, places=1)
        self.assertEqual({(i['x'], i['y']) for i in rim}, {(i['x2'], i['y2']) for i in rim})


if __name__ == '__main__':
    unittest.main()
