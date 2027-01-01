---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [light-to-light]
fights-line: New fight, a push along the road with lights that bring runes back faster for a while
---
# From light to light: a push along a road

**Decision.** From light to light goes 165 u along the road to a stone that has to be held for 25 s.
- **Regen:** 0.7 of the usual by itself. A small light makes it twice the usual for 10 s, a great one four times for 15 s. Whoever takes one, it is for the whole party; a small one is left lying while a great one still shines. A ring round the wizard shows how long it lasts.
- **The safe way and the risky one:** the five small lights lie on the road, some 30 u apart. The three great ones lie off it, each with four or five guards who keep to their place until somebody comes near.
- **What drives you on:** nothing that kills. A group comes every 22 s, the later ones larger, unless nine or more are after you already, and with the slow regen your runes run dry while they pile up. Others meet you as you get on.
- **The stone at the end** is there so that running past everybody isn't all there is to it: whoever was left standing on the way has caught up by then.

**Why.** The user on Empty hands in the ring (2027-01-01): "some sort of long fight with constant pressure being applied. Maybe one where you keep moving forward towards a goal." ... "these "regeneration pickups" you get that boost your regen for some time. You keep having to move (and maybe take risks) to pick these up" ... "safer paths with your base (or reduced) regen, or more risky paths with more rewards". Runes of one element dropped on the ground were "very annoying more than fun", so a light is for all elements.

**What was measured.** Scripted wizards, eight tries each.

| Level | How | Won | Time of the wins |
| --- | --- | --- | --- |
| Expert | clears the road from light to light | 5 (the other 3 unfinished after 5 minutes) | 194 to 272 s |
| Expert | runs for the lights and the stone past everybody | 5 | 119 to 197 s |
| Player | clears the road | 0 | |

With an earlier version, going only for the small lights won 3 of 12 and going for the great ones too 4 of 12: no clear difference, so neither is the one right way.

**Rejected.**
- Something unbeatable behind you: the user was asked and hasn't answered. This version goes without.
- A group every 9 to 15 s: it punished whoever fought. Running past won 5 of 10 and clearing 1 of 10 with one every 15 s and 30 s at the stone.

**Open.** Whether the great lights are worth their guards to a player, whether running past is too good, and whether something should follow you.

**Record.** `game/packages/sim/src/challenges/rules-3.ts`, `tickPush` and `pushSends` in `twists.ts`, `pushOn` in `challenge.ts`, drawn in `game/packages/client/src/view3d/twists.ts`.
