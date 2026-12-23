# How goblins walk at you

The user, 2026-12-23: "the straight line path finding can look a bit too artificial". They remember Magicka's goblins skulking before they go for you, and suggested arcs and flanking, more so in a crowd, and heading for where you're going. Research plus a trial. **The user picked "Spread, then a few skulkers"** the same day: spreading is in the game, and so is keeping off when there is no room; skulkers come next ([decision](../decisions/design/2026-12-23-goblins-fan-out.md)).

Builds on [the two tiers](2026-12-18-enemy-director.md) (this is the lower tier, each enemy's own sense, whose rule is "stays as it is until play shows a need"; this playtest note is the need) and [enemies-and-ai](2026-11-14-enemies-and-ai.md) (attack tokens and surround slots, never decided).

Play it: [Goblin movement trial](https://claude.ai/artifact/A5zzAyEJZVJ7iJvu89S7e9), which now shows the game before and after. The six styles below, skulking included, are in its first version (`gait.ts` at commit `cb8f1d7`). Source and how to run: [prototypes/03-goblin-movement](../../prototypes/03-goblin-movement/README.md).

## Why it looks artificial today

Every goblin faces the nearest wizard and walks straight at them at the same speed (`enemies.ts`, `approachSpot`), and only goes round rock. A group therefore keeps its shape as one clump, and behind a running wizard it becomes a tail. A wizard walks far faster than a goblin, so a straight chase never catches one who keeps moving.

## What others do

Read through search summaries, since the pages themselves were out of reach; treat details as second-hand.

- **Wolves** (Muro and others, 2011): encirclement comes out of two rules with no plan or leader: go toward the prey to a safe distance, then move away from the other wolves. [Summary](https://phys.org/news/2011-10-wolf-strategy-simple.html)
- **Diablo:** its goat men and others sometimes make a "circle walk" by a dice roll, then go for where they last saw you ([Jarulf's guide](https://wheybags.gitlab.io/jarulfs-guide/)); Diablo II's Fallen run off for a second or two when one dies, then come back ([wiki](https://diablo2.diablowiki.net/Fallen)).
- **Kingdoms of Amalur:** attackers get places on a ring round the player, with an inner circle to attack from and an outer one to wait on. [Beyond the Kung-Fu Circle](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter28_Beyond_the_Kung-Fu_Circle_A_Flexible_System_for_Managing_NPC_Attacks.pdf)
- **Pac-Man:** four chase rules make four characters; Pinky aims ahead of you, Clyde comes near and turns back. [Dossier](https://www.gamedeveloper.com/game-platforms/feature-the-i-pac-man-i-dossier)
- **Halo:** players only noticed behaviour once it was exaggerated. [Bungie's talk](https://www.halo.bungie.org/misc/gdc.2002.haloai/talk.html?page=6)
- **Magicka:** no source found on how its goblins move. The skulking is the user's recollection *(unverified)*.

## What was tried

Ten goblins from 13 u, eight directions, 20 s each, the game's own sim with only the approach changed and a push that keeps goblins 0.95 u apart in every style (standing in for the game's own spacing fix, being built separately). The first number is the share of the group round its most crowded goblin, averaged over seconds 3 to 10.

| Style | Rule | Within 2 u of one goblin, walking to and fro | Never reach you, running a wide ring | Blows in 20 s, walking to and fro |
|---|---|---|---|---|
| Today | straight at you | 98% | 76% | 48 |
| Uneven | own pace (±12%) and a slight weave | 98% | 78% | 48 |
| Spread | uneven, and a place in a fan round you, 40° each, at most a full circle | 64% | 0% | 45 |
| Cut-off | uneven, and half aim up to 1.6 s ahead of you | 97% | 46% | 46 |
| Skulk | uneven, and two in three stop 5 to 7 u out, sidle, then rush at 1.2× | 81% | 81% | 36 |
| Mixed | spread; a third skulk, a third cut off | 57% | 8% | 42 |

- **Spread does the most with the least.** It scales by itself: three goblins open to 80°, nine surround you. It only bends the path; close up they come straight in.
- **Uneven alone barely shows** and doesn't change the fight.
- **Skulking gives character and room to think** (fewer blows at once), but a skulking group is the easiest to outrun.
- **Cutting off** changes little until you run; then more goblins reach you (46% never do, from 76%), but Spread does that better (0%). It would show most on a fast enemy.

## Recommendation

1. **Spread (with the uneven pace) for goblins.** Judge it in the game.
2. **Then skulking for about one goblin in three**, if it still feels too direct.
3. Keep cut-off for a fast enemy.

## Trade-offs and what the build needs

- **Area spells catch fewer goblins.** That is a balance change: rings and blasts lose value, and gathering a crowd takes work. Skulkers and brutes keep some clumps. Check it against pillar 4 (room to think): enemies come from behind you more often.
- **Animation:** the goblin has one forward walk. In the trial a goblin looks where it walks until it is about 2.5 u away, so an arc needs nothing new; sidling needs a side-step clip or it will slide.
- **Rollback:** spread needs no new state (it follows from positions), and pace can use the `speedMult` a spawn already takes, once the battery's rules (`battery-waves.ts`, `battery-glass.ts`, `battery-guard.ts`) stop setting it back to 1. Skulking needs a timer and a mode per body, in `buffers()`. Both change the replay hashes once.
- **Cost:** order the goblins round each wizard once a tick, not once per goblin as the trial does.
- **Walls:** with no clear line to the target a goblin uses today's path finding, untouched. In the walled arena none got stuck with Spread (a one-off check, not part of `measure.mjs`).
- **Orders and modes win:** a body with a director's order to hold or flee, or a mode's post, is not affected.
- Bears on [#493](https://github.com/magnevan/wizard-sim/issues/493) (goblins bunch up at the battery).
