---
status: accepted
date: 2026-12-13
topic: Visuals and deaths
---
# Stone armour is a ring of orbiting slabs, and enemies stop at it

**Context.** Phase 3, step 2: the wards ([thread](../../threads/spell-effects-3d.md)). Built by Codex with Claude orchestrating. The first stone armour (rock plates on the body, then chunkier plates with the coats taking them over) was a heap of rock swallowing the wizard; the user: "These armors look really silly". A concept sheet of six directions followed (`docs/reference/spell-concepts/stone-armour-1.jpg`); the user: "3 and 4 are the promising ones", so both were piloted in plain stone and compared on clips (3 by Codex, 4 by a Claude agent).

**Decision.** Panel 3, orbiting slabs (the user: "I like 3, but if we do that we have to make sure enemies stop at the barrier distance"):
- Five dressed stone slabs with glowing Earth runes circle the wearer at waist to shoulder height. The slab nearest a blow swings in to meet it; slabs crack, then drop out one by one as the armour's HP falls, so a partner can count what's left; the last burst off at 0. The wizard's robe and seat colour stay in view between them.
- **Enemies stop at the slabs.** While a wizard wears stone armour, enemy bodies are held out at `STRUCT.slabRing` (1.45 u from its centre) instead of its body radius, and melee enemies measure their reach from there, so they strike at the slabs. Allies still walk up to the wearer (`sim/src/body-ticks.ts` `keepOut`).

**How the slabs block** (the user, after weighing the options: "if we do slabs, they have to block 100%. If we do a skin we can do a percentage", but "it'll be a bit too OP if they always absorb a hit", "There could maybe be some allowance where it blocks without spillover", and "it should block allies spells too, given that friendly fire is on"):
- Stone armour is three slabs, each a third of its HP: 20, about 27 and about 33 at one, two and three Earth (the pools stay 60, 80, 100). Runes make the slabs tougher, not more of them.
- Every blow that would harm the wearer meets the current slab: enemies' blows, slams, arrows and spells, and allies' spells and blows (friendly fire is on, so armouring your front-liner and casting round them is a setup you choose). Arcane passes, as it passes every ward, and heals pass.
- A blow up to 1.25 times what is left of the slab (`STRUCT.slabAllowance`) is stopped whole: no damage, no push, no status. A bigger one breaks the slab and the rest past the allowance reaches the wearer. A blow never wears more than one slab, so a junior caster's slab softens a brute's slam (38: 13 gets through) and a strong caster's stops it.
- Swarms are its counter: goblin bites (5) take four to a 20-HP slab. A coat no longer adds resistance (the slab stops the blow whole); it colours the slabs and still bites melee attackers at half strength.
- No cooldown on the slabs (the user: the logic is for the visuals). The view decides where the slabs go: it groups threats coming from about the same direction so one slab covers them ("if there's 3 hits coming in mostly the same direction one slab should cover it"), races slabs to meet blows without overlapping, and the most-worn slab leads, so the cracks you see match the HP.

**Rejected on the way.** Slabs with gaps a hit could slip through (protection would depend on where the orbit happened to be); a percentage on slabs; each slab blocking one hit of any size (the mirror ward's model, helpless against swarms); a cooldown after each block.

**Rejected.** The plates on the body (silly). Panel 4, the stone skin (the robe turned to a cracked statue, the seat colour moved to a ring on the floor): the stronger read at the game camera, but it hides the robe's colour, and its ring read like a selection circle; the pilot is on branch `claude/stone-skin`. Panels 1 (agate shell, reads as a tinted glass ward), 2 (mosaic egg, hides the wizard), 5 (floating mantle, too small at the game camera), 6 (stone ribs, the runner-up on paper).
