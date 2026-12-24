---
status: accepted
date: 2026-12-24
topic: Spell grammar and elements
---
# A spell's ground grows with its runes: two cover twice as much, five five times

**Decision.** How far a spell reaches is its reach at one rune times the square root of its runes (`grown` in `game/packages/sim/src/config.ts`), so the ground it covers grows in step with them. One rune is as it was, and so is the damage each target takes.

| Spell | Before, 1 to 5 runes | Now |
|---|---|---|
| Ring (Area) | 4.2 to 6.6 u | 4.2 / 5.9 / 7.3 / 8.4 / 9.4 u |
| Placed spells: Fire patch, freezing fog, rain, spring, blasts | + 0.4 u a rune | their own size at one rune, × 1.4 at two, × 2.2 at five |
| Lightning strike | 0.9 u at any count | 0.9 to 2 u |
| Burst | + 0.6 u a rune | 2.5 to 5.6 u; aimed far it widens, since a harmful one never passes 8 u |
| Charged rock's splash | + 0.25 u a rune | 1.5 to 3.4 u |
| Auras, on foes | 2.5 u at any count | 2.5 to 5 u at four |
| Sprays | bulb + 0.02 of the reach a rune | + 0.03, so 2.4 to 6.4 u wide |

Rings and placed spells count the lead element's runes; bursts and auras count every rune. Some parts keep a fixed step of their own on top: the Earthquake reaches 1 u and the Lightning ring 0.8 u past the other rings, the Stone burst's line gets 0.9 u longer a rune (its width follows the rule), and the two outer rings of a rock carrying an element grow with what it carries. Beams and the Shard stream cover no ground, so theirs shows in the drawing: thicker, brighter, chips off what they strike. The drawing follows for the rest too: taller flames, a bigger wind-up, dust and stones, wider light, a short jolt at four and five.

**Not grown:** walls, orbs, how many bodies held lightning jumps to, and the battery's lotus guns, which keep the sizes set for their lanes (`Possession.perRune`; a rock one throws splashes a little wider, as its splash is anybody's). An aura still hurts friends only within half of 2.5 u. The Steam veil draws wider, but how close an enemy has to be to see you through it is as before. A glyph goes off as the spell it holds.

**Why.** The user, 2026-12-24, after playing: "I think higher level versions of spells need larger AOEs. The higher level is mostly just told in the numbers now, and we need to make it more impressive". Shown films of ten shapes at one to five runes, before and after, they picked "Yes, these sizes". A rule about ground covered is one anybody can feel; before, each spell had its own small step a rune.

**Measured.** The bend, the floes, the court's last fight and the battery on foot, by scripted wizards: one, two and four, two and three runes, six seeds. Mostly between 29 % shorter and 19 % longer. More than a third shorter: Cold then Earth at the bend in three of its six cases (47.7 to 11.9 s for two wizards at three runes) and the court for two wizards at three runes (16.8 to 9.9 s). Both swing threefold from run to run whatever the sizes, so they say little. One battery run, four wizards at three runes, never ended: a goblin got stuck by the trees ([#843](https://github.com/magnevan/wizard-sim/issues/843)).

**Trade-offs.** A big spell catches friends more often. So a rock being charged shows its splash on the ground at its true size, for every seat, and Place's aim circle is the spell's real size as before. No rule spares friends.

**Rejected.** Growing the drawing only: the numbers would still be the only thing telling. A bigger step a rune: five runes would fill the screen. Letting harmful bursts grow past 8 u: they'd reach like a beam.

**Record.** `placeReach`, `ringReach` and `heldSplash` in `game/packages/sim/src/effects.ts`, `imbueReach` in `compile.ts`, `auraReach` in `auras.ts`; the drawing in `game/packages/client/src/view3d/fx/might.ts`; tests in `game/packages/sim/test/more-ground.test.ts`. Replaces the growth in [Area rings start bigger](2026-12-04-bigger-rings.md).
