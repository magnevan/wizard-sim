---
status: accepted
date: 2026-12-14
topic: Sim and determinism
---
# A party walking through a gate comes in by the next room's matching gate, carried as the checkpoint `arrive:<marker>`

**Context.** A room's gates handed over to the next room by name only (`Mode.leaveTo` returned a room), so every hand-over started at the new room's start markers: walking back up from the infirmary put the party on the courtyard's plaza, not at its east gate. The hand-over already carries a `checkpoint` string from the client to `createWorld`, offline (`worldFor`) and online (`net.switchRoom`, the `start` message).

**Decision.**
- A gate (`Gate` in `game/packages/sim/src/court.ts`) is `[marker, room, arrive?]`; `gatesLeaveTo` and `Mode.leaveTo` return `{ room, arrive? }` (`Leave` in `mode.ts`). The court's `gate-battery` leads to the infirmary's `gate-court`, and back to it.
- The client turns `arrive` into the checkpoint `arrive:<marker>` (`arriveCheckpoint`) and switches as before. `createWorld` (`create.ts`) runs `arrive` (`sim/src/arrive.ts`) after the mode's own checkpoint: when the room has the marker, `w.starts` (a new World field, not state) becomes the arrival spots and the seats already in are moved there; `joinSeat` places a wizard at `w.starts[i]`, so a seat that joins later comes in by the gate too. No marker, an unknown one, or any other checkpoint: `w.starts` is the room's `def.starts`.
- The spots (`arrivalSpots`): two by two, 1.6 u apart, stepped inward from the marker toward the middle of the room's starts to `COURT.reach + 1.5`; each on a `.` cell of the walk grid, with no rock within a wizard's radius, a straight walk back to the marker that crosses no rock (so not across a cliff), and apart from the seats before it. A seat steps up to 12 u further in, and toward the middle line, until one fits; with none, it keeps its start.

**Why.** The checkpoint string already reaches every place a world is built, on every peer, so the arrival needs no new field in the net messages and every peer derives the same spots from the room data. Placement is plain arithmetic on the room's fixed data, so it is deterministic and the room's hash covers it.

**Rejected.**
- A new `arrive` field on `WorldOpts` and the `start` message: the same information, plus a net message change and its validator.
- A per-gate spot written into the scene (an `arrive-*` marker): the scene files belong to the map editor, and stepping inward from the gate works for both gates today.
- Doing it inside `createWorldWith` (before the seats join): `arrive.ts` needs `COURT.reach` and the wall helpers, which import `world.ts`; `create.ts` sits downstream of both.

**Consequences.** A gate whose way in doesn't run toward the starts (a gate at the far end of a long room, the starts on the other side of a wall) would step the party the wrong way; then give the scene an explicit arrival marker and point the gate at it. A `?at=arrive:<marker>` URL works as well. `createWorldWith` alone (a few tests) ignores arrivals.
