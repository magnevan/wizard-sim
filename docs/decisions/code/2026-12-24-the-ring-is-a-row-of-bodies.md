---
status: accepted
date: 2026-12-24
topic: Sim and determinism
---
# The loose ring is a row of bodies only Earth moves, and its swing is drawn from the clock

**Context.** Every form of a spell has to find the armillary's loose ring, tell Earth from the rest, and be stopped by it. The sim has no moving scenery and bodies have no height.

**Decision.** `sim/src/court-ring.ts`, as a wrapper round the opening's mode:

- **The low end is four still bodies** (`ARCH.ring`, `onlyEarth`), as a portal is a row of `onlyArcane` ones. Every form finds bodies already. `hit` hands whatever strikes one to `meetRing`, which counts a step or notes a glance and takes no health. A bare blade has no payload and is handed over by `Mode.struck`, and stone raised under the ring by `raiseAtRing`, since a wall hits nobody. The row is laid again if something clears it away (the F3 panel's button).
- **Nothing stays on it**: it doesn't burn, chill or get wet, so fire on the floor puts no health bar on it. A turret and a shield's orbs pick it only with Earth in them, and lightning doesn't jump to it.
- **State is a few numbers** (`RS`): the phase, steps, and ticks since a blow, a glance and the first sight. The ring's swing, the sparks and the camera are all worked out from those (`view3d/court-ring.ts`, `view3d/ring-look.ts`), so a rollback needs nothing undone.
- **The model is one piece**, placed by code on the armillary's middle and not by the kit scene, because the armillary has to be whole until the harbor is over. It carries its own way home (`home`, `homeTurn`), and the armillary's outermost ring, which is the same one, is hidden while it hangs.

**For the last fight.** `courtFought(w)` is true from the end of the first sight until the court is won, near the armillary. While it is, whoever goes down there sinks and is healed by this fight's rules. The battery's own restart gives way to it in `tickDowned`; any later fight in the opening needs the same line there, or its fallen are set back at the battery. `LOOSE.first` and `LOOSE.wide` are the two portals, with how many each lets through.

**Rejected.** A wall for the low end: each form meets walls its own way. Hit points with resistance to everything but Earth: the number of blows would follow the runes.
