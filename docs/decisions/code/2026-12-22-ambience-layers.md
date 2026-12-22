---
status: accepted
date: 2026-12-22
topic: Audio
---
# Ambience is shared layers whose levels follow where you stand

**Context.** The 3D game had no background sound since the pixel game went ([#38](https://github.com/magnevan/wizard-sim/issues/38)). The opening is one big room with several places in it, some of which may still move, so one track per room doesn't fit.

**Decision.** A place is a set of looping layers with a gain each, in `game/packages/client/src/audio/ambience.json`. `ambience.ts` works out every layer's level from the listener's position, and `AudioEngine.ambience` eases the playing loops to those levels, fetching a layer the first time it's wanted. Places stand on the room's markers, so moving a place on the map moves its sound. `scripts/make-ambience.py` builds the loops from `content/audio/sources/ambience/`.

**Why.** Places next to each other share layers (the birds and wind between them), and a shared layer keeps playing while its level moves, so nothing restarts at a border. It costs less to download than one long track per place. Levels are read from the state each time and never from events, so a rollback or a late join can't leave the wrong one playing.

**Rejected.**
- One finished loop per place, crossfaded: two similar loops overlap at every border, and every change of balance is a new file.
- The old engine's `bed` calls: one bed at a time, by room. Nothing called them any more.

**Consequences.** Balance is data: a mix changes without rendering anything. Until a set is picked it is silent unless the page is opened with `?ambience=` (`ambience-trial.ts`), where B switches set and V the mood. The start court, courtyard and yard have an uneasy mix but nothing in the sim that says when to play it yet.

**Record.** [#38](https://github.com/magnevan/wizard-sim/issues/38).
