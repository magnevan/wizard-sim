---
status: accepted
date: 2026-12-04
topic: 3D view
---
# Caltrops carrying an element: Rain or fog stacked on the field, Arcane and Lightning as charged shards

**Context.** The user's direction for Caltrops (Ice's Place) with an extra, 2026-12-04: Water and Cold stack the caltrops with the Rain or the Freezing fog; Arcane and Lightning imbue the caltrops with the effect: little Arcane explosions, shocks. The sim makes one plain caltrops zone whatever the extras (they ride its stabs), so this is the view's alone; the spell's rules don't change.

**Decision.**
- `caltrops-extra.ts` holds what the renderers share: the zone's extras (`caltropCount`) and the pops (`caltropPops`).
- Water: `water.ts`'s Rain also falls over a caltrops zone carrying Water; Cold: `zone-fog.ts`'s Freezing fog also lies over one carrying Cold, at 0.55 of its thickness so the shards show through. Both last the field's life (10 s, against Rain's 7 and the fog's 8), fading with it.
- Arcane and Lightning: pops a few times a second over the field on their own, so the trap reads before anyone steps in, and a bigger one where a body is stabbed. A stab is the sim's hit event on a body standing in the field; one stab beat in three makes a pop (the sim stabs every 0.1 s while you walk), so a walk through crackles rather than strobes. Pops are seeded from the tick and the zone, so frozen frames and rewinds match. Arcane's are `arcane-nova.ts`'s shockwave made small (0.4 to 0.6 u on their own, 0.85 and up on a stab), drawn with no caster (no hand to draw from). Lightning's are `lightning.ts`'s `zing`: a short arc lifting off the floor from shard to shard, and on a stab a bolt from the shards up into the legs with arcs round the feet.

**Rejected.** Spawning real Rain or fog zones with the caltrops: a sim change (they would soak, douse and chill on their own), a design question for the user rather than a look. Tinting the shards themselves: the shards stay Ice's; the extra shows in what the field does.
