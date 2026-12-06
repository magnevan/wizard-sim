"""The workshops concept as one generated high-detail model (setpiece.workshops-hi), on the same paving as the rebuild."""
from concept_build import build

objects = [dict(id='s0', kind='setpiece', name='the workshops', piece='setpiece.workshops-hi', at=[17, 9.5], front='S'),
           dict(id='m0', kind='marker', at=[22, 16])]
build('workshops-hi', 37, 19, [], objects,
      "The workshops concept (docs/reference/buildings/concept-workshops.jpg) as one generated model, to compare with the kit rebuild (docs/threads/modular-buildings.md).")
