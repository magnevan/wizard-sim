"""The kit pieces cut from the generated workshops (kit-full/workshops-hi.glb): shared by cut_set.py, which cuts them,
and the scene makers, which lay them in a row.

Each piece is the model between two planes across its length (x, u, in the fitted model's own coordinates), so a piece
is a whole cross-section of the building: both walls, the floor between and the roof over. The cuts sit on pier centres
and at the faces where one block meets the next. S scales the model so the repeating bay is three cells (6 u) long.
"""
S = 6.0 / 5.17
PIECES = [                      # name, x0, x1 (None: to the model's end)
    ('wk-smithy', None, -17.27),    # the smithy with its chimney, and the end of the range's roof behind it
    ('wk-bay-l', -17.27, -13.17),   # the range's first, narrower arch, with the skylight's left end
    ('wk-bay', -7.67, -2.5),        # the repeating bay: one arch, the gallery over it, a skylight panel
    ('wk-bay-r', 2.83, 8.0),        # the last arch, with the skylight's right end
    ('wk-tower', 8.0, 13.3),        # the stair tower with the door and the bell cote
    ('wk-loft', 13.3, 24.2),        # the gabled store loft with its hoist
    ('wk-tank', 24.2, None),        # the water tank on its stand
]
ENDS = (-27.0, 27.0)


def length(name):
    """A piece's length along the building, u, as it stands in a scene."""
    _, a, b = next(p for p in PIECES if p[0] == name)
    return ((ENDS[1] if b is None else b) - (ENDS[0] if a is None else a)) * S


def row(names, x, y, tag):
    """Scene objects for the pieces in order, the first starting at x (u), all on the centre line y (cells)."""
    out = []
    for n, name in enumerate(names):
        L = length(name)
        out.append(dict(id=f'{tag}{n}', kind='setpiece', name=name, piece=f'setpiece.{name}', at=[round((x + L / 2) / 2, 3), y], front='S'))
        x += L
    return out
