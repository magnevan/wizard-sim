---
status: accepted
date: 2026-12-26
topic: Enemies
---
# The bolt carrier's bow turns on its post, and past that he heaves the barrow round

**Decision.** The bow turns up to 35° to either side of the barrow, at 0.16 turns a second, while the barrow stands still, and shoots from there. For a wizard past that he lifts the barrow by its handles and shoves it round on its wheel, at 0.13 turns a second, until they are straight ahead. Meanwhile the bow comes straight as fast as the barrow comes round under it, he can't shoot, and his reloading waits. The wheel stays where it is and he goes round it.

**Why.** The user (chat, 2026-12-26): "I think we could improve it by letting him aim freely within a certain cone (the ballista is mounted on the cart on a pivot), and then outside of that cone there is a more dedicated rotation animation. It looks unnatural that the cart just pivots around the goblin". It also gives a wizard something to read: a barrow being heaved round is a safe moment to come close.

**What it costs.** Who runs round him keeps him heaving, so alone he is weaker than before against somebody who never stops. Standing in front of him, he is quicker on target.

**Rejected.**
- Heaving on while he reloads: it had him crank with his hands on the handles.
- The bow turning while he heaves: his hands can't be on both.

**Record.** `game/packages/sim/src/enemies.ts` (`manBow`, `heave`), numbers `JOBS.great*` in config.ts; the clips are mixed by angle in `game/packages/client/src/view3d/bodies-track.ts` (`jobMove`). Try it at `?room=foes&at=bolt`.
