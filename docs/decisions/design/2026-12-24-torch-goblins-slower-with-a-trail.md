---
status: accepted
date: 2026-12-24
topic: Enemies
---
# Goblins with torches are slower, move in ways of their own, and trail fire

**Decision.**
- **Slower.** They walk at a plain goblin's pace and run at about four fifths of a wizard's, so you can catch one. Before, one that ran for a fire was faster than you. Their steps are longer too, so the legs go round about half as fast.
- **Moves of their own.** They creep up on you bent low with the torch held out. They run upright with it raised, and round a fire every other one skips. Standing at a fire they hop with both arms up, then swing the torch round. With nobody to go for they look round by its light. Blows and falls are still the band's.
- **A trail of fire.** A running one leaves small licks of flame and sparks in the air behind its torch, for about half a second. It is only to be seen: it burns nobody and lights nothing, so none of it comes down to the ground, where fire hurts. It is smaller than a bale's flames, so that a goblin running round one doesn't get lost in the fire. It goes out with the torch.

**Why.** The user after playing (2026-12-24): "The goblins with the torches also look a bit wrong, like they don't have enough unique animations, their movement is too fast. Maybe there should be some trail of fire behind them".

**Rejected.** A wider ring round the bale, to stand clear of its flames: at half a unit further out a splash of Water on the bale no longer reaches them all, and a party's spray took up to a quarter longer to clear the yard. Turning back before the yard's low wall, which hides one now and then: it made spray slower too. A trail of burning ground that hurts: a dozen of them run about in the yard at once, and it would be a floor of fire you can't read. The user can still ask to try it.

**Measured.** The burning yard takes about as long as before ([the table](2026-12-24-goblins-with-something-to-do.md)).

**Record.** `torchbearer` in `sim/src/archetypes.ts`, `view3d/torchbearers.ts`; the moves are Meshy library clips, listed in `tools/sprites-3d/README.md`. What they are: [goblins with torches](2026-12-23-goblins-with-torches.md).
