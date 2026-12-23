---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Enemies keep apart at the width they are drawn, softly, beside their hit radius

Magne, playing: goblins "tend to stack up in each other which doesn't look good. I don't know if we necessarily need to have them strictly collide with each other, but they should at least repel."

- **Cause.** Bodies already pushed apart (`collide`), but at their hit radius: two goblins stopped with 0.6 u between centres, and the model is about 1.1 u wide. Twelve round a wizard stood 0.57 u from their nearest neighbour (median), half inside each other.
- **Now.** An archetype has a `space`, half its drawn width, and enemies nearer than that edge apart (`spread` in `body-ticks.ts`). It is a push, not a wall: a pressed crowd still squeezes, down to the hit radius. The same twelve stand about 0.93 u apart (median).
- **Knobs** (`BODY.spread`, `spreadSpeed`, `spreadPlanted`; F2 Tune, Bodies). The top speed has to beat a goblin's walk (3.2 u/s), or the ranks behind press the front together again: at 2.5 u/s twenty goblins stood 0.60 u apart, at 6 u/s 0.86 u. One winding up a blow is moved at a twentieth of it, so attackers slide less than before.
- **At the battery.** Goblins battering a taken defence wanted spots nearer together than they are wide, pushed each other off it, walked back for ever and hardly struck. A second rank now batters from where the first leaves it room (`nearEnough` in `body-ticks.ts`), and so do two goblins sent to one spot on the shield fight's cart, within stamping reach. Only there: loosening every held spot let the shield fight's goblins stop short of the cart they stamp out, and that fight stalled.
- **Rejected: a bigger radius.** One line, but it also makes goblins easier to hit, stops them further from walls and changes their reach.
- **Rejected for now: flow fields.** The sim has them: `nav.ts` keeps a distance field round each wizard, which enemies follow round rock. They say which way to walk, not how to share the ground, so they don't fix this. More of them (fields to other goals, costs for crowds) waits for an enemy type that needs it.
- **Cost.** Fewer goblins fit round a wizard at once: with six to twenty, about a tenth fewer blows on one who stands still. Allies are not spaced from goblins yet.
