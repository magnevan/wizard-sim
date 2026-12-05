"""The library concept (docs/reference/buildings/concept-library.jpg) rebuilt with the building tool."""
from concept_build import build, edge

parts = [
    dict(g='m', name='the long gallery', h=12, box=(12, 28, 6, 14), roof='gable', ridge='x', storeys=['room', 'tall:8'], dormers='s', dormer='big'),
    dict(g='r', name='the reading room', h=12, box=(6, 12, 7, 18), roof='gable', ridge='y', storeys=['room', 'tall:8']),
    dict(g='b', name="the reading room's bay", h=10, cells=[(6, 12, 19, 20), (7, 11, 19, 21)], roof='hip', corners='cut', pitch=30, storeys=['tall:10']),
    dict(g='t', name='the observatory tower', h=17, cells=[(4, 7, 2, 5), (5, 6, 1, 6), (3, 8, 3, 4)], roof='hip', corners='cut', pitch=22, storeys=['room'] * 3 + ['room:5'], crown='observatory'),
    dict(g='p', name='the portico', h=6, box=(17, 22, 15, 18), roof='gable', ridge='y', pitch=32, storeys=['colonnade:6'], gables='pediment'),
    dict(g='s', name='the book stacks', h=15, box=(29, 38, 4, 18), roof='gable', ridge='y', pitch=30, storeys=['low'] * 5, chimneys=1),
]
objects = [edge('e1', 36.5, 18.5, 'door', "the stacks' door"), edge('e2', 19.5, 14.5, 'door', 'the great door'), edge('e3', 20.5, 14.5, 'door', 'the great door'),
           dict(id='m0', kind='marker', at=[20, 21])]
build('library', 43, 25, parts, objects,
      "The library concept (docs/reference/buildings/concept-library.jpg) rebuilt with the building tool (docs/threads/modular-buildings.md).")
