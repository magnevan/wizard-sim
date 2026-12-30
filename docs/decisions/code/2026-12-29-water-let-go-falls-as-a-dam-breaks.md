---
status: accepted
date: 2026-12-29
topic: 3D view
---
# Water that is let go falls as when a dam breaks

**Context.** A lane shut by its two walls sliding together upright, with a white fringe. Magne: "the wave when it contracts doesn't look real".

**Decision.** In `lake-water.ts` each shape has one number more, how far its walls have been let go (`lC.w`, 0 to 1): it rises as soon as the shape gets narrower and falls once it is held open again. The view works it out from the sim's widths, so the rules know nothing of it.
- **The wall lies down.** Its foot stays where the sim has the water's edge, and its top goes back over the lake (`SLUMP`), so the same strip of triangles becomes a rolling front and a long hollow slope (`slope`). The front runs ahead in places and lags in others (`ragged`).
- **The lake's face is cut out where a slope lies** (`level`), 0.35 u narrower than the slope, or the bare floor shows through as a thin line.
- **Two fronts that meet** throw a ridge up, torn by noise the higher it is, and the lake fills from there; then rings run out and the foam drifts apart (`RINGS`, 5 s).

**Rejected.** A height field solved each frame: it would give the same picture at this camera for much more work a frame, and would differ between two players' screens.

**Consequences.** The sim's edge and the foot of the front are the same line, so who gets wet is still what is seen.
