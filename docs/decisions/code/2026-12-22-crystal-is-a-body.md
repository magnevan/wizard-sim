---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The dead crystal is a body in its stone, so that any Fire cast lights it

**Context.** [One Fire cast lights the battery's crystal](../design/2026-12-22-crystal-bursts.md): stream, ring, placed fire or a Fire blade, from any side.

**Decision.** While it waits for Fire the crystal is an enemy body, archetype `crystal`: passive, rooted, hung (nobody walks into it), and `onlyFire`, so every other element passes with no effect. The battery watches for Fire's touch on it, and takes the body away.

- `inStone`: it stands inside the well's stone. Wall collision leaves it alone (it was pushed out to the south, where only casts from there reached it), and a cast's line of sight is taken to its edge, not its middle (`effects.ts` clearTo).
- What the fight left burning at its foot is put out as it starts to take Fire, or a goblin's old fire would light it before the sergeant has said why.
- It is 2.8 u round, so its edge stands clear of the stone in the battery's own room too, where the stone is bigger.
- `crystalState(w)` says what it is doing, for the picture: failing (from the moment you arrive), burst, dead or relit, and how far along. All of it follows from `battery.flow`, `wellT` and the step, so nothing more is kept.
- The burst, the landing of Fire and the glass all run off two clocks, `wellT[1]` and `wellT[2]`. Whether anybody can be hurt (`Mode.unhurt`) follows from the first.
- The person who leads west is a body of the gate's, handed from `battery-guard.ts` to the guides (`letGo`), not a second one of the same face. They wait only for wizards within `LEAD.west` of the way, so a friend who joined late at the start doesn't hold up the end.
- The view turns to the crystal in the breath before the burst (`battery-lead.ts`), on the client only.
- Prompts for a Fire stream show the button held: a tap shorter than 9 ticks casts nothing, in every room.

**Rejected.** A check of its own for each kind of Fire cast near the crystal: a second set of hit rules that would drift from the real ones. A bigger body outside the stone: it would stand in the way.

**Consequences.** Both battery hash trails moved: the steps after the lesson are new. No other mode's did.
