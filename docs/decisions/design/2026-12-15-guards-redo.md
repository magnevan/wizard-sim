---
status: accepted
date: 2026-12-15
topic: Weapons and guards
---
# Four guards redone as Shield's glass

**Decision.** The Mirror, Spark, Tide and Prism guards are built from Shield's glass of will (the clear, faintly gold pane with a gold rim the barrier uses), with the element in it or on it. Each follows Magne's pick from six Codex directions (round `shield-12`):
- **Mirror buckler** (pick 3): a short curved arc of the barrier, a pane of glass bowed out round the wizard's side, gold along its top, foot and ends.
- **Spark** (pick 2): two curved gold prongs facing each other with small glass shards on their backs. The face is bolts held between them: still frames redrawn on jittered beats, white cores in Lightning's pale lavender, twin streaks and forks now and then, more of them while raised.
- **Tide shield** (pick 4): a gold bar with a curtain of water hanging from it. The curtain's streaks fall down it and tear to foam at the foot (material mode 6 in `art/model-pose.ts`), and drops fall off it onto the paving. A variant with two streams of water wheeling round the bar instead of the curtain is behind `?tideorbit=1` (Tune › URL options › Tide shield: orbiting water), for Magne to compare: "I was thinking of something like that, but the water orbiting, but maybe this will look better".
- **Prism** (pick 6): a hexagonal pane of clear glass in gold, with a magenta glyph ring and a stored heart inside it. A faint spectrum leaves its far edge, brighter while raised or struck.

The Spark and the Tide no longer spin in the hand. The ring of soft blobs that brightened every guard when raised is left off these four, because each shows a raise in its own parts. The sim is unchanged: same moves, reach and numbers.

**Why.** Magne on arms-1: the gold Mirror "I don't really like this gold buckler that flairs. I liked the version where you were holding a portable barrier more"; the Spark ring "I really don't like the way this spark ring looks"; the Tide "looks like a bad joke"; the Prism "looks more like a purple diamond or something than a prism". Building all four from the barrier's glass ties them to Shield, which conjures them.

**Rejected.** The previous builds: a polished gold disc, a violet toothed hoop, a swirling water disc and a pink faceted gem (round `arms-1`). The other five directions on each sheet (`docs/reference/wizard-arms/guards-redo/`).

**Record.** Concepts in round `shield-12`, and the builds in round `shield-13`, on the Spell Effects Review page. The code is `game/packages/client/src/art/wizard-arms.ts` (the shapes) and `view3d/fx/guards.ts` (their idle effects).
