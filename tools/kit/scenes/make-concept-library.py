"""The library concept (docs/reference/buildings/concept-library.jpg) rebuilt with the building tool."""
from concept_build import build, edge

parts = [
    dict(g='m', name='the long gallery', h=12, box=(12, 40, 6, 14), roof='gable', ridge='x', storeys=['room', 'tall:8'], dormers=True),
    dict(g='r', name='the reading room', h=12, box=(5, 13, 5, 18), roof='gable', ridge='y', storeys=['room', 'tall:8']),
    dict(g='b', name="the reading room's bay", h=12, cells=[(6, 12, 19, 20), (7, 11, 19, 21)], roof='hip', corners='cut', storeys=['room', 'tall:8']),
    dict(g='t', name='the observatory tower', h=20, cells=[(4, 8, 2, 6), (5, 7, 1, 7), (3, 9, 3, 5)], roof='hip', corners='cut', storeys=['room'] * 5),
    dict(g='p', name='the portico', h=6, box=(23, 29, 15, 18), roof='gable', ridge='y', storeys=['arcade:6']),
    dict(g='s', name='the book stacks', h=15, box=(41, 50, 4, 18), roof='gable', ridge='y', storeys=['low'] * 5, chimneys=1),
]
objects = [edge('e1', 48.5, 18.5, 'door', "the stacks' door"), dict(id='m0', kind='marker', at=[26, 21])]
build('library', 55, 25, parts, objects,
      "The library concept (docs/reference/buildings/concept-library.jpg) rebuilt with the building tool (docs/threads/modular-buildings.md).")
