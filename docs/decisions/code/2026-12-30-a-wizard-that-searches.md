---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# The realistic scripted wizard searches in copies of the world

**Context.** The scripts that try out fights (`game/tools/packs/bench.ts`) follow fixed rules: nearest enemy, a fixed list of spells, a fixed distance. They never prepare, Blink or dodge. Each new trick a player finds would need a new rule, and a rule says nothing about who is playing.

**Decision.** `game/tools/wizard/mind.ts` tries its ideas in a copy of the world, scores what each leads to two or three seconds later, and does the best. The sim is deterministic and restores a snapshot quickly, so this needs no training and no knowledge of any one enemy. A level of skill is a set of handicaps on that search (slower eyes and hands, fewer ideas, worse judgement), not a different set of rules.

**Rejected.**
- More rules for the old script: each covers one habit of one player, and none finds a weakness nobody thought of.
- A trained player: it needs far more fights than the search does, and training again after each change of balance.

**Consequences.** One fight takes 3 to 15 s of a core, far more than the old scripts, so those stay for wide sweeps. After the spell it is trying, the copy plays on by the old script `person`, so an idea is worth what it leads to in that script's hands. A copy forgets nothing of the sim, so a new enemy or spell kind that needs its own way of aiming still needs a line in `ideas()`.

A search uses whatever leaks into its copy. The copy marks every later group of a made fight as come, or the search leaves the last goblin alive to keep them away, and the feet go by where enemies were seen a reaction ago, gone on as they went.

Copies keep the enemies' way-finding as it stood when the thought began (it was a third of the cost). Inputs pass through `plainInput` before each step: a recording leaves out the sign of -0, the sim's sums keep it, and without this 4 of 6 recordings came apart on replay.
