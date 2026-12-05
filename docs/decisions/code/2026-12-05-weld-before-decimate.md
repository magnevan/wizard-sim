---
status: accepted
date: 2026-12-05
topic: Content pipeline
---
# Weld the character mesh before thinning it

**Context.** The user saw the unit models looking a little broken. Up close every live model (`game/content/assets/models/*.glb`) was full of cracks: the background showed through the hooded raider's hood and the chieftain's fur, the body showed through as green slivers on dark cloth, and the hooded raider's face was mangled. Each exported body had 3,500 to 7,000 open edges in its rest pose at 5,000 triangles, while the Meshy sources (`tools/sprites-3d/output/*/clips.glb`) have 30 to 700 once their vertices are welded. Meshy's glTF comes split at every UV seam (the same mesh has 6,000 to 24,000 open edges unwelded), and `export_game.py` ran Blender's collapse DECIMATE (15k to 31k triangles down to 5,000) on that split mesh. Each island's border collapsed on its own, so the islands pulled apart. Skin weights were not the cause: no split vertex had weights that differ from its twins.

**Decision.** `export_game.py` merges coincident vertices (`bmesh.ops.remove_doubles`, 1e-5) in each skinned mesh before the DECIMATE. UVs and normals are stored per corner, so the seams keep their texture coordinates, and collapse decimation leaves UV seams alone on a welded mesh. All seven models were re-exported (`tools/sprites-3d/export.sh`). Open edges are now 29 to 396 per model, close to the sources'.

**Rejected.** Raising `--tris`: a higher count only makes fewer, smaller tears. Welding in the client at load: the holes are already in the decimated geometry by then.
