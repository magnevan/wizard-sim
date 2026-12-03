---
status: accepted
date: 2026-12-03
topic: Spell grammar and elements
---
# Earth's missiles fly at one speed, and a carried one splashes where it ends

**Decision.** Every Earth missile (the plain rock and every rock carrying an element) flies at one speed, **25 u/s, whatever the charge**, for about the same reach as before (28 u). The charge still sets the hit's size and a full charge still pierces. The Ice volley (Earth with Ice: three shards) also loses its charge scaling and flies at 32 u/s. **Every Earth missile carrying an element splashes it where it ends**, on a body or at the end of its flight: a disc of what it carries (no Earth, so no weight or knockdown), radius 1.4 u + 0.3 u for each carried rune past the first, centred half its radius on along the flight, at 0.35 of the rock's hit, to everything but the body it struck. Water keeps its push in the splash; Fire ignites, Lightning shocks, Steam scalds, Cold chills. This one splash replaces Cold's frost puff and Arcane's burst (which only came on a body hit) for rocks. The Ice volley doesn't splash: its three shards spread the hit already. Numbers in `SHAPES` (`config.ts`: `rockSpeed`, `rockRange`, `splashRadius`, `splashPerRune`, `splashPower`).

**Why.** The user, on the first Fireball and Frost boulder drafts (round `combo-16`): "likely the ball should be faster and the tail should get longer. Maybe the shape of the ball squishes a bit too to convey motion. I think there should be some AOE at the end, probably scaled by the elements added." Asked which missiles and how: "No speed difference by charge", and every carried missile splashes. Most clips showed quick throws at 12 u/s; the charged ones flew at 20. A splash scaled by the carried runes gives five runes the awe the drafts lacked (a head's size is fixed by the rock's radius), and fits the second-element rule: the carried element is what the spell is made of, so it should land like it.

**Rejected.** +50 % for carried missiles only (the plain rock left heavy and slow); a longer reach with the same flight time; a splash of status only, with no damage; a splash only on a miss.

**Costs accepted.** Carried rocks gain area damage, so they hit crowds harder (the balance reports moved with this change). A quick throw is no longer slower than a charged one, so charging buys only size and pierce. The 25 u/s is Claude's pick between the charged 20 and the +50 % offered; it is one number to tune.

**Record.** Round `combo-16` on the [Spell Effects Review](../../../tools/spell-fx-review/README.md); [thread](../../threads/spell-effects-3d.md). Code: `effects.ts` (`fireSpell`'s missile case, `splash`, `splashes`, `splashRadius`), `rules-c.js` (the boulders' text).

## Amended the same day: three rings, grown by the charge

The user on round combo-17: "we likely need a much larger blast on a 5 rune ball, particularly fully charged. Maybe radius should be 3 tiered. Full impact/damage, Reduced damage & effect, Just element effect. Added earth would add damage on the impact, but adding a lot of element would apply the elemental effect to a wide radius."

So the splash is three rings, each times a charge factor (0.2 + 0.8 x the hit's scale: about 0.6 on a quick throw, 1 fully charged):
- **Impact:** 0.5 u + 0.25 u an Earth rune, centred where it ended: the rock's full hit (Earth's weight and knockdown included).
- **Reduced:** 0.6 u + 0.35 u a carried rune further: 0.4 of the hit's damage and status of what it carries (no Earth).
- **Element only:** 0.6 u a carried rune further: the status without damage (`HitOpts.noDamage`).

The outer two sit 0.3 of their radius on along the flight, so it washes on. Earth + four Fire fully charged: 0.75, 2.75 and 5.15 u (the single disc was 2.3 u). All numbers are `SHAPES.splash*` in `game/packages/sim/src/config.ts`, Claude's picks to tune in play.

The rings are rules, not drawing. The user: "When I say 3 rings btw, I don't mean that there should be 3 rings visually. The transition doesn't have to be clearly visible, I'm talking about from a spell effect perspective. But we would need some visual that can illustrate the outer border". So the look is one blast that thins smoothly from the impact, with a readable edge at the outer ring.
