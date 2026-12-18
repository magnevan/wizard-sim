---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Leaf cards are drawn nearest first

**Context.** Plants cost the most at the opening's heaviest spots, and the cost is pixels: a bush is many leaf cards deep, and every card's colour was worked out even where a nearer card then covered it. Replacing the cards' colour with a flat one saved 15% of the frame at A-03 and 31% at B-19 (the laptop, 1920x1200). The batches (`kit-batch.ts`) drew the cards in the order the recipes grew them, and all at one depth as far as three's sort can tell, since a merged mesh stands at the origin.

**Decision.** The game camera never turns, so near and far are the same all game. `batchKit` sorts the cards of each plant, the plants of each batch and the batches themselves by their depth along that view (`PITCH`), and draws them before the rest of the solid scene (`renderOrder` below 0), so the GPU's depth test skips what is hidden. It is done once, at load. Nothing about a card changes and the depth buffer decides what shows either way, so the picture is the same. Each plant keeps one stretch of the index, so `cut()` still takes a single plant out.

Measured with the old and new builds in two tabs, timed in turn: the frame is 26% shorter at S-06, 27% at A-03, 22% at B-19 and 7% at A-20; at S-02, B-02, B-07 and B-21 the difference is within the noise. The laptop ran at about half its usual speed during these runs, so only the shares are worth quoting. The pictures differ in at most 0.01% of pixels at seven of the eight spots (leaves at equal depth). At B-19 the see-through hole round the party was open in one tab only, and the rest of the picture matched; run again, the hole opens in the new build too.

**Rejected.**
- A depth-only pass of the cards first: it saved no more than sorting and draws every card twice.
- Cards after the rest of the solid scene: it saved less (27 against 47 ms at A-03, 25 against 42 ms at B-19, in slowed runs), because the ground under the plants is dear too.
- Plants without shadows: they already cast plain blobs (`Foliage.lobe`), and leaving those out saved 3 to 9%.
- Sorting across plants within a batch card by card: a plant would no longer be one stretch of the index for `cut()`.
