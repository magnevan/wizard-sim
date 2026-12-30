---
status: accepted
date: 2026-12-29
topic: Sound
---
# The land stories have sounds of their own

**Decision.** What the stories of the generated lands added is heard as the thing it is, instead of borrowing a brute's or a drum's sound.

- **The yoke's roots** (the long furrow) punch into the ground, strain as they draw tight and crack when they are cut. Drawing tight is the cue that one can be hit now. At the end the yoke splits and falls.
- **Rootwalkers** are wood and earth: canes that flex, a thud with grit in it, rustling steps, sticks falling apart. The small ones are twigs. Pods drop into the leaves, stir and split.
- **The gang's chief:** his chair comes down with a crash and is heaved up again, his hams land with a thud, and in the end he sits down and sulks. **The antlers** clack to the ground where the shaman falls.
- **The oath's doors** are old wood: they knock when struck, catch, burn through and clatter down, and are heaved up again. The dead behind them march heavily, so a ring on its way is heard before it is there. **King Sverre** has iron and a heavy blade, his horn, and dry earth breaking where the hands he calls come up.
- **The war's ice** cracks piece by piece, melts with a trickle and falls in slabs. The wagon slides, and the gate it rams knocks, or breaks.
- **Beasts** are heard by their feet, weight and bite: the ox's tread, deer that start and run, a wolf's leap, a boar into rock. Only the wolves have a voice, one howl as the pack finds you. The ox's bell clonks low and out of step while it is carried, whoever has it, so you hear where he will go; it is soft, since it is heard for minutes.
- **The spare sun** is fire and brass. Its flames are the players' own Fire (light coming down is a fireball landing, the pit is a deep campfire), because every flame made for it was heard as wind or thunder. Mirrors crash as sheets of metal on wood.
- **The evening class:** Vidar's Shield is glass on brass, his chalk crumbles, and his Arcane is grit and air instead of a tone, so that it can be told from the party's.
- **The classes along the roads:** a pupil is heard a second before the spell lands, gurgling for Water, grit for Earth, as other goblins who cast are. A row in the mine is heard the same way, once for each wizard it means, and so is Vidar when he casts himself: they learned it from him. Metal taps and grains trickle as an empty rod is filled at the crystal, which is the moment to catch them. When a class is beaten its rods rattle and go quiet. The cliff has the same bell and chalk as the mine.
- **When the world stands still** the sound has the picture's own times (`scene-times.ts`). The lamps catch one after another as the stag's light reaches them, and the chief's chair crashes when it is seen to fall.

**Why.** The user asked for the stories' sounds to be made by Astra and to go in as fast as it can work (2026-12-29). They go in before he has heard them: "Yes, it can put them in. Sounds have been good so far, so I trust it" (2026-12-29). His taste, plain and normal sounds, was Astra's brief, and a second Astra that was told nothing said what each one sounded like.

**Trade-off.** About a third of the first takes went out, because that listener heard a hum, a stomach or static in them. So the chief still grunts as a brute, his chair makes no sound on the move, the hay has only the fire's own crackle, and a root drawing tight has one take. They wait for better recordings.

The same went for the second round (2026-12-30): every snarl, squeal, bellow and grunt cut from the free animal recordings sounded like a cartoon, an engine or a stomach, so the wolves, boars and the ox attack and die without a voice. A wolf's or boar's warning is its paws or hooves scraping the ground, which is quiet in a crowd. The king's second horn is the academy's own, slowed, and the wagon of ice borrows the sledge's runners.
- **The lake** is water, brass and an old bell. The bell tolls a second before every wave, so the ear learns it first. An arm grinds round like the court's ring and is silent when it stands; its lane tears open with the players' own Water, because every take of water drawing apart was heard as a stomach, a zip or a crunch. The Landlord has no voice yet, only splashes, steps, and a brute's effort as he draws back to swing and sits down beaten.
- **The lake's land:** the pike swirls once before it leaps, which is the warning to step aside, and slaps wetly on the road when a wall has stopped it. The church bell tolls for the knoll as well, four times before the water comes in there; it is the same bell because it is the same ringer. The highwaymen's crossbows snap and are hauled back with a creak, lighter than the great one on its cart, so you hear when one can't shoot. A carried bed comes down with a thump.

Still silent (2026-12-30): the stag's call (a real elk's was heard as a shrill screech), Vidar's saw (it hissed), the mirrors' light and a cultist's hood. The school's bell is the camp's trap bells: a real school bell (PDSounds) was tried, and heard as harsh, shrill clanging. The stag and the saw have no free recording that would do; the red deer on Commons ask for the same licence on whatever uses them.

- **The oath's last two rounds:** a gravestone is torn out of the ground before he throws it, which warns whoever it is meant for, and breaks where it lands. A drum is heard to split, his leap home is iron and earth, and his stone door comes down on Yrsa's shields until the line breaks with one crash. On the graves the same door is only stone on ground.
- **The supper bell** is taught by ear. A log on the old chain is one dark iron knock, and yours are slow while a goblin's are quick and thin, because a troll that has eaten only comes to the slow ones. A wrapped link only thuds. The troll grunts when it has heard, draws a breath before its fists come down, and lands with a thud of earth. The knocks have their own place in the mix, so nothing in a fight can crowd them out. Lids rattle just before the Cook and his goblins run, stew is flung and splats, and the tower cracks leg by leg. The Cook has no voice, and the troll chews with the wolves' bites, slowed: every take made for it eating was heard as crumpling and clicks.

**How.** `bell-sounds.ts`, `furrow-sounds.ts`, `job-sounds.ts`, `stag-sounds.ts`, `lamp-sounds.ts`, `oath-sounds.ts`, `war-sounds.ts`, `sun-sounds.ts`, `class-sounds.ts`, `lake-sounds.ts`, `lakeside-sounds.ts` and `scene-sounds.ts` watch the sim's state and `enemy-voices.ts` has what walkers, beasts and the king do when they strike, all in `game/packages/client/src/audio/`. Follows [the road has sounds](2026-12-26-the-road-has-sounds.md).
