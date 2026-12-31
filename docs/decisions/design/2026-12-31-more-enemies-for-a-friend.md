---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# Sliders for what a friend brings: more enemies, and sturdier big ones

**Two knobs, off in the normal game.** `party.crowd` (F2, "Playing together") is the enemies each friend brings to a stop on the roads and in the land stories, as a share of those the stop has for one wizard. At 0 a friend brings what they always did: one round of the stop's `more` list, two or three enemies. `party.health` is the health that the big enemies (100 and up of their own: shieldbearers, brutes, knights) and the leaders have on top for each friend, as a share of their own. In the set **Side by side** ([changes to try together](2026-12-31-changes-tried-together.md)) they are 0.4 and 0.75: four more where ten wait for one, and a shieldbearer nearly twice as sturdy.

- They come from the stop's own `more` list, gone through again, so they are its kinds of enemy. Where the road allows it they come up it a few seconds into the fight, as that list always has.
- Counted from those who wait there for one wizard. Whoever the stop sends later, as the dead that rise in a barrow, isn't counted, since most of the extra ones come up the road at once. All friends together bring 30 at most.
- A share that comes to fewer than the list's round changes nothing.
- Easy fights and lost ones still make the next stops a round bigger or smaller, on top.
- Not changed: enemies' damage, the small ones' health, the shadow town, the chiefs and other fights with their own number for a friend, and Survive (a quarter more for each wizard).

**Why.** The user asked how fights scale in co-op. Against the same enemies each of two wizards loses a third of what one alone does, and about three more for every four evens it out ([what a friend is worth](../../explorations/2026-12-29-what-a-friend-is-worth.md)). The roads give about a sixth more enemy health. With friendly fire off two wizards are stronger still. 

On how to scale, the user: "the right answer would be some combo of more enemies, more life... Maybe more damage? Purely scaling enemies is tricky because with AOE there's diminishing returns. Scaling damage is a little fraught because defenses don't really scale" (chat, 2026-12-31). So the small ones grow in number and the big ones in health. The user has not decided anything about the normal game.

**Measured** on ten stops of the land stories, 8 tries each, with the simple scripted wizard and friendly fire off (`game/tools/wizard/stops.probe.ts`):

| Who | Health bars lost, each | Won | Lasted |
| --- | --- | --- | --- |
| One wizard | 0.57 | 84 % | 55 s |
| Two, as the game is | 0.25 | 95 % | 44 s |
| Two, 0.75 more enemies | 0.38 | 94 % | 48 s |
| Two, 0.75 more health on the big ones | 0.27 | 94 % | 48 s |
| Two, 0.4 more enemies and 0.75 more health | 0.37 | 89 % | 57 s |
| Two, 0.5 of each | 0.38 | 85 % | 58 s |

More health on the big ones alone hardly costs a pair anything. With it, half as many extra enemies press as hard as all of them would, in a fight that lasts longer. Every one of these is still easier for two than for one, so they are a start and not the end of the scale. Differences under a tenth say little, and the scripts don't throw area spells at crowds as well as people do.

**Cost.** A second wizard who is new meets a much bigger crowd. Many enemies up the road at once can pin the party from two sides.

**Rejected.** Harder blows for each friend: a wizard's defences don't grow with the party. More health on everybody: it mostly made the fight longer (same page), and small enemies who don't fall take away the fun of a crowd.
