---
status: accepted
date: 2026-12-19
topic: 3D view
---
# The plants' shadow shapes and stems are merged by larger squares

**Context.** With batches skipped a map square at a time ([record](2026-12-19-cull-map-squares.md)), most of what the plants still cost in script at A-03 was their draws, 64 of them in the shadow pass: 44 for the lobes that cast their shadows (a few triangles each) and 19 for trunks, stems and twigs, 1,200 triangles in all.

**Decision.** `batchKit` merges the lobes, and any plant part of at most 64 vertices, by 32 u squares instead of 16 u cells. The lobes are always merged, never drawn copy by copy: a BatchedMesh costs a draw and a test of every copy on the map, for shapes this small.

**Numbers.** The plants' shadow draws fall from 64 to 27 at A-03 and S-06. The lobes' triangles there rise by about a fifth, to 142,000 and 133,000, since larger squares reach further out of the shadow box.

The time saved is too small to prove. Hiding the plants' casters and showing them again in one page (Radeon 780M laptop, cooled first, script ms a render at A-03): 1.1 ± 0.9 and 1.5 ± 1.4 before, 0.5 ± 2.0 after.

Pictures at A-03, S-06 and B-07 differ from before by at most 8 levels of 255, in about 0.1% of pixels.

**Timing on this laptop.** It drops to about a fifth of its processor speed after a page load or a build, and recovers with some 15 seconds of rest. Time a short fixed loop first, and start only when it is back at its best.
