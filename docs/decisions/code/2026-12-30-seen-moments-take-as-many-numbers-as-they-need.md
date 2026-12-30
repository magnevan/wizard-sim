---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# The moments a match has seen take as many numbers as they need, and full lists fail a test

**Context.** A match remembers which held moments (`sim/src/moment.ts`) it has shown as bits of one number. The lake's ending took the 32nd. The next moment, id 32, would have shared its bit with id 0: a match that had seen the necromancer's call would have skipped it, with every check green. What a player owns is packed the same way (`sim/src/worn.ts` `ownsWord`): ten items fill the bits below what is worn, though its comment promised sixteen. The things to use once fill their four bits too.

**Decision.** The seen bits go on into another slot of `w.moment.n` once the list passes 32 (`seenAt`). Today's 32 still fit in one, so the state has the same shape and old snapshots and recordings load. `numbers-of-their-own.test.ts` checks that every moment has a slot, and fails at an eleventh item or a fifth thing to use once.

**Not done.** Room for an eleventh item. It changes what a page keeps and what it tells the match, so it goes with the item that needs it.
