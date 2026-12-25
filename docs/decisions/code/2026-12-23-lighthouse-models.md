---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The lighthouse rock's models: whole ends for the broken causeway, and paint changed after Meshy

**Context.** The lighthouse stop needs a causeway that reads as broken by the storm, a lighthouse standing on stone, and rocks that tell wet ground from dry (Magne's notes on the pictures, 2026-12-23). The kit's straight cell edges can't make a torn edge.

**Decision.** Meshy makes the irregular stone from single-object pictures cut out of the approved paintings. `fit.py` fits most of it. `fit_lighthouse.py` does what its box can't:
- **The causeway's ends** carry about 7 u of their own paving, 6 u wide between the kerbs, 0.03 u over the floor they stand on, and are cut flat at the back. The torn edge hangs out past the footprint, so the drawn causeway floor has to stop under the piece. The quay side's depth is squeezed to 0.68: the sea is only 1.7 u down, and its half arch would otherwise be under water.
- **The lighthouse** is two models, foot and tower, so that the foot is sharp close up; the tower stands on the foot's rim, a ledge narrower.
- **Paint** is changed in the picture, not by a material: wet rocks darker (`fit.py`'s `tint=0.6,0.62,0.68`), road ice much bluer (`tint=0.62,0.82,1`; golden light turns it cream), the pier feet dark and weedy up to a wavering line, the well's blue disc dark stone, since blue looked like water. The three pier feet keep one shared picture, so a build ships it once.

The well and its crystal were pieces of their own until 2026-12-25, when [a ball of storm between two coils](../design/2026-12-25-five-sources-in-motion.md) took their place. The railing is made in code (`iron_rail.py`). `"grime": false` in `kit.json` leaves out the dark film round a piece's foot: over water, or round boulders, it drew a hard dark outline.

**Rejected.** The film dropped by finding water under a piece: boulders on dry ground had the same outline. Vertex colours for the wet stone: the game merges kit meshes by their attributes, so they would split the batches. Dark rock asked for in Meshy's picture: it came back smooth and black.
