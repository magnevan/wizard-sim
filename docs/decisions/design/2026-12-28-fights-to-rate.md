---
status: accepted
date: 2026-12-28
topic: Balance and tuning
---
# Made fights are played and rated in a place of their own, beside a sealed guess

**Decision.** The game has a room (`#challenge`) with a list of fights made by agents. Each fight comes with its builder's guess: how hard it looks, how hard it is, how fun, and the choice it should force. The player says how hard it looks, fights it, rates it, and only then sees the guess. They can fight it again or watch it back. Each rating sends a report that holds only that fight. It works with friends too: everybody rates on their own page, and the host picks the fights.

You walk up to a fight: its enemies keep their places until you come near or strike, so you can prepare first. Only a fight that is about being surprised begins at once, or one where they are on their way already ([since 2026-12-30](2026-12-30-no-easy-way-out-of-a-rated-fight.md)).

The fights stand at real places along the first road through the wilds: the goblins' camp, the village, the dark town's street, a glade, beside the road. A fight there meets the ground the game has, and it looks like the game. The user asked for it: "Can we make environments look better".

**Why.** The user wants encounters with interesting choices "Ideally without me needing to test and iterate on every one in the long term", and asked for "some sort of world where agents can build challenges, make predictions about how they'll play and we rate them at the end. Maybe with the option of replaying them as well. Reports should be localized to those fights" (project chat and thread, 2026-12-28). A guess written down before the rating shows how far a builder's sense of a fight is off, and gets better only if it can be wrong. On friends: "It'll work in multiplayer too? Obviously balance will be a bit different". On preparing: "in the game you're able to prepare somewhat before encounters, so there should generally be an allowance for that, unless the scenario specifically calls for it", and "Usually you walk up to an encounter, except for in camp. Maybe in later scenarios it'll happen as you enter a room."

After his first rated fight the user asked for room to write ("We should make it able to take much more text (and not be a single line)") and for replays in which "it should be possible to skip ahead, and we should automatically skip until the first action is taken". Moving, casting and any other key count as the first action; aiming doesn't.

On numbers of players, after an evening with a friend: "I wonder if we should try to make two player versions of the fights as well. I'm thinking we need to explore how to tune difficulty when its about different number of players" (2026-12-29).

The builders' own calls, open to change:
- Hard and fun are rated apart, because a trivial crowd can be fun and a deadly fight dull.
- The guess stays hidden until the rating is in, and a rating given by somebody who knew it counts less.
- A fight has the same enemies however many play. Fights for two are fights of their own, with their own guess, and a rating counts against the guess only when as many played as it was made for. With friends the list begins with the fights for two, alone with those for one.

**Rejected.**
- Rating inside the generated lands: the user thought "maybe it'll be a little cleaner as a standalone experience", and there a fight depends on what came before it.
- Fights that scale themselves to the number of players: the rule for it is what we want to find out, so each fight for two is made by hand and tries one way of making it harder ([what a friend is worth](../../explorations/2026-12-29-what-a-friend-is-worth.md)).
- A bare field of sand, tried first: every fight looked the same, and nothing on it could be used.
- A countdown before each fight, tried first: "It sounds a little artificial compared to the game."

**Record.** How to add fights and read the ratings: [game/tools/challenges/README.md](../../../game/tools/challenges/README.md). What it builds on: [what each role brings](../../explorations/2026-12-28-what-each-role-brings.md).
