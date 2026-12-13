---
status: accepted
date: 2026-12-13
topic: Sim and determinism
---
# The Steam rune is a Water and a Fire in every payload

**Area:** `game/packages/sim/src/elements.ts` (`payloadCounts`, `PARTS`, `slotHolds`, `poolCost`), `compile.ts`, `cast.ts` (ghost runes), `structures.ts` `queuedOf`, `world.ts` `runeRate`; the swap to rule set D ([thread](../../threads/spell-rules-d.md), #148)

## What

The game now runs rule set D (`tools/spell-atlas/rules-d.js`, synced into `packages/rules/src/rules-d.gen.js`). Its queue makes Water + Fire into one Steam rune (element id 11, after Ice), which Cold and Ice cancel. In the sim, the queue, the rune pools and the ghost runes know Steam as its own rune: it holds a Water and a Fire (`PARTS`), owing bit 1 for its Water and bit 2 for its Fire, like Ice. Everything after the cast reads it as a Water and a Fire: `compile` builds a spell's counts with `payloadCounts`, so a Steam spell is exactly C's scald spell (the Scalding spray, the Steam burst, the Steam cloud, the coats, the aura, the Life lend), paid with the same runes. A Steam form, look or device element maps to the Water or Fire the counts lead with, so the Steam trident and Steam shield are the Tide trident and Tide shield for now, as D calls them placeholders.

## Why

The swap's job is to put D's queue in the game without changing how any spell plays: every scald effect, cost, resistance, coat and 3D look already reads Water + Fire with the scald flag (about 40 places in the sim, 50 in the client). Reading Steam as that pair keeps them all right at once, and D's new Steam behaviour (hiding from enemies that aim, condensing under Cold) is its own later step ("Water's states").

## Trade-offs

- Rejected: Steam as a payload element of its own (its own damage, statuses and looks). Every scald branch would have to learn it in the same change, for no difference in play until the hiding is built.
- A counts vector never holds Steam (`DAMAGE.steam` is 0 and unused); only a queue does. Anything that needs to know a spell came from Steam, rather than a Water and a Fire, can't tell from its counts. Nothing does yet; when the hiding is built, it can read `spec.scald`.
- What does change in play, as D intends (Steam is one rune, as Ice is): a Steam spell takes one queue slot, so it winds up as one rune (0.03 s less wind-up; the balance report's Steam cloud goes from 0.88 s to 0.87 s, 34 to 35 dps), and a full queue holds five Steam, a Water and a Fire each, where C's queue held five runes in all. The biggest scalding spray is now bigger: worth a look in play.
