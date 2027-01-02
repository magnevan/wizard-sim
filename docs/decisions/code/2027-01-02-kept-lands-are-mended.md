---
status: accepted
date: 2027-01-02
topic: 3D view
fights: [rocks]
---
# Kept lands are mended in their own files

**Context.** The ten stories in the menu are played on lands of `game/kept-lands`, and the 23 there were dealt before [what stops a wizard had to be seen](2027-01-02-what-stops-a-wizard-is-seen.md): on the nine narrow ones 17 to 27 % of the ways by the road ended at nothing, on seven of the wide ones 1.2 to 15.3 %. Dealing them again from their seeds gives other lands, or none, and their stories' tests stand on their markers.

**Decision.** `game/scripts/mend-lands.mjs` changes a dealt land as it stands in its file.

- `tools/wilds/mend.mjs` reads the ground back from the room, a point every 2 u as it was laid on, and lays today's brush (`hem.mjs`) over it. Ends that something shows already, a house, a cliff or a stem, get none. Where a land is still over the limit for a new wide one, it is laid closer.
- Streams are shut by the same rule as on a new land (`shut-water.mjs`), with a wall across, and their current stays as it was. A lake and the water by a marker stay open.
- Trees block [by their stems](2027-01-02-trees-block-by-their-stems.md) where they still had the old wall (`tools/kit/mend_trees.py`).
- No marker, road, place or other thing moves. A land on which mending brings a fault of the dealer's checks that it didn't have is left as it was.
- A land under the limit is skipped, unless `--force` is given; all 23 were mended with it, the seven good ones too.
- It gives the same land for the same file, and mending twice is mending once. It runs on the live lands too (`packages/client/public/lands`).
- `game/packages/client/test/kept-lands.test.ts` holds every kept land to a little over its own share.

**What came of it.** The share of the ways by a land's roads and places that end at nothing one sees:

| Lands | Before | Mended |
|---|---|---|
| nine narrow ones | 16.6 to 26.5 % | 0.6 to 0.83 %, and 1.19 % on the mountain pass |
| `landb1755313` | 15.3 % | 0.70 % |
| six other wide ones that were over the limit | 1.2 to 6.6 % | 0.13 to 0.46 % |
| the seven that were good | 0.16 to 0.67 % | 0.06 to 0.51 % |

A narrow land isn't held to the 0.7 % of a new wide one: its ground ends close by on both sides all along, and where a step or a house is near that end nothing can be laid. 145,000 u² of river are shut, and on every land the whole current is the same as before. 2,162 trees on 13 lands let one pass closer. No marker moved, and the stories' tests pass as they were.

Since then the measure takes a drop of 0.5 m or more that ends the ground (`land-stops.mjs` `BANK`) for something one sees, as the check of a land's looks does.

**What it costs.** 1,400 to 4,700 pieces of brush on a narrow land, 2,000 to 7,500 on a wide one, where new wide ones have up to 6,500; the folder is 14.0 MB where it was 13.3. The test reads and walks all 23 lands, about 40 s. A match log or an F9 report made on one of these lands before 2027-01-02 no longer replays on it, since walls moved; shared recordings carry their own land and do.

**Rejected.** Dealing them again: see above. Brush drawn by the client where a land lacks it: every land would pay for it at each load, and the checks couldn't see it. Moving the line where open ground ends out to what is drawn there: the stories' people and fights were placed by it.
