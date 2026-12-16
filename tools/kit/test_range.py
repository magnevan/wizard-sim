"""Checks for range pieces in compile.py: a malformed range (the file's or the placement's) is a problem, never a crash,
and the placement stands its file as it is.

  python tools/kit/test_range.py      (or python -m pytest tools/kit/test_range.py)

CI runs no Python; the game's test (game/packages/client/test/building-in-game.test.ts) holds rangeProblem to the same
cases (range-cases.json).
"""
import copy, json, os, sys, time, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as C  # noqa: E402

DOC = json.load(open(os.path.join(HERE, 'buildings', 'range-academy.building.json'), encoding='utf-8'))
CASES = json.load(open(os.path.join(HERE, 'range-cases.json'), encoding='utf-8'))['cases']


def with_file(change):
    doc = copy.deepcopy(DOC)
    if 'file' in change:
        if change['file'] is None: doc.pop('range')
        else: doc['range'].update(change['file'])
    return doc


class RangeProblems(unittest.TestCase):
    def test_cases(self):
        for c in CASES:
            doc = with_file(c)
            self.assertEqual(C.range_problem(doc, c['opts']), c['problem'], c)
            if c['problem']: self.assertIs(C.range_of(doc, c['opts']), doc)   # stands as it is, no crash

    def test_scene_places_it_as_it_is(self):
        sc = json.load(open(os.path.join(HERE, 'scenes', 'buildings.scene.json'), encoding='utf-8'))
        for o in sc['objects']:
            if o['id'] == 'r2': o['range'] = {'length': 1e5}
        t = time.time(); r = C.compile_scene(sc)
        self.assertLess(time.time() - t, 60)
        self.assertEqual([f['code'] for f in r['findings'] if f['severity'] == 'error'], ['building-range'])
        self.assertEqual([b['building'] for b in r['buildings']], ['stone-demo', 'range-academy', 'range-academy'])


if __name__ == '__main__':
    unittest.main()
