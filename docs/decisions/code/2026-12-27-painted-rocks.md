---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The pass's low steps: ground that rolls over, with painted beds of rock breaking out of it

**Decision.** On the mountain pass a low step in open country is no longer a bare rock face with a row of raw facets in it. The ground's own material rolls over the edge (`scarpMeshes` with `turf`, `world/kit-meadow-bank.ts`), and tilted beds of painted rock break out of it here and there, some with a block slid from them (`outcrops`). The target is Astra's repaint of the game's own picture.

- **Few and big, not many and small.** Painted rocks laid at the old places still read as a spilled wall: the eye saw the even row, not the stones. Gaps are what makes an outcrop, and one way for all the beds to lie (`BEDS`, the way the slate ribs lie too) is what makes them one mountain.
- **A step still has to look like one,** because nobody can walk up it. So the bare earth stays along it, straw grass stands on its brim, and rock covers about half of its length.
- **Shapes in a file of their own, one sheet, merged by tile.** `tools/kit/fit_rocks.py` writes ten light models to `rocks.json` and their pictures to `textures/rocks.png`, all toned to one middle colour, as they came from two sheets painted apart. A wide land has thousands of them, so `world/kit-rocks.ts` lays them into one mesh for each 48 u of land, as the raw stones were. As pieces of the kit each would be an instance to cull and sort. The file is fetched only where the land needs it.
- **A bed's underside goes down into the ground** (`fit_rocks.py`): the painted slabs are lifted at one end, and on a slope they hovered over their own shadow.
- **Half the triangles:** 1.8 million for all the rock on the wide pass land it was tried on, against 3.5 million for the raw stones.
- **The roll's normals stay above 0.7 upward:** any steeper and the ground's material turns to plain green grass.

**Not done.** The chalk hills keep their bare scarps, which their painting has. The pass's cliffs still have their dark rock.
