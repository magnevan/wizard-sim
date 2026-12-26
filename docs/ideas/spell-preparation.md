---
status: prototyping
pillars: [4, 6]
related: [spell-wishlist.md, casting-rhythm.md, ../explorations/2026-11-03-wishlist-round-1.md]
---

# Spell preparation

## One-liner
Use downtime to prepare: lay traps, ready orbitals or seekers, or store a composed spell to release later.

## In the hands
- **Stored spell** (a power gained during the game): compose a spell, bank it, and release it later with one input. Uses:
  - long combos you can't type in a crisis
  - burst: release together with a freshly cast spell
  - a combo piece timed to land at the right moment
  - an oh-shit escape
- **Traps / glyphs:** shape the arena before enemies arrive.
- **Primed objects:** orbiting stones or seekers that are prepared, then triggered.

## Why it's interesting
Preparing your environment while waiting for enemies becomes a skill. It suits the slower pace pillar and rewards planning. A stored spell also separates *composing* a spell from *delivering* it, so typing speed matters less in a crisis and good preparation matters more.

## Costs & risks
- Magicka's mines failed because they were inflexible to cast, easy to blow yourself up with, and the pacing gave no time to prepare. Needs: flexible placement, a readable trigger radius / arming delay, and encounters with lulls.
- Preparation must be rewarded but not mandatory, or every fight starts with a chore.

## Open questions
- How many stored spells? One slot, or more as progression?
- Does releasing a stored spell cost anything (resource, cooldown)?

## Where it stands (2026-11-05)
- **The trap and primed-object half is built** as Sigil devices in the game: glyphs and line glyphs, turrets, orbitals and rune motes, each binding a Sigil rune ([Sigil's identity](../decisions/log.md#2026-11-04-sigils-identity-see-explorations2026-11-04-sigil-identity-and-buffsmd); tracked in `battlefield-building.md`). Survive's lulls are where they get placed.
- **The stored spell is deferred:** "preparing a spell becomes its own mechanism, deferred" ([Seal becomes an element](../decisions/log.md#2026-11-03-seal-becomes-an-element-steam-and-ice-dropped-see-explorations2026-11-03-structures-review-and-elementsmd)). Its open questions above (how many slots, what releasing costs) are still open, which kept this `developing` until it was built (next line).

- **The stored spell is built (2026-11-11)** as Sigil alone on Force: one slot, released by an empty-queue Force with no wind-up, binding a Sigil rune while armed or held (`decisions/README.md`, spell audit step 7b). Still open: more slots with progression.
- **2026-11-27 (spell pass):** the stored spell is to be cut for now (it may return through another mechanism, maybe something found in the campaign); the Lens takes pure Sigil Force, and glyphs get charges by payload runes. [Spell pass](../decisions/log.md#2026-11-27-spell-pass-the-shift-casts-swap-haste-replaces-the-double-world-spells-on-shiftspace-glyphs-get-charges).
- **2026-12-13:** the cut is built: the stored spell is gone from the game, and the Lens is on pure Sigil Force ([record](../decisions/design/2026-12-13-sigil-part-of-d.md)).
- **2026-12-14:** the Lens is cut too; pure Sigil Force is no spell ([record](../decisions/design/2026-12-14-lens-cut.md)).
- **2026-12-26:** a way back for the stored spell: an amulet that prepares one at camp for the next day (the user's idea, not built; [make camp](make-camp.md)).
