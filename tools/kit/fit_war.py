"""Fits what belongs to the story of the war (the straw soldiers) into the kit: python tools/kit/fit_war.py <folder of source .glb>

Astra made the model, from its own drawing, in metres; the snow on it is ours (sources and scripts in the project's files, land-stories/war). It
goes in as the taken's things do (fit_taken.py), on a sheet of its own, textures/war.png, which only a land with one of them loads.
why: docs/decisions/design/2026-12-29-the-war.md
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_finds as ff  # noqa: E402

BY = '2026-12-29 Astra, fit_war.py'
WAR = {'straw-soldier': ('straw-soldier', 0, 'm', 0.8, 2, 'solid', 'a soldier of straw with snow on his head, as tall as a goblin; the goblins among them have none')}

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    kit = ff.main(sys.argv[1], WAR, 'war', BY, 0.9)
    kit['pieces']['dress.straw-soldier']['footprint'] = [1, 1]   # (what stops feet: his cross foot, not his arms)
    ff.tell(kit, WAR, 'fit_war.py')
