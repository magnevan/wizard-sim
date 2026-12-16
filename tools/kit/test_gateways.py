"""Gateways and the plant-in-way warning (compile.py gateways(), blocking()). A gateway is two groups of uprights, each
with a pillar, next to each other along a lawn's paved edge, on one level, 2 to 15 u apart; a blocking plant in one, or
within 1 u of a door or a flight's head or foot, is a compile warning."""
import copy, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402
import compose  # noqa: E402

LAWN_ROWS, ROAD_ROWS, W = 10, 4, 21   # a lawn 18 u deep (rows 0 to 9) above a road along its foot: the edge at y = 18 u


def scene(objects, raised=False):
    """A meadow over a road at one height; `raised`: the lawn's east half a terrace 1 m up (a second level)."""
    lawn = ('M' * 11 + 'H' * 10) if raised else 'M' * W
    rows = [lawn] * LAWN_ROWS + ['R' * W] * ROAD_ROWS
    terr = [dict(id='t-m', glyph='M', name='meadow', h=0, mat='meadow', edge='open'),
            dict(id='t-h', glyph='H', name='meadow up', h=1, mat='meadow', edge='open'),
            dict(id='t-r', glyph='R', name='road', h=0, mat='road', edge='open')]
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows, objects=objects)


def up(oid, piece, x):
    """An upright on the lawn 1 u in from its edge, at x corners."""
    return dict(kind='setpiece' if piece.startswith('setpiece') else 'vignette', id=oid, piece=piece, at=[x, 8.2], front='S')


def found(objects, **kw):
    return kc.compile_scene(scene(objects, **kw)).get('gateways', [])


def warned(sc):
    return 'plant-in-way' in [f['code'] for f in kc.compile_scene(sc)['findings']]


PIER = 'setpiece.gate-pier'   # footprint 2 u: a gap is the centres' distance less 2 u


class Gateways(unittest.TestCase):
    def test_a_pair_of_piers_along_a_lawn_edge(self):
        self.assertTrue(found([up('a', PIER, 4), up('b', PIER, 9)]))             # 10 u apart: an 8 u gap

    def test_a_mixed_pair_each_a_pier_and_its_lamp(self):
        self.assertTrue(found([up('a', PIER, 3), up('al', 'vignette.lamp', 4.5), up('bl', 'vignette.lamp', 10.5), up('b', PIER, 12)]))

    def test_the_gap_limits(self):
        self.assertFalse(found([up('a', PIER, 4), up('b', PIER, 5.25)]))         # a 0.5 u gap: two piers side by side
        self.assertTrue(found([up('a', PIER, 4), up('b', PIER, 6.5)]))          # a 3 u gap
        self.assertFalse(found([up('a', PIER, 2), up('b', PIER, 11.5)]))        # a 17 u gap: too wide to read as a gate

    def test_the_gateway_runs_onto_the_lawn(self):
        from shapely.geometry import Point, Polygon
        g = [Polygon(p) for p in found([up('a', PIER, 4), up('b', PIER, 9)])]
        self.assertTrue(any(p.contains(Point(13, 19 - 11)) for p in g))          # 11 u onto the lawn (its edge at y 19 u)
        self.assertFalse(any(p.contains(Point(13, 19 - 14)) for p in g))         # not 14

    def test_a_row_of_lamps_is_not_a_gateway(self):
        self.assertFalse(found([up(f'l{n}', 'vignette.lamp', 2 + 3 * n) for n in range(6)]))

    def test_a_row_of_piers_gives_one_gateway_per_gap(self):
        self.assertEqual(len(found([up('a', PIER, 2), up('b', PIER, 7), up('c', PIER, 12)])), 2)

    def test_two_levels_are_not_a_gateway(self):
        self.assertFalse(found([up('a', PIER, 7), up('b', PIER, 13)], raised=True))

    def test_a_shrub_in_a_gateway_warns_and_flowers_do_not(self):
        bush = dict(kind='setpiece', id='p', piece='setpiece.bush-white', at=[6.5, 6], front='S')
        drift = dict(bush, piece='setpiece.meadow-flowers')
        self.assertTrue(warned(scene([up('a', PIER, 4), up('b', PIER, 9), bush])))
        self.assertFalse(warned(scene([up('a', PIER, 4), up('b', PIER, 9), drift])))
        self.assertFalse(warned(scene([up('a', PIER, 4), up('b', PIER, 9), dict(bush, at=[15, 6])])))   # beside it

    def test_a_shrub_at_a_flight_head_or_foot_or_a_door_warns(self):
        base = compose.load('patch-a')   # a flight from (7, 8.5) to (11, 8.5) corners, 5 corners down +y; a door at (12.5, 2.5)
        for at in ([9, 8.05], [9, 13.95], [12.5, 2.9]):   # 0.9 u from the head, the foot, the door
            sc = copy.deepcopy(base); sc['objects'].append(dict(kind='setpiece', id='p', piece='setpiece.bush-white', at=at, front='S'))
            self.assertTrue(warned(sc), at)
        sc = copy.deepcopy(base); sc['objects'].append(dict(kind='setpiece', id='p', piece='setpiece.bush-white', at=[3, 11], front='S'))
        self.assertFalse(warned(sc))
        sc = copy.deepcopy(base); sc['objects'].append(dict(kind='marker', id='door-x', at=[3, 11], name='a door'))
        sc['objects'].append(dict(kind='setpiece', id='p', piece='setpiece.bush-white', at=[3.3, 11], front='S'))
        self.assertTrue(warned(sc))


if __name__ == '__main__':
    unittest.main()
