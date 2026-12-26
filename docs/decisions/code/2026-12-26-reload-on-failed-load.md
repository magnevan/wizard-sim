---
status: accepted
date: 2026-12-26
topic: Client and UI
---
# A failed load reloads the page once, then asks the player

**Context.** A friend joining over the home network got `Failed to fetch dynamically imported module` for one file of the dev server and sat on a loading screen whose clock kept running (issue 891).

**Decision.** `game/packages/client/src/boot-fail.ts`. A failure of the page's first load reloads the page once a tab; a second one covers the loading screen with plain words and "Try again". A room switch whose files don't come shows a message that can be closed, with the offline world standing still under it, and never reloads by itself.

**Why.** A browser may remember a failed module for the life of the page, so asking again in place isn't dependable for code; a reload is, and the files that did arrive are mostly in the browser's cache. Any error counts, not only network ones: their texts differ by browser and loader, and a real bug costs one extra load before the message.

**Rejected.** Retrying each file where it's loaded: many loaders, and no help for modules. Reloading every time: a bug would loop. Reloading mid-game: it ends the player's run.
