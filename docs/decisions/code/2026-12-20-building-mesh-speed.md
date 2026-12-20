---
status: accepted
date: 2026-12-20
topic: 3D view
---
# Building meshing is made faster, not baked at content-build time

**Context.** [#219](https://github.com/magnevan/wizard-sim/issues/219) proposed baking building meshes at content-build time. Meshing the opening's 22 to 24 distinct buildings (`buildingGroup` + `mergeBuilding`) costs about 3.3 s on a warm boot, the court about 1.5 s.

**Tried.** A bake script that wrote each scene's merged building geometry, loaded in place of meshing. It worked, but the geometry is too big to ship: the court 49 MB raw, the opening about 119 MB, the district 50 MB (base64: court 65 MB, opening 159 MB), and the same buildings repeat across scenes, so sharing helps little. Saving about 3 s of CPU for a download that size is a bad trade, and the bake needed a content-hash staleness check besides. Rejected and removed.

**Decision.** `geometry()` in `lab/building/mesh.ts` does the same work faster: points and edges are keyed by integer ids (hash-bucket interning with an exact integer compare) instead of strings, each face's centroid is computed once, and triangles are written straight into preallocated typed arrays. The output is bit for bit the same: a throwaway test hashed every building mesh (all buildings plus range variants) from the old code, and the new code matched.

**Why.** Meshing all buildings fell from about 6.4 s to 4.2 s (−35%) with no shipped data and no staleness to manage. A faster `weld` in `place.ts` was tried and gained nothing, so it stays as it was. What is left is `weld`, the arris loop and GC; a worker-parallel mesh is the next step if the build stage still matters.
