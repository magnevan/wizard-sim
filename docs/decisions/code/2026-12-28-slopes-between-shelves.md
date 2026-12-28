---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# Slopes run between a wide land's shelves, and the sim still knows only shelves

**Decision.** `region-scene.mjs` lays one rolling height under a wide land and cuts the kit's level shelves from it by rounding. The scene carries that height at every corner (`slopes`). Two shelves that meet no steeper than `steep` (1.2 m over 2 u) and dry are *joined*: `room.py` puts no wall between them, `compile.py` no cliff, bank or rail, and the game draws them as one slope at the true height (`world/slopes.ts`, through `reliefAt`). Where it is steeper the edge is a cliff as before.

**One rule, twice.** `tools/kit/slopes.py` and `world/slopes.ts` decide it from the same numbers, so a wall is never without its cliff. Their tests hold the same cases (`test_slopes.py`, `slopes.test.ts`). Corners on one shelf always hang together, since no edge parts them; a shelf's outline is rounded off and strays into cells where none of its corners lie, so a cell that is all one slope joins whatever shelves are in it.

**Why the sim stays level.** It holds no heights for bodies, and spells aim flat. Real slopes there would have to agree on every machine and touch every spell; without a wall between them, level shelves play as open ground. What asked for one level now asks for no cliff: a stop's set pieces, and a night's camp, which may lie over ground within one shelf of its fire (`height.slopes`).

**Crags.** After the hills are evened out, up to 14 rises are put on in the open, away from roads, clearings and water, each broken off on the side towards the camera and run out at both ends (`CRAG`). The big ones are tried first. They have their own random stream, so changing them changes nothing else that is dealt.

**Drawing on a slope.** Fluid sprays burn in a level box of air, so their camera is sheared by the ground's slope (`fx/lean.ts`). Turf that hangs over a cliff keeps the height of the brink; the corners' normals don't count a side where the ground breaks off, or one corner at a cliff's foot drew a pale patch over its whole triangle.

**Rock and fences on a slope.** A piece bent corner by corner takes the shelf nearest each corner's own height, which is wrong for what is as tall as a shelf. So a fence bends by the ground its own spans stand on (`footOf`), and a cliff's rock is stretched between the ground above it and below it (`faceAt`). Loose stones share a mesh, so each says where it lies (`userData.each`) and moves whole; bent, one at a river's edge was torn in two. Water, and what reaches under it, like the foot of a stone bridge's wall, is marked `userData.still` and not bent at all: near dry corners it was lifted to the ground, and lay beside bridges as bare sheets. Every edge left on such a land is rock, also one of a single shelf, so a cliff's end doesn't change to a bank's look. There the crags stand in a double row, and come forward where the line's corners poke out in front of them (`open` in `kit-rocks.ts`): behind a gap shows the bare side of the floor.

**Cost.** The old and the new version of one land drew 555,000 and 280,000 triangles at the start, with as many draw calls, and the new one has fewer nodes. The compiler joins buffered floors for every edge it asks about, so it keeps them.

**Rejected.** More ramps between the shelves: each is a strip to find, and the walls stay everywhere else. Lower shelves: more edges, each of them still a wall.
