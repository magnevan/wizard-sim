---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Lightning in rule set D: one jump picker, the wettest then the nearest

**Area:** `game/packages/sim/src/effects.ts` (`jumpTarget`, `chain`, `fork`, beam chain), `missiles.ts`, `hands.ts` (the whip's lash), `guards.ts` (Spark ring), `structures.ts` (`shockAura`); `test/lightning-d.test.ts`; step 8 of rule set D ([thread](../../threads/spell-rules-d.md), #148)

## What

- **One picker.** `jumpTarget(w, x, y, r, skip, team, sight, side)` returns the body within `r` (edge to edge) with the highest `soakOf` (0 for a dry body), nearest among equals, skipping `skip` and grounded bodies. Every Lightning jump uses it: the arc's jumps, the fork's second bolts, a beam's and a missile's carried chain, the whip's lash, the Spark ring's discharge and both arcs of the Lightning aura. `side` 0 keeps Chain heal's "hurt allies", 1 is living friends, -1 foes. The first bolt of an aimed arc or fork still goes to the nearest body in the cone: aim chooses where it starts, the rule chooses where it goes on.
- **The stun interrupt already held.** A stun (`b.stun`) makes `canAct` false, which sends a wizard's wind-up, charge and channel to recovery and ends a held Special (Siphon, Mend), and sends an enemy's wind-up back to approach. The only gate is Lightning's roll (`STATUS.shockRate`), so no minimum amount was added: any stun breaks it, and a roll that fails does nothing. `lightning-d.test.ts` pins it for a channelling wizard. A turret's own channel is not a body's and is not broken.

## Why

- **Wettest by soak, not by wet ticks:** `soakOf` is the 0..1 level the wet bonus and the jump reach already read, so "wettest" means the same thing as everywhere else, and dry bodies tie at 0 and fall back to the nearest, which is the old behaviour.
- **No new number:** the rule reorders targets; reach, stun chance and damage are untouched, so balance moved only by who gets hit.
- **No minimum Lightning for the interrupt:** a hit that fails the stun roll leaves the channel alone, which keeps the stun-never-renews property from `hit.ts` (nothing locks); a second gate would add a lock the roll was built to avoid.

## Trade-offs

- A grounded body is now skipped by every jump, not only the chain and fork, so the whip and Spark ring spare it too.
- Survive's mode hashes moved (jump targets changed there) and were re-recorded; the golden did not.
