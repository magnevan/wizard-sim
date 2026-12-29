---
status: accepted
date: 2026-12-29
topic: Enemies
---
# The dead climb out of the ground before they come at you

The user, on the necromancer's pauses with his magic in them: "I'd probably add a little animation for the dead rising too. It's a little too sudden that they just start running at you" (chat, 2026-12-29). They approved the clip the same day.

**Decision.**

- **What you see.** The earth heaves, somebody comes up through it lying down, gets to their feet, and leaves a ring of clods that sinks away.
- **It is time, not only a picture.** For one and a half seconds, a little more for each after the first, they do nothing. You can hit them meanwhile: whoever stands ready where the ground breaks is rewarded for it.
- **Wherever the dead of a road or a wide land come up out of the ground,** not only at the necromancer's stones: the same sudden start was in every fight whose crews rise (`rises` in `trip-stops.ts`). The plain-block trial of the barrow (`#barrow`) spawns its dead its own way and doesn't have it yet. Shades gather out of the dark instead, and keep doing so.
- **Frozen or killed on the way up,** they come up to lie on the ground, so nobody is left standing in ice under it.
- **Built on being knocked down.** The sim has them down for that long, which already stops an enemy from acting; that they come from below is only drawn. **Rejected:** a state of its own, which every rule about who can act would have had to learn.

Code: `CLIMBS` in `game/packages/sim/src/trip.ts`, `game/packages/client/src/view3d/dead-rise.ts`.
