"""The workshops concept (docs/reference/buildings/concept-workshops.jpg) rebuilt with the building tool. Writes concept-workshops.scene.json beside itself."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import scene as S

W, H = 50, 18
rows = [['P'] * W for _ in range(H)]
def paint(g, c0, c1, r0, r1):
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1): rows[r][c] = g
B = dict(kind='building', edge='wall', walk=False, mat='roof')
parts = [
    ('g', 'b-smithy', 'the smithy end', 4, 'hip', (4, 9, 8, 13), ['room']),
    ('w', 'b-shop', 'the open workshop', 8, 'gable:x', (10, 33, 6, 12), ['arcade', 'room']),
    ('b', 'b-barn', 'the hoist barn', 12, 'gable:y', (34, 43, 4, 13), ['room', 'room', 'room']),
    ('s', 'b-tank', 'the tank stand', 4, 'flat', (44, 46, 10, 12), ['arcade']),
]
terr = [dict(id='t-ground', glyph='P', name='the paving', h=0, mat='cobble', edge='parapet')]
extra = dict(w=dict(chimneys=1))
for g, id_, name, h, roof, box, *st in parts:
    kind, _, ridge = roof.partition(':')
    terr.append(dict(id=id_, glyph=g, name=name, h=h, roof=kind, **(dict(ridge=ridge) if ridge else {}), **(dict(storeys=st[0]) if st else {}), **extra.get(g, {}), **B)); paint(g, *box)
sc = dict(schema=1, name='concept-workshops', G=2,
          notes="The workshops concept (docs/reference/buildings/concept-workshops.jpg) rebuilt with the building tool, to show what the tool can't say yet.",
          terraces=terr, corners=[''.join(r) for r in rows],
          objects=[dict(id='e1', kind='edge', name='the barn door', at=[36.5, 13.5], v='door'),
                   *[dict(id=f'e{2 + n}', kind='edge', name='the smithy gate', at=[6.5 + n, 13.5], v='gate') for n in range(2)],
                   dict(id='m0', kind='marker', at=[22, 16])])
open(os.path.join(HERE, 'concept-workshops.scene.json'), 'w', encoding='utf-8', newline='\n').write(S.dump(sc))
print('wrote concept-workshops')
