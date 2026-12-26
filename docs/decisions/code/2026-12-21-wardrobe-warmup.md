---
status: accepted
date: 2026-12-21
topic: 3D view
---
# Behind the loading screen, a spare wizard wears every weapon and guard once

**Context.** The first weapon a player conjured stalled the game for 0.9 to 1.5 s on the laptop, with or without the effects rehearsal ([code/2026-12-14-effects-rehearsal](2026-12-14-effects-rehearsal.md)). A wizard's model carries every weapon and guard as hidden meshes, and three builds a shader program the first time a material is drawn. The loading screen's warm-up compiles the scene as it is then, before any body is in it, so those programs were built in the frame of the first conjure. So was the weapon effects' one shader: `WeaponSurface` made no mesh until its first patch. In headless Chrome on SwiftShader, showing every part of a loaded wizard built 9 new programs before this change and none after.

**Decision.** `Bodies3D.loadWardrobe()` makes one extra wizard with every part showing, the ice bow's string, shaft and head included (they hang outside the model until a bow is drawn). `View3D.load()` waits for it beside the scene's own loads, puts it in the scene before the warm-up, and takes it out on the first frame with nothing left to wait for, so the loading screen covers it. The warm-up compiles it and the settle frames draw it, shadows included. `WeaponSurface` makes its first page in the constructor, so the effects' warm-up finds its material. The wardrobe is kept, never worn: disposing its materials would free the programs.

**Why.** A real draw of the real model builds exactly the programs play uses, with no list of weapons to keep in step: a new weapon or guard added to the model is covered. It runs on every scene load, so a room whose lights differ is covered too.

**Rejected.**
- Conjuring each weapon and guard in the effects rehearsal: the rehearsal draws the effects alone on a bare scene, never the bodies, and runs once a page.
- `renderer.compile` alone: it builds no shadow programs, and on D3D11 ANGLE can leave work for a program's first draw.

**Consequences.** One more wizard's materials and skeleton in memory, and about a dozen programs more at load. In SwiftShader the load time did not move beyond its run-to-run noise. The weapon effects' JavaScript still runs for the first time at the first conjure.

**2026-12-26.** The wardrobe wasn't kept out of the haze in a place without one, while `newcomers.ts` keeps everybody out of it everywhere. Whether a material takes fog is part of three's program key, so in the court every body and weapon built its shaders again in play. The view now sweeps the haze before the warm-up everywhere (#977).
