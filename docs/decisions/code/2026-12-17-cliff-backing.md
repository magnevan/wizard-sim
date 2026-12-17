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

**Tests.** kit-cliff.test:
- a grid staircase is laid as one straight at its bearing (this fails with no fitting);
- a straight and a real corner are kept;
- every point along a staircase edge, just inside the lawn, lies within a copy's footprint;
- a lawn's side has earth at its top fading to rock, with a broken foot inside its depths, and other floors' sides are plain rock.

**Rejected.**
- *Guaranteeing cover with more copies at every jog.* More meshes, and still squashed copies.
- *A material of its own for sides under a cliff.* One more call per floor; the tone and earth go on every side instead, since an open side is a bank or a cliff anyway.
