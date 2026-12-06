"""The workshops concept built by the building tool in the panels cut from its own generated model (skin 'wk', tools/kit/wk_pieces.py)."""
from concept_build import build, edge

parts = [
    dict(g='a', name='the smithy', h=4, box=(3, 8, 6, 13), roof='gable', ridge='y', pitch=48, storeys=['room'], chimneys=1, gables='timber'),
    dict(g='m', name='the workshop range', h=7, box=(9, 20, 5, 12), roof='gable', ridge='x', storeys=['arcade', 'gallery:3'], skylight='s', crown='bellcote'),
    dict(g='r', name='the store loft', h=9, box=(21, 26, 5, 14), roof='gable', ridge='y', pitch=50, storeys=['room', 'loft'], gables='timber'),
]
objects = [*[edge(f'g{n}', 4.5 + n, 13.5, 'gate', "the smithy's doors") for n in range(4)],
           edge('e1', 22.5, 14.5, 'door', "the loft's door"),
           dict(id='t0', kind='setpiece', name='the water tank', piece='setpiece.wk-tank', at=[27.7, 9.5], front='S'),
           dict(id='m0', kind='marker', at=[22, 16])]
build('workshops-wk', 37, 19, parts, objects,
      "The workshops concept built by the building tool in panels cut from its generated model (docs/threads/modular-buildings.md).", skin='wk')
