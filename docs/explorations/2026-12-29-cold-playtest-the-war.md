# Cold playtest: the war

Two fresh agents, build of PR 1199's branch (merged as `c61e181e`). One played the test room of [the last fight](../decisions/design/2026-12-29-the-ice-on-the-wagon.md) (129 moves, 209 s of play), one the whole land `landb166bef1` from its road (73 moves, 229 s). The second ended early in the last round, when the machine ran out of memory, so a third played the end a day later ([below](#the-end-played-cold)).

**Meant:** understand that goblins act out a letter; open the ice and hit the warlord through the hole; see that the buckets close it; laugh.

## What worked, for both

- The letters. "The best writing in the test", and "It doesn't say that." / "It says I win!" got a laugh from each.
- The buckets, worked out by watching one run from the hole to the wall.
- The line that marches like the text says, the wagon hauled back up by brutes, and the tracks in the snow, which led one of them after the wagon.
- Tormod: who he was, what he wanted and where to go next were clear at once.

## Found and fixed

| Seen | Cause | Now |
|---|---|---|
| Melted a wall while the line still marched, hit him through it and saw nothing happen (land, moves 35 to 39) | He couldn't be hurt before the wagon had run | A hole made early counts, down to 0.8 of his health |
| Lost the last round three times, to small goblins more than to him (room, 81 to 129) | They hit with full strength, two new ones every 13 s | They hit with 0.7 of it, as the line does |
| "He wears what is left of the ice" says what he is, not what to do (both) | | "Melt it, and stop the buckets" |
| The round started over with no word (room, 69 and 111) | The reader repeated an old line | "It says you got up again." |
| The wagon left the view and nothing pointed after it (both) | He had no mark of his own | A gold mark with his pot at the edge of the view |
| "Pull! Pull, you lumps!" once the wagon lay in pieces (room, 35) | The line outlived its round | A new round drops the last one's line |

| Neither could read their own health: the bar looked dark at 100 of 100 (both) | In every fight of the game: the help panel's `.hp img` rule also caught the pictures of the new bar over the wizard, so its fill was laid out under the bar | The bar has a class of its own, and a test looks for such clashes ([#1203](https://github.com/magnevan/wizard-sim/issues/1203)) |

## Found and left

- Going down says nothing ([#1143](https://github.com/magnevan/wizard-sim/issues/1143) again).
- He often just stands, and his swing gave no warning. (He has moves of his own since PR 1209; the third player found the swing "big, slow, readable, thrilling to dodge".)
- Tormod says that they took his boots, and wears a pair. (In socks since PR 1209.)
- The throne of chairs at the drill promises more than a view: "nobody home, nothing happened".

## Doubted

- "Beams miss him": they aimed at where he had stood in the last picture. Aimed at his feet, they hit.

## The end, played cold

A third fresh agent, 2026-12-30, on PR 1209's branch: the same land from the road before the fort to the captain in his yard, 119 moves, about 6.5 minutes of play. It won at the second go and never went down.

**What worked:** each line read aloud is what the goblins do next. "My ice!" confirmed at once that fire was right. The wagon at the gate below a wall full of people was its most exciting moment, and the captain's "That one's true" turned the whole story round for it.

| Seen | Cause | Now |
|---|---|---|
| Fell back up the hill from three shield goblins who were on its heels; they vanished and the round began anew (36 to 39) | More than 48 u from the slope's middle for 6 s counted as gone, chased or not | Nobody is gone with one of his close after them; else it takes 62 u and 12 s |
| Looked for Tormod afterwards to bring him the news, and never found him or his boots, this story's reward (113 to 119) | He turned up in the yard only once everybody was 34 u away from it, and the warlord gives up 20 u from there | He is there as the warlord gives up |
| Two brutes stood there out of nothing, one beside it (67) | They came in at the top of the slope, on screen | All but the marching line, which forms behind the wagon, come from past the edge of the view |
| As he gives up the ram hung in the air, then stuck through his middle for good (100 to 112) | It fell straight down, and not before the scene was over | It drops into the snow at his left as he sits |
| Ram and warlord stood in the gate's tower in the scene at the wreck (75) | He came to his feet too near the wall | 1.6 u further up |
| "Make a hole in it" came long after it had done so (68) | Only the second round said it | The first round says it to whoever hasn't touched the ice after 12 s |
| His health hard to judge | His bar was as short as a small goblin's | Nearly three times as long |
| One ice hole half under snow (63) | It lay level on bent ground | It lies as the ground does, just clear of it |
| A red arrow at the beaten warlord (106), and nobody on the wall cheers (110) | They cheered only at the wreck | No arrow, and they wave when he gives up |

**Left:** in the first round he stands still between two waves while you burn him. A spell in the air stays frozen across the picture in a scene, as in every fight with scenes. Escape opens the menu with no rune queued and drops the runes otherwise. The people on the wall say nothing.

**Doubted:** time stands still while this player thinks, so the fight is harder than it found it. It had also read notes on this project, so its quick grasp of the letters proves little.
