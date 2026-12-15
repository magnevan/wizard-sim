---
status: accepted
date: 2026-12-15
topic: Weapons and guards
---
# Four guards redone as Shield's glass

**Decision.** The Mirror, Spark, Tide and Prism guards are built from the game's own effects, not drawn for themselves: Shield's glass (the barrier's own pane shader, `view3d/fx/force-field.ts` `polishedPane`, put on a hand-held mesh by `view3d/fx/guard-glass.ts`) with the barrier's element coats, the Water spray's own sheet, and Lightning's own bolts. Each follows Magne's pick from six Codex directions (round `shield-12`):
- **Mirror buckler** (pick 3): a short curved arc of the barrier: the same glass, bevel, crest glow and gold rim light, and nothing else on it.
- **Spark** (pick 2): two curved gold prongs facing each other with small glass shards on their backs. Between them are Lightning's own bolts (`view3d/fx/lightning.ts` `BoltBatch`, `boltStrands`, `volley`: its white core in violet glow, one bolt per lane at a time, struck whole and fading, flashing where it strikes the gold), one lane carried and two raised, in a pocket of Lightning's ionised air; a block strikes a brighter bolt straight across. Its Retreat is Lightning too: a bolt struck along the blink, leaving ionised air on its path, and the charged ground left behind (the sim's spark zone) crackling with short arcs on the paving. Neither the Shield blink nor the stand-in disc is drawn for it.
- **Tide shield** (pick 4): a gold bar with a curtain of the Water spray's own sheet (`view3d/fx/water-sheet.ts`, its body, flow streaks, glints and holes) pouring down from it and tearing into drips at the foot (`view3d/fx/guard-water.ts`), less white and bluer than the spray, since nothing pushes it. A hit sends a ripple out across it.
- **Prism** (pick 6): a thick hexagonal slab of the barrier's glass with bevelled sides, the Arcane barrier's coat on both faces at nearly twice its strength (a bold ward), its sides the glass's lit lip.

A block or parry lands on the glass as it lands on the barrier: a flash at the point and a ring running out over the pane. None of the four draws stand-in kit marks (stars, ribbons, drops, blobs), on the guard or on the ground after a parry or Retreat: the sim's reflected shots, zaps and pushes show those. The Tide's wave is to get Water's own effect (#176). The Spark and the Tide no longer spin in the hand. The sim is unchanged: same moves, reach and numbers.

**Why.** Magne on arms-1: the gold Mirror "I don't really like this gold buckler that flairs. I liked the version where you were holding a portable barrier more"; the Spark ring "I really don't like the way this spark ring looks"; the Tide "looks like a bad joke"; the Prism "looks more like a purple diamond or something than a prism". Building all four from the barrier's glass ties them to Shield, which conjures them.

The first build of these picks (round `shield-13`) drew the glass and its element with one-off stand-ins and was rejected whole: the Mirror "Too much glitter and doesn't look enough like the fixed shields", the Spark "Lightning should look more like the lightning spells", the Tide "Bad. Obviously bad". So the second (`shield-14`) reused the barrier's and Lightning's renderers outright; Magne kept its Mirror. Of the rest: the Spark "Much better, effect could be cooler. Retreat has placeholder"; the Tide in the Water coat "Doesn't read as water"; the Prism "Looks too thin". The third (`shield-15`) answers those.

**Rejected.** The previous builds: a polished gold disc, a violet toothed hoop, a swirling water disc and a pink faceted gem (round `arms-1`). The `shield-14` Tide (barrier glass in the Water coat) and flat Prism pane. The `shield-13` build: star glints on the Mirror and Prism, bolts as flat ribbons, a curtain shader with drops on the paving, a spectrum fan, and a variant with water orbiting the bar (Magne: "Wtf is this"). The other five directions on each sheet (`docs/reference/wizard-arms/guards-redo/`).

**Record.** Concepts in round `shield-12`, the builds in `shield-13`, `shield-14` (Mirror kept) and `shield-15` (Spark, Tide, Prism), on the Spell Effects Review page. The code is `game/packages/client/src/art/wizard-arms.ts` (the shapes), `view3d/fx/guard-glass.ts` (the glass), `view3d/fx/guard-water.ts` (the Tide's water) and `view3d/fx/guards.ts` (the hits and the Spark's bolts).
