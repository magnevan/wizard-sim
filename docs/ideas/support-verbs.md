---
status: developing
pillars: [3]
related: [../explorations/2026-11-02-what-i-like.md, ../explorations/2026-11-02-feedback-round-1.md, spell-wishlist.md]
---

# Support verbs

## One-liner
Spells that act on *allies and their spells*, so a skilled player can carry a newcomer without taking the spotlight from them.

## Verdicts so far
| Verb | Status | Notes |
|---|---|---|
| Priming a teammate's queue | rejected | Costs more to communicate than it saves; feels like sabotage |
| Lenses / conduits | promising | Objects that modify spells passing through them |
| Grand ritual (protect the caster) | promising | A big channeled spell; the caster is rooted |
| Sustained ritual (supporter's ongoing benefit) | promising | A continuous aura or zone maintained by the supporter |
| Targeted ally shields / enhancements | promising | Shields placed on allies or at arbitrary points, not centered on yourself. Wards and Sigil's buffs from several casters are built: [buffing friends](../explorations/2026-12-23-buffing-friends.md) |
| Single-target healing | promising | Heal *one* ally without splash |
| Friendly-fire avoidance shaping | built | Spares allies. Since [there is no friendly fire](../decisions/design/2027-01-01-no-friendly-fire.md), all it still does is keep your heals off enemies |
| Rescue movement (tether, swap, yank) | promising | |
| Drawing attention (decoys, vortices, taunts) | promising | |
| Restoring non-health resources | depends | Only if the game has such resources (see casting-rhythm) |
| Deliberate ally empowerment | conditional | Only through an explicit setup, never by accidental hits |

## Costs & risks
Spells become harder to read in chaotic fights. Support must not turn into a passive heal-bot.

## Open questions
- What makes support *skillful*: aim, timing, positioning, prediction?
  *Still open,* but the built verbs lean on positioning and timing: Mend and the Leaf block heal allies around you, a Leaf parry burst-heals, and Rally needs you to stand by the fallen with your hands free.
- How do targeted ally spells work with mouse aim? Snap-to-ally, or a modifier?
  **Answered:** snap to the ally under the cursor, generously, for wards and auras cast as Self, marked with a ring and chevron ([Rings, wall lifetime, Self on allies](../decisions/log.md#2026-11-05-rings-wall-lifetime-self-on-allies)). The Healing link targets the ally under the cursor too.

## Where it stands (2026-11-05)
Built in the game (the Lens, a conduit, was built and then cut on 2026-12-14, [record](../decisions/design/2026-12-14-lens-cut.md)): wards on allies (any number per caster), Sigil auras, the sculpting wand (friendly-fire avoidance), Life spells that only heal and lend resistance, the Healing link and Mend, the Leaf aegis, and Survive's Rally and Bloom. See `../current-state.md`. Not built: grand rituals, rescue movement (the hook's yank was removed with the hook), taunts.
