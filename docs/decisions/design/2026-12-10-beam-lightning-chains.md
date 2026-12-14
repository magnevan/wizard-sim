---
status: accepted
date: 2026-12-10
topic: Spell grammar and elements
---
# A beam carrying Lightning jumps on to a nearby enemy

**Decision.** A beam whose leading carried shape is Lightning's Chain (for example Arcane + Fire + Fire + Lightning on Force) now chains, as the Atlas always said: while it holds a body, every `SHAPES.beamModEvery` (0.5 s) a bolt jumps from that body to the nearest other body within `SHAPES.arcJump` (3.5 u, the arc's jump, and only in line of sight), at `SHAPES.beamModPower` (0.3) of a one-shot hit carrying the beam's payload. It is the same beat and power as the Arcane beam's Burst, which pops round its target on that clock; both numbers moved into `config.ts` with this change. The jump is drawn as any zap, and the hit is credited to the caster.

**Why.** The user, 2026-12-10, on [#51](https://github.com/magnevan/wizard-sim/issues/51) (the Atlas promised a chain the sim never did): "it should probably chain to nearby enemies." One jump at the Burst's beat keeps a beam a single-target spell with a little splash, as Lightning's mod does on missiles (one jump at 0.4).

**Rejected.** Dropping Chain from beams in the Atlas instead. A chain of several jumps per pop, like the Lightning arc's: the beam already out-damages the arc on one target.

**Record.** [#51](https://github.com/magnevan/wizard-sim/issues/51); code in `game/packages/sim/src/effects.ts` `channelTick`; test `game/packages/sim/test/carried-shapes.test.ts`. The [beam's second extra](../code/2026-12-02-beam-second-extra.md) drew arches only because the beam did not chain.
