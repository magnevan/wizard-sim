"""Two other buildings from the workshops' cut pieces (tools/kit/wk_pieces.py): a long one of seven arches with no tank
at the back, and a short one of two arches in front."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from concept_build import build
from wk_pieces import row

objects = (row(['wk-smithy', 'wk-bay-l'] + ['wk-bay'] * 5 + ['wk-bay-r', 'wk-tower', 'wk-loft'], 8, 10, 'a')
           + row(['wk-smithy', 'wk-bay-l', 'wk-bay-r', 'wk-tower', 'wk-loft', 'wk-tank'], 20, 30, 'b'))
objects.append(dict(id='m0', kind='marker', at=[26, 39]))
build('workshops-kit-b', 46, 42, [], objects,
      "Two other buildings laid from the workshops' cut kit pieces: seven arches, and two (docs/threads/modular-buildings.md).")
