---
status: accepted
date: 2026-12-30
topic: World, map and story
---
# A page about the land behind you comes up while the next one loads

**Decision.** When the party walks out of a land of the trip, a page covers the dark and the loading screen and tells how that land went, for everybody in the match:

- **What stood out**, up to four things, each with a picture of its own. A thing is unusual against the player's own earlier lands or against the others in the match. With nothing to compare to, only things that are remarkable by themselves show.
- **Awards**, from two wizards up, only for a clear win, and spread so that everybody gets one before anybody gets a second.
- **The numbers in short** for each wizard: favorite spell, shape and element, damage, falls.
- **Look closer**: spells, protection, elements, enemies, time, and what friends did for each other.

The next land waits until **Go on** (or Enter). In a match each player goes on by themselves and the match starts when all have. There the page goes on by itself once it has been up for 75 s and the land is ready, since a seat that isn't ready after 90 s is given up. A match started from the menu instead of the lobby waits for nobody, so there the page goes away as soon as the land is ready.

A land shows no page if it lasted under 90 s or had no fight. The last 20 lands of 5 minutes or more are kept in this browser, only to compare with.

**What counts.** Damage and favorites take only spells that can do damage, cast in fights. A favorite is weighed by how much rarer the others cast it, so that everybody's Frost spray isn't everybody's favorite. Protection is told by what it stopped and what got through, never by number of casts. How it is counted: [code](../code/2026-12-30-run-statistics.md).

**Why.** The user asked for statistics "both for the players enjoyment but also to help us analyze", in a view that highlights what is unusual, shows a core, and has panels to dive deeper, with everyone's data and awards in co-op (2026-12-30). They called the sketch reasonably close, with more rounds to come.

**Trade-off.** It stops the walk from one land into the next, which had just been made [one stretch](2026-12-26-one-land-into-the-next.md). The load takes most of that time anyway, and one key goes on. In a match the slowest reader holds the others for up to 75 s; the waiting page names who isn't ready.

**Rejected.** A page at the end of each fight (it breaks the walk). A score or a rank: it would judge play that is meant to be tried out.
