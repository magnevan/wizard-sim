---
status: accepted
date: 2026-12-18
topic: Sim and determinism
---
# Allies are their own body kind on the wizards' team, driven by the enemies' AI

**Context.** Walk B's ambush (the design, `docs/explorations/2026-12-18-walk-b-ambush.md`, PR 278) needs an academy soldier who fights beside the wizards: goblins go for him, your heals and your friendly fire reach him, he fights back in melee, and he can die. The ward line's "guards beside you" ([the brief](../../campaign/01-opening/brief.md#the-route)) will want the same. Until now every body was a wizard (a seat), a dummy or an enemy; the yard's soldiers are enemies scripted to spar.

**Decision.**
- `KIND.ally` (`sim/src/world.ts`) on `TEAM.players`, spawned by `spawnAlly` (`sim/src/spawn.ts`), which shares `spawnEnemy`'s setup. Only an archetype with a `sight` can be an ally; the first is `soldier` (`sim/src/archetypes.ts`: 120 hp, a 6-damage blow every 1.5 s, sight 9 u). Alone he loses to three goblins; with a wizard beside him he holds.
- `tickEnemies` (`sim/src/enemies.ts`) runs allies through the same state machine: `isPrey` turns round for them (an ally fights live, non-passive enemies within its sight; an enemy fights wizards still up, and allies), and `nearestPrey` replaces `nearestWizard`. With no foe in sight an ally stands, or walks to the mode's `EnemyRules.allyPost` (none yet: the ward line's guards will use it). The mode's other enemy rules (`holdAt`, `restAt`, `target`) don't apply to allies. `tickDeaths` removes dead allies with the same death event.
- Heals and friendly fire needed nothing: spells already reach every body, and chain heals and the sculpting wand go by team.
- The client draws an ally as the `soldier` rig wearing the infirmary guard's model (`guard.glb`; `view3d/bodies-track.ts`), with a green health bar (team colour). The F3 Tools panel has "Spawn ally soldier"; `?shot=ally` is a 3D shot of one set on by goblins.

**Why.** A kind of its own keeps every count of enemies (waves, encounters, the HUD's foes, edge marks, the bots' targets) right without touching them, while the team carries what friendliness already meant to spells. Reusing the enemies' AI gives allies the wind-up, the reach and the knockback for free. The view's red attack telegraph and the enemies' attack sounds stay enemy-only, so an ally's blow reads as friendly (it has neither yet). No new per-body column: the buffers, and so every room's golden and mode hashes, stay as they were.

**Rejected.**
- An enemy on the players' team: every place that counts `KIND.enemy` would count him as a foe (the encounter would wait for him to die).
- A post per body (`postX/postY` columns): changes every world's buffers and hashes for one encounter; a mode hook does the same where it's needed.
- Nav fields toward allies: enemies walk straight at an ally (like a wizard outside its path window), which is fine on an open lawn. Revisit if a fight puts walls between goblins and a guard.

**Consequences.** The guard model had walk, run, idle and wave clips but no attack or death clips; they were added the same day (a short sword, a slash, a thrust, a hit reaction and Knock Down: `tools/sprites-3d/output/guard/attack-clips.glb`, played as for the goblins, the flinch in `art/live-pose.ts` `HURT`). Grabbers don't grab allies (they dash and miss). Archers' bolts and brutes' slams do hit them. An ally's blow is plain damage, like a goblin's: a shieldbearer's guard doesn't stop it. An ally goes for any enemy that fights, the yard's sparring soldiers and the battery's batterers included, so a room with scripted enemies needs its own rule before it gets allies. The dev panel's Clear enemies clears allies too; a Survive run's reset leaves them.

**Record.** Thread "Add an allied soldier who fights beside you", from the map lead's build list (item 1).
