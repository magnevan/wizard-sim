---
status: accepted
date: 2026-12-27
topic: Content pipeline
---
# The woods' trees are grown from painted boughs, by piece name

**Decision.** The ordinary pine, oak and violet blossom tree (`setpiece.tree-pine`, `-oak`, `-blossom`) are no longer drawn from their Meshy models but grown in code: `pine` and `oak` in `world/foliage.ts`, chosen in `world/wood-trees.ts`. A crown is a few large cards, each a whole painted bough (`textures/foliage-trees.png`: needle fans, side boughs and tips, round and wide leaf clumps, in grey and coloured by a palette). The old crowns were a few hundred big flat blades and read as crumpled paper beside the painted old wood.

- **By piece name, not as `grow` in kit.json.** The scene compiler reads `grow` (what blocks, what is worn round it), so moving them there would have changed every compiled scene. This way only the look changes, and kept roads and generated lands get it without being made again.
- **The three old models stay in the repo** but aren't sent to players: the paving's outline round a tree is read from the model (`tools/kit/model_base.py`), and deleting one moves laid stones.
- **The camera never turns,** so a bough on the left is drawn from a leaning sprite and one on the right from the same sprite turned round. A crown would not hold up from behind.
- **A crown's `lobe` shapes are as wide as its boughs.** What fades in front of a wizard is found by rays against these shapes, not against the cards; narrower ones left wizards hidden.

- **A trunk is one skin with its roots** (`Foliage.bole`): ridges at the foot spread out, bend and dive under the ground. Separate cones set against the stem read as pegs.
- **The shade under them is earth brown.** The lawn's cool patch turned into blue discs on a wood's floor in golden light.

**What it costs.** On trip2, from two spots: 402 and 234 thousand triangles a frame, before 719 and 475 thousand; draw calls go from 260 to 299 and from 247 to 262. The land's leaf cards take 92 MB instead of 78. Software rendering in a cloud session wasn't slower, but its times swing by half between runs, and nothing is timed on a real graphics card yet.
