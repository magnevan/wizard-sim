"""Nothing stands inside a building (compile.py in-building): a crate in a house is an error, one beside it or a banner
on its wall is not."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


WALL = 11.75   # the cottage's south wall, placed at [10, 10] (corners)


def codes(piece, at, wood=False):
    terr = [dict(id='t-g', glyph='G', name='grass', h=0, mat='meadow', edge='open')]
    objs = [dict(kind='building', id='house', name='a house', building='river-cottage', at=[10, 10], front='S'),
            dict(kind='scatter', id='it', name='a wood', terrace='t-g', pieces=['setpiece.tree-oak'], spacing=3, margin=0, seed=1) if wood else
            dict(kind='vignette', id='it', name='it', piece=piece, at=at, front='S')]
    r = kc.compile_scene(dict(schema=1, name='t', G=2, terraces=terr, corners=['G' * 21] * 21, objects=objs))
    return [f['severity'] for f in r['findings'] if f['code'] == 'in-building']


class InBuilding(unittest.TestCase):
    def test_a_crate_in_a_house_is_an_error(self): self.assertEqual(codes('dress.crates', [10, 10]), ['error'])
    def test_a_crate_beside_it_is_fine(self): self.assertEqual(codes('dress.crates', [17, 17]), [])
    def test_a_bench_along_its_wall_is_fine(self):
        self.assertEqual(codes('dress.stone-bench', [7.5, WALL + 0.35]), [])
        self.assertEqual(codes('dress.stone-bench', [7.5, WALL - 0.1]), ['error'])

    def test_trees_of_a_planted_wood_only_warn(self):
        self.assertEqual(set(codes(None, None, wood=True)), {'warning'})   # until #617

    def test_a_banner_hangs(self): self.assertEqual(codes('dress.banner', [10, 10]), [])


if __name__ == '__main__':
    unittest.main()
