---
status: accepted
date: 2026-12-23
topic: 3D view
---
# Low cliff faces are laid from a lighter copy of the rock

**Context.** Every cliff face is the one Meshy rock run (`cliff-run`, 30,000 triangles), scaled to the drop and repeated along it. A low face takes more, smaller copies, so the shield fight's strip and gully (a 4 to 5 m drop, over 130 u of it) added up to a million triangles to a view, most of them in the shadow pass, and the drawing-cost check failed.

**Decision.** A face lower than the model's own size, or 16 u long at most (`LOW_RUN` in `kit-render.ts`), is laid from a copy with about a third of the triangles, made once as the art loads (`meshoptimizer`'s simplifier, 15 KB zipped; if it can't load, every face keeps the full rock). The simplifier weighs where the paint lies on the rock as much as the shape, and keeps the paint's seams. A gully's near wall, which faces away from a camera that never turns, isn't built, and a gully's rock casts no shadow.

**Measured** (triangles a frame, shadow pass included, SwiftShader counts): the battery 1,932,000 to 1,405,000, the gorge bridge 2,800,000 to 1,754,000.

**Rejected.** A copy with 15 % of the triangles, simplified by shape alone: close up, the paint smeared into swirls on every low cliff in the opening. Raising the budget for all of it: the triangles stood closer together than anybody sees. A second model file: another megabyte to load for the same shape.

Short faces are often tall (the ravine's, up to 17 m), so there the copy is stretched, not shrunk. Filmed with and without it at three places on the ravine, no difference showed.
