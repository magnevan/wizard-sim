---
status: accepted
date: 2026-12-04
topic: 3D view
---
# Caltrops carrying an element: Rain or fog stacked on the field, Arcane and Lightning as charged shards

**Context.** The user's direction for Caltrops (Ice's Place) with an extra, 2026-12-04: Water and Cold stack the caltrops with the Rain or the Freezing fog; Arcane and Lightning imbue the caltrops with the effect: little Arcane explosions, shocks. For Arcane and Lightning the sim makes one plain caltrops zone (the extras ride its stabs), so their look is the view's alone. Water and Cold place real Rain and fog zones ([design record](../design/2026-12-04-caltrops-rain-fog.md)), drawn by their own renderers.

**Decision.**
- `caltrops-extra.ts` holds what the renderers share: the zone's extras (`caltropCount`) and the pops (`caltropPops`).
- Arcane and Lightning: pops a few times a second over the field on their own, so the trap reads before anyone steps in, and a bigger one where a body is stabbed. A stab is the sim's hit event on a body standing in the field; one stab beat in three makes a pop (the sim stabs every 0.1 s while you walk), so a walk through crackles rather than strobes. Pops are seeded from the tick and the zone, so frozen frames and rewinds match. Arcane's are `arcane-nova.ts`'s shockwave made small (0.85 u and up), drawn with no caster (no hand to draw from), and only on a stab (`caltropPops(w, el, idle = false)`): the user's direction, 2026-12-04, with the shards tinted violet instead so the trap reads before anyone steps in ([design record](../design/2026-12-04-place-extras-arcane-caltrops-spring.md)). The tint is a per-instance `aTint` attribute on the shard geometry (0 to 1, more with Arcane runes), read by `iceMaterial()`; geometry without it reads 0, so Impale, the Ice volley and frozen bodies keep Ice's colour. Lightning's are `lightning.ts`'s `zing`: a short arc lifting off the floor from shard to shard, and on a stab a bolt from the shards up into the legs with arcs round the feet.

**Rejected.** Arcane's pops on their own over the field (the first draft): the user wanted them only when someone steps in, and the violet shards to carry the read. Lightning's idle crackles stay.
