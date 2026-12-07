---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Paint is named per part of a volume, with walls split into walls and gables at the wall top

**Context.** A pediment needed a face of its own colour, apart from the wall under it and from the roof. Walls were one mesh, and a first split at the lifted roof's edge left an unpainted band of wall between the cornice and that height under a painted pediment.

**Decision.**
- A volume takes `paint: {<part key>: <paint name>}` (`Volume.paint`, `PAINTABLE` in `building/model.ts`). Keys: `w:walls`, `w:gable`, `r:roof`, `k:columns`, `k:capitals`, `r:rake`, `r:cap`, `r:finial`. A part with no paint wears what it is built with. The names are in `paints()` and `PAINTS` in `surface.ts`; `volumeGroup` (`mesh.ts`) looks them up in `mats.named`.
- The walls are drawn in two parts: walls up to the wall top, and gables above it (`slice()` in `mesh.ts`), only on walls that rise into a gable. A painted emblem measures its gable from the same foot.
- The panel's Paint section (`paintHTML` in `editor/building.ts`) lists only parts the volume has.

**Why.** Splitting at the wall top, where the cornice ends, leaves nothing unpainted under the pediment; splitting at the lifted roof's edge left a strip of wall in the wall's paint.
**Rejected.**
- Splitting at the lifted roof's edge: an unpainted band.

**Consequences.** Paint shows only where the view gives `mats.named` (the textured editor view and `buildingMats()` in `place.ts`). A new paintable part needs a key in `PAINTABLE`.

**Record.** [The thread](../../threads/building-kit.md); [surfaces](2026-12-07-building-surfaces.md).
