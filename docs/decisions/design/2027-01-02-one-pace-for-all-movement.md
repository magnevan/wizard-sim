---
status: proposed
date: 2027-01-02
topic: Balance and tuning
---
# One number for how fast everybody moves

**Trial, off by default.** `body.pace` in the Tune panel (F2) multiplies all movement, yours and the enemies' alike: 1 is today's game, 0.8 a fifth slower. It goes on top of the other trials, "New combat" included, and in a match the tuning goes to every page. The user decides on a value, or that it stays at 1.

| Follows the number | Keeps its speed |
|---|---|
| Walks and runs, of wizards, enemies, bosses, friends and guides | Your spells, and everything they throw or shove |
| Charges, leaps and grabs: they reach as far and take longer | Blinks, hops, a sword's step in and a fencer's sidestep |
| Enemies' arrows, bolts, pots, stones and thrown goblins: as far, in more time | Knockback, and how long a grabber holds you (so it drags you less far) |
| How fast an enemy turns, behind a shield or to aim a great bow | Wind-ups, a brute's shockwave, rune regen, every other clock |

**Why.** The user (chat, 2027-01-02): "I wonder if we should build a general movement multiplier in the game. I'm considering just tweaking everything to be a little slower to give more time to think about placements." And: "there's a lot of little things that change on balance when everything is slower, but archers, charging units and stuff like that get stronger".

Archers do, if their arrows keep their speed. A scripted runner who sees each shot or charge a quarter of a second late and steps off its line, on open ground against one kind of enemy, under New combat; health lost in 10 s (10 runs of 60 s, standard error about 2):

| | Today | 0.8, arrows as fast as today | 0.8, arrows slowed too |
|---|---|---|---|
| Archers | 17 | 35 | 19 |
| Cult bruisers | 52 | 47 | 47 |
| Dead knights | 46 | 49 | 49 |
| Skeletons | 44 | 44 | 44 |
| Goblins | 117 | 121 | 121 |

Those who charge stay about as dangerous, since the charge slows with them. At 0.65 it is much the same (archers 21, knights 52), but brutes come out harder (8 instead of 3).

In whole fights the scripted wizard at the user's level wins as often: 44 of 64 tries at 0.8 as at 1, with 0.79 and 0.75 health bars lost (eight fights, eight tries each, New combat). The fight of archers alone went from 2 wins of 8 to none, too few tries to tell.

Regen and wind-ups keep their time, so at a slower pace you have more runes and more warning for each step anybody takes. That is the extra time to think.

**Rejected.**
- Slowing the whole game: spells and casting would feel sluggish as well, and nothing would change between you and them.
- Arrows at full speed: see archers above.
- Longer wind-ups too: fights come out easier than today (archers 10, goblins 107).
- A list of slower speeds per enemy, as in [the slower trial of 2026-12-31](2026-12-31-two-trials-with-less-mobility.md): every new enemy would need its own, and balance drifts.

**Not slowed.** Carts, floes, waves and other things that move without legs, leaps and walks that a story times (the pike's leap, the Cook's climb), and enemies' spells from a staff or the ground.

What runs on a clock gets tighter for a slower wizard, such as the roof that comes down behind you in the falling mine.
