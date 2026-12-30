---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# The supper bell's troll has weights of his own, and what the two hold is shrunk out of sight

**Context.** The troll is a hump of fur with long arms that hang beside his belly and no neck. Meshy's rig hung the hump on his head, tore his fur at the hands and feet, and gave him no jaw, and he has to eat from a tub and lick a ladle. The Cook's rig was good. His ladle and his pot lid come and go from one move to the next.

**Decision.**
- `tools/sprites-3d/bell_rig.py` sets the troll's joints by hand, on the shared bone names, and gives each corner of him to the bones that are near by the shortest way inside his body (a grid of 2 cm cells). An arm that touches the belly is far from it that way.
- His mouth is cut open along the lips. The tusks go with a `Jaw` bone; `Tongue` and `Lids` slide out from inside his head.
- All his moves are keys in `bell_moves.py`, his gaits too. The Cook keeps Meshy's legs, as [the oath's two](2026-12-29-the-oaths-bodies-are-posed-by-script.md) do, and has a bone for the top of his hat.
- Each move says whether the ladle and the lid are there, by the size of the node they hang on (1, or a thousandth). A move works by itself, whoever plays it.
- Seated and lying poses are lifted until their lowest corner is on the ground.

**Why.** Distance across the air takes the belly along with the arm. A second try at the rig costs credits, with no way to tell it where his hump ends. A mouth that opens is what makes him sweet with the ladle and frightening without it.

**Rejected.**
- Listing what is shown in each place in the client that plays a move (`BodyFx.props`): it still works on top of this, but a move played anywhere else would show a lid through his hat.
- Letting the ladle fall from his hand in his death (`drop: true` in `export-made.mjs`): the game puts everything that may fall back to its full size before each pose, so it would show in every move.

**Consequences.** The two carriers must stay on a hand and not fall in `export-made.mjs`, for the same reason. The Cook's face can't change: he grins while he pleads.
