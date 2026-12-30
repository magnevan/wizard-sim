# Art direction

What Wizard Sim looks like, and the rules every new thing is checked against. The user agreed to them on 2026-12-25 ([record](../decisions/design/2026-12-25-one-art-direction.md)). They describe what the best places in the game already do, so new work should sit beside those places without standing out. Particular models can be revisited; the style stays close to this.

![Four places that hold the style: the graduation court, the guards' yard, the harbor and the armillary court](../reference/art-direction-2026-12-25-places.jpg)

## The style

- **Storybook shapes.** Chunky, rounded and slightly oversized. You can tell what a thing is from its outline alone.
- **Painted, not photographed.** Few colours on each object, broad brushwork, wear where hands and feet go.
- **Warm light, cool shade.** Low golden sun, violet shade on stone, blue-green shade on grass. The time of day shifts it, but the pair stays.
- **The world is quiet and magic is loud.** The brightest and purest colours belong to spells, power sources and the players' robes.
- **Built by somebody.** Every object shows who made it and what for. The academy is cream stone, brass and navy with a gold star.
- **Seen from above.** Tops matter more than fronts, and anything important must read from the game's camera in a second.

## The elements

One colour, shape and movement for each element, the same in its spells, its power source, its banner and its icon. The [element cards](../systems/spell-look.md) own the spells' looks and exact colours; this is the short form for everything else.

| Element | Colour | Shape | Movement |
|---|---|---|---|
| Fire | white-yellow through orange to deep red | hollow tongues, bright at the edge | raging, never still |
| Water | foam white, aqua, deep teal; never purple, no glow of its own | one broad smooth sheet or ribbon | flows on without a break |
| Cold | white and pale cyan to steel blue | thin sharp points, frost stars | spreads at one steady speed, then stands dead still; mist sinks off it |
| Lightning | white core, pale lavender glow; never magenta | jagged arcs, many and brief; as a source, a crackling ball and never a solid bolt | each arc flashes in place, then is gone |
| Earth | ochre to dark brown, in dark values; its spells have no glow | heavy cut blocks | slow and weighty, then a drop |
| Life | spring green and gold-white; never neon | a curling shoot, leaves | grows and streams upward |
| Arcane | magenta to white-hot, a dark violet rim | exact circles, runes, shards | turns in even steps |
| Shield | clear glass, amber-gold lines | one curved pane | calm until touched |

What doesn't follow this yet: the Lightning and Arcane sources in the game are the same strong violet (the new Lightning is a dark storm cloud with pale arcs), Arcane's banner is violet too, Water's banner is royal blue, and Lightning has no banner.

## Power sources

What the story and the code call wells. **They are not wells of water**, and nothing about them should look as if it holds or gives water: no basin, pool, bucket or round brick wall. Write "power source" in every brief for art, because the word "well" gets a water well drawn. The name itself is still open.

**Held, never touched.** Something of the element hangs in an empty gap, and what people built leans in to hold it without touching it.

- **What hangs** is made of light or solid matter, in the element's own shape from the table above. It can be a crystal, but it doesn't have to be. Water's is a stream hanging in the air with no channel; it may fling off drops and take them back, but there is no wet stone, and no still surface to look into.
- **What holds it** belongs to whoever built it: brass arms at the academy, rope and timber in a village, bones and chain for a cult.
- **Its condition shows.** Steady hangs level. Failing sinks and leans towards its frame, and flickers. Running wild outgrows the frame. Dead is dark, with nothing hanging; pieces may lie by the frame so that it looks like something you can mend.
- **What it powers is visibly joined to it:** a shaft, a cable, a carved channel.
- **From across the screen** a player can tell that it's a power source, which element it is, whether it's all right, what it powers, and where to stand to mend it.

![Fire and Earth in four conditions, from left to right: steady, failing, running wild, dead](../reference/art-direction-2026-12-25-power-source-states.jpg)

*An early painting of the four conditions. Failing is too close to steady here; it needs a clearer lean.*

Shield, Arcane and Fire fit the rule as they stand in the game, and keep their approved looks, broken and dead ones included ([Fire](../decisions/design/2026-12-22-battery-crystal.md), [Shield](../decisions/design/2026-12-23-the-shield-wells-look.md)). Life, Water, Cold, Lightning and Earth have [new looks the user likes](../decisions/design/2026-12-25-five-sources-in-motion.md), judged on [a page where they move](https://claude.ai/artifact/NjF4XTF6H5cxFbmDvJc6cD). Water's is in the game, by the dry basin, and Lightning's, in the lighthouse's arch; the other three keep their old looks until each is built.

![Water, Lightning, Cold, Earth and Life in the new looks, each caught in the middle of its movement](../reference/art-direction-2026-12-25-sources-moving.jpg)

- **A source is judged moving, not from a still.** Something is always happening in it, and it has a rhythm of its own.
- **The source is not the machine.** The magic is plainly the magic, and what it drives stands apart from it, joined by a shaft, cable or channel.
- **Nobody should see how an effect was made.** The user on the first moving Water: "sometimes visual effects read poorly when you can look at it, and instantly see how it was created. It looks fake." A flat ribbon, one picture repeated along a path, or everything moving at one speed gives it away.
- **It never repeats.** A loop that can be counted reads as a loop. Vary the shape, the timing and the order, and set a floor so that no roll comes out bare.
- **What gathers is what scatters.** Pieces come from somewhere and go back there: Cold's star is the storm's own snow, so it breaks into the storm and doesn't drop to the ground and vanish.

## People and enemies

- Bodies share the goblins' and wizards' proportions: big heads and hands, short legs, simple faces, clear bright clothes. Not thin, and not realistic.
- Each group is told apart by outline first, then by one main colour.
- Early concepts may ignore this while an idea is being found. The drawing a model is made from may not.
- Whoever speaks is drawn with a closed, relaxed mouth: the game opens it (`tools/faces/README.md`). One modelled open stays open.
- Look at every design from the game's camera before modelling it. A wide brim hides a face from there, and a back is seen as often as a front.

![Six new enemies beside the wizard: skeleton, cultist, cult bruiser, masked priest, necromancer and dead knight](../reference/art-direction-2026-12-25-new-enemies.jpg)

*The models, approved by the user ("Looks right", 2026-12-25) and standing in the [test room](../decisions/design/2026-12-25-the-dead-and-the-sun-cult.md) `#foes`; [turn them round here](https://claude.ai/artifact/8XhUD7k2QKx42un9Bhqtag). The necromancer's hat still hides the face from the game's camera.*

## Places

- **Buildings are made with the building system, not as single models** ([record](../decisions/design/2026-12-26-buildings-from-the-building-system.md)), so that a village gets many different houses and each can be reshaped in the map editor. A building that the system really can't make can be an exception, with its reason written down first. A painting of a house is a target for the building system. Fences and walls are the kit's [runs](../../tools/kit/README.md) where one of its styles fits.
- Each place has one cooler or darker colour to set things against, so the golden light doesn't swallow it. The quarry is the warning: rock, timber, machine and ground are all orange-brown there.
- Each people who build things get one sheet: their materials, colours and three typical shapes. The academy's is the style rules above. For other peoples it is a *look*, a file the building system reads ([the looks and how to add one](../../tools/kit/looks/README.md)); the user likes the four there (2026-12-26), redone after a round against the paintings: the chalk hills are flat turf held down with stones, the dark town tall, narrow and grey.
- **Beyond the academy, design regions, not single places** *(proposed)*. Each place there would be made of the land (ground, plants, rock, light, one main colour), the people (what each group builds with) and what happened to it. [The old wood](../world/old-wood.md) is being tried first, in paintings and as a stretch of the roads through the wilds. ([Proposal](../decisions/design/2026-12-25-try-regions-first.md).)
- **Nothing is set down on the ground; it grows out of it.** The foot of a thing goes into the floor, and the floor answers: worn earth, leaves and moss gathered against it, paving broken where a root goes through. The user on trees without it: "the trees just look like they're stamped on the ground"; with it: "that looks a lot better" (2026-12-26). How: [record](../decisions/code/2026-12-26-ground-answers-the-roots.md).
- **What a group builds shows what it fears** *(proposed)*. A fence faces the danger, and is made of what that group could find or steal.
- **The camera never sees the horizon** *(the rule from it is proposed)*, so a region is told by its floor, trunks and shadows, and what calls you off the road lies on the ground or in the air near it: tracks, smoke, light, a sound.
- Prototypes of wondrous places may be plain. They get the game's surfaces and light when one is picked to be built.

## Checking new work

1. Put a still from the game's camera beside the four places at the top. Does it belong?
2. Make it small and grey. Can you still find what matters?
3. Does each element keep to its row in the table?
4. For a power source: is there clear air between what hangs and what holds it?

The [beauty rubric](../campaign/beauty-rubric.md) judges the craft of a place in more detail. The order of the work that's left is in the [art direction thread](../threads/art-direction.md).
