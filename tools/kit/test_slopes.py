"""Shelves of a generated land that run into one another (slopes.py): no wall between two joined by a slope, one where the ground breaks
off, and the same rule as the game's own (client world/slopes.ts; its half: packages/client/test/slopes.test.ts). why: code/2026-12-28-slopes-between-shelves

  python tools/kit/test_slopes.py
"""
import base64, os, struct, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402
from slopes import Slopes  # noqa: E402


def doc(rows, wet=()):
    """Heights in metres, a row of corners at a time; `wet`: corners under water, by number."""
    flat = [round(h * 100) for r in rows for h in r]
    bits = bytearray((len(flat) + 7) // 8)
    for k in wet: bits[k >> 3] |= 1 << (k & 7)
    return dict(step=1.5, steep=1.2, h=base64.b64encode(struct.pack(f'<{len(flat)}h', *flat)).decode(), water=base64.b64encode(bytes(bits)).decode())


def land(cols, slopes=True):
    """Nine corners across and six down, of these heights by column, on shelves 1.5 m apart."""
    shelf = [int(h / 1.5 + 0.5) for h in cols]
    ts = [dict(id=f't-{n}', glyph=chr(65 + n), name=f'shelf {n}', h=n * 1.5, mat='meadow', edge='open') for n in sorted(set(shelf))]
    rows = [''.join(chr(65 + n) for n in shelf)] * 6
    return kc.compile_scene(dict(schema=1, name='t', G=2, terraces=ts, corners=rows, objects=[], **(dict(slopes=doc([cols] * 6)) if slopes else {})))


class Rule(unittest.TestCase):
    def test_a_gentle_step_is_joined_and_a_steep_one_is_not(self):
        s = Slopes(doc([[0.5, 1.0, 3.0]] * 2), 3, 2)
        self.assertTrue(s.joined(0.5, 0.5, 0, 1.5))
        self.assertFalse(s.joined(1.5, 0.5, 1.5, 3))

    def test_water_joins_nothing(self):
        self.assertFalse(Slopes(doc([[0.5, 1.0]] * 2, wet=(1, 3)), 2, 2).joined(0.5, 0.5, 0, 1.5))

    def test_two_corners_on_one_shelf_hang_together_however_far_apart(self):
        # 0.76 and 2.2 m are both on the shelf at 1.5 m, so no edge parts them
        self.assertTrue(Slopes(doc([[0.76, 2.2]] * 2), 2, 2).joined(0.5, 0.5, 1.5, 1.5))

    def test_half_a_shelf_rounds_up_as_in_the_game(self):
        self.assertTrue(Slopes(doc([[3.7, 3.75]] * 2), 2, 2).joined(0.5, 0.5, 3, 4.5))


class Land(unittest.TestCase):
    def cliffs(self, r): return [i for i in r['instances'] if i['p'] == 'cliff.face']
    def lost(self, r): return [f for f in r['findings'] if f['code'] == 'unreachable']

    def test_a_hill_has_no_cliff_and_all_of_it_is_reached(self):
        hill = [0, 0.4, 0.9, 1.4, 2.0, 2.6, 3.0, 3.0, 3.0]
        self.assertEqual((self.cliffs(land(hill)), self.lost(land(hill))), ([], []))
        self.assertTrue(self.lost(land(hill, slopes=False)))

    def test_a_drop_keeps_its_cliff(self):
        r = land([0, 0, 0, 0, 3.0, 3.0, 3.0, 3.0, 3.0])
        self.assertTrue(self.cliffs(r)); self.assertTrue(self.lost(r))

    def test_a_drop_of_one_shelf_is_a_cliff_too(self):
        low = [0, 0, 0, 0, 1.5, 1.5, 1.5, 1.5, 1.5]
        self.assertTrue(self.cliffs(land(low))); self.assertTrue(self.lost(land(low)))
        self.assertFalse(self.cliffs(land(low, slopes=False)))   # (elsewhere it is a bank)


if __name__ == '__main__':
    unittest.main()
