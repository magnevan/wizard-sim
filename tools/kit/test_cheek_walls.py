"""
python tools/kit/test_cheek_walls.py: a flight's side walls block from their drawn outer face (room.py cheek_walls), so
nobody walking beside a ramp stands inside its wall. why: code/2026-12-22-beside-a-ramp-is-not-on-it
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from room import CHEEK, cheek_walls  # noqa: E402

# down to the east from a head on x = 10 between y = 4 and y = 8: 6 u long, 3 m high
RAMP = dict(x=10, y=4, x2=10, y2=8, dx=1, dy=0, len=6, h=3, low=0)


class CheekWalls(unittest.TestCase):
    def test_the_open_side_is_closed_at_the_drawn_face_down_to_the_foot(self):
        # level ground at the foot's height, south of it only
        segs = cheek_walls(RAMP, lambda x, y, h: h if y > 8 else None)
        self.assertEqual(segs, [[10, 8 + CHEEK, 16, 8 + CHEEK], [10, 8, 10, 8 + CHEEK], [16, 8, 16, 8 + CHEEK]])

    def test_both_sides(self):
        segs = cheek_walls(RAMP, lambda x, y, h: h)
        self.assertEqual(len(segs), 6)
        self.assertEqual({s[1] for s in segs if s[1] == s[3]}, {4 - CHEEK, 8 + CHEEK})

    def test_a_side_against_higher_ground_or_rock_or_a_kerbs_drop_gets_none(self):
        for drop in (lambda x, y, h: None, lambda x, y, h: h - 4, lambda x, y, h: 0.2):
            self.assertEqual(cheek_walls(RAMP, drop), [])

    def test_a_break_in_the_low_ground_parts_the_wall(self):
        segs = cheek_walls(RAMP, lambda x, y, h: h if y > 8 and not 12 < x < 13 else None)
        self.assertEqual([(s[0], s[2]) for s in segs if s[1] == s[3]], [(10, 12), (13, 16)])


if __name__ == '__main__':
    unittest.main()
