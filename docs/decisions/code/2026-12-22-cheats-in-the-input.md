---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# Cheats travel in the player's input

**Context.** The Tools panel's cheats edited the world from outside `step()`, so they were off in a match: one page's edit would have parted the worlds. Magne wants them in multiplayer for playtests, and controls to give or take each player's runes to skip ahead.

**Decision.**
- A cheat is a small record (sim `cheats.ts`), and in a match it is written into its player's next input: a flag, a byte for which cheat and for whom, and the element presses and aim as its details. `step()` runs it first and hands on the input without it. Every peer then runs it on the same tick, and rollback, rejoins and match logs carry it with nothing added. Held buttons and walking go on under it; the tick's element presses can't, so the panel waits for a tick with none.
- The guess at a remote player's next input repeats their held buttons only (`HELD_BUTTONS`), or one spawn would be guessed again every tick until the next packet.
- What stays on (infinite runes, god mode, all of Sigil, runes given or taken) is world state, `World.cheats`, so a snapshot holds it. It adds bytes to every world, which moved every pinned hash. With that pool left out of the hash, all the old ones still matched.
- Runes are kept as a difference from what the game gives, per player and element, capped at the element's full size. When the level teaches an element, runes taken from it come back, and runes given ahead of it are not added on top, so a lesson still works after cheating.
- They go along to the next room (`WorldOpts.cheats`, the match's start message), but not into a save.
- Anyone in the match can use them: a room is friends with a code, and the host is not always the one testing.
- Offline the panel still applies a cheat at once, so it works while paused. The match log keeps a snapshot for it, as before.

**Rejected.**
- A scheduled message like the tuning's (`tune`). A late one rewinds, but past the rollback window it can't, a rejoining page would need the list, and a match log would have to learn a second stream.
- Raising the campaign party's own pools. It is shared by all players, and would be saved as progress.

**Not online.** Pause, step and speed (each page runs its own clock), and the director drill, which wraps the world's mode in code no snapshot carries.
