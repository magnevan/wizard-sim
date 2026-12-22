---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The gate's people answer an archer, with no new state

**Context.** In [a cold playtest](../../explorations/2026-12-22-cold-playtest.md) (#506) archers shot the sergeant and her guard from beyond their 6 u, and they stood there.

**Decision.** Who they answer is worked out from the world each time it is asked (`battery-guard.ts gateShooter`): the live archer, not on its back, whose target is one of them and that is within `GATE_HOLD.answer` of that one's post. The guard's raised shield is `Mode.blocks`, read by `hit.ts`. She charges it like any goblin, and her swing still takes no health, so the kill stays the players'. The shield is built in code (`view3d/bout.ts GateShield`), because the guard's model has none.

**Rejected.** A slot in `battery.guard` for who is answered: a new hashed number for something the world already says. Raising `GATE_HOLD.keep`: they would have gone into the well's fight for goblins too.

**Consequences.** An archer that looks away from them drops the shield at once. One that gets up again is answered again.
