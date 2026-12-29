"""Fits the wild animals into the game: python tools/kit/fit_wild.py <folder of rigged .glb, and antlers.glb>

Meshy sculpted them from Astra's drawing, Astra gave them bones and moves, in metres (scripts and sources in the project's files,
astra/2026-12-28/the-lamps/animals/rigged). The client draws them, with fur and smoke (view3d/animals.ts, pelt.ts).
why: docs/decisions/design/2026-12-28-animals-with-loose-fur.md
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_yards as fy  # noqa: E402

BY = '2026-12-28 Meshy and Astra, fit_wild.py'
WILD = {'doe': (1, 'a doe'), 'brown-stag': (1, 'a brown stag')}
# view3d/pelt.ts PeltSpec: how much of a mane, the skull's bone, and the eyes and their size there
PELTS = {
    'doe': {'mane': 0.2, 'skull': 'skull', 'eyes': [[-0.142, 0.126, 0.13], [0.142, 0.126, 0.13]], 'eye': 0.132},
    'brown-stag': {'mane': 0.4, 'skull': 'skull', 'eyes': [[-0.132, -0.01, 0.217], [0.132, -0.01, 0.217]], 'eye': 0.186},
    'white-stag': {'mane': 1, 'skull': 'head', 'eyes': [[-0.245, -0.283, 0.262], [0.037, -0.283, 0.262]], 'eye': 0.211},
    'wolf': {'mane': 0.8, 'skull': 'skull', 'eyes': [[-0.11, 0.14, 0.164], [0.11, 0.14, 0.164]], 'eye': 0.101},
}
# what the fight at the old stones has of its own (view3d/stag.ts), and no scene can place
FIGHT = {'white-stag': (1, 'the white stag'), 'wolf': (1, 'a wolf'), 'antlers': (1, 'the white stag\'s antlers')}

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    kit = json.load(open(fy.ff.KIT, encoding='utf-8'))
    fy.animals(sys.argv[1], kit, WILD, BY, 2, {n: {'pelt': c} for n, c in PELTS.items()})
    fight = {'pieces': {}}
    fy.animals(sys.argv[1], fight, FIGHT, BY, 2, {n: {'pelt': c} for n, c in PELTS.items()})
    for n in WILD: kit['pieces'][f'dress.{n}-cursed'] = {**kit['pieces']['dress.' + n], 'cursed': True, 'note': f'{WILD[n][1]} that is smoke from dusk to sunrise ({BY})'}
    fy.ff.tell(kit, [*WILD, *(n + '-cursed' for n in WILD)], 'fit_wild.py')
