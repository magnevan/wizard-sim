---
status: accepted
date: 2026-12-14
topic: 3D view
---
# Each spell effect frees what it made, and a test holds Spells3D.dispose() to it

**Context.** Issue #145: `Spells3D.dispose()` left about 95 geometries and materials behind per instance (counted by a test, below). A host that builds and drops a `Spells3D` (the F1 help panel's preview, on its own branch) kept them in the renderer's lists for good. The leftovers: `Spells3D.dispose()` never called `ForceFields.dispose()` (the pane, seam and shards, the refraction's material and the coats); `EarthFx` never disposed its `EarthGround`; the dust grids shared by several `DustMesh`es (`earth.ts`, `earth-ground.ts`, `earth-impact.ts`) had no owner that freed them; Water's bubbles and Life's seeds were missed; the fire coat freed its char decal's material but not its geometry.

**Decision.** Each owner frees what it built: the fixes above, in the effect files themselves. `game/packages/client/test/spells-dispose.test.ts` builds two `Spells3D`s, lists every geometry, material and texture in the first one's scenes, and checks each one fires `dispose` when it's disposed. What the second instance shares (the painted sheets, the beams' one strip geometry `STRIP_GEO`) is module-wide and is left alone.

**Why.** Freeing where the thing is made keeps the owner the one place that knows what's shared (a `DustMesh` doesn't own its grid; a coat's meshes are module-wide). The test catches a new effect that forgets, which a sweep wouldn't tell anyone about.

**Rejected.** A sweep in `Spells3D.dispose()` that traverses the effects' scenes and disposes every geometry and material: shorter, but it would also dispose module-wide things the next instance still uses (they'd re-upload and recompile on its next draw), and it hides which effect leaked. The help preview's own sweep of leftovers was the stopgap for the same reason; it isn't on main.

**Consequences.** The test only sees what hangs in the scenes when it runs (built at construction and `load()`), plus slots made up front; a slot pool grown during play is freed by `SlotPool.dispose()`. A throwaway probe that cast every spell before disposing found nothing more than the module-wide strip. The coat looks (`force-field.ts` `LOOKS`) are module-wide singletons whose groups a second `ForceFields` re-parents to itself, so a second live `Spells3D` takes the Shield coats from the first; disposing either frees the coats' GPU copies, which the other re-uploads on its next draw.

**Record.** Issue #145; related #82.
