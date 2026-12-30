---
status: accepted
date: 2026-12-28
topic: Enemies
---
# The necromancer at the old stones is fought in three rounds

**Changed** on 2026-12-30: how many knights come, when a round is whole again, a last round in two lots and what he does alone ([record](2026-12-30-the-necromancer-mends-his-knights.md)).

**Decision.** At the ring of old stones the necromancer can't be hurt while any of his dead stands: the wound runs out along the green line to the nearest of them, and that one takes it. Fell them all and he is open for six seconds, or until he has lost his share for that round. Then he calls the next, and says so.

1. Those who stand round him with two guards at the way in, and after them the dead who climb out of the graves. When they have fallen: "Next page. Sir Edric. Sir Osmund. Up you get."
2. Two dead knights. When they have fallen: "Everybody, then. From the top."
3. Everybody once more, out of the graves. When they have fallen: "No. Somebody always goes before me. Always." There isn't ([why he says it](2026-12-29-afraid-of-dying.md)). He has only his own magic left, and stays open.

Each friend adds to every round. Walk away, all of you, and after six seconds the round is whole again: those who fell get up, as many as there were, and the wounded mend. That goes for the last round too, even when he already stands alone. What he himself has lost stays lost. So nothing is won by regenerating out of sight.

A blow at him shows as a violet pulse that runs out along the line and into the one who takes it.

The ring he stands in is about 30 m across (it was 21): one large space that fills the screen from its middle, all six graves inside it, stones with gaps to walk through, the tallest by the doorway in the north and only stumps to the south.

The necromancer in the besieged village is as he was: his calls grow until he falls.

**Why.** The user, on [the story he belongs to](https://claude.ai/artifact/LbihDr1vkZpTeN6aiCodYJ) (chat, 2026-12-28): "We probably want the necromancer to be a big fight, he needs some protection so he can't be taken down very quickly". On the fight in rounds, with his book as what he reads the names from: "Sounds good!" (chat, 2026-12-28). On Astra's painting of the fight, over the old ring: "Except the stone circle probably needs to be larger in the first one" (chat, 2026-12-28); the size and the gaps are ours. The violet pulse comes from that painting. He stands still, so anyone with a long reach could fell him from outside the ring; now his own dead are the shield, and hitting him still does something you can see.

**What it costs.** A wizard who pushes straight at him gets nothing for it while the dead stand. The wound seen running along the line has to teach that, as nothing on screen says it.

**Measured.** Scripted wizards, alone and with one rune of each kind, beat him in about two minutes in the larger ring when they stayed close (6 of 6). Those who kept their distance never did. They aren't players, so this says only that it can be done.

**Rejected.**
- Low kerb stones in the gaps of the larger ring, as the old one had: a dead knight stood behind them for good, and so the round never ended.
- A plain ward round him: one more thing to break, and it says nothing about who he is.
- Letting him call without end here too: with his dead as his shield he could never be reached.

**Changes** the necromancer at the stones in [some fights can't be left](2026-12-27-fights-you-cant-leave.md).

**Record.** `Stop.warded` in `game/packages/sim/src/trip-stops.ts`, `tickWarded` in `trip.ts`, the lines in `client/src/view3d/bonds.ts`. Tests: `game/packages/sim/test/no-retreat.test.ts`.
