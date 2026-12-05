"""The range concept (docs/reference/buildings/concept-range.jpg), its front row only, rebuilt with the building tool. Writes concept-range.scene.json beside itself."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import scene as S

W, H = 76, 24
rows = [['P'] * W for _ in range(H)]
def paint(g, c0, c1, r0, r1):
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1): rows[r][c] = g
B = dict(kind='building', edge='wall', walk=False, mat='roof')
parts = [
    ('l', 'b-left', 'the cloister range', 12, 'gable:x', (4, 23, 10, 18), ['arcade', 'room', 'room']),
    ('c', 'b-chapel', 'the chapel front', 12, 'gable:y', (24, 29, 12, 20), ['room', 'room', 'room']),
    ('g', 'b-gate', 'the gatehouse', 16, 'hip', (30, 41, 10, 19), ['room', 'room', 'room', 'room']),
    ('k', 'b-keep', 'the back tower', 24, 'hip', (35, 40, 3, 9), ['tall:8', 'tall:8', 'tall:8']),
    ('h', 'b-hall', 'the great hall front', 12, 'gable:x', (42, 62, 8, 17), ['tall:12']),
    ('r', 'b-right', 'the east range', 8, 'gable:x', (63, 72, 11, 17), ['room', 'room']),
]
terr = [dict(id='t-ground', glyph='P', name='the paving', h=0, mat='cobble', edge='parapet')]
extra = dict(l=dict(dormers=True, chimneys=2), g=dict(dormers=True), c=dict(chimneys=1), r=dict(chimneys=2), h=dict(chimneys=1))
for g, id_, name, h, roof, box, *st in parts:
    kind, _, ridge = roof.partition(':')
    terr.append(dict(id=id_, glyph=g, name=name, h=h, roof=kind, **(dict(ridge=ridge) if ridge else {}), **(dict(storeys=st[0]) if st else {}), **extra.get(g, {}), **B)); paint(g, *box)
sc = dict(schema=1, name='concept-range', G=2,
          notes="The range concept (docs/reference/buildings/concept-range.jpg), front row only, rebuilt with the building tool, to show what the tool can't say yet.",
          terraces=terr, corners=[''.join(r) for r in rows],
          objects=[dict(id='e1', kind='edge', name='the chapel door', at=[26.5, 20.5], v='door'),
                   dict(id='e2', kind='edge', name="the hall's door", at=[50.5, 17.5], v='door'),
                   dict(id='e3', kind='edge', name='the east door', at=[68.5, 17.5], v='door'),
                   *[dict(id=f'e{4 + n}', kind='edge', name='the great gate', at=[33.5 + n, 19.5], v='gate') for n in range(5)],
                   dict(id='m0', kind='marker', at=[36, 22])])
open(os.path.join(HERE, 'concept-range.scene.json'), 'w', encoding='utf-8', newline='\n').write(S.dump(sc))
print('wrote concept-range')
