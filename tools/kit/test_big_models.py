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
        # as big as the models were (built with the building system since)
        village = {'farmhouse': [13, 8, 9.6], 'barn': [8.5, 7.5, 14.1], 'inn': [14, 9, 10.5], 'townhouse': [6.5, 9.4, 7.6], 'woodland-hut': [10.7, 6.7, 7.7], 'barge-hall': [8, 2.2, 3.6]}
        self.assertEqual({p.split('.glb')[0] for p in B.problems(village, NONE)}, set(village))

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

    def test_an_exception_needs_a_reason_and_covers_one_name(self):
        lists = lambda why: {'buildings': {}, 'not buildings': {}, 'exceptions': {'crooked-tower': why}}
        self.assertTrue(B.problems({'crooked-tower': [13, 11.9, 10]}, lists('looks better')))
        good = lists('it leans and twists as it rises, which volumes with upright walls cannot do')
        self.assertFalse(B.problems({'crooked-tower': [13, 11.9, 10]}, good))
        self.assertFalse(B.problems({}, good))   # written before the model is made
        for t in ('a crooked tower', 'crooked-tower-2.png', 'the crooked tower on a rock'): self.assertFalse(B.building_word(t, good['exceptions']), t)
        for t in ('a tower', 'a crooked tower and a barn', 'crooked-house.png'): self.assertTrue(B.building_word(t, good['exceptions']), t)

    def test_a_careless_exception_lets_nothing_through(self):
        why = 'it leans and twists as it rises, which volumes with upright walls cannot do'
        for n in ('tower-2', 'house-a', 'big-inn', 'the-inn', 'hall-of-mirrors'): self.assertTrue(B.exception_fault(n, why), n)
        self.assertTrue(B.exception_fault('crooked-tower', ''))
        self.assertIsNone(B.exception_fault('crooked-tower', why))
        self.assertIsNone(B.refused('a lighthouse'))

    def test_words(self):
        for t in ('farmhouse', 'barn2', 'inn-old', 'a small sawmill', 'keepers-hut', 'two town houses', 'gate_tower.png', 'barge-hall', 'a farmhouse of stone', 'a cart and a stable', 'a village', 'a model of a barn', 'a group of huts', 'the ruins of a house', 'a house facade'):
            self.assertTrue(B.building_word(t), t)
        for t in ('cart', 'a shallow bowl', 'the inner ring', 'a barnacled rock', 'a tent', 'chair-throne', 'icehouse-door', 'tower-shield.png', 'an inn sign', 'a church bell', 'a cart outside the barn'):
            self.assertFalse(B.building_word(t), t)


if __name__ == '__main__':
    unittest.main()
