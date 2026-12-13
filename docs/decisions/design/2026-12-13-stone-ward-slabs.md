---
status: accepted
date: 2026-12-13
topic: Visuals and deaths
---
# Stone armour is a ring of orbiting slabs, and enemies stop at it

**Context.** Phase 3, step 2: the wards ([thread](../../threads/spell-effects-3d.md)). Built by Codex with Claude orchestrating. The first stone armour (rock plates on the body, then chunkier plates with the coats taking them over) was a heap of rock swallowing the wizard; the user: "These armors look really silly". A concept sheet of six directions followed (`docs/reference/spell-concepts/stone-armour-1.jpg`); the user: "3 and 4 are the promising ones", so both were piloted in plain stone and compared on clips (3 by Codex, 4 by a Claude agent).

**Decision.** Panel 3, orbiting slabs (the user: "I like 3, but if we do that we have to make sure enemies stop at the barrier distance"):
- Five dressed stone slabs with glowing Earth runes circle the wearer at waist to shoulder height. The slab nearest a blow swings in to meet it; slabs crack, then drop out one by one as the armour's HP falls, so a partner can count what's left; the last burst off at 0. The wizard's robe and seat colour stay in view between them.
- **Enemies stop at the slabs.** While a wizard wears stone armour, enemy bodies are held out at `STRUCT.slabRing` (1.45 u from its centre) instead of its body radius, and melee enemies measure their reach from there, so they strike at the slabs. Allies and shots are unchanged (`sim/src/body-ticks.ts` `keepOut`).

**Open.** A melee blow on stone armour deals 0.6 of its damage to the wearer and never wears the armour; only hits through `applyHit` (spells, arrows, rocks) wear its HP. With slabs visibly taking the blow, whether melee should wear the slabs instead is the user's call. The coats (Earth plus other elements: resistances, and melee attackers take the coat at half strength) come after the plain look is kept.

**Rejected.** The plates on the body (silly). Panel 4, the stone skin (the robe turned to a cracked statue, the seat colour moved to a ring on the floor): the stronger read at the game camera, but it hides the robe's colour, and its ring read like a selection circle; the pilot is on branch `claude/stone-skin`. Panels 1 (agate shell, reads as a tinted glass ward), 2 (mosaic egg, hides the wizard), 5 (floating mantle, too small at the game camera), 6 (stone ribs, the runner-up on paper).
