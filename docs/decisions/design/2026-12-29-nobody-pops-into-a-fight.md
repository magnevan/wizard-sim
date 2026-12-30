---
status: accepted
date: 2026-12-29
topic: Enemies
fights: [war drum, drummer]
fights-line: Those a war drum calls come in from off the screen
---
# Nobody appears on anybody's screen

**Decision.** Whoever comes into a fight comes in past the edge of every player's screen: those a runner fetches, those who follow a while later or close the way out, those who come again and again, and those a war drum or a horn calls. The fallen look on too, so their screen counts. How far a screen reaches is one number for all of them (`SCREEN` in `sim/src/config.ts`): 26 u to each side, 20 u up and down. Bees from their hive and the dead from their graves still come up where you can see it, because that is how they come.

**Why.** The user after an evening with a friend: "Spawning waves should come from futher out so no player sees them pop in (or comes out of houses and stuff like that)" (2026-12-28). Until now each of those had its own distance, about 24 u from the nearest wizard, which is on the screen of somebody who stands to the side of it, and the drum's looked at one player only.

**What it costs.** They walk longer, up to about 12 s from where they come in, so a wave is a little later than it was. With friends far apart there is less ground that nobody sees, and they come from further still.

**Rejected.** Out of houses: only some lands have one near a fight, and a goblin out of a villager's door says something about that house. It can come back for the places where it makes sense.

**Record.** Checked on 19 lands with two wizards at every stop: 716 came in, none of them in view. How they find their way from there: [the code record](../code/2026-12-29-help-finds-the-fight.md).
