---
cssclasses:
  - ws-polished
---

# Bestiary

[Start here](../start-here.md) · [World](../world/world.md)

| Enemy | Role in a fight |
| --- | --- |
| Goblin | Melee swarmer that rewards hitting several enemies at once. A pack fans out round you ([why](../decisions/design/2026-12-23-goblins-fan-out.md)). On the roads through the wilds every melee enemy also runs after you, some cut you off, and none can be shouldered aside ([why](../decisions/design/2026-12-26-running-is-not-winning.md)). |
| Brute | Durable enemy that marks a spot and sends a ground shockwave through it. |
| Shieldbearer | Frontal guard that rewards flanking. |
| Archer | Keeps its distance and fires a bolt from behind the front line when it can find cover. |
| Grabber | Drags a wizard away, giving allies an opening to break the hold. |
| Fire imp | Fire-immune melee enemy vulnerable to Cold and soaking. |

Bramble and Straw goblin are passive tutorial targets. The implemented roster and stats are in `game/packages/sim/src/archetypes.ts`. Attack logic is in `game/packages/sim/src/enemies.ts`.

Keep one row per creature until it needs a note of its own. Link to it from encounter and area notes where it appears.

> [!field-notes]- Encounter design notes
> [Original encounter design](../explorations/2026-11-03-encounters.md) · [Enemy attack review](../explorations/2026-11-06-enemy-attacks.md) · [Encounters as data](../explorations/2026-11-13-encounters-as-data.md) · [The opening's encounters and proposed creatures](../explorations/2026-11-16-opening-encounters.md)
