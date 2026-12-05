---
status: accepted
date: 2026-12-04
topic: 3D view
---
# The Fire and Frost discharges: Discharge's bolts drawn in the Flame and Frost arcs' looks

**Context.** Lightning's ring carrying Fire or Cold (the Fire discharge, the Frost discharge) drew as the plain Lightning discharge: `lightning.ts` skipped every zap whose look wasn't Lightning unless it was a held arc or a strike, and the stand-ins drew the bolts to bodies as flat ribbons. The user, 2026-12-04: do the discharge "the same way" as the Fire and Frost strikes, which hand the strike's own lines to the arcs' looks.

**Decision.**
- The discharge's cast record keeps the carried look (`sp.look`) when a look is registered with `LightningFx.carry()`, and its zaps to bodies pass the shape filter.
- Each bolt to a body is a `snap` handed to the look as an `ArcHop`: the same ends, stagger (`uKJitter`), fade (`uKSnapFade`) and lines (`boltStrands`, not held) as Lightning's own, so the carried discharge has Lightning's shape and beat and the look draws the bolt and what it leaves.
- The short floor bolts round the caster go to the look as chain links (`fromStaff: false`, `link: 1`, `linkStrands`), so each look draws them plainer than a bolt from the staff, as it does down a chain.
- A carried discharge leaves no Lightning scorch or violet flash: the look leaves its own marks, as for the arcs and strikes.
- `standins.ts` steps aside for Fire and Cold zaps of a discharge as it does for the arc's.

**Rejected.** A new ring look for each element (a fire wave or a frost blast under the discharge): the user asked for the strike's approach, and the bolts are what the discharge is.
