# Six agents play the whole opening, from graduation morning to the letter

2026-12-24. The opening's lead asked for this after the fixes from the user's own playtest. Method: the `playtest` skill, as a relay: five players in turn in one running game from `#opening`, each knowing only what the one before had written. A sixth played the first stretch again on their own. All were Opus, on build `c4e459c`.

| Player | Stretch | Moves | Game time | Falls |
|---|---|---|---|---|
| 1 | Start court to the battery's fight on foot | 173 | 9 min 29 s | 0 |
| 2 | The rest of the battery, the shield fight | 62 | 2 min 10 s | 1 (arrows) |
| 3 | Water well, guards' yard, main gate, walk to the harbor | 104 | 4 min 48 s | 0 |
| 4 | Harbor and lighthouse | 140 | 5 min 19 s | 0 |
| 5 | Quarry, bend, court, the way home, the letter | 163 | 5 min 53 s | 0 |
| 6 | Start court to the lawn past the infirmary | 134 | 7 min 48 s | 0 |

**The opening plays from its first line to its last, in 27 min 40 s, without help from the makers.** Nobody came near quitting. Most of the problems come early: six of the eight below are met before the battery is won.

![Twelve stills: 1 to 8 numbered as below, then four good moments](../reference/playtests/2026-12-24-whole-opening.jpg)

## What the lead asked

**Where do they stop, get bored or nearly quit?** Nobody would have quit. The closest, in their words:
- The healing ring on yourself: "In real life I'd have given it about two more minutes and then looked it up or asked someone" (player 1).
- Alone in a meadow after following two healed soldiers the wrong way: "annoyed, but wouldn't have quit" (player 6).
- The fall under the arrows: "irritation rather than boredom" (player 2).
- Boredom, always mild: the walks to and from the infirmary (player 6 counted 5.5 minutes without an enemy, from the drum to the lawn), three empty stretches of snow, and the end of the hammer giant on the quay.

**Does each stop lead to the next without the arrows?** Yes. After the infirmary nobody needed the gold arrows. People, words, the look of the road and what the goblins did were enough. At the infirmary they would have managed, "a little slower". In the garden the arrows misled (6 below). The thinnest links are out of the quarry (nobody speaks between the quay and the court's ring) and the garden on the way home (8 below).

**Do they use each new element for what it's good at?** Mostly.

| Element | What they did with it |
|---|---|
| Life | Beam for one, spring for a row, ring for a crowd, as the camp teaches. In a melee the beam went to a goblin (2 below) |
| Fire | Patches where goblins walk, the crystal, the cart. At the harbor player 4 worked out fire against cold alone: "it teaches itself" |
| Shield | Drew a wall against arrows and across a doorway, and blinked. Player 4 found the plain ward late and wished they had known sooner |
| Water | Doused the yard, and seven goblins in one ring. Later to wet goblins for Lightning |
| Cold | A bridge over the sea, "the best idea here", and freezing wet goblins, which paid off less than they hoped (see What didn't hold) |
| Lightning | On wet goblins, at once. The hint teaches the short arc just as goblins pass out of its reach on floes |
| Earth | On the soaked brute at the bend, within a minute of getting it, and on the ring as soon as the sergeant spoke |
| Arcane | Through whole lines of goblins. That it shuts portals was found by a beam that missed |

**How do the new parts land?**
- **The walk to the harbor (PR 814):** well. "People chased past, I save them. It told me without words why I should go this way." Both groups ran past the player before turning on them, and the second was first taken for looters running away. It is 105 s from the gate to the quay with about 25 s of fighting in it, and player 3 still called the rest "a longish walk with little happening".
- **The busier yard (PR 815):** very well. "That was glorious: seven goblins all doused." The soaked ones fleeing over the wall were "funny and rewarding". The last goblin wears the guards' blue and stood behind the wizard, so player 3 took it for a friend and healed it.
- **The busier quay (PR 815):** the goblins there were seen "dancing about" and ignoring the player, which read as odd but not wrong. Fighting there "feels endless", by design, and nothing in the fight said that the crystal ends it: player 4 went for it because it glows and because player 3 had guessed so.
- **The bend:** the soaked brute was read at once as a set-up. Cold only slowed him; about six rocks felled him. "I like that I'm given enemies straight away to try it on." Standing still to charge cost them half their health to the archers.
- **The way home:** "walking home with friends, a warm feeling". The ending "closes the morning", and the letter's line is "excellent". One wrong turn (8 below). They felt "robbed of the moment" that the lantern lit by itself.

## What to fix, worst first

Each was checked against the pictures and the code. Those marked *replayed* were settled by running the same moves again and logging the game's state. That second run matched the first until the guards' yard, so nothing after it could be settled that way.

1. **"On yourself" only works at your boots** (still 1; players 1, 4, 5 and 6; *replayed*). The hint draws the cursor on the wizard's body. Player 1 pointed below, at the hat, the chest and the robe, and each time got the palm, with three patients waiting: "I feel silly." Only the fifth try, at the boots, gave the ring. A cast counts as on you within 1 u of your feet, and a cursor on your chest lies 1.8 u behind them on the ground, on your hat 2.4 u. Players 4 and 5 had been told "exactly on your boots" and still lost four heals between them when the view slid. [#820](https://github.com/magnevan/wizard-sim/issues/820)
2. **On the lawn your sword cuts the soldier you came to save, your heal goes to the goblin, and his death goes unsaid** (still 2; player 1, and player 6 wondered; *replayed*). Player 1's beam healed the goblin beside him for 38 and him for under 3. Then two of their own cuts took 12 of his last 15 health, and a goblin's blow finished him. "He fell... and he vanished without a word." [#821](https://github.com/magnevan/wizard-sim/issues/821)
3. **"Cut the vines" shows from twice as far as the blade reaches** (still 3; players 1 and 6). The hint comes 4 u from a clump; the sword reaches one from about 2.3 u. Player 6 did as told and missed at all four clumps: "the hint says do it now and it does nothing." [#822](https://github.com/magnevan/wizard-sim/issues/822)
4. **"Let's go and help!" sends you back the way you came** (still 4; player 6, and player 1 wondered whom they had skipped). The two soldiers by the wall say it as they set off down to the camp. Player 6 took it as said to them, followed, lost them on the grass and stood alone in a meadow: about 30 s. [#823](https://github.com/magnevan/wizard-sim/issues/823)
5. **The cold store says "Shut the doors", and they never shut** (still 5; player 4; *tried in the sim*). Holding X takes 12 s, but three casts of Fire that touch the crystal calm it too. In its doorway even flames aimed away from it count, and player 4 fought there with fire after 3 s of holding. So the doors stayed a quarter shut for good, the hint vanished, Cold came in the middle of a brawl, and nothing said they had done it until the dock worker 45 s later. They went back and held X for nothing. [#824](https://github.com/magnevan/wizard-sim/issues/824)
6. **Gold arrows point through the garden's fence** (still 6; player 6). They aim straight at the road ahead, across the bent railing, where goblins plainly got over and you can't: four moves and about 10 s of pushing at it. [#825](https://github.com/magnevan/wizard-sim/issues/825)
7. **When the speaker is below the picture, the box points at you** (still 7; players 1 and 2). "It looks as if I am saying: Keep at them! I've got the gate!" The box steps over your wizard to keep clear, and its arrow then lands on them. [#826](https://github.com/magnevan/wizard-sim/issues/826)
8. **On the way home the one lit lamp stands on the wrong path** (still 8; player 5). The academy's other street lamps come back on as the fight is won, while those on the way home wait until you are near. At the garden's fork that is backwards: "I follow the only sign I have." About 10 s. [#827](https://github.com/magnevan/wizard-sim/issues/827)

**Seen before, now by a second run.** The box that names a new power never showed for Earth or Arcane, because they cast it before the box was due; for Cold it came late, in a fight. "Gaining a power falls flat." [#828](https://github.com/magnevan/wizard-sim/issues/828)

**An arrow that never leaves.** One goblin was left between player 2's glass and the wall as it shut. The red arrow for enemies off screen pointed back at it through the dry basin, the yard and the whole walk to the harbor, about 5 minutes. [#829](https://github.com/magnevan/wizard-sim/issues/829)

**Smaller, not filed.**
- The Fire ward's key, Space, is said nowhere: the stone shows Shield and Fire. Player 3 had it from the list of keys in the brief, and thinks a new player "could stand there a long time".
- Shield on yourself with Shift and the right button does nothing and says nothing, where Life and Fire give a ring (player 2).
- The view goes to the hammer, and later to the ring, while goblins walk at you off screen (player 5).
- The crowd waiting out on the ice marches on the spot, and is in the picture from the store's door (player 4).
- The bottom panel hides what is ahead when you walk down the screen: at the Water well, the yard and the west gate (players 1, 3, 5 and 6).
- After the crystal is lit the turrets stay shut, though the sergeant says that it runs them (player 2).
- Player 1 stuck on the medicine crate for 6 s, player 4 on the railing's end post.
- Dead goblins stand upright for a moment, so players look for the health bar (player 5).

## What worked

- **Purple as a thread through the day:** the lantern, the drum, then the lamps dying towards the court. Both first players linked the drum to the lantern by its colour.
- **The Life well coming free,** and Bram sitting up: "the best moment of the first half" (player 1), "best-looking moment" (player 6).
- **The cart fight:** "the best part". And blinking through the arrows: "I felt like a genius."
- **Water arriving,** bottle by bottle to the basin: "Best chain of cause and effect."
- **Summer turning to winter at the gate,** "the best picture".
- **Freezing the sea to cross** (still b), found without a word. The lighthouse, where a player gave up in the last harbor run, took 45 s from the dock worker's line to the key.
- **The hammer crushing a frozen goblin** (still a): "The game shows a goblin crushed, says nothing, and lets me work it out."
- **The ring,** the Arcane beam through six at once (still c), and the letter (still d).
- **The dock worker's new lines** (PR 803): "He holds the place together."

## What didn't hold, or isn't settled

- *Freezing lasts only two seconds* (player 4). Partly their own doing: the sword they swept with was a flame sword, and Fire thaws. But a one-rune Cold spray on a wet goblin does hold it for only 2.6 s in the sim, also after PR 804 doubled freezes. The freeze sets in as soon as the chill passes 0.3, and at that chill it lasts 3 s at most, less if the goblin has begun to dry. The 8 s need far more chill in one blow. Worth knowing, since the user asked for time to use a freeze.
- *Nothing opened the lighthouse's arch* (player 4). Their Water did. They sprayed Cold, then Water, in one move, and the flash came as that move ended. It is the brief's stop-and-go more than the game, though they looked straight at it and still couldn't tell.
- *One volley kills from full health* (player 2). Four ranks of 20 in a second take 80 from someone who stands in all of them, and they had 80. The minus 60 they read as more damage is where a fallen wizard starts from.
- *The second portal shut by itself* (player 5). Not checked. Breaking its glass, its shaman or the portal shuts it, by the rules.

## Seconds and health at each stop

Game time, from the log. Time stands still while an agent thinks, so fights are calmer than for a person. Health is out of 100, at the ends of moves. Rows are rounded.

| Part | Seconds | Health: lowest, at the end |
|---|---|---|
| Start court, until the young guard comes | 20 (20) | 100, 100 |
| Garden and gate, to the sergeant | 56 (62) | 100, 100 |
| Her lesson, the drum, until you are sent off | 59 (57) | 96, 96 (70, 70) |
| Road to the infirmary | 85 (92) | 82, 82 (60, 60) |
| The vines | 27 (24) | 74, 74 (44, 44) |
| The camp, until the road opens | 47 (41) | 74, 99 (44, 100) |
| Road up, the lawn, to the battery | 185 | 84, 100 |
| The battery from a turret | 76 | 100, 100 |
| The battery on foot, and the crystal | 43 | 49, 92 |
| Over the bridge, the Shield well | 49 | 87, 100 |
| The race and the cart, with one fall | 48 | down once, 95 |
| Down to the dry basin | 55 | 73, 90 |
| The Water well, until sent to the yard | 51 | 50, 100 |
| The guards' yard, with the walk there | 81 | 80, 100 |
| Main gate to the quay | 105 | 65, 100 |
| The quay, until the store's doors | 72 | 50, 50 |
| The store and the swimmers | 58 | 25, 84 |
| To the lighthouse, and Lightning | 55 | 72, 72 |
| The floes and the hammer giant | 134 | 42, 42 |
| Haul road and quarry | 106 | 42, 84 |
| The bend, the west road, to the ring | 138 | 49, 99 |
| The ring and the last fight | 33 | 95, 95 |
| The way home | 60 | 95, 95 |
| The lantern and the letter | 18 | 95, 95 |
| **All of it** | **1660** | |

In brackets: player 6, who stopped on the lawn.

## How cold they were

Not perfectly. Agents started from a project thread are given the project's recent notes, and all six said so. The notes name later stops and their elements, a complaint that the walk to the harbor is long, and a wish for longer freezes. So treat player 3's remarks on that walk, player 4's on freezing, and quick guesses of what a crystal gives as weaker evidence. The findings above rest on pictures, code or a replay. The handovers were pasted almost whole. To each handover I added a few lines from earlier players about the morning, Bram and the arrows. Player 5 needed them to recognise the way home. Quotes come from the players' notes as they played and from their closing answers.

The relay hides one thing: a new player's fresh eyes at every stop also means that nobody carried a whole half hour. How tired a person is by the harbor is not known from this. No sound, and the words are handed over as text.
