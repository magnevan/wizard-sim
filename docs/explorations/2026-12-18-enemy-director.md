# How enemies think in encounters: two tiers

Design session with the user, 2026-12-18, in the project thread "Design how enemies think in encounters". It came out of walk B's ambush ([walk-b-ambush](2026-12-18-walk-b-ambush.md)), where some goblins should peel off the soldier and attack the wizards once they come near. The user: "I think the intelligence should be multi tiered so that enemies have some intelligence on their own, but there's a director layer that can ensure certain higher level behavior." Design only: nothing here is built yet.

Builds on [enemies-and-ai](2026-11-14-enemies-and-ai.md) (attack tokens, surround slots, pacing; never decided) and [encounter-level-ai](2026-11-14-encounter-level-ai.md) (the demand budget, volleys), and on the encounter script runner from [encounters-as-data](2026-11-13-encounters-as-data.md).

## Where the game is today

Each enemy runs its own loop (`game/packages/sim/src/enemies.ts`): walk at the nearest wizard or ally, telegraph, strike, cool down. The mode can override a body's target or spot (`EnemyRules` in `mode.ts`: the battery's lanes, the yard's sparring soldiers). Above that, an encounter script (`encounter.ts`) sends groups and waits on conditions. Nothing coordinates the enemies once they're out.

## The design (agreed)

**Two tiers.**

1. **Each enemy's own sense:** how it fights, every tick. Its archetype's moves (approach, telegraph, strike, cool down), steering, and which body it hits. This is what we have; it stays as it is until play shows a need.
2. **The director:** one per encounter. It gives **orders to groups**, never moves to bodies, and each enemy decides how to carry its order out. An order is a goal: fight the soldier, fight the party, keep busy at a spot, flee to a spot. Precedence: the order first, else the nearest target, as today.

**Start extremely minimal.** The user: "start extremely minimal and only add rules that we test through experience." The first build has groups, orders and the triggers walk B needs, and no standing rules. Each further rule is added only once a playtest shows the need, and gets its own record.

**What the director layer is for** (the user's list; each is a later rule, not the first build):
- Enemies that operate like squads and coordinate their movements.
- Balancing encounters by smoothing out the pressure.
- Coordinating an encounter's own mechanics, for example sending enemies to unlock cages without two going for the same cage.
- An attacker cap: a limit on how many enemies wind up on one wizard at once, as DOOM (2016) hands out attack tokens. Sensible, but not in the first build; add it if fights feel unreadable.

**Fleeing is authored per encounter and per enemy type**, not a global rule. The user: "Routing is going to make sense in some scenarios and not in others."

**No general "noticing" rule.** Enemies coming for you is something you see. Walk B's skulkers, busy at the wood edge for a few seconds before they turn on the party (agreed in the ambush design), are an authored order with a trigger, not a sense every enemy has.

## Walk B, as orders

- **Scrum** (on the soldier as you arrive): fight the soldier.
- **Skulkers** (at the wood edge): busy at their spot (a wall, a fence, a door) until a wizard has been in view a few seconds, or one of them is hit; then fight the party.
- **Peel-off:** when a wizard comes within some distance of the scrum, n of its goblins (n = wizards) switch to fight the party, the goblin nearest each wizard first.
- If the soldier dies, the scrum has no target left and falls back to the party (the default).

## Determinism and co-op

Groups, orders and trigger timers live in sim state, so every peer computes the same thing and rollback needs nothing new. Choices that pick bodies (who peels off) go by distance with ties broken by body index; any randomness comes from the world's seeded RNG. Counts scale with the number of wizards in the world, as the ambush's 1 + 2n already does. Adding per-body state changes the replay hashes once, on purpose.

## Trade-offs

- **Puppets versus self-will.** A director that steers bodies makes enemies look scripted. Orders that name a goal and leave the how to the body keep them looking like they chose it.
- **Minimal first** means the first fights may feel crowded (every goblin in reach swings at once). That's the point: it shows which rule is missing before one is built.
- **Authoring in TypeScript**, as the encounter scripts are now: a typo is a build error, and triggers can be any expression. A data form can follow once several encounters use the same vocabulary.

## Rejected in the session

- An attacker cap from the start (Claude's proposal): wait until play shows it's needed.
- Fleeing as a global rule for broken groups: per encounter and per enemy type instead.
- A general noticing sense with a visible tell for every enemy: you see enemies come for you; walk B's skulkers are authored.
- Standing reflexes (stepping out of fire a beat late, burning goblins panicking) and a sticky target choice in the first build: later, if play asks for them.

## Build list

Built 2026-12-18 (items 1, 2, 4 and 5, proved on a sandbox drill; item 3 waits for walk B's staging): [the encounter director](../decisions/code/2026-12-18-encounter-director.md).

1. **Groups and orders in the sim:** each enemy can belong to a group; the director sets a group's order. Orders to start: fight the party, fight a given body (the soldier), keep busy at a marker (wind-ups at nothing, like the battery's batterers), flee to a marker. The mode hooks in `EnemyRules` (`target`, `restAt`, `holdAt`) may already carry most of this.
2. **Director triggers in the encounter script:** a wizard within d of a group or marker; a group in view for t seconds; a group member hit; a group down to k; a body dead. And an action that moves k bodies from one group to another with a new order, the nearest to each wizard first.
3. **Walk B's ambush on it:** the scrum, the skulkers and the peel-off above.
4. **A debug view** showing each enemy's group and order (a dev option or the F3 Tools panel), for tuning.
5. **Re-record the hashes** once, saying why.
