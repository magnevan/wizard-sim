"""The rail and path checks (compile.py rail_foot, rail-crowded, off-path): a shrub or a seat crowding a balustrade on
its own level is an error, and so is a street lamp out on the lawn away from any paving. why: code/2026-12-18-clear-of-the-rail

  python tools/kit/test_rail_and_paths.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402

W = 13


def scene(objects):
    """A paved terrace 3 m up (corner rows 0 to 5) with a balustrade along its edge (y 5.5 corners, 11 u) over a lawn."""
    rows = ['U' * W] * 6 + ['L' * W] * 4
    terr = [dict(id='t-u', glyph='U', name='terrace', h=3, mat='road', edge='parapet'),
            dict(id='t-l', glyph='L', name='lawn', h=0, mat='meadow', edge='open')]
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows, objects=objects)


def codes(objects):
    return [f['code'] for f in kc.compile_scene(scene(objects))['findings'] if f['severity'] == 'error']


def bush(at): return dict(kind='setpiece', id='b', piece='setpiece.bush-white', at=at, front='S')
def bench(at): return dict(kind='vignette', id='s', piece='dress.bench', at=at, front='S')
def lamp(at): return dict(kind='vignette', id='l', piece='dress.lamp', at=at, front='S')


class RailAndPaths(unittest.TestCase):
    def test_a_shrub_against_the_balustrade_is_an_error(self):
        self.assertIn('rail-crowded', codes([bush([6, 5.0])]))     # 1 u from the rail's line: its leaves are in it
        self.assertNotIn('rail-crowded', codes([bush([6, 2.5])]))  # 6 u back

    def test_a_shrub_below_the_wall_is_not_crowding_it(self):
        self.assertNotIn('rail-crowded', codes([bush([6, 6.2])]))  # on the lawn at the wall's foot, 3 m down

    def test_a_seat_in_the_rail_is_an_error(self):
        self.assertIn('rail-crowded', codes([bench([6, 5.2])]))
        self.assertNotIn('rail-crowded', codes([bench([6, 3.5])]))

    def test_a_lamp_stands_by_paving(self):
        self.assertIn('off-path', codes([lamp([6, 8.5])]))         # out on the lawn, 6 u from the terrace's paving
        self.assertNotIn('off-path', codes([lamp([6, 3])]))        # on the paving


if __name__ == '__main__':
    unittest.main()
