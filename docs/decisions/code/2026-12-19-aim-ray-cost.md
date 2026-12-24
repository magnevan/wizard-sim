---
status: accepted
date: 2026-12-19
topic: 3D view
---
# The cursor's ground is raycast once a frame, through only the walkable pieces its ray crosses

**Context.** Magne saw sim/input jump and the frame rate drop while walking the opening (2026-12-19). The mouse's aim (input.ts `KeyboardMouse.sample`) drops the cursor's ray onto the walkable ground (`KitScene.hitGround`), and that raycast walked every walkable object on the map: 240 of them in the opening, 1,978 meshes, 3.6 million triangles (714 meshes are the flights' fitted stones). It ran on every sim step, and a slow frame runs up to eight catch-up steps, each paying it again.

**Decision.** `KitScene.index` keeps each walkable object's box, and `hitGround` raycasts only those its ray crosses (the same hits, nearest first). `Camera3D.screenToWorld` keeps its last question and answer: the same cursor through the same camera, kick, size, fallback height and scene is answered without a raycast, so a frame's catch-up steps pay once. The profiler splits sim/input into `aim`, `pads` (the four `navigator.getGamepads` reads) and `ally`, so the next spike names its part.

**Numbers.** Opening, headless (cloud CPU), 1,002 rays over random points and over every flight: per raycast mean 0.50 to 0.07 ms, median 0.4 to 0.0 ms, 99th percentile 2.0 to 1.1 ms; the hit points are identical. A ray over a flight's stones still costs up to ~5 ms, now once a frame at most.

**Rejected.** A BVH (three-mesh-bvh) for the stones: a new dependency and a build at load, for rays that are now rare; marching the baked floor grid instead of raycasting: it rounds to 1/4 u and changes the aim near stairs.

**Since.** A big mesh is now asked through a triangle index of our own: `code/2026-12-24-aim-ray-index` (2026-12-24).
