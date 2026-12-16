"""Checks for plain paving fraying at a bare lawn edge (tools/kit/paving_edges.py, tess_layout.py WEAR['cobble']), on
the compiled court and its laid stones: the court cobble's bare edge by C1 is found and the parapet beside it is not
bare; its stones wear and some are left out there; no cobble stone wears away from a bare edge (by a kerb, under a
building, out in the court).

  python tools/kit/test_fraying.py
"""
import json, os, unittest

from shapely.geometry import Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
import sys; sys.path.insert(0, HERE)
import paving_edges as PE  # noqa: E402

ROOT = os.path.join(HERE, '..', '..', 'game')
COURT = json.load(open(os.path.join(ROOT, 'packages', 'client', 'src', 'lab', 'kit-court.json'), encoding='utf-8'))
STONES = json.load(open(os.path.join(ROOT, 'content', 'generated', 'layouts', 'court-stones.json'), encoding='utf-8'))['stones']
EDGE = 2.2 + 0.6   # u: tess_layout.WEAR['cobble'] edge, and a stone's half-size


def bare_edges(scene, name):
    """Every bare edge of every cobble floor at each height in the scene, as (h, edge)."""
    out = []
    for f in scene['floors']:
        if f['mat'] not in PE.FRAYING: continue
        for p in f['polys']:
            g = Polygon(p[0], p[1:]).buffer(0)
            e = PE.bare_edge(scene, f['h'], PE.lawn_edge(scene, f['h'], g), name)
            if e is not None: out.append((f['h'], e))
    return out


class Fraying(unittest.TestCase):
    def test_court_bare_edge_found_parapet_kept(self):
        es = bare_edges(COURT, 'court')
        self.assertTrue(es, 'the court cobble has a bare lawn edge by C1')
        self.assertGreater(sum(e.length for _, e in es), 10)
        # the little parapet diamond at court u (72, 26) stands on the cobble's edge: not bare there
        self.assertFalse(any(e.distance(Point(72, 26)) < 0.3 for _, e in es))

    def test_worn_only_by_a_bare_edge(self):
        es = bare_edges(COURT, 'court')
        worn = [s for s in STONES if s['m'] in PE.FRAYING and s.get('w', 0) > 0]
        self.assertTrue(any(s.get('x') for s in worn), 'some stones are left out along the bare edge')
        for s in worn:
            near = min((e.distance(Point(*s['c'])) for h, e in es if abs(h - s['h']) < 0.5), default=99)
            self.assertLess(near, EDGE, f'cobble stone at {s["c"]} worn {s["w"]} away from a bare edge')


if __name__ == '__main__':
    unittest.main()
