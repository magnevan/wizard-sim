---
status: accepted
date: 2026-12-27
topic: Enemies
---
# An old gate opens only for whoever stays by its stone

**Decision.** On some roads an old stone arch stands beside the way, its doors shut, with a walled yard behind it and a stone coffer you can see over the wall. In front of it is a waist-high stone. Nobody is there until a wizard goes up to the stone. Then gold light starts along a groove from the stone to the gate, up one side of the arch and round it, and goblins come.

- The light needs 30 s with somebody within 4.5 u of the stone. A second after the last one leaves it runs back, half as fast again as it came.
- The goblins come from another side each time, every 9 s, for as long as the groove isn't full and somebody is within 30 u of the stone.
- Full, the light flares, the doors swing in for good and nobody more comes. The coffer gives 8 coins and one provisions to whoever reaches it, and its lid slides back.
- If the whole party falls, half of the light is still there for the next try. If they walk away from it altogether, it goes out.

**Why.** The user asked for "Objectives you can't just retreat away from" (chat, 2026-12-26), said of the five fights offered "they all sound reasonable", and of the painting of this one "the scenario prototypes look good" (chat, 2026-12-27). Walking off to regenerate is allowed, but it costs the light you had. In co-op one can hold the stone while the others keep the sides clear, or take turns.

**What it costs.** It asks you to stand still, in a game that is about moving. So the place to stand is wide enough to step aside in, and a second's grace lets a knock pass.

**Rejected.**
- The gate across the road itself: on open land you would walk round it, and a road you can't use until you win isn't a choice.
- More light with more wizards at the stone: then the best play is everybody in one spot.
- Enemies by the stone stopping the light: nobody would see why it stopped.

**Open.** Whether 30 s is right for one wizard alone: a test wizard by itself, who only stands at the stone and hits back, falls several times first; two of them open it at the second try.

**Record.** `game/packages/sim/src/hold.ts` (numbers in `GATE`), the stop `hold` in `trip-stops.ts`, its ground in `tools/wilds/places.mjs`. The arch and the stone are blocks made in code (`world/old-gate.ts`), the doors and the light `view3d/old-gate.ts`. Tests: `game/packages/sim/test/no-retreat.test.ts`.
