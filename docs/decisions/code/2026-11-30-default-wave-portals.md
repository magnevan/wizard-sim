---
status: accepted
date: 2026-11-30
topic: Sim and determinism
---
# Rooms without portals open waves on the old Arena's ring

**Context.** `openPortals` (`game/packages/sim/src/waves.ts`) takes its spots from the room's Portal entities. Rooms with none (the Sanctum, practice) fell back to `ROOMS.arena.portals`, and the net, bot, enemy and balance tests used the Arena room as their fight. The Arena was deleted with the pixel game ([design record](../design/2026-11-30-pixel-game-retired.md)).

**Decision.** The Arena's 36 portal spots are copied to the last digit into `DEFAULT_PORTALS` in `waves.ts`, and `spotsOf` falls back to them. `devWavesFromStart` (`sim/src/dev.ts`) sets wave 1's lull, as the Arena mode did, so the Sanctum with `dummies: false` plus that helper is the old Arena bit for bit; the tests, `tools/balance.balance.ts` and `scripts/perf-sim.mjs` use that.

**Why.** It keeps every hash trail, balance number and perf baseline identical while the room goes. Checked before the Arena's trail was deleted: the Sanctum set up this way reproduced the pinned `arena` trail exactly.

**Rejected.** A ring computed from the floor's size (cleaner, but it moves every wave run and balance number for no gain); giving the Sanctum Portal entities in LDtk (changes the Sanctum, which hosts the golden run).

**Consequences.** The ring fits a 24 x 16 floor. A room of another size that starts waves without its own portals gets spots that don't fit it; give that room Portal entities rather than changing this ring, which would move the hash trails.
