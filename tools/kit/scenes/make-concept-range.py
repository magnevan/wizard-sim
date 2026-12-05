"""The academy's front (docs/reference/buildings/concept-range.jpg) rebuilt with the building tool: the front row, and a back range with the tower."""
from concept_build import build, edge

parts = [
    dict(g='b', name='the back range', h=14, box=(20, 60, 4, 9), roof='gable', ridge='x', storeys=['room', 'room', 'room:6'], dormers='s'),
    dict(g='T', name='the great tower', h=26, box=(45, 49, 4, 8), roof='hip', pitch=60, storeys=['room'] * 4 + ['belfry:5'] * 2, crown='orrery', pinnacles=True),
    dict(g='w', name='the west end', h=12, box=(2, 6, 12, 23), roof='gable', ridge='y', storeys=['room'] * 3, crown='spire'),
    dict(g='l', name='the lodgings', h=12, box=(7, 24, 14, 21), roof='gable', ridge='x', storeys=['arcade', 'room', 'room'], dormers='s', chimneys=2),
    dict(g='c', name='the chapel', h=14, box=(25, 31, 11, 23), roof='gable', ridge='y', storeys=['tall:14']),
    dict(g='k', name='the link', h=8, box=(32, 33, 14, 21), roof='gable', ridge='x', storeys=['room', 'room']),
    dict(g='g', name='the gatehouse', h=16, box=(34, 42, 12, 22), roof='hip', storeys=['room:7', 'room:4.5', 'room:4.5'], dormers='s', dormer='big'),
    dict(g='t', name='the stair turret', h=18, cells=[(43, 45, 19, 23), (42, 46, 20, 22)], roof='hip', corners='cut', pitch=62, storeys=['low:4.5'] * 4),
    dict(g='h', name='the great hall', h=14, box=(46, 64, 13, 21), roof='gable', ridge='x', storeys=['tall:14'], dormers='s'),
    dict(g='e', name='the east wing', h=8, box=(65, 74, 15, 21), roof='gable', ridge='x', storeys=['room', 'room'], chimneys=2),
]
objects = [*[edge(f's{n}', 36.5 + n, 22.5, 'gate', 'the gate') for n in range(5)],
           *[edge(f'n{n}', 36.5 + n, 11.5, 'gate', 'the gate, north') for n in range(5)],
           edge('e1', 28.5, 23.5, 'door', "the chapel's door"), edge('e2', 55.5, 21.5, 'door', "the hall's door"),
           edge('e3', 70.5, 21.5, 'door', "the east wing's door"), dict(id='m0', kind='marker', at=[50, 26])]
build('range', 78, 30, parts, objects,
      "The academy's front (docs/reference/buildings/concept-range.jpg) rebuilt with the building tool (docs/threads/modular-buildings.md).")
