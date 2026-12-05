"""The workshops concept (docs/reference/buildings/concept-workshops.jpg) rebuilt with the building tool."""
from concept_build import build, edge

parts = [
    dict(g='a', name='the smithy', h=4, box=(3, 9, 6, 13), roof='gable', ridge='y', storeys=['room'], chimneys=1, gables='timber'),
    dict(g='m', name='the workshop range', h=8, box=(10, 21, 5, 12), roof='gable', ridge='x', storeys=['arcade', 'gallery'], skylight='s', crown='bellcote'),
    dict(g='r', name='the store loft', h=9, box=(22, 29, 3, 14), roof='gable', ridge='y', pitch=45, storeys=['room', 'room:5'], gables='timber'),
    dict(g='t', name='the tank stand', h=4, box=(30, 32, 9, 12), roof='flat', storeys=['arcade']),
]
objects = [*[edge(f'g{n}', 5.5 + n, 13.5, 'gate', "the smithy's doors") for n in range(3)],
           edge('e1', 23.5, 14.5, 'door', "the loft's door"), dict(id='m0', kind='marker', at=[22, 16])]
build('workshops', 37, 19, parts, objects,
      "The workshops concept (docs/reference/buildings/concept-workshops.jpg) rebuilt with the building tool (docs/threads/modular-buildings.md).")
