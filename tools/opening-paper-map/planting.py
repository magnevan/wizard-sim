"""Planting by recipe along the opening's walks (why: code/2026-12-16-planting-by-rule; docs/explorations/2026-12-16-planting-recipe.md has the recipe for
every stretch and why; this module lays the stretches marked built). greybox.py calls plant(grid, ...) after painting
the ground and adds the objects it returns to the district scene.

A stretch is a walk's road line (the sheet's world units, as greybox.ROADS) and its rules. A rule walks the line and
proposes a plant every `every` u, `off` u to one side of the road's middle (`side`: 'far' is north, away from the
camera, 'near' is south, the camera's side, which only ever gets low planting), shifted by a seeded jitter. A
proposal stands only where every lattice corner within its `clear` radius is open ground (`ON`: the plateau's
meadow), so nothing lands on a road, a building's ground, a yard or a grove, and none comes within `KEEP` of a
stretch's open spots (junctions, the end that shows the next place). Pieces come from the kit (kit.json); nothing
here makes geometry."""
import math, random

ON = ('A',)   # the academy plateau's meadow: the only ground planted here

# rules: (name, side, off u, every u, phase u, jitter u, clear u, pieces)
# far side: an avenue of small flowering trees with shrubs between; near side: drifts and low shrubs, nothing over 1 m
# (no long grass: painted into the ground it reads as a pale ghost, kit.json style wall-foot)
STRETCHES = [
    dict(id='s-yard', name='walk S: the start to the drill yard', built=True, seed=11,
         line=[(25, -98), (10, -98), (0, -102), (0, -116), (-62, -116)],
         keep=[((0, -116), 7), ((0, -102), 6), ((-62, -116), 9)],   # the north road's crossings; the yard's gate in view
         rules=[
             ('trees', 'far', 7.5, 9.0, 3.0, 1.0, 2.2, ['setpiece.tree-cherry', 'setpiece.tree-birch', 'setpiece.tree-cherry', 'setpiece.tree-bloom']),
             ('shrubs', 'far', 6.0, 7.0, 6.5, 0.6, 1.2, ['setpiece.bush-yellow', 'setpiece.bush-lilac', 'setpiece.bush-white']),
             ('verge drifts', 'near', 6.5, 5.0, 2.0, 0.8, 1.6, ['setpiece.lavender', 'setpiece.meadow-flowers', 'setpiece.meadow-flowers']),
             ('meadow drifts', 'near', 11.0, 6.0, 4.5, 1.5, 1.8, ['setpiece.meadow-flowers', 'setpiece.lavender', 'setpiece.meadow-flowers']),
             ('low shrubs', 'near', 5.6, 9.0, 7.0, 0.5, 1.0, ['setpiece.bush-white']),
         ]),
]


def plant(grid, OX, OY, G, cx, cy):
    """The objects for every built stretch: kit set pieces at scene corners."""
    NY, NX = len(grid), len(grid[0])
    def open_at(x, y, r):
        i0, i1 = math.floor((x - r - OX) / G), math.ceil((x + r - OX) / G)
        j0, j1 = math.floor((y - r - OY) / G), math.ceil((y + r - OY) / G)
        for j in range(j0, j1 + 1):
            for i in range(i0, i1 + 1):
                px, py = OX + i * G, OY + j * G
                if math.hypot(px - x, py - y) > r + 0.3: continue
                if not (0 <= i < NX and 0 <= j < NY) or grid[j][i] not in ON: return False
        return True
    out, taken = [], []
    for st in [s for s in STRETCHES if s['built']]:
        rng = random.Random(st['seed']); k = 0
        for name, side, off, every, phase, jit, clear, pieces in st['rules']:
            acc = phase
            for (ax, ay), (bx, by) in zip(st['line'], st['line'][1:]):
                L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
                nx, ny = uy, -ux                                     # the line's left normal
                if (ny < 0) != (side == 'far'): nx, ny = -nx, -ny    # far: toward -y (north); near: toward +y (south)
                t = acc
                while t < L:
                    x = ax + ux * t + nx * off + (rng.random() - 0.5) * 2 * jit
                    y = ay + uy * t + ny * off + (rng.random() - 0.5) * 2 * jit
                    piece = pieces[rng.randrange(len(pieces))]
                    ok = open_at(x, y, clear) and all(math.hypot(x - px, y - py) > r for (px, py), r in st['keep']) \
                        and all(math.hypot(x - px, y - py) > clear + c for px, py, c in taken)
                    if ok:
                        taken.append((x, y, clear))
                        out.append({'kind': 'setpiece', 'id': f"{st['id']}-{k}", 'piece': piece, 'at': [round(cx(x), 2), round(cy(y), 2)],
                                    'front': 'NESW'[rng.randrange(4)], 'name': f"{st['name']}: {name}"})
                        k += 1
                    t += every
                acc = t - L
    return out
