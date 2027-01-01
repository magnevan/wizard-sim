---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# A Blink to charge with: its elements go off where you land, harder the farther you came

**A trial, off by default.** Today the elements in a Blink go off on the spot you left (Life's heal lands with you), at 0.8 of their Area cast. With the trial on:

- **`blinkCharge`** (try 2): they go off where you land. Up to 6 u (`blinkChargeNear`) at 0.8 as now, then more for every unit, up to 2 times their Area cast at 20 u (`blinkChargeFar`). One Fire rune does 14 damage from 5 u, 23 from 12 u and 35 from 20 u; a goblin has 30. The ring is as wide as always and doesn't hurt you, but Lightning in standing water does, as it does from an Area cast. The farther you came, the more dust it throws up (not Earth's quake). Life's heal stays at 0.8 from any distance: a stronger one would pay whoever flees.
- **`blinkBack`** (try 10): Concentration back for each enemy the ring hits (brambles, straw and whoever else doesn't fight don't count), up to what the Blink cost. A Blink without elements, or one that hits nobody, pays in full.
- **`blinkLock`** (try 1): for each enemy hit you can't Blink again for a second, 4 s at most (`blinkLockMax`). Walking, wards and everything else stay free. While a grabber holds you the lock doesn't count, since a Blink is the way out of its claws.

The lock shows in two places. The Shield key turns red and counts the seconds. And as soon as you queue Shield, a red plate beside your runes says how long there is no Blink, so you know before you click.

A [slow for as long as the lock lasts](2027-01-01-slow-after-a-charge.md) is a trial of its own.

It is a choice in the fights to rate ("Charging Blinks", with the trials of [price and walls](2026-12-31-a-blink-priced-by-distance.md)) and part of ["Side by side"](2026-12-31-changes-tried-together.md), without the walls.

**Why.** The user: "Charging into battle for a big payoff is kind of cool, and we could also think of distance to enemies as a resource that we're expending by charging into battle." And: "One awkward point is that blink costs concentration, which is exactly the defense we need when we're up front" (chat, 2026-12-31). So whoever charges gets back what a ward needs, and whoever flees doesn't. The lock is the user's idea: "maybe a blink that gives you concentration could "root" you proportionally, preventing more teleports". Without it a charge that hits four pays for itself, and jumping in and out would beat staying.

**Costs.**
- Blink gets three more rules. They are easier to feel than to explain, but it's a lot for one spell.
- A chaser at your heels no longer walks into what you leave behind: with the trial on, a Blink away with Fire in it does nothing to them.
- A single rune from far off kills small goblins. That's the payoff, and it may be too much.
- With walls and big enemies stopping Blinks too, a brute in front of a gang stops the charge.

**Rejected.**
- A wider ring: the Lightning ring's drawing takes its size from the runes, so it would show a smaller one than it hits.
- A lock that goes by the Concentration given back: what you get is cut off at the price, so a short hop into a crowd would lock for less than a long one.
- A greyed out Shield key: wards and walls still work.

**Also.** A Blink refused for Concentration, for something in its way or for the lock no longer suggests Space beside the runes ([a cast that does nothing answers](2026-12-25-a-cast-that-does-nothing-answers.md)).

**Record.** `blinkCharged` in `game/packages/sim/src/effects.ts`, `release` and `blinkLocked` in `cast.ts`; in the client `blinkArea` (`view3d/fx/from-sim.ts`), `painted-hud.ts` and `self-marks.ts`. Tests: "the trial of a Blink to charge with" in `structures.test.ts`, `blink.test.ts`.
