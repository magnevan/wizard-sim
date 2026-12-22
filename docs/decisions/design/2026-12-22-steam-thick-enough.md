---
date: 2026-12-22
status: accepted
topic: Spell grammar and elements
---
# Steam looks thick enough to hide you

**Decision.** Steam that hides you from enemies looks like it could: the Steam cloud stands taller than a wizard's hat and is thick out to the radius it hides, and the Steam veil (the aura) is the same cloud carried round its wearer, in place of the fire and water rings it borrowed. A wizard inside stays a faint shape, so whoever plays them can still find them.

**Why.** The user, on the first still of enemies losing a wizard in steam: "The picture you sent shouldn't realistically hide anything." The rule didn't change; the look had been thinned to wisps before steam hid anyone.

**Enemies keep going for your old spot.** The user asked for this in the same message. It was already the rule ([water's states](../code/2026-12-21-water-states.md)): an enemy walks to where it last saw you, swings or fires there, and gives up only once it finds the spot empty. Nothing was added to it.

**Trade-off.** Thick steam also hides the enemies who follow you in. Their health bars, their marks and the red of a coming blow are drawn over it.

**How.** `game/packages/client/src/view3d/fx/zone-fog.ts` (`COVER`, `topOf`) and `sigil-body.ts` (Fire and Water runes that made Steam draw no rings of their own).
