---
status: proposed
date: 2026-12-27
topic: Sound
---
# Shades, work, waiting enemies, water and the old wood are heard

**Context.** On the generated lands several things happened in silence: shades attacked without a sound, a street lamp came on, skeletons stood up out of graves, goblins swung axes and spades with only the grunt of an attack, and rivers, lakes and the old wood sounded like any meadow.

**Decision.**
- **Shades** are breath and cloth, no growl: a quick intake of breath before the blow, air past the ear, a padded thud, and a last breath out when light or a wizard ends them. A new pack is heard once as it gathers.
- **Work is heard at the blow** (an axe in wood, a spade, a pick on stone, fists on a door, a club on straw, a potter's jar), instead of the worker's attack grunt, for as long as they haven't noticed you. Work with no blow to hear (hives, a pyre, a stuck cart) has no grunt either. So you can hear a camp before you see it, and the grunt keeps meaning "he is attacking".
- **Those who wait** are heard every few seconds, one at a time and softly: a goblin sniffs, mutters or answers another, a brute lets out a long breath, a skeleton's jaw knocks shut, a cultist murmurs. The crews of an ambush keep quiet.
- **A street lamp** catches with a soft puff, **the dead** break the ground as they rise, and **people** breathe out a moment after the last enemy at their place has fallen.
- **A river** runs past from where it is nearest, softly. **A lake** is still but for a small wave on its stones now and then, and a plop further out.
- **Brutes and other heavy enemies**, anywhere, creak as they freeze through and break in heavy blocks. **In the opening's quarry** the leaking trough drips, and the west road's lamps catch softly as they come back on.
- **A mountain pass** has loose stones skipping down, a gust round a rock and now and then one short whistle of a bird.
- **The old wood** has its own single sounds in place of the common wood's: a great trunk giving, a drop from high up, a bird far in, something small in the leaves.

**Why.** The user wants "good normal sounds" and heard "a river" in earlier background noise where there was none. So the one lasting sound is where a river really is, and everything else is a single thing with silence round it.

**Trade-off.** Work heard from afar gives an ambush away to whoever listens. That is wanted at a camp; the crews that lie in wait make no sound. An arrow at the screen's edge still doesn't point at anybody who hasn't noticed you, so only the ear gets this. Shades that breathe are less alien than ones that hiss, and easier to miss in a crowd.

**How.** `audio/road-life.ts` compares the sim's state with the last step it saw (`worksAt` in `trip.ts` says who is at work), `audio/land-water.ts` reads the ground the picture shows and how fast its water is drawn running, and `inOldWood` (`view3d/wood-mist.ts`) says where the giant trees stand. Nothing in a fight depends on any of it.
