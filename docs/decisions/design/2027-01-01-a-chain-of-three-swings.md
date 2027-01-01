---
status: proposed
date: 2027-01-01
topic: Weapons and guards
fights: [weapons]
---
# Swings chain: a cut, a cut back, a heavier finisher

**A trial, off by default** (`FRONT.chain`), part of ["Runes built into the sword"](2027-01-01-runes-through-the-weapon.md) in the fights room, alone or with New combat. The sword and the maul only.

- **Nothing to learn.** Each click that comes while the last blow is still fresh is the next of three, then it begins again. It waits for 0.6 s after you are free to strike. A spell in between doesn't break it, and the time stands still while you cast. A Heavy, a spin, a stun or a new weapon starts it over.
- **The first two** are as strong as a blow was. The sword cuts one way and then back the other way, the maul comes down and then goes across.
- **The third** comes down from overhead. It hits for 1.6 times as much, spends 1.6 times as much of the weapon's runes, and throws farther. It winds up for nearly twice as long and leaves you open a third longer, so there's a reason to stay for it and a reason to leave before it.
- **Each sounds its own way.** The cut back is higher and the finisher deeper, over the takes that were there, and two hits in a row never have the same pitch.

**Why.** The user, on the clips with the heavier hits: "Looks and sound decent. But i wonder if we need to make a "combo" system? Repeating the exact same swing looks a bit wrong and sounds repetitive" (chat, 2027-01-01). Runes and gestures already ask enough of the fingers, so the chain asks for none.

**Costs.** Whoever swings all the time does about a tenth more harm. The finisher's wind-up is a moment in which to be hit, and a click too many starts one you may not want. The third blow's place isn't shown on the screen, only on the body.

**Rejected.** Combinations of buttons, as above. New clips for the sword: the wizard's own cut played backwards, and the smash turned to the front, read well enough at the game's distance. A new list in the sim's state for the place in the chain: it would change the fingerprint of every recorded fight, so it shares `linkT`, which only the healing hands use.

**Record.** `CHAIN` in `game/packages/sim/src/config.ts`, `chainAt` and `chainOn` in `hands.ts`; in the client the `chain` lists in `art/live-pose.ts`, `CHOP` in `view3d/fx/weapons.ts`, `CHAINED_RATE` in `audio/recipes.ts`. Tests: "a chain of swings" in `front-line.test.ts`.
