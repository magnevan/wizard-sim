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
| Walls hurt with big enemies because they stop spells and Blinks | rocks that let those through cost at most half as much extra | can't be told: see below | 55, 117 |

- Waves aren't easier, as the library had said after one place. Later waves stood at a fixed spot 15 u from where the fight began, so they could appear near the wizard, which may be part of it. Total loss was measured, not how the danger rises and falls.
- Two kinds: the mix beat the average of the two doubles, but not both of them, in most rooms. By pairs, looked at afterwards: a big one with archers +0.19 ± 0.11 (38 rooms), big with small +0.05 ± 0.04 (89), archers with small +0.02 ± 0.15 (23).

**Walls and big enemies, a third round.** 117 new rooms, after a fresh reviewer saw that the earlier rooms with a dead knight showed +0.20 and those without +0.04. Expected: the same split. It didn't come back: +0.15 ± 0.11 with a dead knight and +0.11 ± 0.09 without.

| All three rounds | Rooms | Extra | Won with walls / without |
| --- | --- | --- | --- |
| A dead knight among them | 221 | +0.18 ± 0.07 | 158 / 196 |
| Brutes, no dead knight | 102 | +0.08 ± 0.05 | 101 / 102 |
| Cult bruisers alone | 46 | 0.00 ± 0.05 | 46 / 46 |
| All | 369 | +0.13 ± 0.04 | 305 / 344 |

- Spells and Blinks: in the first try (55 rooms) the trial's own rule stopped Blinks at rock as well, so that comparison was worth nothing. In the third round it was lifted, and rocks that let Blinks and bursts through still cost +0.11 ± 0.08 against +0.13 ± 0.08 for walls. But 93 of 117 fights were the same to the last number: the script seldom tries either. So for the script it isn't the magic, and for a player we don't know.
- Archers did less harm within walls: -0.18 ± 0.17 in 28 rooms here and -0.07 ± 0.08 in 106 above, about -0.09 ± 0.07 together.
- The smaller groups in the table were looked at after the fact, so a difference in one of them is a hint and not a finding.

**Waves again, because an older test disagrees.** [Fights that make you choose](2026-12-28-fights-that-make-you-choose.md) found that waves 16 s apart halve the fights lost (24 % against 48 %, 48 fights each). The 110 rooms above showed nothing of it, but three things were different there: later waves came in at a fixed spot, a wave came early if the one before was beaten, and the rules are newer. So 130 other rooms were played on open ground with pillars, with later waves coming in from just off the screen of where the wizards were by then, by both sets of rules, and with waves that come early or wait out their 16 s.

| Rules | | Lost of 130 | Not over in 120 s | Health bars | Against at once |
| --- | --- | --- | --- | --- | --- |
| New combat | at once | 22 | 5 | 0.68 | |
| | 16 s, or sooner once beaten | 22 | 3 | 0.78 | +0.10 ± 0.09 |
| | always 16 s | 23 | 3 | 0.77 | +0.09 ± 0.09 |
| The older ones | at once | 11 | 0 | 0.50 | |
| | 16 s, or sooner once beaten | 9 | 5 | 0.59 | +0.09 ± 0.07 |
| | always 16 s | 10 | 5 | 0.59 | +0.09 ± 0.07 |

So neither the spot, the rules nor the pause explains it. Waiting changed the fight in only 30 and 34 of the 130 rooms: in the others a wave was hardly ever beaten before the next one came, so there was no pause to have. That may be the difference (the older waves were four to six enemies or a brute with two archers), or that those waves differed from each other and came from two sides in turn, or the older scripted wizard, or partly luck. None of these has been tried. Here every wave was alike. The script heals as it goes, so a longer fight can cost more health in all without being more dangerous.

**How far to trust it.** The scripted wizard Blinks less and shorter than the user does. A wizard who falls stops losing health, so the extra is a little low where fights are lost.
