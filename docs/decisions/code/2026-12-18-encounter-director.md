---
status: accepted
date: 2026-12-18
topic: Sim and determinism
---
# The encounter director: groups with orders in sim state, rules that fire once

**Context.** The user agreed a two-tier design for how enemies think in encounters ([the design](../../explorations/2026-12-18-enemy-director.md)): each enemy keeps its own loop, and a per-encounter director gives orders to groups. They asked to start extremely minimal and add rules (attacker caps, squad movement, pressure smoothing) only once a playtest shows the need. Walk B's ambush ([its design](../../explorations/2026-12-18-walk-b-ambush.md)) is the first user, but its staging waits for the user's walk, so this build is proved on a sandbox drill.

**Decision.**
- `sim/src/director.ts`: a body can belong to a group (`bodies.grp`, -1 none; up to 8 groups). A group has one order: `party` (the nearest wizard still up), `body` (one body, the soldier; once it dies the order's body is dropped and the group fights the nearest foe), `busy` at a spot (wind-ups at nothing, the battery's batterers' loop), `flee` to a spot. Busy and flee members stop once within `DIRECTOR.near` (2 u) of the spot, so a group spreads round it instead of piling onto one point.
- `enemies.ts`: an ordered body follows its order and skips the mode's `EnemyRules`; everything else is unchanged. The order picks only the target or the spot; approach, wind-up, strike and steering stay each enemy's own.
- Triggers are plain queries (`wizardNear`, `wizardNearGroup`, `groupSeen`, `groupHit`, `groupSize`) and the one action is `peel(from, to, k)`: the member nearest each wizard still up, wizards in seat order, ties to the lower body index. A `Rule` is a trigger and what it does, fired once and latched in `dir.fired`; an encounter `Script` lists its `rules`, asked every tick once it has started.
- "In view" is a box round each wizard (`DIRECTOR.viewHalfW` 24 u by `viewHalfH` 13 u, about the play camera's ground) since the sim has no camera; `groupSeen` counts the ticks in view in all, not in a row, so walking in and out at the screen's edge doesn't start it over.
- The drill (`sim/src/director-drill.ts`): walk B in miniature round any spot, 1 + 2n goblins for n wizards: a scrum of n + 1 on an ally soldier, n skulkers busy 9 u east and 5 u north. A wizard within 7 u of the scrum peels n goblins off it; the skulkers turn on the party after 3 s in view or a hit. F3 Tools › Ally › Director drill stages it at the cursor (it wraps the mode's director to run the drill's rules); `?shot=director` is a 3D shot of it. The debug view is Tune › URL options › Enemy orders (`?orders=1`): each grouped body's group and order over its head.

**Why.**
- Orders name a goal and leave the moves to the body, so enemies keep looking like they chose what they do; a director that steered bodies would look scripted.
- State in the world's buffers (`w.dir`, `bodies.grp`), so every peer computes the same thing and rollback needs nothing new. Picks go by distance with ties by body index; nothing random.
- Always present rather than only in worlds that use it: a pool that appears mid-run would change the snapshot layout under rollback. The cost is one change to every hash.
- Rules as code (TypeScript), like the encounter scripts: a typo is a build error, and a trigger can be any expression. A data form can follow once several encounters share the vocabulary.

**Rejected.**
- An attacker cap (DOOM-style attack tokens) from the start: the user wants it only if fights feel unreadable.
- A global flee rule for broken groups: fleeing is authored per encounter and per enemy type (the user).
- A general noticing sense: walk B's skulkers are an authored busy order with a trigger.
- Reusing the mode hooks (`holdAt`, `restAt`, `target`) as the order mechanism: they are per mode, code, and outside state; orders change mid-fight and must roll back.
- Group per body as part of the mode (like the battery's `lane`): every encounter would grow its own copy.

**Consequences.** Every replay hash moved once on 2026-12-18 (`test/golden.json`, `test/mode-hashes.json`), from the new buffers only: with `w.dir` and `bodies.grp` left out of `buffers()`, the old hashes held. A body order names a slot: `spawnBody` drops it when the slot is reused, and `tickDirector` when its body dies (never for a downed wizard, who can get up; `isPrey` skips them meanwhile). Rules fire at most once and an encounter has at most 31; a Script with rules starts the director over as it starts. The drill's wrap lasts until the room changes; it is for rooms without director rules of their own (it starts the director over and shares the fired bits), and the dev stage must be turned off before a drill starts, not after.

**Record.** Thread "Build the encounter director", from the map lead's build list (the design's items 1, 2, 4 and 5).
