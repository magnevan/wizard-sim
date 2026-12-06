"""Four buildings the generated workshops never had, built by the building tool in the panels cut from it (skin 'wk',
tools/kit/wk_pieces.py): an L-shaped house, a three-storey tower store, a long shed with two workshop doors and a
hipped glazed hall. The test of the cut pieces as a kit."""
from concept_build import build, edge

parts = [
    dict(g='a', name="the cooper's house", h=7, box=(3, 10, 4, 8), roof='gable', ridge='x', storeys=['room', 'room:3'], gables='timber', chimneys=1),
    dict(g='b', name="the cooper's wing", h=4, box=(3, 6, 9, 13), roof='gable', ridge='y', pitch=46, storeys=['room'], gables='timber'),
    dict(g='c', name='the tower store', h=13, box=(14, 18, 5, 9), roof='gable', ridge='y', pitch=50, storeys=['room', 'room', 'loft'], gables='timber', crown='bellcote'),
    dict(g='d', name='the long shed', h=4, box=(22, 37, 4, 8), roof='gable', ridge='x', pitch=44, storeys=['room'], gables='timber', chimneys=2),
    dict(g='e', name='the glazed hall', h=7, box=(41, 52, 4, 10), roof='hip', storeys=['arcade', 'gallery:3'], skylight='s'),
]
objects = [edge('d0', 8.5, 8.5, 'door'), edge('d1', 4.5, 13.5, 'door'), edge('d2', 16.5, 9.5, 'door'),
           *[edge(f'g{n}', 24.5 + n, 8.5, 'gate') for n in range(4)], *[edge(f'h{n}', 31.5 + n, 8.5, 'gate') for n in range(4)],
           dict(id='t0', kind='setpiece', name='a water tank', piece='setpiece.wk-tank', at=[53.7, 7.5], front='S'),
           dict(id='m0', kind='marker', at=[28, 14])]
build('wk-row', 56, 18, parts, objects,
      "Four buildings laid by the building tool in panels cut from the generated workshops (docs/threads/modular-buildings.md).", skin='wk')
