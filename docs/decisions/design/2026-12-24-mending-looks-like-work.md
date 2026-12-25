---
status: proposed
date: 2026-12-24
topic: The opening and the battery
---
# Mending a machine looks like work, the same way at every machine

**Context.** The user, after playing (2026-12-24): "Mending machines doesn't have an animation, so it doesn't look like you're doing anything". X was held for two seconds at a well while the wizard stood as if idle, and at the lighthouse one tap did it.

**Decision.**
- **One way for all of them.** Whoever holds X at a machine turns to it and works with both hands, push after push, leaning in further as it comes. Two threads of light in the machine's element run from the open hand into the part, thin at first and thick at the end, with motes gathering round it. As it comes right they shove it home and rock back on their heels.
- **The store's doors are pulled on the same light**, pale, without an element's colour, and drawn taut from the hand to the leaf's edge, in long heaves leaning back. So X means your light on the thing, everywhere. A rope was thought of and dropped.
- **The machine answers from the first moment**: the Shield well's glass swings up one shield after another, the Water source's drops rise from the stone and join into a stream while its arms come up straight, the quarry's well rattles under the grip and glows, the lighthouse's storm catches by fits between its coils, throws small arcs and gathers into a ball.
- **Letting go costs a little**: the work slips back at half the pace it came. Before, it stayed where it was at the wells and was lost at once in the quarry. A blow of the hammer still throws off everything, and the store's doors stay where they were left.
- **More hands are faster**, at every machine: each pair counts in full, and each has its own light. Nobody frozen, stunned or on the ground can work, at any of them.
- **The lighthouse's source takes 2 s of X** instead of a tap: with a tap there is nothing to see.

**Trade-offs.** At the lighthouse the player stands still for two seconds more. The quarry's hold is shorter for two or more wizards than it was.

**Record.** `game/packages/sim/src/mending.ts` (the count, and what a wizard is at work on), `mending-at.ts` (every machine), `game/packages/client/src/view3d/fx/mending.ts` (the look). A new machine adds its own `...Work` and is drawn like the rest.
