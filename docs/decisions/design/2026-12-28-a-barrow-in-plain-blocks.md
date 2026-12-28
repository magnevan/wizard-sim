---
status: accepted
date: 2026-12-28
topic: Rooms, Survive, death
---
# The first indoor place is a barrow, tried in plain blocks

**Decision.** Magne, 2026-12-28, picked "Barrow with the dead" as the first indoor place to try as plain blocks, over a goblin mine and a cellar under an inn. It is `?room=barrow`: a first chamber, a gallery whose dead climb out of the wall behind you, a side tomb nobody has to enter, and a hall that shuts. The layout, counts and looks below are a first try, not Magne's decision.

- **A room is dark and empty until somebody comes in.** Nobody hears you from next door, and you can't thin a room out from outside it.
- **The hall's door falls once everyone on their feet is inside.** Until then those in the hall stand still, unless somebody hurts one or walks up to them. So nobody is shut out or shut in alone.
- **Shut in, the fight comes from the sides:** the niches open twice. The doors rise when everybody is beaten.
- **Falling costs the fight, not the place.** With everybody down the party starts the same fight again, whole. Who sank too deep to be healed gets up once a fight is over.
- **A friend who joins or comes back** while the hall is shut is let in to the others. One who has left doesn't hold the door up.
- **Runes come back at 0.5 a second,** as in the newest fights, not the arenas' 0.8.
- **A friend adds 0.4 of the first count** of skeletons. The numbers are `BARROW` in `sim/src/barrow.ts`.

**What scripted wizards showed** (eight runs each; they play worse than people, and they don't mind friends in their line of fire):

| Wizards | Got through | Time | Started the hall over |
|---|---|---|---|
| 1 | 8 of 8 | 1:34 to 2:08 | 1 or 2 times |
| 2 | 8 of 8 | 1:32 to 3:02 | 1 to 3 times |
| 4 | 7 of 8 | 1:30 to 3:04 | 0 to 4 times |

- The one party of four that didn't get through was still at the hall after four minutes, on its eighth try.
- Standing still in one spot of the hall is worse than moving. Four in its corner never won in four minutes (four runs), and two in its middle won two of six. One wizard shooting from the doorway got through in five of eight, with more falls.
- With four, more than a third of all the harm they took came from their own friends' spells: 4,893, against 8,009 from the blows of the dead, over eight runs.

**Tried and dropped, together:** the hall's dead hunting from the moment the first wizard came in, and 0.6 of the first count for each friend. With three or four, the one in front fell before the rest arrived, and only four of sixteen runs finished in four minutes (at 0.8 runes a second).

**Open, for Magne to play.** Is being shut in tense or annoying? Is there one spot that wins? Can four fight in there without killing each other?
