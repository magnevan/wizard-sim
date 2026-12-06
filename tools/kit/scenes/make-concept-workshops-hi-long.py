"""The generated workshops grown by three bays (setpiece.workshops-hi-long, tools/kit/stretch_cut.py): can a whole model be cut and reused?"""
from concept_build import build

objects = [dict(id='s0', kind='setpiece', name='the workshops, longer', piece='setpiece.workshops-hi-long', at=[21, 9.5], front='S'),
           dict(id='m0', kind='marker', at=[26, 16])]
build('workshops-hi-long', 45, 19, [], objects,
      "The generated workshops with three more copies of one arcade bay, to test cutting a whole model apart (docs/threads/modular-buildings.md).")
