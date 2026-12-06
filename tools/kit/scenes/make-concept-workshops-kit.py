"""The workshops built from the pieces cut out of its generated model (tools/kit/wk_pieces.py), in the model's own order."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from concept_build import build
from wk_pieces import row

objects = row(['wk-smithy', 'wk-bay-l', 'wk-bay', 'wk-bay', 'wk-bay', 'wk-bay-r', 'wk-tower', 'wk-loft', 'wk-tank'], 8, 10, 'a')
objects.append(dict(id='m0', kind='marker', at=[26, 19]))
build('workshops-kit', 40, 22, [], objects,
      "The workshops laid from nine kit pieces cut out of its generated model (docs/threads/modular-buildings.md).")
