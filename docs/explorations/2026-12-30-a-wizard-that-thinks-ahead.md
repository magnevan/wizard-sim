# 2026-12-30: A wizard that thinks ahead

The user, on how the scripted wizards fight: "It would be interesting to think through how feasible it would be to take this to the next level and have the wizards fight more intelligently." ... "Ultimately we want an AI that plays realistic, and not necessarily perfectly. Ideally it would also be able to emulate different skill levels." And after the first version: "We should also make them move like a mouse player, ie you can't move sideways while casting".

How to run it: `game/tools/wizard/README.md`. Why it is built this way: [the record](../decisions/code/2026-12-30-a-wizard-that-searches.md).

## In short

- **It works without rules for each enemy.** The wizard tries spells and ways to walk in a copy of the fight, looks up to three seconds ahead, and does the best.
- **Skill levels come out in order,** but `good` and `expert` are alike (numbers of 2027-01-01 [below](#beside-all-rated-fights)). They are guesses at such players, not measured from any.
- **One level is fitted to the user** (numbers from before it was [refitted on 2026-12-31](#after-fifteen-rated-fights), here and in the tables up to there)**.** Over the fights it was fitted on it loses about what he lost: 0.32 health bars a fight against 0.37.
- **It can say which of two fights is harder only when they are far apart,** and then not always ([beside all rated fights](#beside-all-rated-fights), 2027-01-01).
- **It can say what a fight asks for.** In six fights, a crowd punished it for having no big spells, and a gang in the open and six bows for having no ward ([below](#what-does-a-fight-ask-for)).
- **Casting less is safer.** The expert held to 16 spells a minute instead of 41 loses less (0.16 against 0.23) and takes longer. Held to eight attack spells like the user's, it loses almost three times as much (0.66), but not at the slow pace (0.23).
- **Storyboards show a reader what numbers don't:** that he gathers a group before he strikes, lines enemies up for a beam, and gets hurt when his ward has just run out.

## How it differs from a person

Counted the same way in eight of the user's rated fights, replayed exactly, and in five tries at each of nine fights by every level.

| Who | Won | Health bars lost | Falls | Seconds | Spells a minute | Distance to the nearest, u | Stands still |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The user | 8 of 8 | 0.37 | 0 | 40 | 12 | 5.6 | 46 % |
| `player`, fitted to him | 44 of 45 | 0.32 | 0.04 | 47 | 19 | 4.2 | 36 % |
| `expert` | 44 of 45 | 0.24 | 0.04 | 26 | 41 | 3.9 | 42 % |
| `good` | 45 of 45 | 0.36 | 0.04 | 33 | 29 | 4.0 | 37 % |
| `fair` | 34 of 45 | 1.02 | 0.56 | 65 | 21 | 4.8 | 36 % |
| `new` | 0 of 45 | 1.47 | 1.96 | 41 | 15 | 3.0 | 36 % |

- **Few big spells against many small ones.** In a fight he makes about 10 attack spells a minute of 125 damage each, on 2.5 enemies; the expert about 33 of 50, on 1.8. (These, and the next line, were counted on an earlier version of the wizard.)
- **He stays with an element.** Half of his attacks share one with the attack before, against 9 % of the expert's. Switching costs the search nothing and a person some thought.
- **He can carry a prepared spell to a good spot.** The search chooses, presses and casts, and has no such idea.
- `player` casts more often than he does and stays closer. It has his pace, not his plans.
- **The mouse matters.** In the replays he walks within a fraction of a degree of where he points, and stands still for 88 % of the time he casts. Held to one cursor, `player` went from 0.28 to 0.62 health bars lost, until it also learned to let go of a beam to dodge (0.42).

**What it may know.** Two reviews found it knew too much or too little: its feet went by where enemies truly were, its thoughts knew of later groups, and the first repair left its feet going by sights that were seconds old. The table is from after all three were mended. In between, `expert` lost from 0.24 to 0.58, so its numbers hold only for the version they were measured on.

## What of his way of playing is good

The expert with one thing changed, six tries at each of nine fights:

| Expert | Health bars lost | Seconds | Spells a minute |
| --- | --- | --- | --- |
| As it is | 0.23 | 26 | 41 |
| Pauses 3.3 s after each spell instead of 0.7 | 0.16 | 35 | 16 |
| Only eight attack spells close to the user's | 0.66 | 41 | 36 |
| Both | 0.23 | 36 | 17 |

The small repertoire costs a fast wizard a lot and a slow one little: at the user's pace, with spells like his, the expert does as well as it does with everything. Fight by fight, the slower pace saves 0.07 (95 % range 0 to 0.16), and the small repertoire alone costs 0.43 (0.27 to 0.60). The repertoire is an approximation, and says what the search loses by it, not what a person would.

## What each spell is worth to it

`expert` with one thing taken away, six tries at each of nine fights. It loses 0.23 health bars with everything.

| Without | Loses | More than with everything (95 % range) | Won |
| --- | --- | --- | --- |
| Beams, arcs, bolts and rocks sent at one enemy | 0.54 | +0.30 (0.17 to 0.44) | 50 of 54 |
| Lightning | 0.44 | +0.21 (0.07 to 0.35) | 54 |
| Cold | 0.40 | +0.17 (0.06 to 0.28) | 52 |
| Wards | 0.34 | +0.11 (-0.02 to 0.23) | 53 |
| Arcane | 0.34 | +0.11 (0.00 to 0.22) | 54 |
| Rings | 0.33 | +0.10 (-0.03 to 0.22) | 53 |
| Bursts | 0.30 | +0.07 (-0.03 to 0.18) | 54 |
| Earth | 0.30 | +0.06 (-0.05 to 0.18) | 54 |
| Fire | 0.28 | +0.05 (-0.08 to 0.18) | 54 |
| Water | 0.28 | +0.05 (-0.05 to 0.16) | 53 |
| Placed spells, Blink, walls, Life | 0.25 to 0.27 | nothing to speak of | 53 or 54 |

The table was made while a bug kept the wizard from casting auras and glyphs in a fight (it read its free Sigils as none). Mended, `expert` loses 0.21 instead of 0.23 there. Then the clearest three and Fire again, in the nine solo fights that hadn't been used, where it loses 0.15:

| Without, in nine other fights | Loses | More than with everything (95 % range) |
| --- | --- | --- |
| Beams, arcs, bolts and rocks sent at one enemy | 0.36 | +0.21 (0.09 to 0.35) |
| Cold | 0.22 | +0.07 (0.00 to 0.15) |
| Lightning | 0.20 | +0.05 (-0.02 to 0.13) |
| Fire | 0.16 | +0.01 (-0.07 to 0.08) |

- **No element is a must.** Without any one of the seven it still wins at least 52 of 54, by using the others.
- **Only sending spells at one enemy held up.** Cold and Lightning lean the same way in the new fights, but no longer clearly. Nine fights were too few to call them strong.
- **Fire can be spared** in both sets, though it is in many of the user's spells. Blink too, though it is 15 % of what the wizard casts.
- The numbers come from a fast player with every element, and it sees a spell's worth only through its own list of ideas (`mind.ts`). They say nothing about playing with two or three elements, or in company. Conjured weapons, turrets and stacked runes weren't in that list then; stacked runes still aren't.

## Which ward, which aura

These last longer than it looks ahead, so it was told what to keep up (`ward`, `aura`) and played the 18 solo fights four times each. Every aura is with a plain ward.

| `expert` keeps up | Loses | Against the plain ward alone (95 % range) |
| --- | --- | --- |
| Plain ward (Shield) | 0.21 | |
| No ward | 0.42 | +0.20 (0.09 to 0.31) |
| Stone armour (Shield + Earth) | 0.29 | +0.08 (-0.01 to 0.17) |
| Life ward | 0.41 | +0.20 (0.11 to 0.28) |
| Fire ward | 0.57 | +0.36 (0.25 to 0.47) |
| Plain ward and **Haste** (Sigil alone) | 0.11 | -0.10 (-0.15 to -0.06) |
| ... and the Cold aura | 0.21 | 0.00 (-0.08 to 0.08) |
| ... and Regeneration, Bulldoze, Fire, Opening or Lightning | 0.25 to 0.29 | +0.04 to +0.08, each within luck |

- **Haste is the one aura that pays.** It halves what `expert` loses, and it loses less in 16 of 18 fights. `player` gains too: 0.26 against 0.37 (-0.12, range -0.19 to -0.04), less in 14 of 18. It costs no rune, while the others spend runes that could have been an attack. It does take the one Binding a wizard has in these fights, so no glyph or stone armour beside it. With the rule that queued runes come back in a fight, it holds: 0.13 against 0.25 (-0.12, range -0.21 to -0.05).
- **The plain ward does more than any other here, and most for the slower player:** without one `player` loses 0.79 instead of 0.37 and wins 64 of 72.
- **Elemental wards can't be judged on these fights.** Next to nothing in them deals an element, so a Fire ward spends a Fire rune and Concentration, which Blink and walls also need, and leaves the wizard without a plain one. That may be why it does worse than no ward at all; not checked.
- Before a fight the wizard still opens with one of three auras at random unless told, never Haste.

## Is Haste too strong?

The user, on the table above: "We can probably consider nerfing haste a bit. The dimensions im thinking about would be along the lines of speed increase and/or concentration cost. But I don't want to over pivot either. Auras have a benefit that you can pre-cast them sometimes and avoid the rune cost. Haste also won't scale in the game, but auras can be way stronger with more runes".

The same 18 fights, four tries each, always with a plain ward, with runes that come back in a fight. The Concentration cost was a trial that isn't in the tool: a lump off the bar when Haste is cast.

| Haste | `expert` loses | `player` loses |
| --- | --- | --- |
| None | 0.25 | 0.37 |
| 2 times speed, as in the game | 0.13 | 0.26 |
| 1.75 | 0.16 | |
| 1.5 | 0.13 | 0.27 |
| 1.25 | 0.22 | |
| 2, for 25 Concentration | 0.13 | |
| 2, for 50 Concentration | 0.20 | 0.25 |

- **1.5 protects as well as 2.** Between 1.5 and 1.25 most of it goes. 1.25 is the only one clearly worse than 2 for `expert` on any count (+0.10, range 0.03 to 0.17), with 50 Concentration near it (+0.07, 0.01 to 0.14). `player` doesn't feel either change it was tried on.
- **Three-rune auras didn't catch up.** With three runes of each element, enemies 2.5 times as tough, and the aura cast before the fight with time to get its runes back, `expert` loses 0.47 without an aura, 0.21 with Haste, 0.41 to 0.56 with three runes of Cold, Lightning, Fire or Life. Fire ends fights sooner (35 s against 46). The wizard doesn't know to stay close for an aura, so they may be worth more than this. By a slip in the tool, all of these runs also had three Bindings and a Concentration bar of 75, with and without an aura alike.

Then the other things a Sigil can hold, each made at the start and again when it is gone. The wizard has one Binding here. It has learned blows, weapons, turrets and Fire, Cold and Lightning glyphs since the tables above, so "nothing" is a little different from before.

| `expert` spends its Sigil on | Loses | Against nothing kept up (95 % range) |
| --- | --- | --- |
| Nothing kept up (a glyph now and then) | 0.28 | |
| **Haste** | 0.14 | -0.14 (-0.22 to -0.07) |
| Lightning turret | 0.24 | -0.04 (-0.11 to 0.02) |
| Any of seven weapons | 0.25 to 0.33 | -0.03 to +0.05, each within luck |
| Arcane turret | 0.30 | +0.01 (-0.07 to 0.09) |
| Fire turret | 0.36 | +0.08 (-0.01 to 0.17) |
| Cold turret | 0.39 | +0.11 (0.03 to 0.19) |

The table above is from the tool as it was before the fix below. Its top again, eight tries a fight, after a fix (the wizard stood still when the last enemy was out of sight; now it goes and finds them). The ranges here draw the 18 fights again too, not only the tries:

| Kept up | `expert` loses | Against nothing | `player` loses | Against nothing |
| --- | --- | --- | --- | --- |
| Nothing | 0.30 | | 0.39 | |
| **Haste** | 0.13 | -0.16 (-0.26 to -0.08) | 0.26 | -0.13 (-0.20 to -0.07) |
| Lightning turret | 0.25 | -0.05 (-0.13 to 0.02) | 0.32 | -0.07 (-0.14 to 0.00) |

- **It has competition here and still wins.** Haste helps both wizards, in nearly every fight; a Lightning turret gives a third to a half as much, and that could still be luck. But this wizard has seven full elements to cast from, and a weapon is the cheap option for whoever runs short of runes. Weapons will also get a big refactor soon, so the user stopped that line here ("You don't have to do weapons yet"), and the numbers for them won't last. It also fights alone, with nobody else to keep enemies near a turret.
- **Haste stays as it is for now.** Offered a cost of 50 Concentration to try in the game, the user said: "No let's leave it for now".

**What the 18 solo fights lack:** undead, cultists, fire pots, a beekeeper, and any shaman but the Life one. Goblins, archers and brutes make up most of them.

## Finding out what works

The search knows every enemy at first sight, since it tries things on it in the copy. `green` makes it wrong at first about what each spell does to each kind of enemy, always the same way, and half as wrong after one cast. `--again 4` lets the same player go at a fight four times and keep what it found out. Nine fights, five players:

| Level, `green` | First two goes | Last two | Change (95 % range) |
| --- | --- | --- | --- |
| `good`, 0.6 | 0.69 | 0.51 | -0.18 (-0.28 to -0.08) |
| `good`, none | 0.36 | 0.35 | -0.01 (-0.07 to 0.04) |
| `fair`, 0.6 | 1.11 | 1.20 | +0.09 (-0.06 to 0.25) |
| `fair`, 1.2 | 1.30 | 1.18 | -0.12 (-0.24 to 0.00) |
| `fair`, none | 1.05 | 0.96 | -0.09 (-0.20 to 0.02) |

So `good` gets better with practice. For `fair` nothing shows beyond what it gains by chance without `green`. The levels leave it off until a beginner's fights show how wrong a person is.

## Where his regen goes to waste

The user guessed that repeating an element wastes regen while it comes back. It doesn't: regen is one pot shared by the pools that aren't full, so a single missing rune gets all of it. It stands still only when nothing can take it. Over the 318 s of combat in his eight fights that was 29 % of the time, about 55 runes (6 % for `expert`, one try at each):

- 16 % with nothing queued and every pool full, mostly while walking.
- 13 % with a spell queued. Queued runes don't come back until they are cast, so with the other pools full a prepared spell stops the regen. He had one queued 16 % of the time.

So the rule that keeps a queue from holding extra runes also charges for preparing a spell and looking for a spot. Put to the user, who chose a third way: [in a fight, queued runes come back](https://github.com/magnevan/wizard-sim/pull/1286). The numbers on this page are from before that change, but for those under "Is Haste too strong?" and one on Haste above it.

## Does it know which fights are hard?

1 means it puts the fights in the user's order, 0 that it knows nothing (rank correlation).

| Against | Fights | `player` | `expert` | Old script `person` |
| --- | --- | --- | --- | --- |
| How hard he rated them | 9, fitted on | 0.79 | 0.43 | 0.42 |
| Health he lost | 9, fitted on | 0.47 | 0.00 | 0.23 |
| Health he lost | 6 road packs, not fitted on | 0.66 | 0.60 | 0.77 |

The old script was itself built from those six packs, so the last row favours it. The version before this one had 0.51, 0.07 and 0.37 for `player` with nearly the same average, so these numbers mostly show how little nine fights can tell. The user has one try at each fight, and a second could change the order. On the six packs `player` loses 0.29 on average, the old script 0.36 and the user 0.37, but a knight with eleven skeletons beats it in 4 of 10, where he lost 0.18.

### After fifteen rated fights

2026-12-31. `player` now Blinks as far as he does and dislikes small spells (`leap`, `room`, `big`, a longer `pause`). Fitted on how he plays, not on how he rated: his five plays against four or more tries at each of the same fights.

| | He | Before | Now |
| --- | --- | --- | --- |
| Blinks a fight, and how far | 1.8, 15 u | 0.7, 5 u | 2.7, 16 u |
| Attack spells a minute, and runes in one | 10, 2.3 | 17, 1.4 | 14, 1.7 |
| Distance to the nearest enemy, median | 6.8 u | 4.3 u | 5.0 u |
| Health bars lost, all fifteen fights | 0.41 | 0.29 | 0.32 |
| Pairs in his order of hard, of fun (0.5 is chance) | | 0.56, 0.48 | 0.48, 0.51 |

It fights more as he does, and orders his fights no better: with eight tries at each, both are at chance. The largest misses are the crowd on the turf (he: 1 for hard, 0.07 bars lost; it: 0.89), which he clears with one burst, and two stones on the field (he: 4 and 1.34 bars, his first rated fight; it: 0.13). His ratings also come from two sittings with other rules and more practice between them, and one rating a fight.

### Room behind it

2027-01-01. The user watched it win and lose three small fights: "They look oddly human, but it also looks like he sort of "panics" and gets stuck in a corner when he loses", and "I don't think i would lose these". It was so: its feet look about a second ahead, and nothing told it that a wall at its back is bad. In two of the three losses it ended running to and fro along the edge with half of the ways out shut. `player` now minds that (`pinned`), by how many of eight ways out are shut within 6 u while an enemy is within 14 u.

| `player`, 32 tries each | Won before | Won now |
| --- | --- | --- |
| Bones all round | 16 | 24 |
| Two knights and their bows | 17 | 24 |
| Five bows | 30 | 32 |
| A goblin crowd, step 3 | 18 | 26 |
| Health bars lost in a fight, mean | 1.06 | 0.93 |

Minding it nearly twice as much (1 for 0.6) gave 96 wins of 128 instead of 106. On the nine fights rated first it loses 0.21 health bars now and 0.30 before, where he lost 0.48, much of it in his very first rated fight: so it still makes those fights look easier than they were for him, and the hard ones harder. Results from before this date are with the older wizard.

### Beside all rated fights

2027-01-01. The user: "It could be to speed it up in simulations, or maybe be able to consider longer time horizons. There might also be more advanced strategies we could employ like some sort of longer time horizon planning, better scoring etc. I'm not really sure, ultimately we just want the AI to be close to the behavior of players at a few different levels, so that it can reasonably accurately judge difficulty".

All 32 of their rated fights were replayed on the builds they were played on, without a single difference, and set beside eight tries of `player` at each of the same 28 fights, by today's rules (`node tools/wizard/like.mjs`). 15 fights were used to change it, 13 were only looked at afterwards. Lost is in health bars, a fall counted as one more.

| | He | Before | Now | He | Before | Now |
| --- | --- | --- | --- | --- | --- | --- |
| | **15 fitted to** | | | **13 kept aside** | | |
| Lost and falls | 0.82 | 1.17 | 0.91 | 0.80 | 1.34 | 1.13 |
| Off him, fight by fight | | 0.86 | 0.42 | | 1.17 | 0.69 |
| In his order of hard (1: the same) | 0.79 | 0.30 | 0.62 | 0.36 | 0.17 | 0.30 |
| Pairs he rated two or more apart, right (0.5 is chance) | 0.97 | 0.57 | 0.80 | 0.88 | 0.48 | 0.76 |
| Enemies within 6 u, mean | 1.5 | 2.4 | 1.6 | 1.6 | 3.2 | 2.0 |

"He" in the two rows on order is how well his own losses follow his own ratings: more than that can't be asked of a script.

- **Crowds were the largest miss.** In six fights against many he lost 0.9, it lost 2.1. It took a kill now over its health later, and let four enemies or more stand round it. Minding each of them (`mob`), with big bursts to cast and a ward that counts (`guard`), brought it to 1.4.
- **Then it was too good against bows.** His losses to archers were about six times its own. It saw every arrow in the copy and stepped aside. Now it never notices nine in ten (`overlook`).
- **It no longer copies which spells he likes.** It used to think of his favourites more often, from a count in his replays. The user: "I don't necessarily want it to emulate my behavior with specific spells too closely btw. It would be frail if we rebalanced spells, for example. And it doesn't let us identify other combos that could be strong". Without the count it is as close as with it (0.42 against 0.48 on the fitted fights, 0.69 against 0.75 on the others), and spreads its casts over more spells. What it can think of is still a list of some seventy ways to cast, written by hand in `ideas()`.
- **Looking further doesn't help** (measured with that count still in). On the 15 fights it is off by 0.62 looking 2 s ahead, 0.46 at 3 s and 0.39 at 5 s, and puts 0.75, 0.86 and 0.80 of the clear pairs right. Between 3 and 5 s that is within luck, and 5 s costs half as much time again.
- **It isn't slow.** A fight takes 2 to 13 s of one core, several times faster than it is played, and 120 fights two and a half minutes on four cores. The time is spread over the sim's own rules; nothing in the profile takes more than 7 %.
- **The other levels have the plans of `player` now,** with quicker or slower hands and eyes. Before, `best` lost more than `good`. Eight of the fitted fights, four tries each (eight for `player`): `best` 0.16 (won 30 of 30), `expert` 0.40 (31 of 32), `good` 0.45 (32 of 32), `player` 0.61, `fair` 1.58 (24 of 32), `new` 3.22 (2 of 32). `best` used to cast whatever it could and run out of runes; it now pauses like `expert`. In two more tries, of two fights, it shot at goblins who hadn't noticed it from too far off, over and over, and the fight never began.
- **Still wrong:** it loses 2.8 where a stone has to be held and he lost 0.2, and 2.3 against 0.5 where that stone is under volleys. It attacks 11 times a minute for his 8, with smaller spells, and Blinks more. In small fights he prepared for, it loses a third of what he did (two stones, a quiet camp).
- **How far to trust it:** one rating a fight, one player, most fights played once, and steps of the same kind of fight on both sides of the split. On the fights kept aside it orders clear pairs better than chance, no more. Good for comparing two versions of a fight and for finding fights far too hard or easy, not for a number.

## What does a fight ask for?

Better than asking how hard a fight is: take a tool away and see in which fights it is missed. Then two runs of the same wizard are compared, so what it does unlike a person is in both. One flaw is left: when it thinks ahead, it still imagines casting the banned spells later on, so it may walk into what it can't get out of, and a missing tool can look more needed than it is. Health bars lost, a fall counted as one more, `player`, eight tries, the error of the mean in brackets:

| Fight | Everything | No ward | No Blink | No bursts, rings or placed spells |
| --- | --- | --- | --- | --- |
| A gang on the turf | 0.18 (0.04) | **0.87 (0.27)** | 0.16 (0.02) | 0.22 (0.03) |
| Thorns at your back | 0.66 (0.27) | 0.48 (0.26) | 0.65 (0.27) | 1.17 (0.35) |
| Six bows on the turf | 0.11 (0.03) | **0.48 (0.08)** | 0.24 (0.04) | **0.32 (0.05)** |
| Six bows among stones | 0.14 (0.03) | **0.40 (0.06)** | 0.16 (0.03) | **0.42 (0.07)** |
| A crowd on the turf | 1.27 (0.41) | 1.14 (0.29) | 1.13 (0.40) | **2.86 (0.40)** |
| A gap in the rocks | 0.55 (0.22) | 0.90 (0.29) | 0.33 (0.05) | **2.38 (0.49)** |

- Both crowds ask for a big spell, both fights with bows for a ward and a big spell, and the gang on the turf for the ward. The same gang with thorns at your back shows nothing: its tries differ too much.
- No need for a Blink can be measured in any of the six, except a little against the bows on the turf. This fits what he said of the gap: the plan worked, but he didn't need it. It doesn't show what Blink is worth to him, who relies on it more.
- A fight that asks for nothing in particular can be found this way before anybody plays it, and so can six fights in a row that ask for the same thing.

To run it: `--set '{"ban":["ward"]}'`, `'{"ban":["blink"]}'` and `'{"ban":["burst","ring","place"]}'`.

## Do storyboards help an agent read a fight?

One fresh agent got three pairs of fights (the user's and the expert's) as [storyboards](../../game/tools/fights/README.md), another the same films as a written log of each spell. Both had the same questions and weren't told who was who; they had seen the user's own words on how he plays, so it wasn't quite blind.

- **Only the storyboards showed** that he waits for groups to come together before one big spell, that he runs until enemies stand in a line, and that his ward had ended when the two worst hits came (checked in the replays). The log's reader wrote that he had no ward at all.
- **Both** found the worst moments, the best moves, and told the user from the program each time. That was easy: the program opens every fight with the same aura, and lets go of spells half cast.
- **The storyboards' reader was wrong once:** it wrote that he kept shooting at a shield. The replay shows 44 shards breaking on a stretch of wall between the two, very likely one of those nobody could see in that fight (gone since). The wall is in the drawing; what stopped a spell isn't.
- **Neither** can see miscasts or intentions. A storyboard doesn't show an enemy's wind-up, so not whether a blow could have been dodged.
- **Cost** was alike: 113,000 tokens against 91,000.

## What to do with it

- Use it beside the old scripts on a new fight: they are quick and fit for wide sweeps, this one shows whether a fight can be played well, and by whom. Don't read a fight's difficulty off either.
- Tried and left out: ideas that carry a ready spell for 0.75 or 1.5 s, for a group to gather or line up. It took them for 2 % of its spells and lost no less (0.27 against 0.24 for `expert`, 0.42 against 0.32 for `player`); looking five seconds ahead didn't change that. These two ideas didn't help this search; that doesn't show that gathering a group, as the user does, isn't worth it.
- Recordings of other people, above all of a beginner, would turn the general levels from guesses into measurements.
