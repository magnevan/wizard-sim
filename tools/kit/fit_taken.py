"""Fits what belongs to the story of the taken (the necromancer's book, a goblin camp that is packing up, robbed graves) into the kit:
python tools/kit/fit_taken.py <folder of source .glb>

Astra made the models itself, from its own drawings, in metres (scripts, drawings and sources in the project's files,
astra/2026-12-28/the-taken/models). They go in as the yards' things do (fit_yards.py), on a sheet of their own, textures/taken.png, which only a
land with one of them loads. why: docs/decisions/design/2026-12-28-the-looks-of-the-taken.md
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_finds as ff  # noqa: E402

BY = '2026-12-28 Astra, fit_taken.py'
# as in fit_finds.py: name in the kit: (source, turn, measure, times its own size, cells across on the sheet, how it stands, note)
TAKEN = {name: (name, 0, 'm', by, cells, stands, note) for name, by, cells, stands, note in (
    ('name-book', 1.0, 2, 'solid', "the necromancer's book of names, open on its lectern"),
    ('name-book-burnt', 1.0, 2, 'solid', 'the same lectern with the book burnt'),
    ('tent-half-down', 0.95, 2, 'solid', "a goblins' tent half taken down"),
    ('cart-piled', 0.95, 2, 'solid', "a goblins' handcart piled with their things"),
    ('coin-chest', 0.95, 2, 'solid', 'an open chest of coin nobody has spent'),
    ('hide-rolls', 0.75, 1, 'solid', 'rolled hides, tied to be carried off'),
    ('hook-rack', 0.95, 1, 'solid', 'an empty rack with three hooks'),
    ('headstone-scratched', 0.9, 1, 'solid', 'a headstone with its name scratched off, its face to the front'),
    ('grave-burst', 0.75, 2, 'low', 'a grave dug open from below; its dark floor stands 0.2 u over the ground, which else gives it its own colour'),
    ('grave-weighted', 0.8, 2, 'solid', 'a grave filled in again, a roped stone on it'),
    ('coffin-lid', 0.85, 1, 'low', 'a broken coffin lid'),
    ('door-barred', 0.9, 2, 'solid', "a barred door, to stand with its back against a house's own"),
    ('flour-cart', 0.85, 2, 'solid', "the miller's cart, tipped, with flour spilled from a sack"),
)}
TONE = 0.85   # how much of its colour the painted wood keeps (fit_yards.py)
RAISED = ('hook-rack', 'tent-half-down')   # a wide top over thin legs, which prints no dark patch on the ground
TRODDEN = ('name-book', 'name-book-burnt', 'tent-half-down', 'coin-chest', 'grave-burst', 'grave-weighted')   # bare at the foot, so no grass stands up through it
FEET = {'name-book': [1.6, 1.5], 'name-book-burnt': [1.6, 1.5]}   # u of ground that stops feet, less than what is seen


def heaped(p):
    """The spilled flour stands up from the grass: what lies under 0.2 u takes the ground's own colour in the game, and on a bent lawn the ground under it stands higher than under the wheels."""
    q, spill = p.copy(), (p[:, 0] < -0.95) & (p[:, 2] < -0.75)
    edge = np.min([p[:, 0][spill].max() - p[:, 0], p[:, 0] - p[:, 0][spill].min(), p[:, 2] - p[:, 2][spill].min()], 0)
    q[:, 1] += np.where(spill, 0.3 * np.clip(edge / 0.12, 0, 1) + 0.4 * np.clip(edge / 0.6, 0, 1), 0) * np.clip((-0.75 - p[:, 2]) / 0.2, 0, 1)
    return q


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    kit = ff.main(sys.argv[1], TAKEN, 'taken', BY, TONE, {'flour-cart': heaped})
    for n in RAISED: kit['pieces']['dress.' + n] = {'raised': True, **kit['pieces']['dress.' + n]}
    for n in TRODDEN: kit['pieces']['dress.' + n]['scuff'] = True
    for n, feet in FEET.items(): kit['pieces']['dress.' + n]['footprint'] = feet
    ff.tell(kit, TAKEN, 'fit_taken.py')
