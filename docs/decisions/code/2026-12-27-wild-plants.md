---
status: accepted
date: 2026-12-27
topic: Content pipeline
---
# Wild plants are planted by the client, from the ground's map

**Decision.** The big lands' meadows get thistles, cow parsley, docks and seeding grass, and their woods' edges bracken, brambles, foxgloves and young trees (`world/wild-plants.ts`). They are cards from one painted sheet in colour (`textures/wild-plants.png`, made by `tools/kit/plant_sheet.py` from two Astra paintings), leaning back to the camera like the edge grass.

- **Placed at load from the ground's map,** not by the land maker. Lands already made and kept get them without being made again, and every machine puts them in the same places. The sim doesn't know them: nobody is stopped or hidden, so they are never thicker than one can see through.
- **In clumps of one kind, inside drifts.** An even sprinkle of all kinds read as a pattern. Most of a meadow has none.
- **Their leaves are pulled toward the lawn's colour,** their flowers aren't. In the painting's own greens they stood out as stickers.
- **Along houses' walls** stand small flowers and nettles, by a rule of their own (the [yards' record](2026-12-27-yards-in-the-ground-map.md)).
- **Not on the mountain pass,** and only on a settled land (`settled.ts`), whose map tells trodden ground from wild.

**What it costs.** At a meadow with many in view: 10 more draw calls and 1,400 triangles, and no difference in a cloud session's frame time beyond its noise.
