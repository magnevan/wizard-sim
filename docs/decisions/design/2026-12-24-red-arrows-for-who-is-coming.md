---
status: accepted
date: 2026-12-24
topic: Enemies
---
# A red arrow means somebody can get to you

**Decision.** The red arrows at the edge of the screen show only enemies within 45 u of a wizard on this screen, and only those who are after somebody or have a way to that wizard on foot. One who has seen nobody yet and is shut off behind a wall gets none, and neither does one running away from the shield fight. One who is after you keeps its arrow across a wall: it may shoot over it, or be breaking your glass.

A goblin left on the wrong side when the shield fight's wall shuts gets away too. If your own glass stands in its way it beats it down in about 5 s, then runs up the log road it came by. One caught on your side of the wall has nowhere to go, so it fights on.

**Why.** In the [cold playtest](../../explorations/2026-12-24-cold-playtest-whole-opening.md) one goblin was shut in between a player's glass and the wall. The arrow pointed back at it for about 5 minutes, through the basin and the yard: "It gives a false direction whenever no other enemy is near" ([#829](https://github.com/magnevan/wizard-sim/issues/829)).

**Why 45 u.** In runs of Survive's river crossing with test wizards, every enemy off screen who was after somebody was within 50 u, nearly all within 40. So the fights we have keep the arrows they had.

**Trade-off.** A wave that sets out from further off is announced a few steps later.

**Rejected.** Only those already after somebody: the goblins round the well in the dry basin haven't seen you yet as you come down, and their arrows show where the fight is. Only a distance: a goblin behind the shut wall would still be pointed at from the bend. Removing the goblin as the wall shuts: it would vanish in view.

**How.** `game/packages/client/src/edge-marks-core.ts` (`threat`, `FAR`), `game/packages/sim/src/nav.ts` (`hasWay`); `game/packages/sim/src/flame.ts` (`scatter`, `flee`, `FLAME.breakOut`).
