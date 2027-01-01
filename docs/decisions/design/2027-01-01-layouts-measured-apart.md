---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [one-door, two-doors, the-pillars]
fights-line: Three new fights between walls that neither spells nor Blinks go through
---
# A library of fight pieces, and the ground measured apart from who stands on it

**Decision.** Layouts are kept as data of their own (`LAYOUTS`, `packages/sim/src/challenges/layouts.ts`), and a bench plays the same seven companies of enemies on each ([`tools/pieces`](../../../game/tools/pieces/README.md)). What each layout, set piece and way of starting does is one short entry in `library.json`, marked played, measured or idea. Three fights to rate come from it, the first between walls: One door, Two doors, Between the pillars.

**Why.** The user asked for "a library, a taxonomy of enemies, terrain and set pieces and reliably understanding how they affect a fight", said we are "weak on set pieces and terrain/map layout", and wants "more indoor combats as well, which will limit movement a lot more" (chat, 2027-01-01). Three pairs of fights had [the same enemies on two grounds](2026-12-31-the-same-enemies-on-two-grounds.md); every other made fight changed both together, so its rating couldn't say which of them it was about.

**What was measured.** Health bars lost by the scripted wizard at the player's level, 12 tries each with two brutes and goblins, two dead knights and skeletons, and goblins with shields and bows. Both columns are by the trial rules for Blink (walls and big enemies stop it, long ones cost more), not by the game's own, where a Blink indoors stops only at the walls. "Surrounding" adds the trials in which enemies get round you and charges turn.

| Layout | Enemies as they are | Won of 36 | Surrounding | Won of 36 |
| --- | --- | --- | --- | --- |
| Open ground | 0.44 | 34 | 0.55 | 35 |
| A gap of 8 u | 0.43 | 34 | | |
| A gap of 3 u | 0.28 | 36 | 0.54 | 35 |
| A room with one door | 0.73 | 27 | 0.79 | 25 |
| A room with two doors | 0.61 | 30 | | |
| A hall with pillars | 0.65 | 29 | 0.78 | 28 |
| Short walls | 0.37 | 35 | 0.55 | 33 |

- Walls make a fight harder only for what survives the first burst. Sixteen goblins or ten skeletons cost 0.07 to 0.24 everywhere.
- A second door, or a way round the wall, cost the scripts nothing extra. They hold a place badly and prepare nothing, so this is a question for a player.

**The three fights**, by the scripted wizard at the player's level, and by New combat ([the set of trials](2027-01-01-new-combat-as-one-switch.md) for the next play session):

| Fight | How it starts | Won | Health bars lost | New combat: won | Health bars lost |
| --- | --- | --- | --- | --- | --- |
| One door | 20 s to make ready | 12 of 12 | 0.7 | 8 of 12 | 0.8 |
| Two doors | They are coming already | 11 of 12 | 0.7 | 10 of 12 | 1.0 |
| Between the pillars | You walk up to them | 9 of 12 | 1.1 | 5 of 12 | 1.2 |

**What a fight can say of itself now.** `indoors`: its rocks are a building's walls, which spells and Blinks stop at (a rock shorter than 2 u is a pillar's side, which a Blink goes past). `ready`: this many seconds to make ready before they come. With `sudden` and walking up to them, a fight begins in one of three ways, and each of the three new fights begins another way.

**Rejected.** Real rooms of the building system for these: a room costs a day and a layout has to be changed in a minute. They are rock walls on a meadow until a layout has proved itself.
