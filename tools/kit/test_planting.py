"""Checks for the opening's planting by recipe (tools/opening-paper-map/planting.py), on the compiled opening as the game
draws it: every plant clear of the paving and of the built places' own ground, every tree's crown clear of every wall.

  python tools/kit/test_planting.py      (or python -m pytest tools/kit/test_planting.py)
"""
import json, os, re, sys, unittest

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'opening-paper-map'))
sys.path.insert(0, HERE)
import planting  # noqa: E402
from tess_layout import LAID  # noqa: E402

KIT = json.load(open(os.path.join(HERE, '..', '..', 'game', 'packages', 'client', 'src', 'lab', 'kit-opening.json'), encoding='utf-8'))
HARD = set(LAID) | {'plaza', 'paving'}     # paved ground a plant keeps planting.CLEAR u from
IDS = re.compile(r'^(%s)-\d+$' % '|'.join(re.escape(s['id']) for s in planting.STRETCHES if s['built']))
PLANTS = [i for i in KIT['instances'] if IDS.match(str(i.get('src', '')))]


def floors(keep):
    return unary_union([Polygon(p[0], p[1:]).buffer(0) for f in KIT['floors'] if keep(f) for p in f['polys']])


class Planting(unittest.TestCase):
    def test_laid(self):
        self.assertGreater(len(PLANTS), 10, 'the built stretches lay their plants into the opening')

    def test_clear_of_paving(self):
        hard = floors(lambda f: f['mat'] in HARD)
        for i in PLANTS:
            d = Point(i['x'], i['y']).distance(hard)
            self.assertGreaterEqual(d, planting.ROOM[i['p']] + planting.CLEAR - 1e-3, (i['src'], i['p'], round(d, 3)))

    def test_out_of_the_places(self):
        # a place's own terraces come in as '<place>.<id>'; the district's keep their plain ids
        own = floors(lambda f: '.' in f['id'])
        for i in PLANTS:
            d = Point(i['x'], i['y']).distance(own)
            self.assertGreaterEqual(d, planting.ROOM[i['p']], (i['src'], i['p'], round(d, 3)))

    def test_crowns_clear_of_walls(self):
        walls = unary_union([Polygon(v['poly']) for b in KIT['buildings'] for v in b['volumes'] if v['role'] != 'landing'])
        for i in PLANTS:
            d = Point(i['x'], i['y']).distance(walls)
            self.assertGreaterEqual(d, planting.crown(i['p']) - 1e-3, (i['src'], i['p'], round(d, 3)))


if __name__ == '__main__':
    unittest.main(argv=sys.argv[:1])
