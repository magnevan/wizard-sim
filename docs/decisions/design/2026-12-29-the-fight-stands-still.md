---
status: accepted
date: 2026-12-29
topic: Enemies
---
# Between the rounds of a big fight everybody stands still while the enemy acts

**Decision.** When the necromancer at the old stones calls his next dead, and when nobody comes any more, the fight stops for about three seconds. Players, enemies and spells in the air stand as they are, the camera goes in close on him, dark bars close in above and below, and he acts and says his line. Then the view goes back and the fight goes on exactly where it was.

- **Nothing is lost by it.** The world's time stops, so wards, burns, runes, the wounded and his own open spell don't run on. Buttons pressed meanwhile cast nothing afterwards, held or let go.
- **Everybody together.** Online it is one pause for the whole match, begun and ended on the same step for all.
- **You can go on sooner.** Press Space and hold it for half a second (one held since before doesn't count, since Space also blocks); it goes on once everybody at the keys has, and the corner says how many have. Whoever dropped out holds nobody up. A match shows each moment once, so a round fought again after a fall isn't stopped again.
- **Not while a friend is far off.** If a wizard is more than 34 u away on an errand of their own, the round changes without the pause.
- **The dead fall first.** The last moment begins about a second after the last of them is beaten, so he looks for them among their bones.
- **You see what he casts.** As he calls, his shovel splits the ground and it glows green in the cracks, souls stream out of the graves into his lantern, and as he brings it down a wave runs out and every grave it passes flares up, and so does the ground where each of the dead then stands. The wave is torn into tongues of light, since a closed bright ring read as an attack to dodge. Cut short, the pause goes straight to that wave: the dead come all the same. With nobody left, a few dim souls rise and go out grey, and the lantern sinks with them before it burns up once more. The user, on the first version, which had none of it: "the moment is good, but its missing some spell sfx to really show what hes doing" (chat, 2026-12-29).
- **You hear him do it.** A shovel in earth, the tired breaths of those he calls coming faster, one breath out as the wave runs, and soil running off; alone, a breath that runs out and the lantern catching once more. Astra made them, and the user heard them on a film of the pauses before they went in ("Yes, both", on the magic and the sounds, 2026-12-29).
- **What each shows is what comes next, or the end of it.** The white stag [calls its wolves, cracks the stones, and is whole again](2026-12-29-the-stag-hits-the-stone.md); the gang's chief [hangs in the air and hasn't noticed, and looks round at a whole village](2026-12-29-the-chief-in-his-chair.md). Where the thing to see is round the one who acts, the view begins close and goes out to it. The user asked for them in the other big fights too ("Do all the new big fights have animations like we made for the necromancer?", and "Yes" to adding them, chat, 2026-12-29).
- **Any big fight can have them**: a line in `MOMENTS` with the move and its length, and one call when the round changes.

The camera stops at about a third of its usual distance, and at half for the last one, where his hat would hide his face and the lantern he searches with tells it. Seen in full HD, the necromancer, his book and the stones hold up there; the grass, whose faults showed at the camp fire, is only at the picture's edge.

**Why.** The user, after fighting him with a friend: "In big fights like the necromancer we may want to do some stuff to make it a bit more cinematic. For example we could pause all players an enemies while the necromancer plays some animation between phases", and "we can maybe zoom in and stuff too to emphasize it" (chat, 2026-12-29). How long, how to go on and how close are ours.

**What it costs.** Three stops in a fight of a few minutes, which is why each can be cut short and comes once.

**Rejected.**
- Slow motion in place of a stop: a blow already on its way would still land while nobody can see their own wizard.
- One player going on for everybody: the first to press would take the moment from a friend who sees it for the first time.

**Changes** how he "says so" in [the fight in three rounds](2026-12-28-the-necromancer-in-three-rounds.md).

**Also in** [the fight for the yoke](2026-12-29-the-fight-for-the-yoke.md), proposed, where magic is seen at work in it.

**Record.** `game/packages/sim/src/moment.ts`, `game/packages/client/src/view3d/moment-view.ts`, `game/packages/client/src/view3d/grave-magic.ts`, `game/packages/client/src/audio/moment-sounds.ts`. Tests: `game/packages/sim/test/moment.test.ts`.
