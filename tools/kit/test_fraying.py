"""Checks for plain paving fraying at a bare lawn edge (tools/kit/paving_edges.py, tess_layout.py WEAR['cobble']).
Small made-up scenes with known answers: a bare edge frays whole; a kerb, a parapet, a pier or a planter on it keeps that
stretch clean, a bush in the lawn doesn't; a stub under MIN_RUN stays clean. Then the compiled court and its laid
stones: the bare edge by C1 is found, its stones wear and some are left out, and no worn cobble stone lies by an edge
piece or a solid piece (measured from the pieces themselves, not through bare_edge).

  python tools/kit/test_fraying.py
"""
import json, math, os, unittest

from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
import sys; sys.path.insert(0, HERE)
import paving_edges as PE  # noqa: E402

ROOT = os.path.join(HERE, '..', '..', 'game')
COURT = json.load(open(os.path.join(ROOT, 'packages', 'client', 'src', 'world', 'kit-court.json'), encoding='utf-8'))
STONES = json.load(open(os.path.join(ROOT, 'content', 'generated', 'layouts', 'court-stones.json'), encoding='utf-8'))['stones']
EDGE = 1.4 + 0.6   # u: tess_layout.WEAR['cobble'] edge, and a stone's half-size


def bare_edges(scene):
    """Every bare edge of every cobble floor at each height in the scene, as (h, edge)."""
    out = []
    for f in scene['floors']:
        if f['mat'] not in PE.FRAYING: continue
        for p in f['polys']:
            g = Polygon(p[0], p[1:]).buffer(0)
            e = PE.bare_edge(scene, f['h'], PE.lawn_edge(scene, f['h'], g))
            if e is not None: out.append((f['h'], e))
    return out


def patch(*instances):
    """A made-up scene: cobble (0, 0)-(10, 4) beside lawn (0, 4)-(10, 8), both at h 0, with these pieces."""
    sq = lambda x0, y0, x1, y1: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]
    return dict(floors=[dict(mat='cobble', h=0, polys=[sq(0, 0, 10, 4)]), dict(mat='meadow', h=0, polys=[sq(0, 4, 10, 8)])],
                instances=list(instances))


def edge_of(scene):
    e = PE.lawn_edge(scene, 0, Polygon([(0, 0), (10, 0), (10, 4), (0, 4)]))
    return PE.bare_edge(scene, 0, e)


def kerb(x0, x1, p='edge.kerb.straight', **kw):
    return dict(p=p, x=x0, y=4, x2=x1, y2=4, h=0, **kw)


class Fixtures(unittest.TestCase):
    def test_bare_edge_whole(self):
        e = edge_of(patch())
        self.assertGreater(e.length, 10.0)   # the shared side, and its corners' last 0.35 u down the ends

    def test_kerb_keeps_its_stretch_clean(self):
        e = edge_of(patch(kerb(0, 6)))
        self.assertLess(e.length, 4.5)
        self.assertGreater(e.distance(Point(3, 4)), 0.4)

    def test_parapet_with_a_low_side(self):
        self.assertIsNone(edge_of(patch(kerb(0, 10, p='edge.parapet.straight', low=-2))))

    def test_pier_on_the_edge(self):
        e = edge_of(patch(dict(p='setpiece.pier-round', x=5, y=5, h=0, rot=0)))   # footprint 3 x 3 u
        self.assertGreater(e.distance(Point(5, 4)), 2.0)
        self.assertGreater(e.length, 5.0)

    def test_planter_yes_bush_no(self):
        bed = edge_of(patch(dict(p='setpiece.flowerbed', x=5, y=4.8, h=0, rot=math.pi / 2)))   # a planter (grows in a box), long side along the edge
        self.assertGreater(bed.distance(Point(5, 4)), 2.0)
        bush = edge_of(patch(dict(p='setpiece.bush-pink', x=5, y=4.8, h=0, rot=0)))  # grows in the lawn
        self.assertLess(bush.distance(Point(5, 4)), 0.01)

    def test_stub_stays_clean(self):
        self.assertIsNone(edge_of(patch(kerb(0, 8.3))))   # 1.25 u left, and 0.35 u round the corner


class Fraying(unittest.TestCase):
    def test_court_bare_edge_found_parapet_kept(self):
        es = bare_edges(COURT)
        self.assertTrue(es, 'the court cobble has a bare lawn edge by C1')
        self.assertGreater(sum(e.length for _, e in es), 10)
        # the little parapet diamond at court u (72, 26) stands on the cobble's edge: not bare there
        self.assertFalse(any(e.distance(Point(72, 26)) < 0.3 for _, e in es))

    def test_worn_only_by_a_bare_edge(self):
        es = bare_edges(COURT)
        worn = [s for s in STONES if s['m'] in PE.FRAYING and s.get('w', 0) > 0]
        self.assertTrue(any(s.get('x') for s in worn), 'some stones are left out along the bare edge')
        for s in worn:
            near = min((e.distance(Point(*s['c'])) for h, e in es if abs(h - s['h']) < 0.5), default=99)
            self.assertLess(near, EDGE, f'cobble stone at {s["c"]} worn {s["w"]} away from a bare edge')

    def test_no_wear_by_edge_or_solid_pieces(self):
        """Measured from the pieces, not through bare_edge: no worn cobble stone within 0.3 u of an edge piece's line
        at its height, or inside a solid piece's footprint."""
        lines = [(i, LineString([(i['x'], i['y']), (i['x2'], i['y2'])])) for i in COURT['instances']
                 if str(i['p']).startswith(PE.EDGED) and 'x2' in i]
        boxes = [(i, PE.solid_box(i)) for i in COURT['instances'] if 'x2' not in i and PE.solid_box(i) is not None]
        for s in STONES:
            if s['m'] not in PE.FRAYING or s.get('w', 0) < 0.15: continue
            c = Point(*s['c'])
            for i, g in lines:
                if min(abs(i.get('h', 99) - s['h']), abs(i.get('low', 99) - s['h'])) <= PE.ON:
                    self.assertGreater(g.distance(c), 0.3, f'worn stone at {s["c"]} by {i["p"]}')
            for i, g in boxes:
                if abs(i.get('h', 99) - s['h']) <= PE.ON:
                    self.assertFalse(g.contains(c), f'worn stone at {s["c"]} under {i["p"]}')


if __name__ == '__main__':
    unittest.main()
