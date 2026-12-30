# The evening class, played by two who don't know it

2026-12-30. Two fresh players on the kept land `#landb1c30afe`, before it was merged (PR 1229). Method: the `playtest` skill with nine runes, only pictures and real inputs.

- **One** walked the road from its start: Solfrid, the old gate, the Water class, the archers under the watchtower. 190 moves, 8 min 24 s of game time.
- **Two** began past Solfrid, told what she had said, and played to the end: the Cold class, the Water class, Vidar, the village. 191 moves, about 8 min 30 s.

Journals and moves are in the project's files, `land-stories/class/playtest-1/` and `playtest-2/`. The project's notes were in the players' context; both were told to leave them out.

![Nine stills from the second player's way, in order](../reference/playtests/2026-12-30-the-evening-class.jpg)

**The story is followed to its end without help, and it lands.** "Who teaches goblins to spell?" works as the question that pulls you on. The bursar's "LATE FEE!", the blackboard and the satchels were understood at sight. Closing a class pays off as it was meant to: "'Nobody?' Because I beat the Water class, no pupil can answer! That is a brilliant payoff." The chalk that casts shadows in Vidar's burst was read at once, and so was Lightning on goblins soaked by their own rain. Of the end: "Quiet and sad. I didn't expect to feel for him."

## What went wrong, and is fixed

1. **A block of chalk came down on the player and shut them in.** Only the hat showed, and no spell got out. It now shoves you aside, to the side away from Vidar where there is room.
2. **Half the fight was tame for whoever had closed both classes.** Vidar cast once when his Shield came down and then stood still for five seconds, and Lightning kept him from casting at all. He now goes on with the steps of the other closed classes, and a stun only holds him up. His rocks in the last round hit a little less hard (33 before, about 28 now).
3. **Beaten, he was still an enemy**, with an empty bar and a red arrow, and he jumped back to his crystal to kneel. He stays where he fell.
4. **Gaute spoke of him as gone while he knelt there**, and said the same line about the letters twice. The letters are now "to the academy": the player had wondered who "them" was.
5. **The crystal was taken for a lectern**, a brown box. It glows from inside now and grows points at its foot, and Gaute says what it is: "That crystal holds the hill up!" The screen's "He saws" became "He won't stop sawing the crystal".
6. **The crystal, the board and the staff turned bright red.** They were drawn with the shader of a goblin who has been hit, a fault that could have shown on any land. why: code/2026-12-30-a-wrapped-material-keeps-its-key
7. **The miller's crystal was gone before he said it goes back in.** It stands until you look away.
8. **Nothing sent the player down to the village**, which was their favourite part of the ending. Gaute asks for it now.
9. **Solfrid stood in a lump of chalk.**

## Not fixed here

- A big Fire quake's rim is drawn in square tiles. [#1235](https://github.com/magnevan/wizard-sim/issues/1235)
- Blink can put you in a deep brook that you can't climb out of. [#1236](https://github.com/magnevan/wizard-sim/issues/1236)
- The barrier at the toll stays down over the road after the fight is won. [#1237](https://github.com/magnevan/wizard-sim/issues/1237)
- A click meant for the ground close below you lands on the rune panel and opens "Rebind Runes". [#1243](https://github.com/magnevan/wizard-sim/issues/1243)
- Known before: a Blink or ward that can't be paid for says nothing (#1153), being down isn't explained (#1143), tiredness isn't either (#1224), and places are ticked at a story's end without a word (#1225).

Also said, and not filed: the first fight by the old gate killed player one twice, partly because their briefing had a wrong key; which row of pupils is which can't be told, and didn't need to be; your own fire hides Vidar when you stand close; "That one won't work twice" has to be heard twice.

**Not to trust from these runs.** The game stands still while the player thinks, so how hard the fight is stays a guess. The fixes were looked at in the game by who made them, not by a fresh player.
