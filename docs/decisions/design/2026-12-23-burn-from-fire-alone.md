---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Burn comes from Fire's own damage, has no ceiling, and never cools when hit again

**Decision.** A hit adds 1.5 times its Fire damage to the target's burn (`STATUS.burnShareFire`) and nothing for the other elements in it. The burn is one pool, spent over 4 s, with no ceiling. A new hit can make it burn hotter, never slower: when a weak flame touches somebody already burning hard, the burn keeps its heat and lasts longer. Fire floors, the Fire aura, the Ember targe and the imps' bites keep their own flat burn.

**Why.** The user: "'extra damage' is fire's special thing, like frost chills. Fire should only burn proportional to the fire portion of the damage", and "We should remove the ceiling." Two things broke that rule: a flat 4 whenever something caught fire, and 15 % of the other elements' damage. The ceiling of 80 only held back four and five runes. On the pool: "an elegant way of making sure it's not wasted, and making intensity only increasing feels right". Before, every hit spread the whole pool over a fresh 4 s, so a small flame could cool a big fire for a moment.

**Trade-offs.**
- More fire on somebody the burn will already kill is mostly wasted. The user finds that acceptable: "Fire is good for damage, but the duration counterbalances it". The health bar shows in orange what the burn will still take.
- One-rune Fire is weaker without the flat 4 (a flamethrower held 2.5 s: 38, was 42). It shows against goblins: a bot that only sprays one Fire cleared all four Survive waves in 4 of 80 runs, against 18 before. If that is felt in play, `burnShareFire` is the knob: at 2, 6 of 36 runs, against 9 with the flat 4 back.
- Burns on wizards have no ceiling either.

**Rejected.** Reaching full heat at once: holding the flame on somebody should pay off. Separate stacks: many small hits should equal one big hit.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23. How it's computed: [the burn's rate](../code/2026-12-23-burn-keeps-its-rate.md).
