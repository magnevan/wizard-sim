---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Life in a ward raises max health, and healing fills it

**Decision.** Each Life rune in a ward adds half of the wearer's normal max health while the ward stands (`STRUCT.wardLife`): one makes 150 %, four 300 %. It replaces the slow healing the ward gave.

- **The cast heals a little, and healing fills the rest.** Each Life rune heals 10 as the ward goes up (`STRUCT.wardLifeHeal`), so a wizard at full health has some extra at once (the user: "We can also make the ward heal you a little so there a bit of extra life right away"). Any healing fills the rest: a friend's beam or spring, or your own Sigil + Life. It shows as [gold laid over the health bar, inside a thick gold rim](2026-12-23-ward-arc-over-the-head.md), yours and a friend's.
- **It costs for as long as it stands.** The caster pays a ward's upkeep for each Life rune (1.5 Concentration a second), not for each hit.
- **It is a ward like the others.** You wear one of your own (a friend's stands beside it: [wards from several casters](2026-12-23-wards-from-several-casters.md)), so it takes the place of a plain Shield. Mixing is how you stack: Shield + Fire + Life resists Fire and adds health, and Life in stone armour adds the same.
- **Going down ends it**, before the fall is measured, so getting you up takes the healing it always took. When it ends while you stand, only health above your normal max is lost.

**Why.** The ward healed 2 health a second however many Life runes went in, which the user found "a little weird and overlaps with the sigil regen": Sigil + Life heals 4 a second for each rune. Their idea: "we could maybe change it to a buff that increases your max HP? That synergizes nicely with heals." Healing a friend at full health was wasted; now one player raises the bar and another fills it, and the regeneration aura becomes the ward's partner instead of its better copy. They set the size: "lets be more generous than 25%. 50% at least."

**Trade-offs.** Casting it does only a little at once: plain Shield is the panic button, this is the one you prepare. Four Life, filled, outlast a plain Shield in a burst (about 300 damage against 190), and filling them takes 300 of healing, of which the cast gives 40. Recasting heals again, but each Life rune gives less than in a plain heal and the cast costs a Shield rune too. If parties top up before every fight as a chore, the upkeep is the knob (`STRUCT.wardDrainMult` is shared with the other wards, so give Life its own).

**Rejected.**
- The extra comes filled: an instant heal that lasts, better than Life on yourself.
- Wearing it over a plain Shield as a second ward: everyone would always wear both. The user leaned towards it, then agreed. Worth another look if one ward feels stingy in play.
- A ward that breaks instead of you going down: an on/off effect, and it undercuts reviving.
- Stronger regeneration: the same job as Sigil + Life.

**What follows.** A Life ward no longer heals a friend who is down ([healed back from below zero](2026-12-22-healed-back-from-below-zero.md) lists the ward among the heals that do). Cast on one, it waits and counts once they stand. Life in stone armour no longer heals whoever hits the armour, which it did by accident. Stuns, chill and soak still go by the normal max, so the extra health doesn't make you harder to stun.

**Record.** Thread "Decide what ward plus Life does", 2026-12-23. The old rule: [the overnight drafts](../../explorations/2026-11-04-overnight-drafts.md).
