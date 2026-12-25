# The whole opening again, by one player and by two in the same game

2026-12-25. The opening's lead asked for this after the fixes to [the first whole run](2026-12-24-cold-playtest-whole-opening.md) and the bigger changes since: longer freezes, bigger spells with more runes, light from dawn to dusk, a bigger last fight. Method: the `playtest` skill, as two relays in `#opening`, on build `8539f9e`. Four players in turn played one game alone. Then four pairs played one game together, each player with their own view and a line of chat to the other. It is the first time two agents have shared a game. All twelve were Opus, and each knew only what the one before had written.

| Players | Stretch | Moves | Game time | Falls |
|---|---|---|---|---|
| Solo 1 | Start court to the bridge after the battery | 170 | 9 min 37 s | 0 |
| Solo 2 | Shield well to the snowy walk | 170 | 7 min 3 s | 0 |
| Solo 3 | Harbor to the quarry's floor | 191 | 7 min 44 s | 0 |
| Solo 4 | Quarry to the letter | 178 | 6 min 38 s | 0 |
| Pair 1 | Start court to the battery's crystal | 169 and 204 | 9 min 8 s | 0 |
| Pair 2 | Shield well to the harbor's cold doors | 167 and 190 | 6 min 35 s | 0 |
| Pair 3 | Cold store to the road above the quarry | 183 and 179 | 5 min 28 s | 1 each (hammer giant) |
| Pair 4 | The road's giant to the letter | 102 and 121 | 3 min 42 s | 0 |

**It plays from its first line to its last both ways: 31 min 1 s alone, 24 min 53 s for two.** The first run took 27 min 40 s. Nobody came near quitting, and nobody met that run's ten problems again as they were, though not all ten were put to the test and a cast on yourself can still miss while the view slides (below). What costs time now is small and local: one key that is never said, and one well whose prompt starts a hand's breadth too close.

![Twelve stills: 1 to 8 numbered as below, then four good moments](../reference/playtests/2026-12-25-second-whole-opening.jpg)

## What the lead asked

The players weren't told of these questions. The answers come from what they did and said, and from playing both games again tick by tick and logging every hit, heal and freeze.

**Do they understand Arcane on the portals?** Yes, at once, though this run can't fully prove it. Both games shot a portal with it within 5 s of getting it, and closed the first one with the first beams. The reasons they gave were in the game: it arrives with the portals standing there, in the same violet, and F1 calls it best against "shields and other magic". But the project's notes also link the two, and solo 4 said so: "Don't count 658 and 659 as proof." What they did not understand is how near a portal is to shutting. Red closed the last one while aiming at a healer beside it: "The win felt accidental."

**What do the brute's fists mean to them?** The right thing, to all three who saw them (still c): "something enormous wants out", so keep the beam on. Then he tears it open, and none of them knew if they had failed. "Did we fail, or does the giant always come through?" Solo 4 took it as "too late, make space". All three saw that shutting the portal is the real weapon, because it leaves him and everyone else with a sliver of health.

**Is it too dark to see anywhere?** No. No player said so, asked or not. In the solo run's pictures the darkest parts are the start court and the last minutes at dusk, at about two thirds of the brightness of the day, and hardly anything in them is near black. The hard places to see are crowded or covered, not dark: the heap of bodies and flame in the last fight, orange circles on the court's orange floor, and what lies under the bottom panel.

**Does freezing make any fight trivial?** No. After getting Cold, solo froze 13 goblins and giants, the pair 12. Near the wizards, goblins and giants spent 4 % of their time frozen, in both games. In the last fight nothing froze at all. It is strongest on the harbor's quay, before Cold is even learned: Water in the store's icy wind makes statues, and both games found that by themselves (still a) and called it a discovery. A freeze now holds a goblin 6 to 10 s and a giant 3.5 to 6 s, long enough to use. The trick they repeated is **Water, then Lightning**: "The trick that always works", "nothing stops me repeating it". Once they had Lightning, it gave the last blow to nearly half of all that fell, in both games. Solo 3 rated the harbor's fights 1 to 3 out of 5, and that is this trick more than ice.

**How long is the whole run?** 31 min alone and 25 min for two, to the end of the letter. 77 s of the solo time went to one prompt (2 below).

## What to fix, worst first

Each was checked against the pictures, the code and the replays.

1. **The fire ward's key is never said** (still 1; solo 2, both of pair 2). All three read the keeper's stone rightly, loaded Shield and Fire, and tried Shift and the right button on themselves. Nothing happens and nothing says why. They got Space from F1. "I'd never have guessed Space." The last report had this as one player's guess; now it is three of three. They liked working out the pair of runes, so only the key is missing. [#850](https://github.com/magnevan/wizard-sim/issues/850)
2. **The Earth well's X starts just past where you stand** (still 2; solo 4). It reaches 4.6 u. They stood at its stones at 4.75 and at 4.8 u, tried four elements on it, left the quarry for the academy and came back: 77 s. The pair stood closer and saw it at once. [#851](https://github.com/magnevan/wizard-sim/issues/851)
3. **"Run for the cart" flashes for 0.1 s, then the next volley comes** (still 3; pair 2). Both set off and lost 80 health each. Solo 2, who ran without the words, also lost 40 twice and fell to 16. [#852](https://github.com/magnevan/wizard-sim/issues/852)
4. **The ice heap by the cold store steams under Fire and never melts** (still 4; solo 3). 25 s, and the dock worker had gone on without them. "The steam says yes, the ice says no." [#853](https://github.com/magnevan/wizard-sim/issues/853)
5. **Vines that can't be cut look like those that can** (still 5; solo 1, both of pair 1). Only the pink clumps count. All three swung at the leafy arms first or next. [#854](https://github.com/magnevan/wizard-sim/issues/854)
6. **After the guards' yard, the first words are a leftover line** (still 6; both of pair 2). "You used to see the well's light from here", ten minutes after the well was mended, in 15 to 20 s with no direction. [#855](https://github.com/magnevan/wizard-sim/issues/855)
7. **The giant's circle goes out before his blow arrives** (still 7, an instant after he strikes: no circle left; both of pair 3, solo 4). They said he hits outside it. He doesn't: all ten blows that hit landed inside. But the circle is gone when the fists land, and the blow takes up to 0.3 s more. Both falls of the run were to him. [#856](https://github.com/magnevan/wizard-sim/issues/856)
8. **Nobody says a word when the last fight is won** (still 8; solo 4, both of pair 4). 39 to 53 s until the Teacher speaks. "I hoped for a word from the Sergeant." [#857](https://github.com/magnevan/wizard-sim/issues/857)

**Smaller, not filed.**
- The bottom panel hides what is below you, and in the last fight yourself (every pair, and solo 2 to 4). Reported in every long run so far.
- The view leaves you in a fight, and a cast "on yourself" then misses: two heals in the court went to goblins and to the Sergeant.
- Water puts out the lighthouse's crystal a moment after it touches, so one of the pair had already turned away and the other thought their own fire had done it. Solo 3 got it.
- The health bar in a Life ward: "is red the lost part or not?" Red of pair 4 read it right after 78 moves.
- "0/1" under Sigil reads as none left.
- The blade misses by a little and shows nothing. Its count drops when you are hit.
- On the quay, goblins with their backs to you let a patch of fire burn beside them until you are near or hit them.
- The lantern lights by itself, again. "For the moment the whole day leads to, that is a pity."
- Pair 4 thought the road's giant was dead when he was only down, and walked into him.

## Two in one game

- **It works, and they liked it.** Healing each other, one on the crowd while the other beams the portal, two beams on one door ("the best thing in the whole stretch"), warning each other of circles.
- **Friends are a real danger.** 369 of the 1,761 health the pair lost, about a fifth, came from each other: blades most, then rocks and lightning. They took it with humour, and agreed on lanes.
- **Healing heals goblins too.** 433 health in the pair's game and 181 in the solo one. It caught players out in both games.
- **One does it, both have learned it.** Blue's sweep ended the lesson before red had swept. One good hop each was enough for "That'll do", though both cards asked for one more. At the lighthouse red got Lightning while running the other way: "the reward without doing or seeing it". Whether a lesson should wait for everyone is the lead's to decide, so it isn't filed.
- **The mending bar goes empty when you let go,** though your friend is still at it.

## What worked

- **The way home** (still d): lamps die purple on the way in and come on warm on the way out. All three loved it, without a word said.
- **The gate opening on winter,** and Bram's breath before it.
- **Statues in the icy wind** (still a): "a wonderful discovery nobody told me".
- **Luring giants under the quarry's hammer:** "best part of the game" (pair 3).
- **"Hit it with something heavy!"** Both games threw a rock within seconds. "One line, and the rune I had just been given was the answer."
- **The first beams of Arcane** (still b), the fists, and everyone falling over as the portal shuts.
- **Two patients at once:** the pair split up and healed one each.
- **The soldiers coming to help:** "goosebumps, I'm no longer alone".
- **The soldier on the lawn** lived in both games, and the cold store's doors shut in both.

## What didn't hold, or isn't settled

- *The giant hits outside his circle.* See 7.
- *Fire opened the lighthouse* (blue of pair 3). Red's water did, a second earlier.
- *The letter is almost invisible, and its buttons are dead* (pair 4). Most likely the test runner, which stops the clock between moves and gives the second player a rougher screen. Solo 4 read it and used it.
- *A heavy hit doesn't come out in the cold wind* (both of pair 2). Not checked. Goblins and wizards alike are slowed there.
- *My sword misses.* Aim from a still picture at moving goblins is worse than a hand on a mouse.

## Seconds and health at each stop

Game time. Health is out of 100, or 150 in a Life ward: the lowest, then at the end. For the pair, red and blue.

| Part | Solo, s | Solo, health | Pair, s | Red | Blue |
|---|---|---|---|---|---|
| Start court, until the young guard comes | 23 | 100, 100 | 19 | 100, 100 | 100, 100 |
| Garden and gate, to the sergeant | 50 | 100, 100 | 51 | 96, 96 | 100, 100 |
| Her lesson, the drum, until you are sent off | 63 | 81, 81 | 56 | 94, 94 | 70, 70 |
| Road to the infirmary | 48 | 79, 79 | 42 | 94, 94 | 70, 70 |
| The thorns and the camp's edge | 43 | 75, 75 | 36 | 92, 92 | 62, 62 |
| The vines and the camp, until the road opens | 59 | 63, 100 | 66 | 88, 100 | 50, 100 |
| Road up, the lawn, to the battery | 164 | 75, 100 | 148 | 70, 100 | 65, 100 |
| The battery from a turret | 60 | 100, 100 | 90 | 100, 100 | 100, 100 |
| The battery on foot, and the crystal | 40 | 26, 66 | 38 | 49, 100 | 77, 100 |
| Over the bridge, the Shield well | 52 | 66, 81 | 46 | 90, 90 | 100, 100 |
| The race and the cart | 80 | 16, 100 | 46 | 15, 100 | 15, 100 |
| Down to the dry basin | 49 | 100, 100 | 39 | 86, 86 | 85, 85 |
| The Water well, until sent to the yard | 68 | 74, 85 | 39 | 64, 100 | 37, 76 |
| The guards' yard, to the main gate | 112 | 85, 100 | 76 | 84, 87 | 59, 85 |
| Main gate to the quay | 103 | 65, 95 | 91 | 80, 80 | 85, 93 |
| The quay, until the store's doors | 90 | 60, 80 | 45 | 80, 94 | 93, 95 |
| The store and the swimmers | 56 | 50, 96 | 47 | 56, 81 | 60, 83 |
| To the lighthouse, and Lightning | 107 | 54, 78 | 57 | 41, 93 | 67, 100 |
| The floes and the hammer giant | 119 | 59, 59 | 106 | down once, 135 | down once, 135 |
| Haul road and quarry, until Earth | 197 | 59, 100 | 109 | 68, 150 | 97, 132 |
| The bend, the west road, to the ring | 121 | 83, 100 | 125 | 104, 150 | 30, 150 |
| The ring | 28 | 93, 93 | 8 | 150, 150 | 150, 150 |
| The last fight | 58 | 53, 59 | 51 | 94, 94 | 39, 81 |
| The way home | 53 | 59, 84 | 39 | 94, 144 | 81, 106 |
| The lantern and the letter | 18 | 84, 84 | 24 | 144, 144 | 106, 106 |
| **All of it** | **1861** | | **1493** | | |

## How cold they were

Not fully, and it couldn't be helped. The lead asked to keep our recent notes out of the players' reach. I checked first with a throwaway agent: agents started from a project thread are given the project's notes whatever type they are, and there was no clean way round it. The brief told them to treat the notes as unread and to mark any thought that came from them. All of them reported having the notes and named what to discount, but none marked a thought while playing. Weigh these as weaker evidence: Arcane and portals, soldiers coming to help, guides matching your pace, the bottom panel, and remarks on how long freezes are. The findings above rest on pictures, code or a replay.

Quotes come from the players' notes as they played and from their closing answers. Time stands still while an agent thinks, so fights are calmer than for a person. There was no sound, and words were handed over as text. A new pair of eyes takes over every few stops, so nothing here says how tired a person is after half an hour. In the pair's game the second player had no F1 panel and no buttons at the top.
