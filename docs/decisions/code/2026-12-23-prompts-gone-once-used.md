---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The sim remembers which casts each wizard has used

A prompt that teaches a cast goes for good once that wizard has made it (the cold playtest of 23 December: "You've learned to channel fire" came back through the whole fight after the player had used it). The memory is `w.seats.used` (`sim/src/used.ts`), read from each tick's events, so it survives a rollback and a late joiner, and is cleared when a new player takes the seat.

- Rejected: keeping it in the client's HUD. A rollback's mispredicted cast would stick, and a reload or a joining player would be told everything again.
- The infirmary's ring is judged by the cast, not by whom it mended: the palm aimed into the crowd mends two of three, which used to retire the ring's prompt untaught.
- "Light the crystal" stays after the spray is used: it names a goal, not a cast.
