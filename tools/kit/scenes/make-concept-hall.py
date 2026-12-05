"""The hall concept (docs/reference/buildings/concept-hall.jpg) rebuilt with the building tool. Run from the repo root."""
import sys
sys.path.insert(0, 'tools/kit')
import scene as S

W, H = 48, 19
rows = [['P'] * W for _ in range(H)]
def paint(g, c0, c1, r0, r1):
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1): rows[r][c] = g
B = dict(kind='building', edge='wall', walk=False, mat='roof')
parts = [
    ('a', 'b-lodge', "the porter's lodge", 4, 'gable:y', (3, 6, 8, 12)),
    ('g', 'b-gate', 'the gatehouse', 20, 'hip', (7, 15, 3, 12)),
    ('h', 'b-hall', 'the dining hall', 12, 'gable', (16, 36, 3, 11)),
    ('t', 'b-turret', 'the stair turret', 16, 'hip', (16, 18, 10, 13)),
    ('p', 'b-porch', 'the covered walk', 4, 'gable:x', (19, 27, 12, 14)),
    ('k', 'b-kitchen', 'the kitchens', 8, 'hip', (37, 43, 4, 10)),
    ('f', 'b-kitchen-front', "the kitchens' front", 4, 'gable:x', (38, 43, 11, 12)),
]
terr = [dict(id='t-ground', glyph='P', name='the paving', h=0, mat='cobble', edge='parapet')]
for g, id_, name, h, roof, box in parts:
    kind, _, ridge = roof.partition(':')
    terr.append(dict(id=id_, glyph=g, name=name, h=h, roof=kind, **(dict(ridge=ridge) if ridge else {}), **B)); paint(g, *box)
sc = dict(schema=1, name='concept-hall', G=2,
          notes="The great hall concept (docs/reference/buildings/concept-hall.jpg) rebuilt with the building tool, to show what the tool can't say yet (docs/threads/modular-buildings.md).",
          terraces=terr, corners=[''.join(r) for r in rows],
          objects=[dict(id='e1', kind='edge', name="the hall's door", at=[17.5, 13.5], v='door'),
                   dict(id='e2', kind='edge', name="the kitchens' door", at=[41.5, 12.5], v='door'),
                   dict(id='m0', kind='marker', at=[20, 16])])
open('tools/kit/scenes/concept-hall.scene.json', 'w', encoding='utf-8', newline='\n').write(S.dump(sc))
print('wrote concept-hall')
