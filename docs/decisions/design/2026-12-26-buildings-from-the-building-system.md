---
status: accepted
date: 2026-12-26
topic: Maps and content
---
# Buildings are made with the building system, and a Meshy one is an exception with a reason

**Decision.** Every building, down to a hut that's only scenery, is made from volumes with [the building system](2026-12-06-procedural-buildings.md). Meshy makes props, characters and set pieces that aren't buildings. Five things hold the line:
- **The guides say so** where new work starts: `CLAUDE.md`, the Meshy skill, the art direction and [making a place](../../campaign/making-a-place.md).
- **`meshy.py image` asks what the picture shows** and refuses a building before credits are spent.
- **Meshy's agent page is fed by `tools/meshy/hand-over.mjs`**, which asks the same and refuses too. A hook, `tools/meshy/guard.mjs`, refuses browser, Meshy and API calls that go round it, in sessions that run the repo's hooks.
- **The scripts that put models in the kit** (`slim.py`, `fit_wilds.py`) say STOP at once.
- **CI fails** on a kit model as big as a hut, or named like a building, that isn't in `tools/kit/big_models.json`. A big thing that isn't a building gets a line there saying what it is.

**Why.** The user, 2026-12-26, on the generated roads' village: "I see the visual style thread fucked up and made buildings with Meshy models instead of the games building system. Can we build in safeguards against this?" A modelled house is the same every time and can't be reshaped in the map editor. It happened because nothing written said no: the older record only *allowed* the building system, and the Meshy skill offered itself for any set piece.

**Exceptions, with some friction.** The user, the same day: "There’s probably some exceptions that could be made to the building thing, but there should be some friction. For example the lighthouse in the opening is fine that it was a model". So a building can go to Meshy once somebody has written, under "exceptions" in `big_models.json`, its name and a sentence on why the building system won't do. That comes before any credits are spent, lets only that name through, and is read by the PR's reviewer. The lighthouse is the first.

**The buildings already there** stay until each is rebuilt. They are listed in `big_models.json`: seven from the wilds' village, being rebuilt now, and fourteen older ones that nobody has asked to rebuild. The list only shrinks: CI compares it with main.

**Before the credits, not after.** The user, the same day, on a first version that relied on CI: "It really need to be guarding the Meshy creation process, because that’s where we’ll waste credits".

**What it can't catch.** Cloud project threads don't run the repo's hooks, so there a session that ignores the Meshy skill can still type a request straight into Meshy's page. A session that says a house is something else gets through anywhere. CI still stops the model from reaching the game. It checks size and names, so a building smaller than about 9 m² with an odd name, or one described as something else, is left to the reviewer. So is a small model scaled up in a scene, and a new model saved over an old one's name.

**Rejected.** Blocking all big models: trees, rock faces and machines are rightly made that way. Failing on the present houses: the roads need them until the new ones are ready.
