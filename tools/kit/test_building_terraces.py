"""Checks for compile.py's buildings across terraces: every volume over lower ground, an arcade included, gets a footing.

  python tools/kit/test_building_terraces.py      (or python -m pytest tools/kit/test_building_terraces.py)
"""
import os, sys, unittest

from shapely.geometry import box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as C  # noqa: E402

ROOF = {'kind': 'shed', 'pitch': 22, 'edge': 0, 'eave': 0.4, 'verge': 0.3, 'thick': 0.2}


def place(vol):
    """One building of this one volume across a step: terrace a (1 m) west of x 11, terrace b (0 m) east of it."""
    doc = {'schema': 1, 'name': 't', 'cell': 1.0, 'volumes': [vol]}
    keep, C.load_building = C.load_building, lambda name: doc
    errs = []
    try:
        inst, _ = C.buildings([{'id': 'b1', 'kind': 'building', 'building': 't', 'at': [10, 10], 'front': 'S'}],
                              {'a': box(0, 0, 11, 20), 'b': box(11, 0, 30, 20)}, {'a': {'h': 1.0}, 'b': {'h': 0.0}}, 2, lambda *a: errs.append(a), lambda o: o['id'])
    finally:
        C.load_building = keep
    return inst, errs


class Footings(unittest.TestCase):
    def test_block(self):
        inst, errs = place({'id': 'v1', 'name': 'range', 'poly': [[0, 0], [6, 0], [6, 3], [0, 3]], 'base': 0, 'top': 4, 'roof': ROOF})
        self.assertEqual(errs, [])
        self.assertEqual(inst[0]['h'], 1.0)
        self.assertEqual(inst[0]['footings'], {'v1': 1.0})

    def test_arcade(self):
        # an open volume's piers stand over the lower terrace too, so it gets the same footing
        arc = {'walls': [0, 2], 'bay': 2.0, 'pier': 0.6, 'thick': 0.6, 'spring': 2.0, 'head': 'round'}
        inst, errs = place({'id': 'v1', 'name': 'walk', 'poly': [[0, 0], [6, 0], [6, 3], [0, 3]], 'base': 0, 'top': 4, 'roof': ROOF, 'arcade': arc})
        self.assertEqual(errs, [])
        self.assertEqual(inst[0]['footings'], {'v1': 1.0})


if __name__ == '__main__':
    unittest.main()
