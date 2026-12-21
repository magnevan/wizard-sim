"""No stand-in block within sight of the opening's slice route: on the compiled opening as the game draws it, every
terrace of roofing nobody walks on (the white boxes compile.py names as `stand-in`) keeps SIGHT u from walks S, A and
B (the start court to the yard, the yard by the armillary to the infirmary, the infirmary to the battery: make.py
WALKS). Blocks further off are left for the second half's build. It reads the committed kit-opening.json, as test_planting.py
does: a generator change counts once the opening is recompiled (compile.py opening --room). why: code/2026-12-17-stand-in-blocks-warn

  python tools/kit/test_stand_in_route.py
"""
import json, os, sys, unittest

from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'opening-paper-map'))
import make  # noqa: E402

KIT = json.load(open(os.path.join(HERE, '..', '..', 'game', 'packages', 'client', 'src', 'world', 'kit-opening.json'), encoding='utf-8'))
SLICE = ('S', 'A', 'B')
SIGHT = 60          # u: twice a screen (make.py SCREEN), so a walker who strays off the road onto the lawn still won't meet one
TO_SCENE = (310, 300)   # a sheet point (x, y) is the scene point (x + 310, y + 300) in u (greybox.py OX, OY)


def route():
    lines = [LineString([(x + TO_SCENE[0], y + TO_SCENE[1]) for x, y in pts])
             for wid, _, parts, _ in make.WALKS if wid in SLICE for pts, _old in parts]
    return unary_union(lines)


def stand_in_blocks():
    """The ids of the stand-in terraces (compile.py's `stand-in` findings) and each separate block of them, in u."""
    ids = {r for f in KIT['findings'] if f['code'] == 'stand-in' and 'stands in for a building' in f['msg'] for r in f['refs']}
    out = []
    for f in KIT['floors']:
        if f['id'] not in ids: continue
        for p in f['polys']:
            out.append((f['id'], Polygon(p[0], p[1:]).buffer(0)))
    return out


class StandInRoute(unittest.TestCase):
    def test_no_stand_in_block_within_sight_of_the_slice_route(self):
        r = route()
        self.assertGreater(r.length, 500)
        near = [(tid, round(g.centroid.x - TO_SCENE[0]), round(g.centroid.y - TO_SCENE[1]), round(g.distance(r)))
                for tid, g in stand_in_blocks() if g.distance(r) < SIGHT]
        self.assertEqual(near, [], f'stand-in blocks (terrace, sheet x, y, u from the route) within {SIGHT} u of walks {SLICE}: '
                                   'stand a building there (greybox.py RANGES) or move the block')

    def test_the_far_west_blocks_are_still_found(self):
        # the check sees stand-ins at all: the far west's blocks, left for the second half, are in the list
        self.assertTrue(any(tid == 't-campus' for tid, _ in stand_in_blocks()))


if __name__ == '__main__':
    unittest.main()
