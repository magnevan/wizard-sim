---
status: accepted
date: 2026-12-26
topic: Enemies
---
# Enemy warnings on the ground are quiet, and small enemies have none

**Decision.**
- **Small enemies draw nothing on the ground** as they wind up: goblins, shieldbearers, wheel bearers, imps, skeletons, cultists. Their pose is the warning. Heavy ones with a plain blow (the dead knight) keep a faint wedge.
- **A blow that lands on a spot shades it:** a brute's fists and a fire pot darken the ground a little, with a soft rim, stronger as it comes. No bright rings.
- **The brute's shockwave** is a low front of dust, not a ring of light.
- **Sound is a pale wave over the floor.** The drum sends a very faint one out with each beat, the horn a clearer one, and his dial stays, smaller.
- **Goblins the drum drives on wear no mark.** How they move shows it.
- The great crossbow's line, the charge's lane and the grabber's line are about half as strong as they were.

*Replaced since by [what warns of a blow is part of the blow](2027-01-02-warnings-are-part-of-the-thing.md): the dead knight's wedge, the soft rims, the horn's dial, and the lines of the charge and the grabber.*

Drawn in `game/packages/client/src/view3d/fx/standins.ts` and `goblin-jobs.ts`; `wave` in `standins-batch.ts`.

**Why.** Magne, 2026-12-26, after playing: '"warning" circles for things like flame pots, brute hitting are way too strong. purple for the drummer is too heavy. it should be a very subtle effect. Maybe a sound wave that travels from the drummer. We probably don't need a dedicated effect for enemies that get buffed, it'll be obvious from the movement pattern. I think. I feel like we can remove targeting displays for small enemies.'

**The trade-off.** A new player gets less help seeing where a blow lands. The crossbow, the horn and the charge keep more than the rest, since each decides a fight or takes a large part of a wizard's health.

**Open.** Bees have no pose before they sting (4 damage), so nothing announces it. The fire that goblin casters call up under you keeps its scorched mark: it is a spell, and Magne named only the pots and the brute.
