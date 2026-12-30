---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# A journey is kept by name, with a copy of its land

**Context.** The rules and the lands change many times a day. `onward.ts` already carries what a party has from land to land, as lists of numbers whose places follow the order of the elements, the pack and the items, which is right between two pages of one build and wrong for a file that lies for a month.

**Decision.** `sim/src/journey.ts` writes the same things down by name (`keepRoad`) and turns them back into those lists (`roadOf`), so that a kept journey comes into a world by the way that exists already. A name the build doesn't know is passed over, a missing one gets what a new party has, and a number is cut to what the rules allow. The client keeps them in localStorage (`journeys.ts`) and a copy of the land's file in IndexedDB (`land-copies.ts`), because the page drops a dealt land once a later batch replaces it. The page's own file is asked for first, so that a match's players have the same. If neither can be had, or the sim throws as it makes the land, the journey goes on in another land with the same story.

`packages/client/test/saves/` holds one file for each shape a save has had, and a test goes on with every one. Add a file when the shape changes; never edit one.

**Items** are not in it, since each page tells a world what its player owns (`items-store.ts`). That word used to light the crown anew. Now it only does if somebody has said theirs in that seat before, so jewels used up on a journey stay used.

**Whose journey a match is.** The page that leads a match goes on with its own journey there. A guest goes on with their copy of the match's journey, or begins one, so a host's party never lands in a journey the guest had alone. A guest who leaves a match and plays its world on is then the wizard in the first seat, which isn't theirs, so nothing more is kept until they go somewhere else.

**Rejected.** A snapshot of the world: tied to one build's layout, and large.

**Consequences.** A land that loads but whose stops have moved on isn't noticed. A friend who can't fetch a match's land [gets it from the others](2026-12-30-a-friend-sends-the-land.md).
