---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [harvest-barn]
fights-line: A new fight indoors, in a barn whose stacks of straw burn down and are the harvest you came to save
---
# A barn whose straw burns

**Decision.** The third indoor place from the user's three paintings is a fight to rate, `harvest-barn` in `#challenge`. An open floor runs between two great doors, and on each side stand two rows of straw with narrow lanes between them. The question is: will you burn your own cover? Rules: `packages/sim/src/straw.ts`; the fight: `challenges/barn-1.ts`; its look: `packages/client/src/view3d/places/barn.ts`.

**How straw burns.** A stack is a wall to bodies and spells. Fire at it lights it, whoever throws it, and so does fire on the floor at its foot. A burning stack sets the floor round it alight, so the lane beside it is shut, and the flames creep on to the next stack. After 12 seconds it falls to ash, and where it stood is open floor. Water, Cold or Ice puts it out and keeps it wet for a while, and a wet strip of floor stops the creeping.

**What it costs.** The eight stacks are the village's harvest. With fewer than three left the fight is lost, however many enemies are dead. The sign at the top counts them and warns when losing what burns now would lose the fight.

**Why.** The user picked the paintings and then asked for all the places (2027-01-02). With nothing to lose, burning everything would be the plan: it hurts whoever is near, and it turns a place of lanes into an open floor. A price on the whole harvest, not on each stack, leaves room to burn some on purpose.

**What the scripts showed** (they don't plan where to burn, so these compare ways to play and don't say how hard it is).

| Wizard | Won | Lost by the harvest |
| --- | --- | --- |
| The player's level | 5 of 16, for 1.6 health bars | 2 |
| A level that plans better (`expert`) | 5 of 8, for 0.9 | 3 |
| The player's level, blind to the harvest (an earlier layout, without the door's leaves) | 0 of 16 | 8 |
| The same with its eyes open, on that layout | 4 of 16 | 3 |

So burning without a thought loses, and the straw alone decides neither way. Without Fire the script won none of 12 on a first version, so Fire isn't simply a mistake here. Running circles costs 0.97 health bars in ten seconds, against 0.3 to 0.45 in the fights that were no fun because of it.

**The look.** From the painting: boards with the day between them, the thatch's edge and sawn beam ends over the walls, long streaks of low sun across the floor, bound sheaves that stand and lean. It is laid by code with the game's building timber. The wall up the screen fades while a wizard is in the yard behind it. Its sun comes in by the door and seven gaps placed by hand, because the shadow map is too coarse for the thin gaps between boards.

**Rejected.**
- A price for each stack burnt: every fire would be a mistake, and there would be no choice left.
- Straw that grows back or can be moved: one more thing to watch in a fight that already has fire, lanes and two doors.
- Hay that burns away at once: the shut lane is what makes a fire worth lighting.
