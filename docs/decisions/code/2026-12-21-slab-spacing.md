---
status: accepted
date: 2026-12-21
topic: 3D view
---
# Stone-armour slabs: loose spacing, still when engaged, grain pinned to the slab

- **Spacing.** The old steering moved every slab by one shared fraction, so the ring kept even gaps and the other slabs were sent to fixed spots round the one meeting a blow. Now only the slabs a blow is heading for move (each at its own pace); the rest stay put and are nudged aside only to keep a minimum gap (`gap` in `ward-stone.ts`).
- **Idle.** The ring holds still while a blow is coming or has just landed, or a foe aimed at the wearer is at the slabs (`engaged`); it drifts again only after `IDLE_WAIT` (2.5 s) of calm. Before, a goblin's pauses between hits made it swing out and snap back.
- **Grain.** Cast stone used a world-space triplanar rock texture, so a moving slab swam through it. The stone buffer now takes a per-vertex anchor (position and yaw), and the grain and its bump light ride the slab. Walls keep anchor zero (world frame).
- Rejected: baking UVs per slab (more geometry work, same look).
- **No shove from the slabs.** `collide` pushed the wearer back by half whenever an enemy pressed at the slab ring (`keepOut`), so goblins standing at a slab moved the wizard even when every blow was blocked. Now the ring only moves the enemy; the wearer is pushed only by real body contact.
