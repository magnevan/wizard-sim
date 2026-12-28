---
status: accepted
date: 2026-12-28
topic: Balance and tuning
---
# Made fights are played and rated in a place of their own, beside a sealed guess

**Decision.** The game has a field (`#challenge`) with a list of fights made by agents. Each fight comes with its builder's guess: how hard it looks, how hard it is, how fun, and the choice it should force. The player says how hard it looks, fights it, rates it, and only then sees the guess. They can fight it again or watch it back. Each rating sends a report that holds only that fight. It works with friends too: everybody rates on their own page, and the host picks the fights.

**Why.** The user wants encounters with interesting choices "Ideally without me needing to test and iterate on every one in the long term", and asked for "some sort of world where agents can build challenges, make predictions about how they'll play and we rate them at the end. Maybe with the option of replaying them as well. Reports should be localized to those fights" (project chat and thread, 2026-12-28). A guess written down before the rating shows how far a builder's sense of a fight is off, and gets better only if it can be wrong. On friends: "It'll work in multiplayer too? Obviously balance will be a bit different".

The builders' own calls, open to change:
- Hard and fun are rated apart, because a trivial crowd can be fun and a deadly fight dull.
- The guess stays hidden until the rating is in, and a rating given by somebody who knew it counts less.
- With friends the enemies stay the same, so those ratings are kept apart from the ones given alone, which the guesses are for.

**Rejected.**
- Rating inside the generated lands: the user thought "maybe it'll be a little cleaner as a standalone experience", and there a fight depends on what came before it.
- Fights scaled to the number of players: another unknown in the guess before the guesses for one are any good.

**Record.** How to add fights and read the ratings: [game/tools/challenges/README.md](../../../game/tools/challenges/README.md). What it builds on: [what each role brings](../../explorations/2026-12-28-what-each-role-brings.md).
