---
status: proposed
date: 2027-01-01
topic: Balance and tuning
---
# The new combat rules on one switch, and six fights to play them in

**Decision.** For the user to try, off in the normal game. **New combat** turns on together:

- [Small ones](2027-01-01-goblins-who-surround-you.md) and [archers](2027-01-01-archers-read-a-circle.md) surround you, and the [big ones join in](2027-01-01-charges-that-turn-after-you.md) with the charge that turns after you, for half the harm.
- [Long Blinks cost more](2026-12-31-a-blink-priced-by-distance.md), and rock, walls and big enemies stop them.
- [A Blink to charge with](2026-12-31-a-blink-to-charge-with.md), with [a slow while its lock lasts](2027-01-01-slow-after-a-charge.md), 0.7 times your walk.
- [Casters with one job each](2027-01-01-casters-in-new-combat.md), added later the same day; the numbers below are from before.
- [Extra Cold makes the slow last longer](2027-01-01-extra-cold-lasts-longer.md), added after the casters.

It is in two places: a rule to pick in the fights to rate, and a button on the Tune panel's "Try together" page, for any room and for friends. There it can be on beside ["Side by side"](2026-12-31-changes-tried-together.md): what both turn, they turn alike, and turning one off leaves the other whole.

**The next play session** stands on top of the fights room's list: six fights, each begun by these rules, and after each the room offers the next. They were picked to differ from each other:

| Fight | What it asks |
|---|---|
| A gang on the turf | a small mixed group, to get used to the rules |
| A goblin crowd, step 3 | getting out of a ring, or never being in one |
| Bones all round | skeletons who leap, from every side at once |
| Two knights and their bows | the big ones' charge, with two stones in the way |
| Hold the stone | staying in one place |
| From light to light | a long push along a road |

The link for the session also turns on the [Flame sword trial](../../explorations/2026-12-27-flame-sword.md) (`?sword=1#challenge`), which is no knob and so isn't part of the switch: a match's recording says it was on, a rating doesn't. Charging in needs something to do once you are there.

**Why.** The user: "I don't know if I want to go and test lots of little tactical things individually when I'm thinking about a larger overhaul where many decisions affect each other", and "my play testing ability is more limited than my ability to review work in other ways [...] So i prefer to work on multiple things at a time, and then maximize what we can get out of a play session" (chat, 2027-01-01). Enemies who surround you and a dearer Blink only make fights harder, and a Blink to charge with only makes them easier, so one alone says little.

A [scripted wizard](../../explorations/2026-12-30-a-wizard-that-thinks-ahead.md) shows that the set is hard but can be won (wins of 8, by these rules, with today's in brackets):

| Fight | At the user's level | A better player |
|---|---|---|
| A gang on the turf | 8 (8) | 8 (8) |
| A goblin crowd, step 3 | 5 (8) | 8 (8) |
| Bones all round | 5 (6) | 7 (8) |
| Two knights and their bows | 3 (6) | 8 (8) |
| Hold the stone | 1 (4) | 8 (8) |
| From light to light | 0 (0) | 0 (2) |

It never charges with a Blink, and the last fight is longer than the 180 s it is given; the better one almost never falls in it. So the numbers are on the dark side. If it is too hard in the hands, archers who spread round you (`hunt.ring`) go first.

**Costs.** Several changes at once can't be told apart by a rating. What to ask is whether more than one way to fight works, and which part got in the way.

**Rejected.**
- *Half speed after a charge*, as in the older trial: with these enemies backing out then cost a scripted front-liner with a healer more than staying (26 against 21 of 100 health in 5 s, sturdier enemies), and without a slow it stayed the cheap choice (8 against 15). At 0.7 the two come near each other (17 against 19). If the big ones are made to run faster, check this again.
- *The same fights by today's rules too*, to compare: twice the playing, and the fights are meant to change along with the wizard.

**Record.** `NEW_COMBAT` in `game/packages/client/src/tune/sets.ts`, `new-combat-casters` in `trial-rules.ts` (`new-combat` without the casters and the longer chill), `fight-session.ts`.
