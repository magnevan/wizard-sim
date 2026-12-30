# Cold playtest: the war

Two fresh agents, build of PR 1199's branch (merged as `c61e181e`). One played the test room of [the last fight](../decisions/design/2026-12-29-the-ice-on-the-wagon.md) (129 moves, 209 s of play), one the whole land `landb166bef1` from its road (73 moves, 229 s). The second ended early in the last round, when the machine ran out of memory, so the ending, the yard, Eskil and most of the land's own fights are not yet played cold.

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
- He often just stands, and his swing gave no warning. He has no moves of his own yet; look again once he has.
- Tormod says that they took his boots, and wears a pair.
- The throne of chairs at the drill promises more than a view: "nobody home, nothing happened".

## Doubted

- "Beams miss him": they aimed at where he had stood in the last picture. Aimed at his feet, they hit.
