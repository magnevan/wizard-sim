---
status: accepted
date: 2026-12-24
topic: 3D view
---
# A goblin caster is read from his staff, and the brute's fists are a model of their own

**Context.** Four kinds of caster share one model in the court's last fight, and the player has to pick the right one out from the game's camera ([why they cast](../design/2026-12-24-casters-that-cast.md)). The brute has to hold a portal nearly shut with his hands while his body is behind it ([the fight](../design/2026-12-24-the-bigger-last-fight.md)).

**Decision.**
- **The element glows in the staff's crook** (`view3d/caster-look.ts`), in the colour the player's own runes have, and the staff levels at what he casts at. One glow and one pose per caster, no new models. The spells reuse the wizards' own effects: a goblin's Cold spray and Life beam go through the same channels as a wizard's (`fx/foe-casts.ts`), in slots after the players', so what freezes you looks like what you freeze with. Only Fire's mark on the ground is new, because a wizard's fire gives no warning.
- **The fists are two models on the hole's edges** (`portal.ts` `grip`), shaped closed round it, and moved by sums from the sim's clock. The brute's own body isn't drawn until he climbs. Behind the fists stands a dark shape baked from his own model, with two lit eyes, by the rule that draws the goblins in the camp.
- **The sim makes the hole wide enough for both** (`LAST.fists.half`). At half that width the arms crossed and read as one lump.
- **The soldiers wear the faces the party has met** (`bodies-track.ts` `FRIENDS`), so nobody stands in two places: the four leave the court once no wizard is near, and three of them wait at the end with the same faces.

**Rejected.** A new pose for the brute's model, reaching through the hole: his arms are too short for both edges, and the hole's edge would cut through them. Coloured robes for the casters: from above most of a shaman is feathers. A floating sign over their heads: the staff says it, and signs are for people who talk.
