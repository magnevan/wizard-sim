---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Burn comes from Fire's own damage, has no ceiling, and never cools when hit again

**Decision.** A hit adds 1.75 times its Fire damage to the target's burn (`STATUS.burnShareFire`) and nothing for the other elements in it. The burn is one pool, spent over 4 s, with no ceiling. A new hit can make it burn hotter, never slower: when a weak flame touches somebody already burning hard, the burn keeps its heat and lasts longer. Fire floors, the Fire aura, the Ember targe and the imps' bites keep their own flat burn.

**Why.** The user: "'extra damage' is fire's special thing, like frost chills. Fire should only burn proportional to the fire portion of the damage", and "We should remove the ceiling." Two things broke that rule: a flat 4 whenever something caught fire, and 15 % of the other elements' damage. The ceiling of 80 only held back four and five runes. On the pool: "an elegant way of making sure it's not wasted, and making intensity only increasing feels right". Before, every hit spread the whole pool over a fresh 4 s, so a small flame could cool a big fire for a moment.

**Trade-offs.**
- More fire on somebody the burn will already kill is mostly wasted. The user finds that acceptable: "Fire is good for damage, but the duration counterbalances it". The health bar shows in orange what the burn will still take.
- The share went from 1.5 to 1.75 (Claude's tuning, not yet played by the user) to make up for the flat 4. At 1.5 one Fire ring did 30 damage at a goblin's 30 health and sometimes left it standing: a solo bot cleared four Survive waves in 4 of 80 runs, against 18 before, and a scripted party of four took 161 s for the shield fight instead of 56. At 1.75 one-rune Fire deals what it did (flamethrower 42, ring 33), and the bot clears 12 of 80 against 16 on main.
- A burn keeps its heat until it runs out, so a weak flame held on a body burning much hotter sees the fire end and then build up again from its own. No damage is lost.
- Burns on wizards have no ceiling either.

**Rejected.** Reaching full heat at once: holding the flame on somebody should pay off. Separate stacks: many small hits should equal one big hit.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23. How it's computed: [the burn's rate](../code/2026-12-23-burn-keeps-its-rate.md).
