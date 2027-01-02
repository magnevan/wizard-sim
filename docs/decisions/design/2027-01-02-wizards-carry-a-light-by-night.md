---
status: accepted
date: 2027-01-02
topic: Visuals and deaths
---
# Wizards carry a light by night

**Decision.** Magne, 2027-01-02, on pictures of three nights (as dark as it was, a brighter moon, a light each wizard carries): "I'm leaning to C, because I want it to feel dark. But the light has to be adjusted because its lighting the wizards in a strange way." So the night stays as dark as it was, and from nightfall on a soft warm light goes with each wizard. You see the ground and who stands on it some way round you, and the land beyond is still dark.

**Why the wizards looked strange.** In the pictures the light hung just over their heads, so the tops of their hats got nearly seven times as much of it as the ground did and went white. It now hangs 8 u up (`CARRIED` in `view3d/fx/lights.ts`), where the hat gets less than twice what the ground does and the robes keep their colours. A small glow on the tip of the staff shows where the light comes from; a wizard with another weapon out has the light without it.

**With friends.** Wizards who stand together light hardly more than one alone, and the further they part the more, so that a party of four doesn't walk in daylight. Apart, each lights their own ground.

**What it takes from spells.** The game draws eight lights at most, and the carried ones come first, since one that gave way to a spell would blink. So the strongest seven spells light the ground with one wizard, and the strongest four with four.

**Not in** the opening, whose way home after dark is lit lamp by lamp. Under a roof the wizards' light is a small one of its own, which walls stop: [moving light indoors](2027-01-02-moving-light-indoors.md). `?carry=` scales it, 0 for none.
