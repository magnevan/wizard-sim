---
status: accepted
date: 2026-12-24
topic: Enemies
---
# Goblins who cast: one element each, and one touch of Arcane undoes them

**Context.** After playing the last fight the user said that "the casters are very passive, they probably need more spells" (2026-12-24). A goblin shaman stood behind his glass and now and then threw a bolt. Two fresh reviewers then found that Arcane, the rune made for magic, was no better against him than anything that simply killed him.

**Decision.**

- **Each shaman has one element, and it glows in the crook of his staff**: orange Fire, blue Cold, green Life, pale Shield. You know what he will do before he does it. It is brightest as he casts.
  - **Fire** lifts both arms and marks the ground under a wizard. A ring runs out to its edge for a second, and then it burns: walk off it, or put it out with Water.
  - **Cold** levels his staff for 0.8 s, then holds a spray of frost that follows you slowly. Go round him.
  - **Life** holds a mending beam on whoever of his own is worst hurt, a brute first. It mends the first body in its way, so you can step into it and be healed.
  - **Shield** puts his pane in front of a friend, one who is casting if there is one.
- **They use the wizards' own spells**, drawn as yours are, so what you know about your spells holds for theirs.
- **One touch of Arcane undoes any of them**, in every room: his spell ends, his fire goes out, his glass bursts, he reels for 2.5 s with no new glass for 8, and goblins within 3 u of him are knocked down. A violet ring shows how far. Any other hit only breaks off the cast. So Arcane is the answer to a caster, and killing him is merely another way.
- **Nobody is frozen for long, or soaked and frozen at once.** An enemy's blow of cold that freezes a wizard holds them for 1.2 s at most, in any room. Whoever is chilled by one and then wets themselves is frozen by their own water, for as long as that takes. Fire and Cold never go for the same wizard together: the Water you'd use on the one is what the other freezes.

**Trade-offs.** Four looks to learn, in the fight that ends the opening. So they come one kind at a time, and a lone wizard meets one caster at once (two at the end), two wizards two, four three. Holders of a portal only hold.

**Rejected.** Shamans who mix spells: nobody could say what the next one would do. Three spells made up for them (a violet burst, a fan of bolts, a green shell): new signs to learn that say nothing about yours. Life with the first goblins: they die in one ring, and he had nobody to mend.

**State.** Rules and numbers in `sim/src/casters.ts` (`CASTER`), looks in `client/src/view3d/caster-look.ts`. Each can be met alone in `#portals` (`?at=fire`, `cold`, `life`, `shield`). Sounds are still to be made.

**Record.** [The bigger last fight](2026-12-24-the-bigger-last-fight.md), [glass and portals](../code/2026-12-24-enemies-hold-magic.md).
