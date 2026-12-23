"""usage: python -m unittest tools/kit/test_ward_strip.py
The shield fight's strip west of the ravine (greybox.py, STRIP_S) has two ways off it, the bridge and the log road's
ramp: with both shut nobody walks from it to the lower lawn or the old field past the felled timber. If there were a third
way, a party would walk round the archers' ground. And no scrap of floor there is cut off from the rest."""
import os, sys, unittest
import numpy as np
from scipy.ndimage import label
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'opening-paper-map'))
import walk_check as W

BRIDGE, RAMP = (218, -200, 222, -184), (100, -186, 116, -156)      # sheet rects shut: across the deck, over the ramp
STRIP = (160, -205)


class WardStrip(unittest.TestCase):
    def test_only_the_bridge_and_the_ramp_lead_off_it(self):
        room = W.ROOM
        for name in ('district', 'opening'):
            W.ROOM = room.replace('district.room', f'{name}.room')
            try: blocked, hw, hh = W.load_grid()
            finally: W.ROOM = room
            free = ~blocked
            at = lambda x, y: (int((y + W.SHEET_TO_SIM[1] + hh) / W.CELL), int((x + W.SHEET_TO_SIM[0] + hw) / W.CELL))
            def joined(p):
                lab, _ = label(free, np.ones((3, 3)))
                return lab[at(*STRIP)] == lab[at(*p)] != 0
            # wherever a Blink lands round the strip and its gully (it lands on any walkable ground), there is a way back
            lab, _ = label(free, np.ones((3, 3)))
            (j0, i0), (j1, i1) = at(40, -258), at(216, -120)
            self.assertEqual(set(np.unique(lab[j0:j1, i0:i1])) - {0, lab[at(*STRIP)]}, set(), name)
            lower, west, archers = (150, -170), (40, -200), (132, -232)
            self.assertTrue(joined(lower), name)
            for x0, y0, x1, y1 in (BRIDGE, RAMP):
                (j0, i0), (j1, i1) = at(x0, y0), at(x1, y1)
                free[j0:j1 + 1, i0:i1 + 1] = False
            self.assertEqual([joined(lower), joined(west), joined(archers)], [False, False, True], name)


if __name__ == '__main__': unittest.main()
