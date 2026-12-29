# 2026-12-28: What each role brings to a pack

The user asked to "think more (and test) how packs of enemies will challenge the player, and what each role brings". This follows the compositions table in [encounter-level AI](2026-11-14-encounter-level-ai.md), which was written before the roles existed. Where they stand matters as much, and has [its own page](2026-12-28-where-they-stand.md). Nothing on the roads has changed: the proposals at the end wait for the user to play the packs. How long fights last, and their waves, are looked at separately.

**Measured with a wizard who only attacks.** One who wears a ward and heals, as the user does, [finds most of these packs easy](2026-12-28-a-script-closer-to-the-user.md), and archers gain more from grabbers than from a screen.

**To play them:** `?room=foes&at=line`, or "New enemies" on the start page from "A pack: archers behind wheels". Five packs, one after the other. An F9 report afterwards can be measured the same way as below.

## In short

A pack challenges you when it answers three questions at once, and most roles answer only one:

| What the pack needs | Who does it | What it asks of you |
| --- | --- | --- |
| **Somebody who hurts you** | archers in numbers, the ballista, the brute, the brute with a rider | Reach them, or end them before they add up |
| **Somebody who buys them time** | wheel bearers, shieldbearers, a shaman who mends | Go round, or choose the mender first |
| **Somebody who punishes running** | grabbers, the drummer | Stand and fight |

You open every fight with one rune of each of seven elements. On the bench those are worth about 270 damage to one target, or 600 over a crowd. A goblin has 30 health, so goblins alone are gone before anybody's job matters. **Buying time is what turns a group into a pack.**

## The user's own fights

Nine fights from two F9 reports, replayed exactly (every checked hash the same). The ones that say something:

| Pack | Lasted | Health lost | By whom |
| --- | --- | --- | --- |
| 4 archers, 3 goblins, 2 wheels, 1 grabber | 58 s | 116 of 100, healing between | archers 91, goblins 25 |
| 3 beekeepers with bees, 3 goblins, 1 grabber, 1 archer | 50 s | 42 | bees 32, goblins 10 |
| 15 skeletons | 34 s | 39 | skeletons |
| dead knight, 11 skeletons | 26 s | 18 | skeletons; the knight died first and never landed a blow |
| 2 fire pots, 1 grabber, 1 shieldbearer | 38 s | 9 | shieldbearer |
| 3 grabbers, 2 goblins | 14 s | 0 | nobody, though he was held for 1.4 s |

Only the first came near killing him. Its last three archers fell at 27, 45 and 57 seconds: the archers were both the harm and the length of the fight.

## The bench

`game/tools/packs/`: one pack against one scripted wizard with one rune of each element, as on the roads, and 0.5 runes a second, as the user had set for those fights and as the game has since 2026-12-28 (it was 0.8). The wizard can't fall; what a pack takes is counted in **healths** (1.0 is a whole health bar, no healing). Its pace was fitted to the six fights above (`human.probe.ts`).

**How far to trust it.** It agrees with the user that the archers' pack is by far the worst. It is clumsier than he is against crowds (1.35 healths from the knight's skeletons, where he lost 0.18), and it never wards, blinks or heals. So it ranks packs against each other, and doesn't say how hard one is. Between runs a pack varies by about 0.4, and those with a brute by up to 1.

### One role among goblins

Healths lost with one of each added to six goblins, fighting; and added to four, only circling for 45 seconds without a spell.

| Role | Fighting | Circling | What it brings |
| --- | --- | --- | --- |
| nobody | 0.00 | 1.32 | |
| brute with a rider | 2.18 | 1.15 | Harm near and far, and 345 health. The strongest single role |
| brute | 1.20 | 1.21 | Outlasts the opening runes |
| ballista | 0.43 | 1.68 | Harm from the first second, from afar |
| grabber | 0.23 | 2.25 | Nearly nothing to a fighter, a lot to a runner |
| archer | 0.19 | 1.36 | Little alone, and grows with numbers |
| wheel bearer | 0.03 | 1.27 | No harm, 25 more seconds |
| shieldbearer | 0.00 | 1.29 | No harm, 13 more seconds |
| drummer | 0.02 | 3.09 | Nothing to a fighter, the most to a runner |
| fire pots | 0.02 | 1.24 | Next to nothing |
| beekeeper | 0.00 | 1.29 | Next to nothing alone; three of them did hurt the user |
| shaman, Fire | 0.02 | 1.27 | Next to nothing |
| shaman, Life | 0.01 | 1.28 | Nothing with goblins, see below |

### Two roles together

Of 78 pairs, few are worth more than their parts. These stood out:

- **A mender behind something big.** Brute and mender take 2.57 healths, against 1.21 for the two apart. Rider and mender take 4.70 against 2.19. Some of those fights weren't won within a minute.
- **Two that are big.** A brute and a rider: 4.98 against 3.38.
- **A shieldbearer before one archer:** 0.42 against 0.19. A wheel bearer did nothing for a single archer (0.11), and needs more of them behind him (next table).
- **Held, then hit** ("pin and punish" in the old table) didn't show up: grabbers with a brute were no worse than the brute. The grabbers run ahead and die first.

### Whole packs

| Pack | Fighting | Circling 25 s | Seconds |
| --- | --- | --- | --- |
| rider, mender, 2 grabbers | 3.11 | 0.54 | 45 |
| **4 archers, 2 wheels, 2 goblins** | 2.14 | 1.77 | 37 |
| 4 archers, 2 shields, 2 goblins | 1.89 | 1.50 | 34 |
| **brute, mender, 2 archers, 2 goblins** | 1.48 | 0.84 | 43 |
| one each of six helpers, 2 goblins | 1.12 | 2.45 | 40 |
| **4 archers, 2 goblins, 2 grabbers behind you** | 1.01 | 1.75 | 27 |
| 4 archers, 2 grabbers, 2 goblins, all ahead | 0.96 | 2.72 | 27 |
| 4 archers, 4 goblins | 0.94 | 1.73 | 17 |
| **a camp as on the roads:** 3 goblins, shield, 2 grabbers, shaman, archer | 0.72 | 1.82 | 30 |
| 2 bruisers, priest, 4 cultists | 0.46 | 1.08 | 20 |
| 16 goblins | 0.38 | 1.67 | 14 |
| **drummer, 3 grabbers, 4 goblins** | 0.36 | 2.39 | 14 |
| necromancer, 6 skeletons | 0.21 | 1.83 | 16 |
| 10 goblins | 0.13 | 1.79 | 9 |

The five in bold are the ones to play, with a few goblins more or less. A quicker wizard who mixes only two elements moves the numbers, but the archers behind a screen stay near the top.

**With 0.8 runes a second,** the game's number until then, fights were about half as long and the order shifts. Archers behind shields or wheels lead with 1.46 and 1.40, against 0.77 beside goblins. Rider and mender fall to 0.96, brute, mender and archers to 0.88, and a brute or his mender among plain goblins to nothing. So archers behind a screen work at either setting, while whoever wins by outlasting you needs slow runes.

1. **The screen doubles the archers.** The same four archers take 0.94 healths beside goblins and about 2 behind wheels or shields.
2. **More bodies isn't more challenge.** Sixteen goblins take a fifth of what four archers, two wheels and two goblins do.
3. **Grabbers and drummers work on whoever runs.** That fits the user's "it was because grabbers made it hard to run away". On somebody who stands and fights they are nearly free kills.
4. **Hardly anyone is worth killing first.** Going for those at the back paid mostly where a mender or a screen of shields was there (the road's shaman who calls, with 2 shields, a grabber and a goblin: 0.32 instead of 1.10). Elsewhere the wizard lost as much or more by it. So today's helpers seldom ask "who first?".
5. **Today's groups are mixed thin.** Most stops on the roads have one or two archers and one of several helpers, and land in the lower half.

## Proposals, for after the user has played

1. **Build each group round somebody who hurts,** in numbers: three or four archers, a ballista, or something big. Then add one kind that buys time. Leave the rest as goblins. *Trade-off:* fewer kinds in one fight, so variety has to come from one group to the next.
2. **Give every group one answer to running:** two grabbers, or a drummer among grabbers. Having them come from behind made no difference to the bench's wizard who fights, and helped the one who runs; whether it feels like being surrounded is for the user to say.
3. **Put the mender only beside something big or a screen.** With goblins he does nothing; with a rider he may be too much.
4. **Rework or regroup the helpers who don't matter:** fire pots, the Fire shaman and a lone beekeeper. Their first act comes after the goblins are dead. Either they act sooner, or they stand behind a screen that lasts.
5. **The dead knight needs a second threat.** He came alone in front, and died without a blow. Two archers' worth of harm behind him would make him the screen.

## Open

- On the roads a mender left alone turns to Fire; in the test room and on the bench he just stands there.
- How the packs feel, which no bench can say.
- Two or more wizards: the bench has one. A screen is easier to go round for two.
- The indoor rooms: a screen in a doorway is likely much stronger than on open ground.

## Added 2026-12-29: rootwalkers and hedge boars

The [rootwalker](../decisions/design/2026-12-29-rootwalkers-lean-to-life.md) and the [hedge boar](../decisions/design/2026-12-29-a-boar-that-draws-a-line.md), twelve fights each, beside packs whose strength is known. Healths one wizard loses, mean and spread: one who only attacks, one who also wards and heals, and one who only runs in circles for 25 s.

| Pack | Attacks | Wards and heals | Runs | s to win |
|---|---|---|---|---|
| **big boar, 3 boars** | 1.55 ± 0.5 | 0.66 (falls in 2 of 12) | 1.78 | 36 |
| 4 archers, 4 goblins | 1.35 ± 0.4 | 0.46 | 1.66 | 18 |
| **big boar, 2 boars** | 0.87 ± 0.4 | 0.23 | 1.53 | 30 |
| a road's camp | 0.78 ± 0.5 | 0.30 | 1.84 | 29 |
| **3 boars** | 0.78 ± 0.4 | 0.31 (falls in 2 of 12) | 1.72 | 23 |
| **4 rootwalkers with pods** | 0.54 ± 0.3 | 0.13 | 0.47 | 30 |
| 2 bruisers, priest, 4 cultists | 0.50 ± 0.3 | 0.30 | 1.10 | 18 |
| 4 rootwalkers without pods | 0.40 ± 0.1 | 0.01 | | 16 |

- **The pods nearly double the fight's length,** and add a third to what it costs. (The row without pods is from the same evening, before the walkers' bodies were made a little wider.)
- **Boars answer running,** as the packs above lacked: whoever only runs loses more than whoever fights them, in all three packs.
- **The big boar's pack is a hard fight, not a middling one.** It was 2.15 ± 1.6 before the big one's health and blow were cut; cutting them further changed nothing, since most of the harm comes from the three small ones charging in turn. For one wizard, give the big boar two others, not three.

**What a player does that the bench's wizard doesn't.** Fells the walkers side by side and sweeps the pods with one wide spell. Steps off a boar's line in the second it shows, or stands in front of a rock or a friend's wall so that it stuns itself. Soaks the ground, or burns a way out, before the thorns shut them in. Chooses who casts Life. The first two should make both fights easier than the table, small ground harder.
