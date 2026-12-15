---
status: accepted
date: 2026-12-15
topic: Weapons and guards
---
# Four guards redone as Shield's glass

**Decision.** The Mirror, Spark, Tide and Prism guards are built from the game's own effects, not drawn for themselves: Shield's glass (the barrier's own pane shader, `view3d/fx/force-field.ts` `polishedPane`, put on a hand-held mesh by `view3d/fx/guard-glass.ts`) with the barrier's element coats, and Lightning's own bolts. Each follows Magne's pick from six Codex directions (round `shield-12`):
- **Mirror buckler** (pick 3): a short curved arc of the barrier: the same glass, bevel, crest glow and gold rim light, and nothing else on it.
- **Spark** (pick 2): two curved gold prongs facing each other with small glass shards on their backs. Between them are Lightning's own bolts (`view3d/fx/lightning.ts` `BoltBatch`, `boltStrands`, `volley`: its white core in violet glow, one bolt per lane at a time, struck whole and fading), two lanes idle and three while raised; a block strikes a brighter bolt straight across.
- **Tide shield** (pick 4): a gold bar with a pane of the barrier's glass under it, wearing the Water barrier's coat (a thin sheet of water running down the glass).
- **Prism** (pick 6): a hexagonal pane of the barrier's glass in the Arcane barrier's coat, its six edges the bevel.

A block or parry lands on the glass as it lands on the barrier: a flash at the point and a ring running out over the pane. None of the four draws stand-in kit marks (stars, ribbons, drops, blobs), on the guard or on the ground after a parry or Retreat: the sim's reflected shots, zaps and pushes show those. The Tide's wave is to get Water's own effect (#176). The Spark and the Tide no longer spin in the hand. The sim is unchanged: same moves, reach and numbers.

**Why.** Magne on arms-1: the gold Mirror "I don't really like this gold buckler that flairs. I liked the version where you were holding a portable barrier more"; the Spark ring "I really don't like the way this spark ring looks"; the Tide "looks like a bad joke"; the Prism "looks more like a purple diamond or something than a prism". Building all four from the barrier's glass ties them to Shield, which conjures them.

The first build of these picks (round `shield-13`) drew the glass and its element with one-off stand-ins and was rejected whole: the Mirror "Too much glitter and doesn't look enough like the fixed shields", the Spark "Lightning should look more like the lightning spells", the Tide "Bad. Obviously bad". So this take reuses the barrier's and Lightning's renderers outright.

**Rejected.** The previous builds: a polished gold disc, a violet toothed hoop, a swirling water disc and a pink faceted gem (round `arms-1`). The `shield-13` build: star glints on the Mirror and Prism, bolts as flat ribbons, a curtain shader with drops on the paving, a spectrum fan, and a variant with water orbiting the bar (Magne: "Wtf is this"). The other five directions on each sheet (`docs/reference/wizard-arms/guards-redo/`).

**Record.** Concepts in round `shield-12`, the first build in `shield-13`, this one in `shield-14`, on the Spell Effects Review page. The code is `game/packages/client/src/art/wizard-arms.ts` (the shapes), `view3d/fx/guard-glass.ts` (the glass) and `view3d/fx/guards.ts` (the hits and the Spark's bolts).
