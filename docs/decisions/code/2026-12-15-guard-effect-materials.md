---
status: accepted
date: 2026-12-15
topic: 3D view
---
# The guards' effect materials skip the body's lit look and keep the shared clock

**Context.** The Mirror, Tide and Prism guards are drawn with effect shaders (`view3d/fx/guard-glass.ts`, the barrier's pane; `guard-water.ts`, the Water spray's sheet; [design record](../design/2026-12-15-guards-redo.md)). A guard prop is part of the wizard model, so `art/model-pose.ts` `instance()` passed its materials through the body's dresser (`litLook`), which clones each material and patches the clone's standard shader chunks. A cloned `ShaderMaterial` copies its uniforms, so the shared `uTime` (`fxTime`) froze at its value at load and the Tide's water stood still. The dresser also expects one material per mesh, and failed on the Prism slab's two (the whole wizard fell back to a capsule).

**Decision.** `instance()` leaves materials marked `userData.guardGlass` out of the dresser. It gives each instance its own clone (so one seat's hit flash, `uHit`, stays on its own guard) and puts the shared `uTime` object back into the clone. A guard mesh holds one material; the Prism's faces and sides are two meshes over one extruded geometry, each with a draw range.

**Rejected.** Sharing the source material between all instances (two seats with the same guard would flash together). Keeping material arrays and teaching the dresser about them (it touches every body's materials for one guard).
