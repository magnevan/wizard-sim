---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Ring bookkeeping, carried looks, the stand-in table and three file splits

**Context.** These are follow-ups to [the shared shells](2026-12-05-fx-shared-shells.md): #78, #80 and #81 from the spell-effects structure pass.

**Decision.**
- **Ring families (#78).** `ring-shape.ts` adds `BurstList` (records with a life, `prune` / `rewind` / `live(t)`) and `SlotPool` (meshes made on demand, drawn by index, the rest hidden, an optional cap). Cold, Steam, Water, Ice spikes, the Fire and Arcane waves, and Life's rings and springs use them. Every slot keeps its seed (`base + i * step`) and is still made in the same order.
- **Carried looks (#81).** `fx/carried.ts` defines `CarriedLook` (`group`, `linger`, `reset`, `dispose`). `MissileLook`, `ArcLook` and `StreamExtra` extend it. The per-look `after` and `trailLife` fields are now one name, `linger`: how long the look keeps drawing after its sim object is gone.
- **`Spells3D.dispose()` (#81).** It disposes every effect, the sprays, the floor and grid textures and the stage. `Standins`, its `Batch` and `SurfGrid` got a `dispose()` for it.
- **The stand-in table (#81).** Nine `drawX` booleans became `FAMILIES` and `Standins.standin: Record<Family, boolean>`. A record's `real?: Family[]` lists the families whose real effects draw it. The lab's "all stand-ins" now loops over `FAMILIES`, so Earth is no longer left out.
- **Splits (#80).** Knob ids and `?fxoff=` names are unchanged. The first two were moves only, made with `scripts/move-decls.mjs`; the third moved the record keeping unchanged into a class that `Standins` delegates to:
  - `life.ts` → `life-kit.ts` (its knobs and extras uniforms) and `life-ground.ts` (the rings and springs on the floor);
  - `missile-water.ts` → `mud-parts.ts` (the Mud ball's meshes and shaders by mode);
  - `standins.ts` → `standins-notes.ts`. Its `StandinNotes` class decides which events are remembered and who draws them, and `standins.ts` only draws them.

**Why.** A copied bookkeeping loop can drift from its siblings without any error, and a shared one can't. Each split puts a seam where readers already stop: the knobs, the parts by mode, deciding vs drawing. Construction order and seeds are unchanged, so the effects baseline frames stay byte-identical.

**Rejected.**
- One base class for all ring effects. Their records differ (rings, springs, spikes), so a generic list and pool cover the shared part without forcing one record shape.
- Splitting `standins.ts`'s drawing by sim array (zones, walls, missiles). Those methods are short, and the decide/draw seam is the one that matters for keeping the stand-ins in step with the real effects.
- Calling `Spells3D.dispose()` from the game view now. `View3D` has no teardown path yet (#82).

**Record.** Issues #78, #80 and #81.
