---
status: proposed
date: 2027-01-01
topic: Balance and tuning
---
# A slow after a charging Blink: half speed until you can Blink again

**A trial, off by default.** It adds to [a Blink to charge with](2026-12-31-a-blink-to-charge-with.md): for as long as the lock keeps you from the next Blink (a second for each enemy hit, 4 at most) you walk at half speed (`blinkLockPace` 0.5; 1 is off). Haste (and Survive's Quickstep) doesn't help meanwhile, for walking; it still speeds up your casts.

A red plate at your feet says "Slow, no Blink 3 s" from the moment you land, also with nothing queued, and the Shield key counts as before.

It is a choice of its own in the fights to rate ("Charging Blinks, then slow"). "Charging Blinks" and "Side by side" stay without it, so the two can be compared by hand first.

**Why.** The user, on [three scripted co-op clips](https://magnevan.github.io/wizard-sim/clips/#202612312315-side-by-side): "the charging in looks very cool. The backing out looks a little exploitative… it's possible we have to add a slow or something" (chat, 2026-12-31). In those clips the front-liner never Blinks out, so the lock does nothing to them: they walk away. Scripted fights say the same, as far as scripts can: a front-liner with a healer, 12 tries a fight, health of 100 lost in the 5 s after a charge, or until the next one (about one in three of those who walk out charges again sooner). *Goblins*: nine of the fights to rate; the script charges at three or more together. *Sturdier*: seven fights with skeletons, dead knights, cultists and brutes, five of them made for this test; it charges at two or more, so compare down a column rather than across the two kinds.

| | Goblins: walks straight out | Goblins: keeps fighting up close | Sturdier: walks straight out | Sturdier: keeps fighting up close |
|---|---|---|---|---|
| Lock only | 9 | 13 | 8 | 15 |
| Half speed while it lasts | 16 | 20 | 24 | 20 |

- With the lock alone, walking out costs less than staying, most clearly against the sturdier ones, and who walks out charges more often: 3.5 times a fight against 1.8 (3.1 against 1.9 with goblins).
- The slow turns that round against the sturdier ones. Against goblins it costs who stays as much as who leaves.
- A charge that kills everybody near it costs 1 to 3 to walk out of in the goblin fights, slow or not. That is about one in five.
- "Small ones surround you" (`hunt.block` 12) doesn't do the slow's job: with the lock alone walking out costs 10 against goblins and 6 against the sturdier ones.

**With everybody round you.** The same fights with small ones, archers and big ones who surround you (the trial of PR 1362: `hunt.block` 12, `round` and `ring` 1, `big` 2.5, `bend` 25, the big ones' charge half as hard), and big enemies stopping a Blink. Walks straight out, then keeps fighting up close; 8 tries a fight against goblins, 12 against the sturdier ones:

| | Goblins | Sturdier |
|---|---|---|
| Lock only | 6, 9 | 8, 15 |
| 0.7 times speed | 11, 14 | 16, 19 |
| Half speed | 16, 13 | 26, 21 |

- Being surrounded doesn't do the slow's job either. At 0.7 leaving costs about what staying does against the sturdier ones; at half speed it is the worse choice. So 0.7 is what we suggest for rules that go together with these.
- When dead knights and bruisers ran at 6 u/s, faster than you walk, and hit as hard as today, leaving cost 14 and staying 17 with the lock alone. At that pace leaving them costs nearly what staying does without a slow; goblins it doesn't change.
- Big enemies who stop a Blink left a way out: in about 1,100 samples (six a second) with enemies on all sides of the front-liner, a free place to land was always within 12 u. Whether the wizard could Blink at all is another matter: Concentration was short in about a quarter of them, and the lock was on in about 3 of 10.

*Corrected on 2027-01-01.* The first table here counted missiles and burning and left out every blow up close (a blow's event names the enemy in `by`, not in `src`), so its numbers were too low.

**Costs.**
- It costs whoever stays among them too, and staying is what a charge is for. That's the reason to feel it before it goes into a co-op evening.
- It may be too hard against dead knights: who walks away slowly from three of them and six skeletons lost 54 of 100 in 5 s (13 charges).
- Up to 4 s of slow feet right after the best moment of the spell.
- One more rule on a spell that got three.

**Rejected.**
- Half speed for 1.5 s only: in the goblin fights leaving cost hardly more than with the lock alone (by the first count, without blows up close; not run again). 0.7 times speed was rejected on that count too. It wasn't run again by these rules alone, but does better with everybody round you (above).
- Less Concentration back: with half of it charges came as often, with none about 15 % fewer, and leaving cost the same (by that first count too).
- Letting Haste add up with it: 2 times half is your usual speed, so a Haste before the charge would undo the slow.

**Record.** `blinkSlowed` in `game/packages/sim/src/cast.ts`, used in `step.ts`; `slowed` in the client's `hud-core.ts` and `self-marks.ts`. Tests: "with the slow on" in `structures.test.ts`, "a lock that slows you too" in `blink.test.ts`.
