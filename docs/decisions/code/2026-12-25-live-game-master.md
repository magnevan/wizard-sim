---
status: accepted
date: 2026-12-25
topic: Client and UI
---
# A live game master through the dev server

**Context.** Magne wants Claude to watch a trip while he plays it, and to change encounters live, so testing doesn't wait for a new map. What works should later go into the generator. He plays from the dev server on his laptop, alone at first.

**Decision.**
- Claude is an ordinary Claude Code session on the same machine, working from a skill (`.claude/skills/game-master/`). It reads and moves through `npm run gm`, so no API key is needed and nothing of it is in the public build.
- The page tells the dev server the news over Vite's own WebSocket, as the map editor's does (`src/gm/`, `gm/hub.ts`). `gm wait` holds its answer until something needs a decision, so Claude spends nothing while nothing happens.
- A fixed set of moves ([moves on the trip](2026-12-25-moves-on-the-trip.md)), plus two: `replay` (a stop again, for when a player asks) and `tune` (health, damage or speed of a kind of enemy, in steps). They go as cheats in a player's input ([cheats](2026-12-22-cheats-in-the-input.md)), so a match and its log carry them. Each fits the one byte a cheat has.
- What enemies are tuned to is the trip's state (`Trip.foes`), not the Tune panel's values: those are the page's own, are kept between visits and touch every room.
- A move is tried on a copy of the world first. So a refused one is never sent, and Claude is told why.
- Tuning reaches enemies who are laid but haven't noticed anybody. After a wipe a stop's survivors go back to that, so a wall can be eased while the party gets up.
- Players read of a change, and judge it, only once they have come to it. The server holds back the text until then, not only the panel.
- One page is asked and believed: the lowest seat on a trip, among the pages on the same machine. A friend's page over the network can write to the game master and judge, nothing more: what the page says goes straight to a Claude with a shell.
- The log is a file a day in `game/gm-log/`, ignored by git: the repo is public and it holds what players wrote.
- `/__gm/` answers only this machine, and only with an `x-gm` header, which another site's page can't send to it.
- At the end of every try at a fight each player's numbers come along: the lowest health, Concentration and runes, runes spent, casts, damage by spell and who hurt them (`src/gm/fight-stats.ts`). Falls and time alone don't tell a close fight from a careless one. The log keeps them as numbers, so trips can be compared.
- A hit is credited to the player's last spell of that element, not simply the last spell as the F4 meters do: a turret or a burn often works on while a spell of another element is cast. Two spells of one element are not told apart, and a weapon's swings count for a spell.
- Runes are what left the player, with the regrowth of each tick put back. Without that, what a held beam costs is hidden by what grows back.
- Events are counted a second late, so that a friend's spell that rollback puts in afterwards replaces what was first seen of that tick.
- What isn't always needed is asked for, not sent: how a fight unfolded, who waits ahead, what each player has (`gm fight`, `foes`, `players`; `src/gm/fight-line.ts`, `ask.ts`). Each question is logged: one asked every time belongs in the news. A picture of the screen is left out until a trip shows that it is missed; it costs far more to read.
- A goblin's plain blow names who struck it in its own event field, `by`. In `src` it would make the view rock the player at every blow.
- A move is reported done when the world has counted it (`Trip.made`), since in a match it runs some ticks after it is sent.

**Rejected.**
- Calling the Claude API from the page or the server: a key on the machine, a cost beside the plan, and our own loop to write.
- Letting Claude edit code or data while they play: the dev server would reload the page, and the trip with it.
- Asking the page every few seconds: each look is a turn Claude pays for.

**Known limits.** Reloading the page loses the trip, as it does without a game master. In a match the news comes from predicted steps, so a health number can be slightly off.
