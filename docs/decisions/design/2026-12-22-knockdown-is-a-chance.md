---
status: accepted
date: 2026-12-22
topic: Spell grammar and elements
---
# Earth's knockdown is a chance that falls with body size, with a minimum

**Decision.** An Earth hit no longer always floors what it touches. It rolls, as Lightning's stun does: more Earth, a fuller charge and a smaller body make a fall likelier. A hit that is too light never floors anyone, so a sliver of a rock leaking through stone armour hurts and shoves but leaves you standing. A body on the ground isn't rolled again until it is up. The model is the user's; the numbers are Claude's first pass (`STATUS.knockRate`, `knockRef`, `knockMin` in `game/packages/sim/src/config.ts`) and wait for playtesting.

| Earth hit | Weight | Goblin (30 HP) | Wizard (100) | Brute (345) |
|---|---|---|---|---|
| Tapped rock or maul strike, 1 Earth | 0.5 | 79 % | 67 % | 52 % |
| Fully charged rock, 1 Earth | 1 | 88 % | 80 % | 68 % |
| Fully charged rock, 2 Earth | 2 | 94 % | 89 % | 81 % |
| Fully charged rock, 3 Earth | 3 | 96 % | 92 % | 87 % |
| Under the minimum | < 0.25 | never | never | never |

Weight is Earth runes × the hit's scale × the share that got through stone armour. A Bulwark in hand takes a tenth off it (half until [2026-12-28](2026-12-28-the-bulwark-protects-when-raised.md)) (its resistance to blows), so its carrier falls less often. Every one of these was 100 % before. A knockdown still lasts 0.6 s.

**Why.** The user, on [#144](https://github.com/magnevan/wizard-sim/issues/144): "Iirc we made lightning stun probabilistic depending on the enemy. Knockdown could follow a similar model, but maybe with a minimum threshold". Before, a rock that broke a slab and passed 1 damage floored the wearer for the full time.

**Trade-off.** Earth is weaker as control: it can no longer be counted on to interrupt a brute's slam, where a tapped rock now fails about half the time. The rate is set well above Lightning's (4 against 0.85) so that flooring stays what Earth is picked for, and its damage and shove are unchanged.

**Left alone.** The Bulwark's parry bash always floors: it is a timed parry's reward, not a hit's weight. Bruise (Earth on yourself) still never does.

**Rejected.** Shortening the fall by the share that got through (the issue's first idea): a very short fall reads as a glitch, and the user chose the chance.
