"""A tree blocks as wide as what of it stands at a walker's height (room.py solid), not as wide as its crown, which hangs
over ground one walks on."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import room  # noqa: E402

PIECES = room.kit.KIT['pieces']


class Stems(unittest.TestCase):
    def test_a_tree_of_the_woods_leaves_the_ground_under_its_crown_open(self):
        for name in ('setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-blossom'):
            walls = room.footprint_walls(0, 0, 0, *room.solid(PIECES[name]), True)
            self.assertLess(max(abs(v) for w in walls for v in w), 1.1, name)

    def test_an_old_tree_blocks_to_where_its_roots_come_down(self):
        for name in ('setpiece.tree-old', 'setpiece.tree-old-split'):
            walls = room.footprint_walls(0, 0, 0, *room.solid(PIECES[name]), True)
            self.assertGreater(max(abs(v) for w in walls for v in w), 2.6, name)
            tips = [w[2:] for w in room.root_walls(PIECES[name], 0, 0, 0)]
            self.assertGreater(max(max(abs(x), abs(y)) for x, y in tips), 5, name)

    def test_a_root_turns_with_its_tree(self):
        self.assertEqual([round(v, 6) for v in room.root_walls({'roots': [[1, 2, 3, 4]]}, 10, 20, 0)[0]], [12, 19, 14, 17])

    def test_a_root_ends_where_a_brute_could_no_longer_get_past_it(self):
        other = [[8, -5, 8, 5]]
        self.assertEqual(room.clear_part((0, 0, 3, 0), room.np.array(other, dtype=float)), (0, 0, 3, 0))
        cut = room.clear_part((0, 0, 7, 0), room.np.array(other, dtype=float))
        self.assertLess(cut[2], 8 - room.ROOT_GAP)
        self.assertGreater(cut[2], 3)
        self.assertIsNone(room.clear_part((4, 0, 9, 0), room.np.array(other, dtype=float)))

    def test_a_piece_without_a_stem_blocks_as_wide_as_its_footprint(self):
        self.assertEqual(room.solid({'footprint': [2, 3]}), [2, 3])


if __name__ == '__main__':
    unittest.main()
