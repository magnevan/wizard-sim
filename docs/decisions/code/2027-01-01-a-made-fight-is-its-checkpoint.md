---
status: accepted
date: 2027-01-01
topic: Sim and determinism
---
# A made fight travels as its own checkpoint

**Decision.** A fight that is in no list (the game master's) is plain data, and its whole text is the room's `checkpoint`: `made:` and then JSON (`packages/sim/src/made.ts`). In the world it is `World.made`, and the number that says which fight is on is `MADE` (254) for all of them.

**Why.** The checkpoint already goes everywhere a fight's id goes: through a door, into another go, into recordings, reports and the scripted wizards' runs. A recording of a made fight plays again with nothing beside it, and no list has to be kept in step between the page, the recorder and the tools.

**What has to hold.**
- `readMade` knows every field and refuses the rest, with a message the game master can act on, and gives the same text back for the same fight. Ids get `gm-` in front, so none can pass for a fight in the lists.
- `World.made` isn't in the snapshot: it never changes while a room is on. What replaces a world whole copies it (`replaceWorld`).
- A fight is checked twice: its form, and then in its place (`fightFlaws`): nobody inside a rock, off the screen at the start, or too near.
- What `readMade` takes, it takes again in its kept form: a checkpoint that can't be read would fail as somebody walks in.
- 12,000 characters at most.
- A link with `?at=made:…` begins such a fight in the public game too. That is left as it is: the reader is strict, and names go on the page as text.

**Rejected.** Adding to `ROUNDS` while the game runs: a fight's number is its place in that list, and recordings keep the number. Writing a file under `packages/` and letting the dev server reload it: that reloads the page, and the player's hall, rating and rules go with it.

**Co-op** needs more: a start message with a string over 128 characters is refused whole (`net/peer-msg.ts`). So a made fight's checkpoint never goes into one (`forFriends`), and it needs a field of its own there, read with `readMade` on every machine.
