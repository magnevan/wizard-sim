---
status: proposed
date: 2026-12-29
topic: Menus, UI and onboarding
---
# No stray click ends a journey

**Decision.** On a road or a land, half a minute after it began or at once where the party came on from another, choosing another scenario in the Esc menu, or a match or a room under Multiplayer, takes two presses on the same row: the first only turns its tag red, "Ends this journey, again to go". The number key for the practice ground does nothing by itself then. An Esc that comes up to half a second after a cast took the last rune from the queue still counts as meant for the queue, and opens no menu.

**Why.** A fresh player pressed Esc in a fight to clear the queue, just after a held spell had used it up. The menu opened, their next click fell on "Survive", and the whole journey was gone without a word ([the playtest](../../explorations/2026-12-29-cold-playtest-the-taken.md)). Nothing saves a journey through generated land.

**Rejected.**
- A box that asks "are you sure?": one more screen, and Enter pressed twice in a hurry goes through it all the same.
- Saving journeys: worth having, and larger. This is needed until then, and still sensible after it.

**Record.** `goesAhead` and `escAction` in `game/packages/client/src/menu-nav.ts`.
