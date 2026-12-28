---
status: accepted
date: 2026-12-28
topic: Sim and determinism
---
# Friendly fire is three knobs: damage, push and control

**Context.** Magne wondered about "a tunable slider, so we can test variations in multiplayer. Maybe some separate sliders for damage and effects. Not sure if we should have a common effects slider, or break that up" (project chat, 2026-12-28). How much of it the game should have is still his to decide; the knobs start at 1, so nothing changes until one is turned.

**Decision.** `FRIENDLY` in `game/packages/sim/src/config.ts` holds three shares, read through `friendShare` (`friendly.ts`), which gives them for one of the party hitting another and 1 for everybody else, yourself included.

- `damage`: health, and all that is worked out from damage: burning, the wear on a friend's wards, guards and devices, Arcane's disruption. A ward or stone armour still meets the hit at its full size, so how much of a shove it stops doesn't change with this knob.
- `push`: every shove, from Water, Earth, weapon blows and guards.
- `control`: how fast chill and soak build up, the chance of a stun or a knockdown, how long a javelin pins. What does land lasts as long as ever.

**Why.** Effects split in two because they feel different to the friend who is hit: a shove moves you and leaves you playing, control takes your turn away. One slider couldn't try "you can still be knocked about, but never frozen". A knob per status would be six or more, too many to compare in an evening.

**Rejected.**
- One effects slider: see above.
- A knob per element or status: more than anybody can try; a status that stands out can still get its own later.
- Scaling control's length as well as its build-up: half would then count twice.
- Including the ground (fire, ice, puddles, rain): the floor doesn't know who made it, and spell shaping leaves it out too. So a fire patch burns a friend with all three at 0.

**Consequences.** They travel with a match like every other knob, so turning one online turns it for everyone. Code that hurts, shoves or holds a body outside `applyHit` has to ask `friendShare` itself; `test/friendly.test.ts` casts the elements every way at 0 and fails on what still gets through. Help that hits bring (Water on a burning friend, Fire on a frozen one), heals, a deliberate Dispel or Siphon, and hits on a friend's barrier are not scaled.
