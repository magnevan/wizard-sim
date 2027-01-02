# Do the library's findings hold in other rooms?

The user, on the library's table of enemies against fixed ground (2027-01-02): "I'm not sure this gives us generalizable understanding. What if the layout is slightly different, what if there's some other set piece in the room, what if there's a different enemy composition, what if you're playing with more people, what if player strategy differs from the AI".

**The test.** `game/tools/pieces/vary.mjs` draws a room, its pillars and ways out, its enemies, the level and way of playing of one or two scripted wizards, and plays each fight with the walls and without. "Extra" is health bars lost with the walls minus without. By the rules of New combat. Ranges are two standard errors.

**The principle, and what it predicted, written down first.** Big enemies are dangerous when you can't keep away from them for as long as it takes to kill them. So walls should add at least 0.15 with big enemies and under 0.07 with small ones, more in small rooms than large, and nothing from about 6 seconds of walking across.

| Rooms | Enemies | Fights | Extra | Won with walls / without |
| --- | --- | --- | --- | --- |
| One screen (the pilot) | big ones among them | 78 | +0.23 ± 0.11 | 77 % / 92 % |
| One to about four screens | big ones among them | 197 | +0.12 ± 0.06 | 83 % / 93 % |
| | small ones only | 97 | -0.03 ± 0.04 | 99 % / 99 % |
| | archers | 106 | -0.07 ± 0.08 | 95 % / 93 % |

**What held.** Walls cost more with big enemies, for one wizard and two (two: +0.08 ± 0.08), and not clearly with small ones or archers.

**What didn't.**
- Size made no difference: +0.18 ± 0.11 where the shorter side is under 2.5 s of walking, +0.17 ± 0.16 where it is over 6 s. So running out of room isn't the reason.
- The effect is far smaller than the table's 2.6 times for brutes in the pillared hall. One room's number says little about the next.
- A wizard told to stay in place lost as much extra as one who moved.

## Four more, the same day

The same draw with another thing changed each time, again with the expectation written down before. Other rooms than the 400 above. Health bars lost; the differences are within each room, ± two standard errors.

| Belief | Expected | Came out | Rooms |
| --- | --- | --- | --- |
| Enemies from two sides cost more than from one | at least +0.10, most with small ones | +0.05 ± 0.05; all round +0.07 ± 0.05. Big ones all round +0.11 ± 0.08, small ones +0.05 ± 0.07, archers +0.03 ± 0.12 | 200 |
| ...told to stay in place | | two sides +0.10 ± 0.08, all round +0.14 ± 0.09; free to move +0.02 and +0.04, both ± 0.06 | 70, 130 |
| Three waves cost less than everybody at once | a third less at 16 s apart | 0.72 at once; +0.09 ± 0.09 at 8 s apart, +0.06 ± 0.08 at 16 s, +0.10 ± 0.09 at 24 s. 51 s long at once, 59 to 74 s in waves | 110 |
| Two kinds together cost more than twice as many of one | at least +0.05 over the mean of the two | +0.08 ± 0.05 (0.47 against 0.39); in the open +0.12 ± 0.07, within walls +0.03 ± 0.06 | 150 |
| Walls hurt with big enemies because they stop spells and Blinks | rocks that let those through cost half as much extra | walls +0.17 ± 0.12, such rocks +0.16 ± 0.12, the two apart by 0.01 ± 0.04 | 55 |

- Waves aren't easier, as the library had said after one place. Later waves stood at a fixed spot 15 u from where the fight began, so they could appear near the wizard, which may be part of it.
- What walls do to big enemies is a matter of feet, not of magic, and not of size. Why is still open.
- Archers did less harm within walls: -0.18 ± 0.17 in 28 rooms here and -0.07 ± 0.08 in 106 above, about -0.09 ± 0.07 together.
- The smaller groups in the table were looked at after the fact, so a difference in one of them is a hint and not a finding.

**How far to trust it.** The scripted wizard Blinks less and shorter than the user does. A wizard who falls stops losing health, so the extra is a little low where fights are lost.
