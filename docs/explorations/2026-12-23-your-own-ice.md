# Your own ice

A grey test for the harbor, the opening's Cold stop, 2026-12-23. The room is `#ice` ([what is in it](../current-state/rooms.md)); nobody but scripts has played it. The harbor's story, which the user likes: a wild cold store has frozen the bay, so goblins can walk in over it. You calm the store, the ice breaks under them, and Cold, which you now have, stops the ones who climb out. Then you lay your own ice to the lamp tower.

**The question:** is laying ice under your own feet good to do, or do you stand on a floe and wait for runes?

## What was measured

Scripted wizards with real inputs. The numbers say how long things take, not whether they are fun.

**Crossing 16 u of open water, one wizard:**

| Cast | Cold's own refill | Runes full | Straight from a fight | Longest stop on the ice (from a fight) |
|---|---|---|---|---|
| Place, five circles | none | 7.4 s | 11.1 s | 4.2 s |
| Place, five circles | 0.5 runes/s | 6.3 s | 8.0 s | 0.8 s |
| Ring, five | none | 6.6 s | 10.2 s | 4.3 s |
| Ring, five | 0.5 runes/s | 4.6 s | 6.6 s | 0.9 s |
| Spray, held | either | 6.3 s | 6.3 s | 0.2 s |

The bad wait is real, but only for somebody who has just spent everything: the shared refill (0.8 runes/s) is split over every empty rune. Half a rune a second for Cold alone on top of it brings the longest stop under a second. A held spray crosses on one rune, whatever the refill.

**Friends behind.** Followers 2 to 12 u behind, and a line at 2, 4 and 6 u, never fell in: ice stays while a wizard is within 3 u and for 4 s after. The last one is over 7 to 9 s after the first cast.

**The quay, before you have Cold** (seconds to clear, health lost by each wizard):

| Wizards | Blade | Water, then blade | Fire |
|---|---|---|---|
| 1 | 55 s, 290 | 77 s, 227 | 38 s, 35 |
| 2 | 49 s, 134 | 58 s, 113 | 34 s, 90 |
| 4 | 44 s, 155 | 54 s, 153 | 35 s, 139 |

**The soaked goblins, once you have it:**

| Wizards | Blade | Cold placed, then blade | Cold ring, then blade | Fire |
|---|---|---|---|---|
| 1 | 34 s, 360 | 16 s, 118 | 16 s, 0 | 14 s, 60 |
| 2 | 27 s, 245 | 13 s, 110 | 14 s, 49 | 14 s, 133 |
| 4 | 25 s, 196 | 10 s, 35 | 16 s, 43 | 15 s, 157 |

Each script knows one trick and repeats it, and heals itself with Life when it is under 45 health, so the health lost can pass 100.

## What it says

1. **Laying ice works.** You're never stuck, and friends can follow at a walk. A sprayed path is the smoothest; circles have a rhythm.
2. **Cold is the right answer to the soaked goblins.** It halves the blade's time. Fire is about as fast, and costs a party of two or four more health.
3. **Water at the quay is a picture more than a tool.** One splash before a breath turns a crowd to statues, and it froze 61 to 83 goblins a fight. It also froze the wizards 12 to 31 times, and the fight took 9 to 22 s longer, because a frozen goblin takes no more damage than any other. As the lesson before Cold it needs a reason to want them still: something to reach or to carry while they stand there, or fewer goblins and a clearer look at the first one freezing.
4. **The refill for Cold belongs to the place, not to the game.** It does little for the second fight, where every goblin is wet and one cast stops several.

## The walk to the store

The opening's lead changed the plan on the third point the same day: the first fight isn't won by killing. Goblins keep walking in over the ice until the store's crystal is calm, and the way there is 35 u up the quay. The room plays this way now; the quay table above is from before.

From the quay's foot to a calm crystal, everybody playing the same way (seconds, health lost by each wizard, goblins that came):

| Wizards | Freeze them with Water, walk on | Just run | Fire on all of them | Blade on all of them |
|---|---|---|---|---|
| 1 | 24 s, 15, 8 | 23 s, 71, 8 | 89 s, 331, 27 | not done in 90 s |
| 2 | 23 s, 21, 11 | 24 s, 69, 11 | 63 s, 322, 26 | not done in 90 s |
| 4 | 25 s, 32, 17 | 23 s, 46, 17 | 50 s, 261, 29 | 44 s, 232, 27 |

- **Freezing is the best way through**, as quick as running for a fifth to two thirds of the health. One splash before a breath stops the whole crowd behind you, and it stays stopped.
- **Running works and hurts.** One wizard gets there with under a third of their health left.
- **Killing is clearly slow**, because more come.
- **Each wizard froze once at most.**

Three things had to change to make it so. They would be needed in the harbor too:
1. **The wind has to slow you.** A wizard walks 5.5 u/s and a goblin 3.2, so without it you're at the door in 6 s and nothing has reached you: running cost no health at all. At half pace the walk takes about 14 s.
2. **Calming has to take a while**, about 8 s from the first cast to the third. That is when the crowd catches up, and when freezing it pays.
3. **The first goblins stand along the way**, not out on the ice.

A frozen goblin stays frozen until the ice breaks. With the ordinary 4 s freeze the numbers for one wizard come out nearly the same, but each goblin freezes three or four times over; staying is there so that you can see what you've done.

## Still open

- Whether any of it is fun. A person has to walk it.
- Placing a circle at your feet chills and scratches you: a crossing costs about 10 health. That can stay as a price for haste or go.
- These numbers are from before the change to chill that is on its way (a much stronger slow, on wizards too). The walk has to be measured again with it: `walk` in `game/packages/sim/test/ice-play.ts` plays all four ways.
- With four wizards the gap between freezing and running is small: the crowd is shared, so each loses less by running.
- The breath crosses white ice as a cold blue band. It is easy to see on stone and fainter on the ice.
