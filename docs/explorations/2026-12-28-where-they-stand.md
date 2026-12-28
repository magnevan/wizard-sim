# 2026-12-28: Where they stand

The user, on [what each role brings](2026-12-28-what-each-role-brings.md): "I don't see any notes on positioning, but it's very important." He named enemies on several sides, a corridor with enemies at both ends, ranged enemies together or spread out, and crowds whose challenge "is not linear by their size". His goal for all of it: "Real Difficulty / Perceived Difficulty = 1".

**To play it:** `?room=foes&at=ahead`, or "New enemies" on the start page from "Ten enemies, all from one side". Five stages: ten from one side, the same ten all round you, six archers together, the same six spread out, and two dozen goblins.

**To see it:** the [fight storyboards](https://claude.ai/artifact/Jar6dg6buTcAFSFH6HdfFE), his own idea, draw a fight spell by spell. The tool is `game/tools/fights/`.

## In short

- **Enemies at both ends of a corridor cost about twice as much as all of them at one end,** and seven times as much with archers and goblins together.
- **A corridor with everybody at one end is easier than open ground against goblins, and two to three and a half times as hard against archers alone, shields with archers, or brutes.** Goblins come bunched and you can back off. Arrows leave you no room to turn, and nobody walks round a brute.
- **Four archers a burst can take together are nearly free. A few steps apart they cost ten times as much,** and six archers twice as much.
- **Four times the goblins cost two and a half times the health.** A big crowd is a cheap way to let the player feel powerful, as he says.
- **Counting heads says nothing about how hard a pack is.** That is where real and perceived difficulty are likely to part.

## How it was measured

The [pack bench](2026-12-28-what-each-role-brings.md#the-bench), 0.5 runes a second, 10 fights for each number, in healths lost (1.0 is a whole health bar). The scripted wizard is new in one way: it now drops a burst wherever two or more stand within its reach, aimed at where they will be. The first row starts 7 to 12 u off, and a large crowd stands in rows behind it. Numbers differ by about 0.1 to 0.2 between runs, and those with brutes by up to 1.

## Sides, and corridors

| Pack | Open: one side | two sides | all round | Corridor 6 u wide: one end | both ends |
| --- | --- | --- | --- | --- | --- |
| 8 goblins | 0.29 | 0.60 | 0.57 | 0.16 | 0.66 |
| 16 goblins | 0.47 | 0.79 | 0.72 | 0.29 | 0.68 |
| 4 archers | 0.39 | 0.46 | 0.78 | 1.35 | 1.67 |
| 4 archers, 6 goblins | 0.75 | 1.64 | 2.17 | 0.46 | 3.22 |
| 2 shields, 2 archers, 4 goblins | 0.70 | 1.07 | 1.84 | 1.67 | 3.14 |
| 4 grabbers, 4 goblins | 0.39 | 0.50 | 0.60 | 0.43 | 0.62 |
| 2 brutes, 4 goblins | 3.08 | 1.93 | 4.03 | 6.14 | 6.34 |

The corridor was measured again (16 fights each) after [archers stopped aiming through walls](../decisions/code/2026-12-28-aim-ahead-by-the-walk-they-get.md). Until then they missed whoever walked against a wall, and four archers at one end seemed to cost 0.11.

1. **Sides matter most to mixed packs.** Two sides cost 1.4 times one side on average, all round 1.9 times. Archers with goblins go from 0.75 to 2.17, because there is no longer a direction to walk that leaves both behind.
2. **Brutes make a corridor deadly by themselves.** On open ground you walk round them. Here even one end is enough, so a brute in a narrow place needs no second group.
3. **The choice he describes is real, and the pack decides it.** Three ways of playing with enemies at both ends:

| Pack | Moves about freely | Stands its ground | Breaks out one side |
| --- | --- | --- | --- |
| 8 goblins | 0.66 | **0.59** | 0.60 |
| 16 goblins | **0.68** | 0.91 | 1.18 |
| 4 grabbers, 4 goblins | 0.62 | **0.38** | 1.07 |
| 4 archers | 1.67 | 2.23 | **1.47** |
| 4 archers, 6 goblins | **3.22** | 4.75 | 3.76 |

Standing is best against grabbers, worst against archers, and no better than moving against many goblins. Breaking out is best against archers alone, by a little, and beats standing wherever there are archers. Both ends held the same mix here. Ends that differ, archers at one and goblins at the other, should ask more of the choice, and that is not measured.

## Together or spread out

| Gap between archers | 1 u | 2 u | 3 u | 4.5 u | 6 u | 9 u |
| --- | --- | --- | --- | --- | --- | --- |
| 4 archers | 0.07 | 0.82 | 0.73 | 0.96 | 0.80 | 0.66 |
| 6 archers | 0.78 | 0.87 | 1.37 | 1.74 | 1.62 | 1.69 |
| 6 archers behind 4 goblins, going for the archers | 1.32 | 1.77 | 2.13 | 2.33 | 2.68 | 2.64 |

A burst reaches about 2.5 u. This wizard aims one at a group only when two stand within 2.4 u of each other, so from a gap of 3 u it takes them one by one, and more distance adds little. A player who aims between two could still catch both at up to 4 or 5 u. With goblins in front the gap matters only to somebody who goes for the archers first: the wizard who goes for whoever is nearest spends its bursts on the goblins and loses about 1.7 whatever the gap.

## How many

| Goblins | 4 | 8 | 12 | 16 | 24 | 32 |
| --- | --- | --- | --- | --- | --- | --- |
| Lost, all from one side | 0.02 | 0.29 | 0.35 | 0.47 | 0.67 | 0.74 |
| Lost, half from each side | 0.02 | 0.60 | 0.72 | 0.79 | 0.91 | 1.18 |
| Lost, all from one side, with 2 archers | 0.61 | 0.76 | 0.73 | 0.87 | 1.27 | 1.71 |
| Most killed at one stroke | 2 | 4 | 5 | 7 | 12 | 20 |

Up to four are gone before they arrive. Around eight, each one costs the most. After that a larger crowd mostly means more killed at a stroke. Two archers beside them do more than eight more goblins.

## The scripted wizard is not the user

Put into his hardest fight at the same moment, against the same enemies, it won in 31 s where he took 65, and lost 71 health where he lost 117 and healed 84. Most arrows missed it only because [archers aimed through the wall](../decisions/code/2026-12-28-aim-ahead-by-the-walk-they-get.md) it walked against; with that fixed the same script loses 232 and would have fallen twice. He sets up an aura first, then kills four close by within seconds. It keeps its distance, casts every 3.4 s to his 5.0, and never wards, heals or uses an aura. One run only. So a [new script that wards, heals and can fall](2026-12-28-a-script-closer-to-the-user.md) was built, and loses about what he lost in that fight. The numbers on this page are from the old one.

## Real against perceived

**Real** can be estimated without a fight. Add up for each kind its number to the power 0.7, times:

| archer | brute | ballista | wheel bearer | mender | shieldbearer | grabber | goblin | fire pot | drummer, Fire shaman |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.45 | 0.42 | 0.38 | 0.35 | 0.33 | 0.16 | 0.14 | 0.07 | 0.07 | 0 |

Then times 1.4 for two sides, 1.9 for all round, and 2.6 for both ends of a corridor (4 with archers in it, 2 without), each against the same pack from one side on open ground. For 25 packs, each left out while the numbers were fitted to the rest, the sum before those factors is off by 1.25 times on a typical pack (correlation 0.80). It averages two scripted wizards who disagree with each other (0.75), knows nothing of pairs who help each other, and can miss by half where the pack starts differently. It is a first guess for whoever places a group, not a verdict.

**Perceived** is what the player expects at first sight, and only people can say it. Two stand-ins show where the gap probably is, over the same 25 packs:

- The number of enemies goes slightly the wrong way with real difficulty (correlation -0.28).
- Their total health does better, and not well (0.57).

| Likely to look harder than it is | Likely to look easier than it is |
| --- | --- |
| 16 goblins: 0.55 | 3 archers, 2 shields, 2 grabbers: 2.25 |
| drummer, 3 grabbers, 4 goblins: 0.46 | 2 archers, 2 shields, a grabber (a stop on the roads): 1.20 |
| 2 fire pots, 2 grabbers, 4 goblins: 0.51 | any archers standing apart, or on two sides |

There are two ways to bring them together. One is to **change the fight**. The other is to **change how it looks**: archers who hurt this much can stand taller, stand out by colour, or draw their bows where you see it. Not every gap is a fault: a crowd that looks frightening and falls to one burst is the moment he wants kept. The ones to fix are those that look easy and aren't.

## Proposals, for the user

1. **Say for every group where it stands,** not only who is in it: one side, two, or all round, and the archers together or apart. *Trade-off:* one more thing to choose for every group, by hand and where roads are dealt.
2. **Use the archers' gap as the difficulty knob.** Together for a pack that should fall to one good burst, 4 to 5 u apart for a hard one. It costs no new enemies and can be seen from afar.
3. **Keep one big crowd on each road,** of 16 or more, as the reward. Add two or three archers apart when it should also be a threat.
4. **In narrow places try two ends unlike each other** (not measured yet), and leave out the brute until it is played.
5. **Ask people.** Before each stage of the test room, "how hard does this look?", and "how hard was it?" after. That gives the ratio he wants from him and his friends, and no bench can. [Built](../decisions/design/2026-12-28-the-test-room-asks-how-hard.md).

## Open

- How it plays with two or more wizards: they can take a side each, so two sides should lose most of their sting.
- Rings, bursts and placed spells pass through rock, so a corridor protects nobody from them.
- The bench's corridor is straight, empty and closed at the far ends.
