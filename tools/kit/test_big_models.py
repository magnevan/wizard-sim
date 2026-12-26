"""Checks for big_models.py, and that no model in the kit stands in for a building.

  python tools/kit/test_big_models.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import big_models as B  # noqa: E402

NONE = {'buildings': {}, 'not buildings': {}}


class BigModels(unittest.TestCase):
    def test_the_kit(self):
        self.assertEqual(B.problems(*B.load()), [])

    def test_the_village_houses_would_have_been_stopped(self):
        sizes, _ = B.load()
        village = {'farmhouse', 'barn', 'inn', 'townhouse', 'woodland-hut', 'barge-hall'} & set(sizes)
        self.assertEqual({p.split('.glb')[0] for p in B.problems({n: sizes[n] for n in village}, NONE)}, village)

    def test_size_alone_is_enough(self):
        self.assertTrue(B.problems({'old-place': [13, 11.9, 10]}, NONE))
        self.assertTrue(B.problems({'thin-thing': [3, 12, 3]}, NONE))
        self.assertFalse(B.problems({'wagon': [6, 5, 3.5], 'floor': [30, 0.5, 30]}, NONE))

    def test_a_building_cannot_be_called_something_else(self):
        self.assertTrue(B.problems({'old-place': [13, 11.9, 10]}, {'buildings': {}, 'not buildings': {'old-place': "a farmer's cottage"}}))
        self.assertFalse(B.problems({'big-wheel': [13, 11.9, 10]}, {'buildings': {}, 'not buildings': {'big-wheel': 'a wheel'}}))

    def test_a_replaced_building_leaves_the_list(self):
        self.assertTrue(B.problems({}, {'buildings': {'barn': 'village'}, 'not buildings': {}}))

    def test_the_list_only_shrinks(self):
        old = {'buildings': {'barn': 'village', 'inn': 'village'}}
        self.assertFalse(B.added({'buildings': {'barn': 'village'}}, old))
        self.assertTrue(B.added({'buildings': {'mill': 'village'}}, old))
        self.assertFalse(B.added({'buildings': {'mill': 'the user, 2027-01-02: "make this one in Meshy"'}}, old))

    def test_words(self):
        for t in ('farmhouse', 'barn2', 'inn-old', 'a small sawmill', 'keepers-hut', 'two town houses', 'gate_tower.png', 'barge-hall', 'a farmhouse of stone', 'a cart and a stable', 'a village', 'a model of a barn', 'a group of huts', 'the ruins of a house', 'a house facade'):
            self.assertTrue(B.building_word(t), t)
        for t in ('cart', 'a shallow bowl', 'the inner ring', 'a barnacled rock', 'a tent', 'chair-throne', 'icehouse-door', 'tower-shield.png', 'an inn sign', 'a church bell', 'a cart outside the barn'):
            self.assertFalse(B.building_word(t), t)


if __name__ == '__main__':
    unittest.main()
