# The lamps, played by one who doesn't know it

2026-12-29. The user asked for agents to look deeper at the land stories, "particularly after they're implemented so that they can catch issues" (chat, 2026-12-28). Method: the `playtest` skill on `#landb18fe3d9`, [the lamps](../decisions/design/2026-12-29-the-lamps.md), one fresh player with nine runes, only pictures and real inputs: 273 moves, 15 min 40 s of game time, on commit 748dd5c4f. The project's notes were in their context; the player says none of them told about this story. The journal and every move are in the project's files, `land-tales/playtest-lamps-1/`.

![Nine stills in the order they came: Per in the street, wolves by day, the shaman's camp, wolves at the antlers, the town again, Egil in his tree, the ring at night, and the stag down twice](../reference/playtests/2026-12-29-the-lamps.jpg)

**They followed the story from the road to the last fight, and stuck there.** They had it right without help: the mayor's greed, the hunter's shot, the goblins only thieves. "Three people each giving a piece of the solution. I worked out the plan myself and it felt clever." They found that they are the bait and that a stone or a raised wall stops the stag, and had it down four times. Each time they ran to its head with the antlers, and nothing took them. "In real life I'd ask a friend or look it up."

**What they loved.** The ring at night ("took my breath away"), the stag that turns white while the herd stops to look, the wolves that run beside you at sunset ("the loveliest moment of the game"), people without shadows, wearing the antlers and being spoken to about them, and the lines.

## What went wrong, worst first

1. **Nothing said that the stag has to be beaten before it takes its antlers.** Everybody in the story tells you to make it solid and give them back, so that is what they did, and never struck it. Fixed: beside it as it lies there the screen says "It still fights. Hurt it while it lies there", the key no longer drops the antlers there, and Egil now says "You'd have to make it solid first. And then tired."
2. **At dusk the stones said "Nothing runs here by day".** They couldn't tell whether to wait. Fixed: from sunset on it says that it gets dark soon.
3. **The use key drops what you carry, and nothing says so.** It cost them the antlers three times when they meant to talk or give. [#1200](https://github.com/magnevan/wizard-sim/issues/1200)
4. **Edda's hint to wait by a fire was gone in a blink**, because somebody else spoke as the player walked on. The new line at the stones says the same.

Known already and met again: going down is unexplained (#1143), blank signposts (#1147), being struck while down with nobody to help (#1155).

Also said, and not filed: a full health bar reads as empty, being nearly black; the first goblin fight is hard; a queued spell that couldn't go off spoiled the next one; Fire doesn't light the street lamps by day, in a story about lamps; nobody thanks you at the woodcutters'.

**Not to trust from this run.** The game stands still while the player thinks, and they aim by typed positions while the view slides, so their missed beams say little. The stag's fight was never fought as meant, so its second and third round are still unplayed by anybody fresh.
