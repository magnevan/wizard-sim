---
status: accepted
date: 2026-12-27
topic: Enemies
---
# A ring of old stones closes behind you, and Blink doesn't cross it

**Decision.** On some roads a ring of 14 old stones stands across the way, 44 u from side to side: wider than the screen. It is open and empty until a wizard comes within 7 u of its middle. Then the dead come up all round, and thorns grow from stone to stone, first on the far side and last, 3 s later, behind whoever walked in. A second and a third wave follow, and the last rises once more.

- Nobody walks through the thorns, and Blink stops short of them (the spark guard's hop too).
- Fire burns a way out: about 3 s of a three-rune spray for a gap as wide as two wizards. After 12 s it has grown shut again. Other spells cut through too, but slower.
- Beaten, the dead lie down and all the thorns wither at once. If the whole party falls, the ring opens and is quiet again until somebody walks in. It also opens once the last of the dead stand outside it, so nobody is shut in with nobody to fight.

**Why.** The user asked for "scenarios where you get surrounded (may need to reduce blink range)" (chat, 2026-12-26), said of the five fights offered "they all sound reasonable", and of the painting of this one: "The thorns ring should probably be far larger though" (chat, 2026-12-27). Large, it is a place to fight in and not a cage: there is room to back off inside it, but the dead are on every side.

**What it costs.** Blink has one place where it doesn't do what it does everywhere else. Without that it would answer the whole fight in one cast. A shorter Blink everywhere would have weakened it in every ordinary fight to mend this one.

**Rejected.**
- Thorns that hurt whoever touches them: in a crowd nobody sees what did it.
- Thorns that can't be broken: then whoever has no way to win can only fall.

**Open.** Whether friends who stay outside should be let in: today they burn their own way.

**Record.** `game/packages/sim/src/thorns.ts` (numbers in `THORNS`), the stop `stones` in `trip-stops.ts`, its ground in `tools/wilds/places.mjs`. The thorns are the living hedge of Earth and Life, owned by nobody (`WILD`). Tests: `game/packages/sim/test/no-retreat.test.ts`.
