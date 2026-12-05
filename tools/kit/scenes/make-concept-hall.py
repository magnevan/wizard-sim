"""The hall concept (docs/reference/buildings/concept-hall.jpg) rebuilt with the building tool. Writes concept-hall.scene.json beside itself."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import scene as S

W, H = 48, 19
rows = [['P'] * W for _ in range(H)]
def paint(g, c0, c1, r0, r1):
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1): rows[r][c] = g
B = dict(kind='building', edge='wall', walk=False, mat='roof')
parts = [
    ('a', 'b-lodge', "the porter's lodge", 4, 'lean:y', (4, 7, 9, 12)),
    ('g', 'b-gate', 'the gatehouse', 16, 'hip', (8, 15, 5, 12), ['room:7', 'room:4.5', 'room:4.5']),
    ('h', 'b-hall', 'the dining hall', 12, 'gable', (16, 36, 3, 11), ['tall:12']),
    ('t', 'b-turret', 'the stair turret', 14, 'hip', (16, 18, 10, 13), ['low:3.5', 'low:3.5', 'low:3.5', 'low:3.5']),
    ('p', 'b-porch', 'the covered walk', 4, 'lean:x', (19, 27, 12, 14), ['arcade']),
    ('k', 'b-kitchen', 'the kitchens', 8, 'gable:x', (37, 43, 4, 10)),
    ('f', 'b-kitchen-front', "the kitchens' front", 4, 'lean:x', (38, 43, 11, 12)),
]
terr = [dict(id='t-ground', glyph='P', name='the paving', h=0, mat='cobble', edge='parapet')]
extra = dict(g=dict(dormers='sew', pinnacles=True, pitch=50), k=dict(chimneys=2), t=dict(pitch=62, corners='cut'), p=dict(pitch=20), a=dict(pitch=25), f=dict(pitch=25))
for g, id_, name, h, roof, box, *st in parts:
    kind, _, ridge = roof.partition(':')
    terr.append(dict(id=id_, glyph=g, name=name, h=h, roof=kind, **(dict(ridge=ridge) if ridge else {}), **(dict(storeys=st[0]) if st else {}), **extra.get(g, {}), **B)); paint(g, *box)
sc = dict(schema=1, name='concept-hall', G=2,
          notes="The great hall concept (docs/reference/buildings/concept-hall.jpg) rebuilt with the building tool, to show what the tool can't say yet (docs/threads/modular-buildings.md).",
          terraces=terr, corners=[''.join(r) for r in rows],
          objects=[dict(id='e1', kind='edge', name="the hall's door", at=[17.5, 13.5], v='door'),
                   dict(id='e2', kind='edge', name="the kitchens' door", at=[41.5, 12.5], v='door'),
                   *[dict(id=f'e{3 + n}', kind='edge', name='the gate', at=[10.5 + n, 12.5], v='gate') for n in range(4)],
                   *[dict(id=f'n{n}', kind='edge', name='the gate, north', at=[10.5 + n, 4.5], v='gate') for n in range(4)],
                   dict(id='m0', kind='marker', at=[20, 16])])
open(os.path.join(HERE, 'concept-hall.scene.json'), 'w', encoding='utf-8', newline='\n').write(S.dump(sc))
print('wrote concept-hall')
