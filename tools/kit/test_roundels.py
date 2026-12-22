"""Roundels (roundels.py, #254): every design is whole, its stones fit the renderer's limits, and the compiler refuses a
roundel it can't lay. Free of Pillow (not in CI), so the cut in the paving is measured on the committed layout.

  python tools/kit/test_roundels.py
"""
import json, os, re, unittest

import compile as kc
import roundels
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '..', '..', 'game')


def scene(*objs):
    terr = [dict(id='t-m', glyph='M', name='meadow', h=0, mat='meadow', edge='open'), dict(id='t-r', glyph='R', name='road', h=0, mat='weathered', edge='open')]
    rows = ['M' * 20] * 2 + ['M' + 'R' * 18 + 'M'] * 8 + ['M' * 20] * 2
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows, objects=[dict(kind='roundel', id=f'r{i}', **o) for i, o in enumerate(objs)])


def codes(r): return [f['code'] for f in r['findings']]


class Designs(unittest.TestCase):
    def test_stones_are_sound(self):
        for name in roundels.DESIGNS:
            size = roundels.size_of(name); st = roundels.stones('weathered', 0, dict(design=name, x=0, y=0, size=size)); P = [Polygon(s['q']) for s in st]
            for s, p in zip(st, P):
                self.assertTrue(3 <= len(s['q']) <= roundels.MAXV and p.is_valid, f'{name}: a bad stone at {s["c"]}')
            u = unary_union(P)
            self.assertAlmostEqual(u.area, sum(p.area for p in P), 3, f'{name}: stones overlap')
            disc = Point(0, 0).buffer(size / 2)
            self.assertTrue(disc.buffer(0.01).contains(u), f'{name}: a stone sticks out of the ring')
            # no hole where a stone was lost: every spot is within a joint's reach of a stone
            gap = disc.difference(u.buffer(0.09))
            self.assertLess(gap.area, 0.02 * (size / roundels.SIZE) ** 2, f'{name}: a stone is missing')
            self.assertLessEqual(roundels.crowded(st), roundels.CANDS, f'{name}: too many stones meet in a cell at the default size')

    def test_renderer_knows_every_stone(self):
        with open(os.path.join(GAME, 'packages', 'client', 'src', 'world', 'kit-stones.ts'), encoding='utf-8') as f: src = f.read()
        colours = re.findall(r'\[\d+, \d+, \d+\]', re.search(r'const ROUNDEL = \[(.*)\];', src).group(1))
        self.assertEqual(sorted(roundels.KINDS.values()), list(range(3, 3 + len(colours))))


class Compiled(unittest.TestCase):
    def test_places_one(self):
        r = kc.compile_scene(scene(dict(design='compass', at=[6, 5.5])))
        self.assertEqual(r['roundels'], [dict(src='r0', design='compass', x=12.0, y=11.0, size=roundels.SIZE, turn=0.0, h=0)])

    def test_refuses_what_it_cannot_lay(self):
        for o, code in ((dict(design='nope', at=[6, 5.5]), 'roundel-design'), (dict(design='sun', at=[1.5, 5.5]), 'roundel-floor'),
                        (dict(design='sun', at=[2.2, 5.5]), 'roundel-floor')):
            self.assertIn(code, codes(kc.compile_scene(scene(o))))
        self.assertIn('roundel-overlap', codes(kc.compile_scene(scene(dict(design='sun', at=[6, 5.5]), dict(design='moon', at=[8, 5.5])))))
        self.assertIn('roundel-small', codes(kc.compile_scene(scene(dict(design='blades', at=[6, 5.5], size=2.5)))))


class Laid(unittest.TestCase):
    def test_the_paving_stops_at_the_ring(self):
        for name in ('opening', 'patch-roundels'):
            rs = json.load(open(os.path.join(GAME, 'packages', 'client', 'src', 'world', f'kit-{name}.json'), encoding='utf-8')).get('roundels', [])
            st = json.load(open(os.path.join(GAME, 'content', 'generated', 'layouts', f'{name}-stones.json'), encoding='utf-8'))['stones']
            self.assertTrue(rs, f'{name} has no roundel')
            for r in rs:
                c = Point(r['x'], r['y']).buffer(r['size'] / 2 - 0.05)
                near = [s for s in st if len(s['q']) > 2 and abs(s['h'] - r['h']) < 0.01 and abs(s['c'][0] - r['x']) < 6 and abs(s['c'][1] - r['y']) < 6]
                self.assertGreater(sum(1 for s in near if s.get('k', 0) > 2 and c.buffer(0.1).contains(Point(s["c"]))), 25, f"{name}: {r['src']} isn't laid")
                self.assertFalse([s['c'] for s in near if s.get('k', 0) <= 2 and Polygon(s['q']).buffer(0).intersection(c).area > 0.01], f"{name}: road stones under {r['src']}")


if __name__ == '__main__':
    unittest.main()
