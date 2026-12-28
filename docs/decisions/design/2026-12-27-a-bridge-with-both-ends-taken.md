---
status: accepted
date: 2026-12-27
topic: Enemies
---
# Halfway over a bridge, goblins come from both ends

**Decision.** On a wide land one of the road's own bridges may be a trap. It is empty, with goblins' stakes on the banks at both ends. When a wizard is within 4 u of its middle, a shieldbearer, two swarmers and an archer come from each end at once. 14 s later a brute's group comes from one end, and 12 s after that a grabber's from the other. The bridge is won when all of them are down.

- Nothing new holds you there: the bridge's rails do. (The water did too, until [it could be waded](2026-12-28-wade-and-freeze.md): a Blink over the rails now drops you in the river.) There is no way round a shield on a bridge, which there is everywhere else.
- Blink past one group works. It costs Concentration, and puts all of them in front of you instead of on both sides.

**Why.** The user asked for "scenarios where you get surrounded" and enemies that make it hard to run (chat, 2026-12-26), and said of the five fights offered, this one among them, "they all sound reasonable" (chat, 2026-12-27).

**What it costs.** It can only be where a road crosses water, so the small roads never have it. And shields that can't be flanked favour area spells and Earth over sprays; two wizards back to back do best.

**Rejected.**
- Goblins hiding under the bridge: it would hide who is coming, and the fright works once.
- A gate or barricade that drops behind you: the ring of stones does that already.

**Open.** Whether bridges without the fight should have stakes too, now and then, so the stakes don't give it away.

**Record.** The stop `bridge` in `game/packages/sim/src/trip-stops.ts`; which bridge, in `tools/wilds/region-scene.mjs`; its ground in `tools/wilds/places.mjs`. Tests: `game/packages/sim/test/no-retreat.test.ts`.
