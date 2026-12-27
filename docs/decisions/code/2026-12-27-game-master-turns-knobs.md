---
status: accepted
date: 2026-12-27
topic: Client and UI
---
# The live game master reads and sets the Tune panel's numbers

**Context.** On the first evening Magne had turned rune and Concentration regen down in the Tune panel, and the [game master](2026-12-25-live-game-master.md) judged the fights without knowing. He wants it to see the tuning values and change them.

**Decision.**
- `look` ends with every value that isn't the game's own. A change made in the panel is news once it has stood for 2 s, so a slider being dragged is one line, and the log has it with its tick.
- `knobs <words>` searches the ids, groups and the panel's own notes. Hundreds of numbers are too many to send with every look.
- `do set <knob> <value>` goes the way the panel's own changes go: at once offline, and in a match on a scheduled tick for every page (`NetPlay.proposeTuning`), so rollback, a rejoin and the match log already carry it. Only the host's page can send it, as with the panel.
- A second change is made on top of what is scheduled, not only of what is in force, or it would undo one still on its way. The panel does the same now.
- What the game master sets is lent (`tune-io.ts` `lend`): the player's saved tuning keeps their own value, and it comes back when they leave the trip. A value the player turns after that is theirs.
- The players are told at once, unlike of a move ahead of them: it is in force, and nothing is spoiled. A friend's page says it too, whoever changed it and once it has stood for a second, also in the built copy, which has no F10.
- A number this room doesn't read is refused with the panel's own reason, so nobody waits for an effect that can't come.

**Known limits.** When the host reloads the page in a match, what was lent is forgotten: the values stay in that match until somebody changes them, and the saved tuning is still the player's own. When a match leaves the trip for another room, that room is made with the game master's values, and they go back half a second later.

**Rejected.**
- A cheat in the input, as the other moves are: its argument is one byte, and the scheduled tuning is there already.
- Replacing `tune` with `set`. `tune` belongs to the trip's state and leaves those already fighting as they are; `set` changes the rules for everybody at once.
