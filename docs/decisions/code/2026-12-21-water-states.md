---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Water's states: ice is matter, steam hides, water moves between states

**Area:** `game/packages/sim/src/veil.ts`, `enemies.ts`, `guards.ts` (`OWN_COL`, `wardPoints`), `hit.ts`, `structures.ts` (the aura), `zones.ts` (`boilPuddle`, `coolSteam`), `surfaces.ts` `floorDisc`, `walls.ts`; step 7 of rule set D ([thread](../../threads/spell-rules-d.md), #148)

## What

- **Ice's impact is physical.** Ice damage meets the physical resistance column, not Cold's, and a ward's Cold points no longer cut it (`wardPoints` and a coated field's points use Cold's family for Cold only; an Ice coat still meets Ice). A Cold-coated ward now refuses the chill of any Cold or Ice hit instead (its points divide the chill). Arcane could already not disrupt ice walls or caltrops (held.ts), and the Fire imp keeps its cold weakness against Ice.
- **Steam hides.** `hiddenFrom(enemy, target)` is true when the target is inside the Steam veil's radius, a steam cloud, or behind a Steam-coated field, and the enemy is not. Each enemy keeps `seenT/seenX/seenY` (who it last saw, where), refreshed whenever it sees its target (`aimSpot`). A hidden target counts only at that spot: the enemy walks straight at it (no path field to the wizard, which would leak where they are), winds up on it, and bolts fly to the locked spot. Within `STATUS.veilForget` of the spot, still blind, it forgets and idles. An enemy that never saw the target idles. Melee still lands if the real target is in reach and in front. Allies and wizards are never blinded.
- **The Steam veil scalds.** The Steam aura hits each foe in reach every half second with a Steam payload at `STRUCT.steamAura` per Steam rune, instead of soaking and burning; it no longer douses burning allies or burns near friends. Water or Fire beyond the Steam runes still soaks and burns.
- **State changes.** Fire on ice already left water (`touchFloor`); now Fire on an ice wall puts a puddle at the impact (`SURFACE.meltPuddle`), Fire on a puddle (`floorDisc`) boils it into a steam cloud (`boilPuddle`: one cloud, kept up if boiled again), and Cold or Ice reaching a steam cloud (`disc`, beams and sprays, missiles) turns it into a rain zone of `SURFACE.drizzleLife`.

## Why

Water has three jobs (liquid sets up, solid hits, gas hides) and each of them has to be true in play. The numbers are first passes: a steam puddle cloud lasts 6 s against a cast cloud's 8 (it was a little water), a drizzle 5 s against a cast rain's 7, the veil's scald is 0.25 a rune a half second (about Fire's aura burn once steam's 0.8 damage share applies), and 0.9 u is inside a melee reach, so an enemy that gets there has plainly looked.

## Trade-offs

- Rejected: a line-of-sight test through every steam zone. It would cost a zone scan per ray; the inside/outside test is enough (one scan of the 64 zone slots and 160 wall slots per enemy and candidate per tick, counted as `veil slots`).
- A Steam-coated field hides only by standing between the pair, not by area. Side-by-side shooting past its end isn't hidden.
- New body arrays change every hash: the golden and mode hashes were re-recorded for that alone (a replay with no steam in it plays as before).
- A Cold ward now refuses chill: Cold's own balance moves a little against warded wizards.
