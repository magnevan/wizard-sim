---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Walls and fences are runs laid out by the compiler and fitted from parts made in code

**Context.** The opening map needs field walls, the academy's garden walls, wooden palings and iron railings along any layout (the user: procedural, so they follow the map; made models only for one-off accents). The kit already draws pipes and glyph paths to size along a route, and edges between levels as wall pieces, but nothing free-standing that walks over the ground.

**Decision.** A scene's `fence` object is a route of corners with a `style` (`field`, `garden`, `paling`, `railing`), optional `gates` and an optional height. `tools/kit/fences.py` (called by `compile.py`) lays it out once, as data: stations at the route's corners, at each gate's edges, wherever the ground steps (found by sampling the terraces and halving onto the edge), and regular posts or piers between them by the style's spacing; the solid spans between stations with the ground at each end; the gates' openings. An end that runs into a building or set piece is cut to its face (`butt`), an end on another run joins it (`join`), and a closed route is a loop. A flight counts as a slope, so a run beside a stair racks or steps with it instead of stepping on every tread. `lab/kit-fence.ts` fits the parts to that layout: every part is one six-sided block (a box, or a box pinched to a ridge or a point), vertex coloured per stone, pale or bar over the kit's painted tiles (`sandstone-plain`, `limestone`, `dressed-stone`, `deck`), one mesh per material per run. `room.py` walls every span and shut gate along the run's centre line.

**Why.** Laying out in the compiler gives one answer that the renderer, the room and the checks all read, the way buildings and pipes already work; the renderer never has to know about terraces or flights. One block primitive keeps the four styles in one small file, and lets a style's look change (stone sizes, coping, pale shape) with no assets to remake. Styles that rack (field wall, paling) follow a slope with their top; the dressed ones (garden wall, railing plinth) step bay by bay, as built walls do.

**Rejected.** Made models of each part (a post, a panel, a cap) repeated along the run: a model has one length and one height, so it stretches at the ends and on slopes, and every style would cost credits. Drawing the route in the renderer alone (no compiler layout): the room and the checks would each redo the stepping and the end rules. Collision from the full width of the wall: a centre line is how the room already walls props' footprints, and the sim has no height to stand on a wall's top.

**Consequences.** Every style blocks, the low ones too (nothing in the sim climbs or jumps), and shots are stopped by them like any wall. Open gates are a way through; `shut: true` closes one. Dry stone walls are about 25 boxes a metre; a long run in the opening is a few thousand triangles per 10 m, merged by the game's kit batching. Test patch: `kit3d.html?layout=patch-fences`.
