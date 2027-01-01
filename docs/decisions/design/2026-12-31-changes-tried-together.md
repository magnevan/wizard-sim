---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# Changes to try together on a co-op evening, on one button

**A set, off by default.** The Tune panel (F2) has a page "Try together" with sets of changes, each turned on and off as one. In a match the host turns a set on for everybody, before the match or in the middle of it, in any room. The first is **Side by side**:

- **No friendly fire** (`friendly.damage`, `push` and `control` at 0). Fire and ice on the ground still hurt a friend, and rain soaks and can freeze them. *(Since 2027-01-01 this is [how the game is](2027-01-01-no-friendly-fire.md), and no longer part of the set.)*
- **Long Blinks cost more** (`casting.blinkPerU` 2.5, [the trial](2026-12-31-a-blink-priced-by-distance.md)).
- **A Blink to charge with** (`casting.blinkCharge` 2, `blinkBack` 10, `blinkLock` 1, [the trial](2026-12-31-a-blink-to-charge-with.md)): its elements go off where you land, harder the farther you came, and each enemy they hit gives Concentration back and keeps you from the next Blink for a second.
- **More enemies for each friend on the roads, and sturdier big ones** (`party.crowd` 0.4 and `party.health` 0.75, [the knobs](2026-12-31-more-enemies-for-a-friend.md)).
- **A tide stone for everybody** (`tide.on` 1, [the trial](2026-12-31-the-tide-stone.md)): each turns it on for themselves, to hurt less and control more with Water and Cold.

Each knob of the set stands below its button, so one can be turned further or put back by itself. The normal game doesn't change. The user decides what stays.

**Why.** The user wants co-op to have room for roles ([the measurements](../../explorations/2026-12-31-room-for-roles-in-co-op.md)) and first got the advice to try one change at a time. "Co-op sessions are a little rare, so i can't just change one variable at a time. I think I'll want the blink change in there too" (chat, 2026-12-31).

**Costs.**
- Several changes at once can't be told apart afterwards. What to compare is how close the two stand and how much they help each other, and what the players say.
- No friendly fire goes against pillar 3 of the [vision](../../vision.md). If it stays, the pillar is rewritten.
- Turning a set off puts its knobs at the game's own values, also one the host had tuned before.
- A set is ordinary tuning. Turned on before a match it is kept in the browser until turned off outside one; turned on or off during a match it lasts for that match.

**Rejected.**
- The fights room's switch (`trial-rules.ts`) let into matches: it holds the player's own tuning aside and hands it back as a match starts, for one player comparing the same fight. A co-op evening is any room, and tuning already goes from the host to everybody, in step.
- A slower pace in the same set: it touches every enemy, so it would drown what the others do.

**Record.** `game/packages/client/src/tune/sets.ts`, the page in `tune-panel.ts`. Two pages in one match: step 2d of `game/scripts/net-e2e.mjs`.
