---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The pass's low steps: dark earth under the turf, with painted beds of rock breaking out of it

**Decision.** On the mountain pass a low step in open country is no longer a bare rock face with a row of raw facets in it. It is cut like a meadow's bank (`bankMeshes`, `world/kit-meadow-bank.ts`): turf over the brim, a face of dark earth with roots, loose stones at its foot. Tilted beds of painted rock break out of it in chains of one to three, now and then with a block slid from them (`outcrops`). The target is Astra's repaint of the game's own picture.

- **A step has to look like one,** because nobody can walk up it. The first version followed the painting closely: the ground's own material rolled over the edge. A look review took it for a slope you could walk up. The dark face says no at a glance, and the rest follows the painting.
- **Few and big, not many and small.** Painted rocks laid at the old places still read as a spilled wall: the eye saw the even row, not the stones. Gaps are what makes an outcrop, and one way for all the beds to lie (`BEDS`, the way the slate ribs lie too) is what makes them one mountain.
- **Clear of loose ends** (`CROP.clear`): a bed beside a ramp would stand in its way up without stopping anybody.
- **Blocks over the join with a cliff** (`CROP.pile`): a cliff's rock ends ragged, and the thin earth face beside it left a gap with a chunk hanging over it. The grey blocks used to hide that.
- **Kept close to the face** (`CROP.out`, `LAY.thin`): bodies walk up to the step's foot, and a bed reaching out there had a wizard standing in it. A bed that lies across its step is therefore short.
- **No grass hanging over the brim on the pass.** The straw turf is short, and the hanging blades of the meadows read as a saw's teeth in it.
- **Shapes in a file of their own, one sheet, merged by tile.** `tools/kit/fit_rocks.py` writes a dozen light models to `rocks.json` and their pictures to `textures/rocks.png`, all toned to one middle colour, as they came from sheets painted apart. A wide land has thousands of them, so `world/kit-rocks.ts` lays them into two meshes (beds and blocks) for each 48 u of land, as the raw stones were. As pieces of the kit each would be an instance to cull and sort. The file is fetched only where the land needs it.
- **A bed's underside goes down into the ground** (`fit_rocks.py`): the painted slabs are lifted at one end, and hovered over their own shadow.
- **Snow at a step's foot** (`landScarps`) now lies only where the noise and the height already give snow. It used to run along the whole foot, which hid the join of the grey face and would have hidden the earth.
- **What stands alone is the same rock** (`cragGeometry`): the pass's crags and lawn stones, and the blocks at its cliffs' feet, were raw facets in black and white, which showed once the rest was painted. A crag is a mesh of its own as before, since it fades and is culled by itself. All of them lean the way the beds do, whichever way the piece was turned. Its edges are kept hard (`edged` in the script) and its tone a little darker than the slabs': smooth and pale, a crag looked like dough. The blocks can't go below about 80 triangles, or they turn into paper darts, so the loose stones cost some hundred thousand triangles more in a view than the raw ones did.
- **Triangles** on the wide pass land it was tried on: 1.8 million of rock against 3.5 million, but 3.0 million of banks against 0.4 million. In view that comes to a little under a tenth fewer than before, with a few more draw calls.

**Not done.** The chalk hills keep their bare scarps, which their painting has. The pass's river shores keep their raw stones until the new rivers are in.
