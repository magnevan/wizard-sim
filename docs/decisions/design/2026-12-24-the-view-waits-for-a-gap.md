---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The view never goes to look at something while a goblin is about to hit somebody

**Context.** At a few places in the opening the view goes once to what matters: the harbor from its stair, the quarry's hammer, the ring off its track, the wide portal. In [the cold playtest](../../explorations/2026-12-24-cold-playtest-whole-opening.md) it left players in the middle of a fight. The choices are the builder's, from the opening lead's brief; the user can turn them round.

**Decision.**
- **It waits for a gap of about two seconds**: no enemy after one of the wizards there could reach them in that time, and nothing thrown is on its way to them. If no gap comes within ten seconds it lets it be, for good.
- **Only the view waits.** The hammer pounds meanwhile. What the ring's court has to show waits with the view, and is played without it if no gap came: the sergeant shoves and the shaman hauls his portal open all the same.
- **The look at the hammer is cut short** if somebody is about to be hit in it: the view turns back at once.
- **The view going out as the ring rises is left as it was.** It answers the party's own third blow, and they stay in the picture.

**Why.** A look is there to help. One that costs you a blow you couldn't see teaches you to dread the next.

**Trade-offs.** A party that brings a fight along may never get the look, and has to find the hammer or the ring by itself. Both are large, and the sergeant keeps working at the ring.

**Rejected.** Holding the goblins still during a look: they would have to stop in the middle of a swing. A key to skip it: one more thing to learn for four moments.

**State.** `sim/src/gap.ts` (`LOOKS`, `hitSoon`). For the harbor, the hammer and the ring the sim decides, so that everybody's view goes at the same time. The wide portal's look has always been each screen's own, so there each screen waits for a gap round its own wizards.

**Record.** [The hammer](2026-12-24-the-quarrys-hammer.md), [the ring](2026-12-24-the-ring-off-its-track.md), [the last fight](2026-12-24-the-last-fight.md).
