"""Gateways and the plant-in-way warning (compile.py gateways(), blocking()): a pair of pillars or lamps with a 2 to 8 u gap
is a way through; a blocking plant in it, or within 1 u of a door or a stair's head or foot, is a compile warning."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


def scene(objects):
    """A flat 20 x 20 u meadow with the given objects."""
    rows = ['M' * 11] * 11
    return dict(schema=1, name='t', G=2, terraces=[dict(id='t-m', glyph='M', name='meadow', h=0, mat='meadow', edge='open')],
                corners=rows, objects=objects)


def piers(gap_cells):
    return [dict(kind='setpiece', id='p1', piece='setpiece.gate-pier', at=[5, 3], front='S'),
            dict(kind='setpiece', id='p2', piece='setpiece.gate-pier', at=[5, 3 + gap_cells], front='S')]


class Gateways(unittest.TestCase):
    def test_a_pair_is_a_gateway_only_at_a_walkable_gap(self):
        fw = max(kc.KIT['pieces']['setpiece.gate-pier']['footprint'])
        self.assertEqual(len(kc.gateways([('setpiece.gate-pier', 0, 0), ('setpiece.gate-pier', 0, fw + 4)])), 1)
        self.assertEqual(kc.gateways([('setpiece.gate-pier', 0, 0), ('setpiece.gate-pier', 0, fw + 12)]), [])   # too far apart
        self.assertEqual(kc.gateways([('setpiece.gate-pier', 0, 0), ('dress.lamp', 0, fw + 4)]), [])           # not a matching pair

    def test_a_shrub_in_a_gateway_warns(self):
        bush = dict(kind='setpiece', id='b1', piece='setpiece.bush-white', at=[5, 5], front='S')
        r = kc.compile_scene(scene(piers(4) + [bush]))
        self.assertIn('plant-in-way', [f['code'] for f in r['findings']])

    def test_flowers_in_a_gateway_and_a_shrub_beside_it_do_not(self):
        drift = dict(kind='setpiece', id='b1', piece='setpiece.meadow-flowers', at=[5, 5], front='S')
        beside = dict(kind='setpiece', id='b2', piece='setpiece.bush-white', at=[9, 5], front='S')
        r = kc.compile_scene(scene(piers(4) + [drift, beside]))
        self.assertNotIn('plant-in-way', [f['code'] for f in r['findings']])

    def test_a_shrub_at_a_door_warns(self):
        door = dict(kind='marker', id='door-x', at=[5, 5], name='a door')
        bush = dict(kind='setpiece', id='b1', piece='setpiece.bush-white', at=[5.3, 5], front='S')
        r = kc.compile_scene(scene([door, bush]))
        self.assertIn('plant-in-way', [f['code'] for f in r['findings']])


if __name__ == '__main__':
    unittest.main()
