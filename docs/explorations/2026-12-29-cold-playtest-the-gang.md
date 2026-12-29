# The gang, played by two who don't know it

2026-12-29. The user asked for agents to look deeper at the land stories, "particularly after they're implemented so that they can catch issues" (chat, 2026-12-28). Method: the `playtest` skill on `#landb1114e04`, [the gang](../decisions/design/2026-12-29-the-gang.md), one fresh player at a time with nine runes, only pictures and real inputs. The first had PR 1159's build and 220 moves (9 min 35 s of game time), the second the same with the map mended (1 below) and 225 moves (11 min 30 s). The project's notes were in their context, and both said they left them out.

![Nine stills from the second run, in the order they came](../reference/playtests/2026-12-29-the-gang.jpg)

**The first never met the story.** The map lit up some archers, they followed the light, and Morten stood on the other road. They fought four goblin camps with no reason to: "very little talk or discovery in between".

**The second followed it from the gate to the armchair.** They suspected Morten at once ("I suspected him at once"), read the hay as a protection racket, were told of the armchair by the innkeeper and then found it: "Ivar complains about it, says where it is, and there it is, on poles. This was the best moment." "Every speaker is funny and clear in one line." They reached the chief as their moves ran out, so nobody has yet played his chase, the barn or the ending cold.

## What went wrong, worst first

1. **The map sent the player away from the story.** People who had not spoken yet already counted as having told of a place. Fixed, and the map now [lights up whoever begins a story](../decisions/design/2026-12-29-the-map-lights-up-who-begins-a-story.md).
2. **Morten said nothing after Pots was beaten**, with the player waiting eight seconds beside him: "the biggest let-down in the story". A post of his own gate stood between them, and he only spoke with a clear way to the wizard. Fixed: within 6 u people speak anyway. It hid the way to the barn as well.
3. **The villagers stayed silent while goblins were left**, so the player thought it was broken. Fixed: with no goblin near them, they whisper that it isn't over.
4. **Losing the carried villager looks like saving them.** [#1161](https://github.com/magnevan/wizard-sim/issues/1161)
5. **A fight you back away from starts over with the dead in it.** [#1162](https://github.com/magnevan/wizard-sim/issues/1162)
6. **The night raid.** Both players. [#1165](https://github.com/magnevan/wizard-sim/issues/1165)
7. **A goblin stuck in a fence corner.** [#1164](https://github.com/magnevan/wizard-sim/issues/1164)

Known already and met again: going down is unexplained (#1143), blank signposts (#1147), Esc opening the menu in a fight, whose "again to go" now saved the journey.

Also said, and not filed: the panel at the bottom hides enemies; queueing a rune that isn't ready stops the others from filling; the pale dots on the map held nothing they could use; three coins for every place feels flat.

**Not to trust from these runs.** The game stands still while the player thinks. "Flames that hang in the air" are the effects running slower than the game in this method.
