---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Playtest notes: stronger wards, faster walking, no range limits

**Decision.** From the user's playtest notes, in their words, and what each became:

- **"Shield ward only blocks 25% [...] it should be much higher, like 75%."** Shield alone stops 75 % of a hit (`STRUCT.wardSoftens`), at 1 Concentration a point stopped.
- **"Elemental defense is more efficient at stopping the element, by only letting a part of the damage go to drain the shield."** One rune of an element stops the same 75 % of it, more runes a little more (79, 81 %), for a third of the Concentration. It used to stop 40 % with one rune, which a 75 % general ward would have made pointless.
- **"Haste 2x. Walk 5.5."** `BODY.walkSpeed`, `STRUCT.hasteMult`. The young guard you follow runs faster to match.
- **"Uncap all target ranges."** Place, Blink, turrets and Hail land at the cursor. Held spells, bursts and rings keep their reach. A gamepad's stick aims up to 14 u away instead of 9.
- **"Flamethrower stacking runes minor effect."** Sprays grow with about n^0.8 instead of the square root (five runes hit 3.9 times as hard as one, was 2.2), and reach 1 u further a rune instead of 0.75.
- **"No long heal wave possible."** The Life burst stretches with the aim as the other bursts do.
- **"Heal ice uses old ice force."** Life + Ice held is the Shard stream, healing. The seeking shards are gone.
- **"Lightning heal place should make heal lightning."** Life + Lightning placed heals where it lands and leaps on to hurt allies.
- **"Buffing someone else binds their sigil."** An aura or stone armour on an ally holds the caster's Binding, and the caster can take it back: a double tap of Sigil or Shield with the cursor on the friend.
- **"Heal turret doesn't heal yourself."** It does now, with every Life spell.
- **"Motes should attack longer range."** Read as the orbs circling you (the motes don't attack): they strike within 3 u instead of 1.6.
- **"If you change the mouse button before letting go, it should let you swap cast style."** Pressing the other button while a Shift cast is held takes over; the first one casts nothing.
- **"Do a pass on the F1 panel."** On a normal window its descriptions were cut after one line and the numbers printed over them. The chosen cast's whole description now stands under the preview, which gives up some height for it, and the rows keep a line each.

The rings shown before a cast, and the F1 panel's numbers, now come from the functions the sim casts with, so they can't drift (`ringRadius`, `chargeReach`, `palmReach`; `help-numbers.test.ts` casts the spells and compares).

**Trade-offs.**
- A general ward covers everything at 75 %, so an elemental one is worth it only for its price. Against one element it lasts three times as long. If wards turn out to replace glass walls, the drain is the knob (`CASTING.wardGeneral`).
- At 5.5 u/s a wizard outruns every enemy by more than before. Enemy speeds are unchanged.
- An uncapped Place reaches the archers across the shield fight's ditch. No cast is closed there on purpose ([walls anywhere](2026-12-23-shield-walls-anywhere.md)), so the volleys, not the distance, have to make glass the simpler way.
- The shield fight's volleys were timed for 4.2 u/s, and a plain walk across survived at 5.5. The second shout now comes 3 s after the first and each lands sooner after its shout ([volleys](../code/2026-12-22-flame-volleys.md)). Shouting every 3 s all the way was tried and dropped: Shield runes don't come back that fast.

**Replaces** the 9 u and 30 u limits in [walls anywhere](2026-12-23-shield-walls-anywhere.md) and the quarter in [the general ward](2026-12-21-general-ward-softens-blows.md).
