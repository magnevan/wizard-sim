---
status: accepted
date: 2026-12-25
topic: Sim and determinism
---
# X answers at least 1.2 u past where a wizard touches the thing

**Context.** A cold player stood at the Earth well's glowing stones, pressed X and got nothing: X reached 4.6 u and they stood at 4.8 (issue 851).

**Decision.** Every machine's reach is at least 1.2 u past where a wizard stops who walks into it, from any side. The machines are listed in `WORKS` (`game/packages/sim/src/mending-at.ts`), and `game/packages/sim/test/x-reach.test.ts` walks a wizard into each from 32 sides; a new machine without a place in that test fails it. The Water well's ring of fire was widened so X still only answers inside the flames.

**Why.** One measured rule, instead of a number picked per machine.

**Rejected.** Raising only the Earth well's reach: the next machine would be short again.

**Record.** Issue 851, the second whole playtest (`docs/explorations/2026-12-25-cold-playtest-second-whole-opening.md`).
