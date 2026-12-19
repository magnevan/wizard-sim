---
status: accepted
date: 2026-12-19
topic: 3D view
---
# The fader finds what a ray meets through a triangle index per big mesh

**Context.** Magne pinned p13 on the opening (the cliff ramp east of the bridge): "draw/fader is working overtime".
The fader (`view3d/fade.ts`) casts six rays a wizard, camera to body, each frame, and tested every piece whose box a
ray crossed with three's `Raycaster.intersectObject`, which tries every triangle of a mesh once the ray passes its
bounding sphere. A cliff run there is one mesh of about 180,000 triangles, and a floor's side skirt is one of 46,000
under a box that covers most of the map (issue 229). Measured with `scripts/fade-cost.mjs` (cloud, SwiftShader, two
wizards, the fader's update alone): 49 ms at p13, 21 ms at p6 and p7, 20 ms at p9, against 2 ms elsewhere.

**Decision.** `view3d/ray-index.ts` keeps a bounding-volume tree over a mesh's triangles, and the fader asks it whether
the segment meets any of them. Each triangle is still tested by three's own `Ray.intersectTriangle`, with the culling
its material's side gives it, in the mesh's own space, and a hit counts by its distance in the world, as `Mesh.raycast`
does; so the fader decides exactly as before (`test/ray-index.test.ts` checks it against three's raycast on random
rays, every facing, groups and a draw range). A plain mesh of 256 triangles or more gets a tree the first time a ray
reaches its piece; smaller meshes, and instanced, skinned or morphed ones, keep three's raycast. A building's parts
outside its walls (eaves, cornices) get the same tree, made with its volumes.

The tree grows as it is asked: a node is split (at the middle of its triangles' centres along their longest spread)
only when a segment reaches it. The pieces the fader tests on the opening hold some 24 million triangles; a tree built
whole the first time a ray reached a piece stalled that frame by up to 270 ms (cloud), and all of them built at load
took 20 s. Grown on demand, a first look through a big mesh costs a few passes over its triangles, about what testing
them all cost every frame before, and the mesh's own positions and index are read in place (one extra number a
triangle).

Measured with `scripts/fade-cost.mjs --soft` (cloud, SwiftShader, two wizards; the update alone, median, and its
slowest call while the view settled), old fader then new:

| spot | ms before | ms after | slowest before | slowest after |
|---|---|---|---|---|
| p13 | 57.2 | 1.9 | 120 | 11 |
| p9 | 19.8 | 2.5 | 30 | 10 |
| p7 | 19.0 | 3.1 | 31 | 6 |
| p6 | 17.3 | 2.4 | 54 | 21 |
| p14 | 4.8 | 2.2 | 21 | 18 |
| gate | 9.6 | 2.1 | 33 | 19 |
| p1 | 1.8 | 3.3 | 23 | 31 |

What fades, and how, is the same at all twelve spots measured. What is left (about 2 ms) is the boxes of the
opening's 3,482 pieces tested a ray.

**Rejected.**
- *Leave cliffs out of the fade.* Cheaper still, but a cliff standing over a wizard would stop opening the circle:
  a visible change.
- *Test a simplified proxy shape.* Needs a proxy made per piece and it no longer cuts where the real shape is.
- *three-mesh-bvh.* Does the same with more, but it is a new dependency patched into three's raycast for every caller;
  the fader needs one boolean query, about 100 lines.
- *Split the floor skirts (issue 229's other routes).* Still worth it for the draw, but not needed for the fader now.

**Consequences.** What a piece is made of is read the first time a ray reaches it: its meshes, each big one's box in
the world, its materials' sides, groups and draw range. A piece that moved, changed its meshes or a material's side
after that would be tested as it was (none does: the fader's own clones keep the side, kit-batch only hides and
freezes, and kit-buildings sets its surfaces' sides before building). A mesh with a raycast of its own (the steps'
contact film, unbaked ground) keeps it. The trees are kept until the scene changes: one number a triangle of every
piece a ray has reached, plus the nodes grown (at most some 100 MB if a walk reached every piece on the opening).
