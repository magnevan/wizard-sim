---
status: accepted
date: 2027-01-01
topic: Rooms, Survive, death
---
# The game master builds rooms and set pieces out of small parts

**Decision.** A made fight can bring three things besides its enemies, all as data in the fight itself, so the [game master](2027-01-01-a-game-master-for-the-fights.md) can invent one while you play without touching the code:

- **Rooms**: floors, walls and doors. Walls stop spells and Blinks, as in the barrow. An iron gate opens when something happens; a wooden door can be barred by standing at its bar, as in the [guard post](2027-01-01-a-guard-post-held-room-by-room.md). A fight under ground is black outside its rooms and lit by lamplight.
- **Things** made of plain coloured shapes (balls, boxes, posts, cones, gems, rings, discs) with a word over them: a heart, a bell, a crown. They lie there to be taken, stand there to be stood by, or block the way.
- **Acts**: when something happens (a time, a thing taken, a while stood by one, somebody falling, few enemies left, low health, a while after another act), something is done: health, runes, a boon for some seconds (runes come back faster, more harm, less taken, quicker feet, health a second), enemies out of the ground, a burst, a thing put down, a gate, a line of words, the win.

A boon shows as a coloured ring under whoever has it, which empties as it runs out, and by name under the fight's own. What is about to burst or climb out shows a red ring first.

**Why.** The user (chat, 2027-01-01): "I think the main gaps is that I'd like it to be able to make indoor locations, and it would be very cool if it could script some set pieces, maybe add some models with simple prototype graphics. So it could invent things like "an item you pick up and it gives you X life, or Y increased regen over seconds". Or maybe things like giving everyone a certain buff at a certain time". That these are parts to combine, and which parts, is Claude's reading of it.

**Trade-off.** Combining parts reaches only what the parts can say. An idea that needs a new one (something you carry, a thing that moves, a rule of two conditions) waits for a code change. The gain is that whatever the game master writes can't break the game, plays the same in a recording, and is checked before you walk in.

**Rejected.** *Code written live by the game master*: it could do anything, but a slip would stop the fight, editing the game reloads the page, and a recording would need the same code for ever. *Models for the things*: a minute or more each, for something that may be met once; an idea worth keeping gets a real one later. *The building system for the rooms*: its houses are made when a land is, not while somebody waits at the door, and plain walls say "prototype" honestly.

**Not in it yet.** Friends. Everything is part of the shared world already, but the message that starts a match still has no room for a whole fight.
