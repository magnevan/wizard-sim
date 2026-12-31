---
status: accepted
date: 2026-12-31
topic: Tools, checks and tests
---
# A fight is measured from its film, by what threatens and not by what it cost

**Context.** The user wants AI to report whether a new fight has the pressures and feelings it was made for. So far a scripted fight was judged by health lost and wins, which say little about what the user will lose and nothing about why.

**Decision.** `tools/fights/measure.ts` reads a fight's film (`film.ts`) and nothing else, so a player's replayed fight and a scripted one go through the same measure. A pressure counts what threatens, whether or not it did harm: a well dodged brute still makes you react. Each has its own plain unit and three limits that make it a level from 0 to 3. The limits come from reasoning and are not fitted to ratings, which are relative to what the user had just played.

**Rejected.**
- One number for how interesting a fight is: there is nothing yet to check it against.
- Fitting the limits to the nine ratings: nine numbers, given on two days, fit anything.
- Measuring inside the sim as it runs: old reports replay only on their own build, and a film can be read by any.

**What stays open.** A film doesn't show what a ward took, how deep water is or which choices were clever.
