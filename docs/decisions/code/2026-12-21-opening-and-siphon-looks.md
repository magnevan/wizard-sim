---
date: 2026-12-21
status: accepted
topic: 3D view
---
# The Opening, a peeling ward and Siphon's thread are read from the sim's state, with no new events

**Partly replaced (2026-12-23).** An opened wizard keeps their wards, so the peeling ward is gone ([Opening a friend](../design/2026-12-23-opening-a-friend.md)). The Opening's own drawing and Siphon's thread stand.

**Choice.** The sim exports `opened` (is an Arcane aura on this wizard) and `siphonTarget` (whom the wand is draining), and the view asks those. A ward's end is marked `peel` in `fx/ward.ts` when its wearer is opened on that tick. The Opening has its own drawing in `fx/sigil-body.ts`, not the shared rising folds: it is the one aura that takes in instead of giving off, so its motion runs inward, and it builds over 0.7 s so the ward leaving is seen first and fades over the aura's last half second.

**Why.** The looks can't drift from the rules, and a rollback needs nothing extra. An opened wizard can't hold a ward, so no hit can cause a peel.

**Shapes.** Siphon's thread narrows from the target to the wand and its comets trail toward the target, so a still says who is drained. With no target the swirl into the wand stays as it was.

**Rejected.** A "ward dropped by Opening" event, which would say what the state already says. Reusing the Healing link's two even strands for Siphon: they show no direction and vanish on pale stone.
