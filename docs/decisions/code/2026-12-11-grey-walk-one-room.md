---
status: accepted
date: 2026-12-11
topic: Content pipeline
---
# The opening's grey walk is one generated room

**Area:** `tools/opening-paper-map/greybox.py`, `tools/kit/scenes/district.scene.json`, the room `district`

## What

The grey walk of the opening is a single kit scene of 746 × 466 u covering the whole [district](../../campaign/01-opening/district.md), written by a generator from the paper map's geometry. The scene file is output: change `greybox.py` and run it again, never the scene by hand or in the map editor. The built courtyard and infirmary are flat stand-ins in it.

## Why

The walk's question is whether the hour works as a walk: distances, heights, where roads meet. One room answers that with no new game code, because nothing has to carry the party from one room to the next or drop it at the gate it came through. The game's room hand-over always starts the party at the new room's start markers, so a walk cut into rooms would need a way to arrive by gate first.

A generator keeps the walk tied to the district page. When a stop moves on the sheet, its footprint, road and flight are a few numbers in one file.

## Costs

- `rooms.gen.ts` grows by about 1.4 MB of rows (a 1492 × 932 cell room), which ships in the game.
- The compile takes about a minute, mostly the dressing along 4,400 edges.
- Floors that are laid stone by stone (`road`, `cobble`, `weathered`) are avoided: at this size their layout file was 11 MB.

## Rejected

- **One room per place, joined by gates.** It is how the finished game will be cut, and the [seams page](../../campaign/01-opening/seams.md) is written for it. It waits until a place is built for real and needs arriving by gate.
- **Pasting the built courtyard and infirmary into the big scene.** Their scenes have their own lattices, terrace ids and objects; merging them is more work than the walk's question needs.
