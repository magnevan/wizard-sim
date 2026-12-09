---
status: accepted
date: 2026-12-07
topic: 3D view
---
# A porch on columns is one volume with an option, and an open volume does not block what is behind it

**Context.** The library's entrance porch needs columns under a pediment ([thread](../../threads/building-kit.md)). The first rough-out built it as several volumes: a block for each column and a separate floating volume for the pediment on top, grouped.

**Decision.** In `game/packages/client/src/lab/building/columns.ts` (the panel is in `src/lab/editor/building.ts`; `mesh.ts` draws the result):
- A volume takes `colonnade: {walls?, spacing, width, round, beam}`. Its walls are cut down to the beam at its top, a ceiling is put under the beam, and columns stand about every `spacing` metres along the chosen walls, from the base to the beam. The columns are one part, `k:columns`.
- Columns stand a little inside the footprint so the corner ones are shared by both walls, and none stands inside another volume, so a porch against a wall keeps its back clear.
- A volume on columns takes no windows or doors.
- `solidFrom` in `model.ts` gives the height a volume is solid from: its base, or its beam's underside when it stands on columns. Courses (`trim.ts`) and openings (`openings.ts`) use it where they test whether another volume stands in the way, so a wall behind an open porch keeps its courses and a door there is kept.

**Why.** One volume with an option means the columns follow the volume's size, and its roof, cornice and stairs options all apply: a gable roof with a cornice course reads as a pediment with no second volume to keep in step. Block volumes per column and a floating pediment had to be moved and resized by hand together. An open volume does not hide what is behind it below its beam, so only the part from `solidFrom` up counts as in the way.

**Rejected.**
- Separate column volumes plus a pediment volume (the first rough-out): fiddly to move and resize, and the roof options did not reach the pediment as one shape.
- Treating the whole open volume as in the way: courses behind the porch would stop and a door behind it would be left out.

**Consequences.** Columns are plain geometry. Not done: a raking cornice along the pediment's slopes, an emblem in the pediment, fluted shafts and carved capitals (to be made models later).

**Record.** [The thread](../../threads/building-kit.md).
