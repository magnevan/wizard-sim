---
status: superseded
superseded-by: [design/2027-01-02-principles-not-a-table]
date: 2027-01-02
topic: Enemies
---
# Who gets harder where

**Decision.** The library of fight pieces is built around one table: eleven kinds of ground against eight columns of enemies, each told as the health bars they cost, with a mark where that is clearly more or less than in the open. An average over enemies, as the first version had, hides the one thing a designer needs: whom a ground is for. The page also shows each ground as a replay, the enemies and set pieces as pictures from the game, and advice ("good with", "does little", "too much with", "watch out") in place of test results. How it is made: [`game/tools/pieces`](../../../game/tools/pieces/README.md).

**Why.** The user on the first version: "The library feels like a somewhat rough draft. Much lower quality than some of the other docs. Maybe some agents can give feedback and they can iterate a bit" (chat, 2027-01-02). Three fresh agents, a fight designer, a judge of clarity and looks, and one who held it against the documents the user liked, agreed on the largest fault: it listed pieces and reported tests, and didn't say who is dangerous on which ground.

**What the table says.** 24 tries a cell, in health bars. Goblins, skeletons and grabbers cost 0.1 to 0.3 on any ground. Two brutes cost 0.3 in the open and 0.75 among pillars or in a small walled yard. Two dead knights with six skeletons cost 0.95 in the open, where the script won 21 of 24, and about 1.4 in every closed room, where it won 46 of 96. Lone archers do about half the harm at a narrow gap, in a passage or among pillars. Told to keep going back into the gap, the script is done in little more than half the time and loses about half as much health again.

**Corrected from the first version.** "A second door, or a way round the wall, cost the scripts nothing extra" was an average. By New combat and for each company, a room with one door and one with two are both harder for dead knights and for brutes with a healer, and a way round the wall still shows no clear difference. Pillars don't break up charges: dead knights cost as much with them as without. They only help against archers.

**Rejected.**
- All numbers in every cell: most differences are luck, and a reader can't tell which. So there is one number to a cell, and a mark only where two rounds of tries agree, the gap is over 0.1 health bars and over two standard errors.
- Only the difference from open ground in the cell: it hid that dead knights are the hardest everywhere.
- Plans with still dots: they showed where things stand and not what happens there. The replays are real tries by the scripted wizard, out of the same bench.
- Goblins, skeletons and grabbers as rows of their own: no ground changes them, so they are one.

**How far to trust it.** The scripted wizard holds a place badly and never prepares, so this ranks; it doesn't say how hard a fight is for a person. Only playing tells what a door is worth to somebody who defends it.
