---
status: accepted
date: 2026-12-24
topic: Sim and determinism
---
# An enemy's arrow is a blow by its payload, not by who is alive to own it

**Context.** An arrow or bolt carries Arcane, so that it disrupts Concentration. `applyHit` let no ward or slab meet a hit with Arcane in it that wasn't a spell, so arrows did full damage through a plain ward and stone armour (issue 805), against [the general ward](../design/2026-12-21-general-ward-softens-blows.md) and [the slabs](../design/2026-12-13-stone-ward-slabs.md).

**Decision.** Enemy shots carry a payload flag (`Payload.shot`, `PF.shot`) and meet wards and slabs as blows: a general ward takes its share off, elemental wards don't, a slab stops them. Their Arcane still disrupts, by what gets through. A parried arrow stays one: sent back, it still meets a teammate's ward or slab as a blow. The shield fight's volley passes `pastWards`, since it counts a ward itself (`FLAME.warded`).

**Rejected.** Asking whether the source is a living enemy: an arrow still in flight when its archer died would pass every ward again.
