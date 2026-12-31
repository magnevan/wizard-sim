---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# A slider for how many enemies a friend brings

**A knob, off in the normal game.** `party.crowd` (F2, "Playing together") is the enemies each friend brings to a stop on the roads and in the land stories, as a share of those the stop has for one wizard. At 0 a friend brings what they always did: one round of the stop's `more` list, two or three enemies. It is 0.75 in the set **Side by side** ([changes to try together](2026-12-31-changes-tried-together.md)): six more where eight wait for one.

- They come from the stop's own `more` list, gone through again, so they are its kinds of enemy. Where the road allows it they come up it a few seconds into the fight, as that list always has.
- Counted from those who wait there for one wizard. Whoever the stop sends later, as the dead that rise in a barrow, isn't counted, since all the extra ones come at once. All friends together bring 30 at most.
- A share that comes to fewer than the list's round changes nothing.
- Easy fights and lost ones still make the next stops a round bigger or smaller, on top.
- Not changed: enemies' health and damage, the shadow town, the chiefs and other fights with their own number for a friend, and Survive (a quarter more for each wizard).

**Why.** The user asked how fights scale in co-op. Against the same enemies each of two wizards loses a third of what one alone does, and about three more for every four evens it out ([what a friend is worth](../../explorations/2026-12-29-what-a-friend-is-worth.md)). The roads give about a sixth more enemy health. With friendly fire off two wizards are stronger still. The user has not decided anything about the normal game.

**Measured** on ten stops of the land stories, 8 tries each, with the simple scripted wizard and friendly fire off (`game/tools/wizard/stops.probe.ts`):

| Who | Health bars lost, each | Won | Lasted |
| --- | --- | --- | --- |
| One wizard | 0.57 | 84 % | 55 s |
| Two, as the game is | 0.26 | 95 % | 45 s |
| Two, `party.crowd` 0.5 | 0.33 | 92 % | 50 s |
| Two, 0.75 | 0.42 | 93 % | 50 s |

At 0.75 a fight for two is still easier than for one, so it is a start and not the end of the scale.

**Cost.** A second wizard who is new meets a much bigger crowd. Many enemies up the road at once can pin the party from two sides.

**Rejected.** More health or harder blows for each friend: sturdier enemies mostly made the fight longer, and harder blows cost half the solo price (same page).
