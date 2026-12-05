"""The lodgings concept (docs/reference/buildings/concept-lodgings.jpg) rebuilt with the building tool."""
from concept_build import build, edge

R3 = ['room', 'room', 'room']
parts = [
    dict(g='r', name='the long range', h=12, box=(8, 46, 4, 10), roof='gable', ridge='x', storeys=R3, dormers='s', chimneys=5),
    dict(g='o', name='the oriel', h=12, cells=[(37, 40, 11, 13), (38, 39, 11, 14)], roof='hip', corners='cut', storeys=['tall:8'], **{'from': 4}),
    dict(g='w', name='the west wing', h=12, box=(3, 9, 3, 14), roof='gable', ridge='y', storeys=R3, chimneys=1),
    dict(g='c', name='the cloister', h=4, cells=[(10, 36, 11, 13), (41, 43, 11, 13)], roof='lean', ridge='x', pitch=22, storeys=['arcade']),
    dict(g='1', name='the west porch', h=5, box=(12, 14, 12, 14), roof='gable', ridge='y', pitch=48, storeys=['room:5']),
    dict(g='2', name='the middle porch', h=5, box=(21, 23, 12, 14), roof='gable', ridge='y', pitch=48, storeys=['room:5']),
    dict(g='3', name='the east porch', h=5, box=(32, 34, 12, 14), roof='gable', ridge='y', pitch=48, storeys=['room:5']),
    dict(g='t', name='the stair turret', h=15, cells=[(44, 46, 11, 15), (43, 47, 12, 14)], roof='hip', corners='cut', pitch=62,
         storeys=['low:3.75'] * 4),
    dict(g='e', name='the east block', h=13, box=(47, 58, 3, 16), roof='gable', ridge='y', storeys=['room', 'room', 'room:5'], chimneys=2),
]
objects = [edge('e1', 13.5, 14.5, 'door'), edge('e2', 22.5, 14.5, 'door'), edge('e3', 33.5, 14.5, 'door'),
           edge('e4', 52.5, 16.5, 'door', "the master's door"), dict(id='m0', kind='marker', at=[50, 19])]
build('lodgings', 62, 22, parts, objects,
      "The lodgings concept (docs/reference/buildings/concept-lodgings.jpg) rebuilt with the building tool (docs/threads/modular-buildings.md).")
