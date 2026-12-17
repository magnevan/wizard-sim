"""A scatter of grown trees keeps the planting recipe's room (compile.py scatter): every two trunks at least 0.6 of
their two crowns apart, so crowns touch but never fuse."""
import itertools, math, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


class ScatterCrowns(unittest.TestCase):
    def test_grown_trees_keep_their_crowns_apart(self):
        sc = dict(schema=1, name='t', G=2, corners=['M' * 30] * 30,
                  terraces=[dict(id='t-m', glyph='M', name='grove', h=0, mat='meadow', edge='open')],
                  objects=[dict(kind='scatter', id='s', terrace='t-m', seed=3, spacing=3.5, margin=0.5,
                                pieces=['setpiece.tree-birch', 'setpiece.tree-cherry', 'setpiece.tree-bloom', 'setpiece.bush-yellow'])])
        trees = [i for i in kc.compile_scene(sc)['instances'] if kc.tree_reach(i['p'])]
        self.assertGreater(len(trees), 5)
        for a, b in itertools.combinations(trees, 2):
            self.assertGreaterEqual(math.hypot(a['x'] - b['x'], a['y'] - b['y']) + 1e-6, 0.6 * (kc.tree_reach(a['p']) + kc.tree_reach(b['p'])))


if __name__ == '__main__':
    unittest.main()
