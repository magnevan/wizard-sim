---
status: accepted
date: 2026-12-28
topic: Enemies
---
# The necromancer at the old stones is fought in three rounds

**Decision.** At the ring of old stones the necromancer can't be hurt while any of his dead stands: the wound runs out along the green line to the nearest of them, and that one takes it. Fell them all and he is open for six seconds, or until he has lost his share for that round. Then he calls the next, and says so.

1. Those who stand round him with two guards at the way in, and after them the dead who climb out of the graves. When they have fallen: "Next page. Sir Edric. Sir Osmund. Up you get."
2. Two dead knights. When they have fallen: "Everybody, then. From the top."
3. Everybody once more, out of the graves. When they have fallen: "No. There's always another page." There isn't. He has only his own magic left, and stays open.

Each friend adds to every round. Walk away, all of you, and those of the round who fell get up again, one lot every six seconds, so that nothing is won by regenerating out of sight.

The necromancer in the besieged village is as he was: his calls grow until he falls.

**Why.** The user, on [the story he belongs to](https://claude.ai/artifact/LbihDr1vkZpTeN6aiCodYJ) (chat, 2026-12-28): "We probably want the necromancer to be a big fight, he needs some protection so he can't be taken down very quickly". On the fight in rounds, with his book as what he reads the names from: "Sounds good!" (chat, 2026-12-28). He stands still, so anyone with a long reach could fell him from outside the ring; now his own dead are the shield, and hitting him still does something you can see.

**What it costs.** A wizard who pushes straight at him gets nothing for it while the dead stand. The wound seen running along the line has to teach that, as nothing on screen says it.

**Measured.** Scripted wizards, alone and with one rune of each kind, beat him in about 100 to 200 s when they stayed close, 3 of 4 times each way of playing. Those who kept their distance never did. They aren't players, so this says only that it can be done.

**Rejected.**
- A plain ward round him: one more thing to break, and it says nothing about who he is.
- Letting him call without end here too: with his dead as his shield he could never be reached.

**Changes** the necromancer at the stones in [some fights can't be left](2026-12-27-fights-you-cant-leave.md).

**Record.** `Stop.warded` in `game/packages/sim/src/trip-stops.ts`, `tickWarded` in `trip.ts`, the lines in `client/src/view3d/bonds.ts`. Tests: `game/packages/sim/test/no-retreat.test.ts`.
