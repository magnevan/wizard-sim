"""Road junction fillets (road_fillet.py, used by the opening's greybox.py)."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from road_fillet import fillet, pave_slivers  # noqa: E402


def grid_of(rows):
    return [list(r) for r in rows]


class Slivers(unittest.TestCase):
    def test_a_one_cell_lawn_strip_between_apron_and_road_takes_the_apron(self):
        g = grid_of(['aaaaaa', 'aaaaaa', 'RAAAAR', 'RRRRRR'])
        self.assertEqual(pave_slivers(g, ('a', 'R'), 'A'), 4)
        self.assertEqual(''.join(g[2]), 'RaaaaR')

    def test_a_two_cell_strip_and_open_lawn_are_left(self):
        g = grid_of(['aaaaaa', 'AAAAAA', 'AAAAAA', 'RRRRRR'])
        self.assertEqual(pave_slivers(g, ('a', 'R'), 'A'), 0)

    def test_only_listed_ground_is_paved(self):
        g = grid_of(['RRR', 'RWR', 'RRR'])
        self.assertEqual(pave_slivers(g, ('R',), 'A'), 0)


class Fillet(unittest.TestCase):
    def test_a_sliver_island_between_two_legs_is_paved_to_a_rounded_nose(self):
        # two legs fork from a trunk; the lawn wedge between them is 1-3 cells wide near the fork
        rows = []
        for j in range(24):
            w = j // 3  # wedge widens going down
            rows.append('A' * 4 + 'R' * 6 + 'A' * w + 'R' * 6 + 'A' * (20 - w))
        g = grid_of(rows)
        n = fillet(g, 'R', 3, 'A')
        self.assertGreater(n, 0)
        for j in range(24):
            lawn = ''.join(g[j][10:10 + j // 3])
            self.assertTrue(lawn == '' or set(lawn) == {'R'} or len(lawn) >= 6, (j, lawn))

    def test_a_straight_road_is_left_alone(self):
        g = grid_of(['A' * 20] * 4 + ['R' * 20] * 6 + ['A' * 20] * 4)
        self.assertEqual(fillet(g, 'R', 3, 'A'), 0)

    def test_only_listed_ground_is_painted(self):
        rows = ['AAAAAAAAAA'] * 3 + ['RRRRRRRRRR'] * 4 + ['AAAAWAAAAA'] + ['RRRRRRRRRR'] * 4
        g = grid_of(rows)
        fillet(g, 'R', 3, 'A')
        self.assertEqual(g[7][4], 'W')
        self.assertEqual(g[7][0], 'R')

    def test_an_inside_corner_gets_a_fillet(self):
        # an L: a road along the top and one down the left; the corner cell diagonal to the bend fills
        g = grid_of(['R' * 16] * 5 + ['R' * 5 + 'A' * 11] * 11)
        fillet(g, 'R', 3, 'A')
        self.assertEqual(g[5][5], 'R')
        self.assertEqual(g[10][10], 'A')


if __name__ == '__main__':
    unittest.main()
