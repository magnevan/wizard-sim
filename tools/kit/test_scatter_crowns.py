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

    def test_no_tree_stands_where_it_hides_a_road(self):
        # the road runs across the top of the grove: the camera looks north, so a tree south of it would cover it
        sc = dict(schema=1, name='t', G=2, corners=['R' * 30] * 4 + ['M' * 30] * 26,
                  terraces=[dict(id='t-r', glyph='R', name='road', h=0, mat='road', edge='open'),
                            dict(id='t-m', glyph='M', name='grove', h=0, mat='meadow', edge='open')],
                  objects=[dict(kind='scatter', id='s', terrace='t-m', seed=3, spacing=3.5, margin=0.5,
                                pieces=['setpiece.tree-birch', 'setpiece.tree-bloom', 'setpiece.bush-yellow'])])
        inst = [i for i in kc.compile_scene(sc)['instances'] if i.get('src') == 's']
        trees = [i for i in inst if kc.tree_reach(i['p'])]
        self.assertGreater(len(trees), 0)
        road = 3 * 2   # u: the paving's south side, about (cells 0 to 3.5)
        for t in trees:
            self.assertGreater(kc.hidden_band(t, 2).bounds[1] * 2, road)

    def test_a_hidden_tree_never_becomes_another_tree(self):
        sc = dict(schema=1, name='t', G=2, corners=['R' * 30] * 4 + ['M' * 30] * 26,
                  terraces=[dict(id='t-r', glyph='R', name='road', h=0, mat='road', edge='open'),
                            dict(id='t-m', glyph='M', name='grove', h=0, mat='meadow', edge='open')],
                  objects=[dict(kind='scatter', id='s', terrace='t-m', seed=3, spacing=3.5, margin=0.5,
                                pieces=['setpiece.tree-birch', 'setpiece.tree-oak'])])
        plain = dict(sc, terraces=[dict(sc['terraces'][0], mat='meadow'), sc['terraces'][1]])
        at = lambda s: {(round(i['x'], 2), round(i['y'], 2)): i['p'] for i in kc.compile_scene(s)['instances'] if i.get('src') == 's'}
        with_road, without = at(sc), at(plain)
        self.assertLess(len(with_road), len(without))
        for spot, piece in with_road.items():
            self.assertEqual(piece, without.get(spot))

    def test_a_swap_changes_only_its_piece_in_its_area(self):
        wood = dict(kind='scatter', id='s', terrace='t-m', seed=2, spacing=4.5, margin=1, pieces=['setpiece.tree-oak', 'setpiece.tree-pine', 'setpiece.tree-blossom'])
        sc = dict(schema=1, name='t', G=2, corners=['M' * 30] * 30, terraces=[dict(id='t-m', glyph='M', name='grove', h=0, mat='meadow', edge='open')], objects=[wood])
        area = [0, 0, 15, 30]
        swapped = dict(sc, objects=[dict(wood, swap={'setpiece.tree-pine': 'setpiece.tree-blossom'}, swap_area=area)])
        trees = lambda s: {(i['x'], i['y']): i for i in kc.compile_scene(s)['instances'] if i.get('src') == 's'}
        was, now = trees(sc), trees(swapped)
        self.assertEqual(was.keys(), now.keys())
        pines = [at for at, i in was.items() if i['p'] == 'setpiece.tree-pine' and at[0] < area[2] * 2]
        self.assertGreater(len(pines), 3)
        for at, i in was.items():
            if at in pines: self.assertEqual(now[at]['p'], 'setpiece.tree-blossom')
            else: self.assertEqual(now[at], i)


if __name__ == '__main__':
    unittest.main()
