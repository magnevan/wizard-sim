---
status: superseded
date: 2026-12-22
topic: Sim and determinism
superseded-by: [code/2026-12-22-gate-fight]
---
# The goblin tied at the main gate is a body that is no part of any fight

**Context.** The opening's script ([1:15](../../explorations/2026-12-22-opening-made-clear.md)) has a real goblin, tied up and furious, beside a guard with a bandaged head: one look says what the danger is and that it hurts people. You meet it with a sword in hand, on the way to a lesson about hitting goblins, so somebody will swing at it.

**Decision.**
- `sim/src/captive.ts` lays the goblin and its guard as ally bodies when a wizard comes near the gate (`withCaptive`). Their archetype has a flag of its own, `apart`: nothing hurts, moves, heals or marks such a body, and no enemy goes for it. `alive` (whoever a spell, a floor or an aura can meet) leaves it out, so shots, beams and lightning pass it by. `inWay` counts it, for what a blade meets and what you bump into. A blow at one is answered `skip`, and throws chips.
- The goblin's throw at the rope is a clock in `w.captive`, set off by a wizard coming near, so everyone in the party sees the same throw. Between throws it turns after the nearest wizard.
- The rope is drawn by the client from the posed bones (`view3d/captive.ts`): turns round the lamp post, a length to the goblin's back, and a line to the guard's hand that goes tight with the throw.
- Its places are offsets from the main gate's marker, and it is tied to the lamp post that stands there.

**Why.** A sim body is what lets a blade meet it, wizards walk round it, and a swing answer that it did no harm. A flag says "leave it out of everything" once, where hits, pushes and targets are worked out.

**Rejected.** Scenery drawn by the client, as the yard's soldiers are: wizards and blades pass through it, which looks like a missed lesson. An enemy body: the aim would pick it, and the soldiers on your side would fight it. Setting its health and place back every tick, as the leaders do: a burning, soaked or frozen captive would still show.

**Consequences.** Two body slots near the main gate. A Life spray does nothing for the guard, whose wound is already bound.
