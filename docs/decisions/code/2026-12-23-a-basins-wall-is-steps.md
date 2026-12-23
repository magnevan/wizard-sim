---
status: accepted
date: 2026-12-23
topic: 3D view
---
# A basin's wall is a run of steps with another profile, and round steps are a piece of their own

**Context.** The basin's floor is 0.9 m under the lawn, and the walker treats a drop up to 1 m as something you step up and down. The kit draws that edge as [a run of steps](2026-12-16-steps-as-runs.md), but [the look](../design/2026-12-23-the-basins-look.md) is an upright wall you can still climb. The flight into the basin and the well's foot are round and small, and terraces on the paper map's 2 u lattice come out ragged at that size.

**Decision.**

- A run of steps whose lower floor is a `basin` takes the `BANK` profile (`world/kit-steps.ts`): a coping laid back over the lawn, one face, and a ledge at the foot. Heights and walking are untouched. `kit-ground.ts` takes the same numbers, so mud meets the ledge and no grass is rooted under the coping.
- `round-steps` is a scene object (`tools/kit/compile.py` `round_steps`) that becomes one `steps.round` piece: a middle, a radius, a number of treads, and the heights it runs between. It stands anywhere, off the lattice.
- A `round`'s arc used to stay pinned to the lattice where it began, and where two grounds joined on it, which left a dent of up to 0.9 u in the wall. Those points now go on the circle: straight out, or along the seam between the two grounds (`compile.py`, `rim`). A point that any other edge shares stays put.
- What lights or moves is not in the kit: the well's vessels and the chain of buckets are in `view3d/basin-parts.ts`, one instanced mesh for each kind of part.

**Rejected.** A wall edge with a hole in the walker's rules (two truths about one edge); finer terraces for the round steps (the lattice breaks under 2 u); a Meshy model of the well (its glass has to light vessel by vessel).

**Consequences.** Any later basin gets the wall by naming its floor `basin`. A round foot under something else is one line in a scene.
