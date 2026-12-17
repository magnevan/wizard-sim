---
status: accepted
date: 2026-12-17
topic: 3D view
---
# The cliff kit follows a face's real line, and a lawn's side stands on earth over rock

**Context.** The lead, reviewing the cliff lip (2026-12-17): where the rock pieces don't cover a cliff, the plain backing face shows. At LIP2 it is a flat tan slab with a stretched texture; at B-07, behind the red rock, it is a hard dark strip under the lawn edge. Two things cause it.
- A cliff face's line is traced on the grid, so a diagonal comes as a staircase of 1 u jogs. `cliffFace` laid the rock run per straight stretch, so every jog got one squashed copy, and the notches between them showed the floor's side.
- That side (`sides()`) was the rock tile in its own tan, with nothing at its top.

**Decision (solved by rule; nothing to place).**
- *Rock along fitted straights* (`kit-cliff.ts`). `cliffStretches` simplifies a face's line to its real bends: Douglas-Peucker, keeping a point only where the line strays more than 0.75 u. Each straight moves back toward the lawn, never out, to the innermost traced point it stands for, so its rock covers every notch; neighbours meet where their moved lines cross. `cliffCopies` fills each straight as before (as many copies as fit, stretched, every other one mirrored, running on past the ends), and `cliffFace` draws them. The layout is pure, so tests read it without drawing.
- *A lawn's side stands on earth over rock* (`sides(…, earth)`). Every floor's side takes the rock tile toned toward the cliff run's own rock: the run's linear mean colour over the tile's, about ×(0.92, 0.87, 1.3). So a side that shows past the rock reads as more of it. A lawn's (`meadow`) side also carries a band of earth under its top, 0.25 to 0.6 m deep. Its foot is broken at every corner and mid-edge, and it fades into the rock below: aSoil runs from 1.5 at the top to 0 at the foot, drawn by the lip's own earth (`LIP_EARTH`). It is the same mesh and one material for every side, so it adds no mesh, node or draw call.
- *The earth runs along the face.* `LIP_EARTH` maps a near-upright face by (distance along it, height), not by world x/z, which drew fine regular vertical stripes on sides seen square-on (lead, LIP2 at cam 14). Roots are stretched along the face and kept only where a low-frequency noise allows, so they come in sparse clumps.
- *Rock tops meet the floor.* The run model's top is nearly flat (9.67 to 9.91 u in every 1 u bin), so a copy scaled to stand `CLIFF.lip` = 0.02 m under the floor has its top just under the lawn's edge. Before, 0.15 m under left a band of side (a flat plane at LIP2, a dark strip at B-07). `cliffTop(h, low)` gives the copy's top from the model's measured top (`CLIFF.top`), and the test reads it from the glb so the rule fails if the model changes.
- *Sea rock sits with its high middle at the edge.* The run's top is level (about 9.85 u) over most of its depth but falls toward its back, so a sea copy stands 0.8 u out from its line (was 1.2) and its high middle, not its sloping back, meets the edge. Inset copies stay 1.2 u in: moved 0.9 u in, they sank behind the ramp copings at B-07 and left the side bare.
- *A tall face's copies overlap.* Copies abutting end to end left the side showing between their tapered ends, a large flat plane on a tall sea face (lead, sea cliff at 334,17). Each copy is drawn up to 1.3 times its spacing (`CLIFF.overlap`, all of it from a scale of 2), with the end copies moved in by the overlap so the run still ends where it did, past a corner or beside a wall. The same copies, so no added mesh; a second row of copies was rejected for the meshes it adds.
- *A side casts no shadow.* Sides are drawn double-sided, so in the shadow pass they shaded their own lit faces in fine regular stripes (shadow acne; the stripes at LIP2). The floor's top and the rock already cast the drop's shadow, so the side only receives one; the test checks it.

**Tests.** kit-cliff.test:
- a grid staircase is laid as one straight at its bearing (this fails with no fitting);
- a straight and a real corner are kept;
- every point along a staircase edge, just inside the lawn, lies within a copy's footprint;
- no copy's top pokes above the floor, and every top is within 0.2 m of it, for drops from 1.5 to 17 m (reads the glb's top);
- a lawn's side has earth at its top fading to rock, with a broken foot inside its depths, and other floors' sides are plain rock.

**Rejected.**
- *Guaranteeing cover with more copies at every jog.* More meshes, and still squashed copies.
- *A material of its own for sides under a cliff.* One more call per floor; the tone and earth go on every side instead, since an open side is a bank or a cliff anyway.
