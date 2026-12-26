---
status: proposed
date: 2026-12-26
topic: Enemies
---
# Seven goblins with a job: horn blower, wheel bearer, fire pots, drummer, bolt carrier, brute with a rider, beekeeper

**Decision.** Each changes what the party does, and each has an answer that any wizard can see:

| Goblin | What he does | The answer |
|---|---|---|
| Horn blower | Keeps back and blows for over two seconds, with a gold ring that fills round him. Heard out, three goblins come in from out of sight, one more for each extra wizard. Twice in his life at most. | Hurt, stun or freeze him before the ring is full, or kill him |
| Wheel bearer | His wheel stops shots, beams and sprays from the front, for himself and whoever is right behind him. Archers hide there. He turns slowly and shoves you far. | Go round him, or strike in the moment after a shove, when the wheel is out of the way |
| Fire pot goblin | Throws a pot over everything at a spot that darkens on the ground, a little ahead of a wizard who walks. It burns goblins as well, and the ground burns for about four seconds. | Leave the spot. Kill him with fire and his pots go off among his friends |
| Drummer | Never strikes. Goblins who hear him walk a third faster and rest less between blows. A faint wave runs out over the ground with each beat. | Get to him first |
| Bolt carrier | Aims a great crossbow that turns at a fixed slow rate, leads a wizard who walks, and shows its line before it shoots. Nearly half a wizard's health a hit, then a long reload. | Change direction, keep a wall between you, or go in close and circle him |
| Brute with a rider | Slams as any brute, while the goblin on his back shoots an arrow every three seconds, a weaker one than an archer's. | Keep moving across him, or keep a wall between you; a stun or a freeze stops both |
| Beekeeper | Keeps back and stirs his hive until a swarm comes out, two swarms at once at the most. Bees are quicker than most goblins and sting a little, often. | Any fire clears a swarm. Break him off, or kill him |

**Why.** The user (chat, 2026-12-25), on the road's fights: "The encounters feel a bit flat currently, because everyone is kind of doing the same thing, so I just kind of walk in a circle and kite them." ... "There's also no sense of waves or re-enforcements". On the bolt carrier (2026-12-26): "he should be really aiming the device to the players and we should enforce a maximum turning rate, so that he'll struggle if you're moving too closer. Slow fire rate, reload animation, but high damage". On the brute: "Should the rider do something? Maybe he fires arrows or something?" The other jobs are Claude's proposals. The pots land ahead of a walking wizard and the bolt leads them, so walking in one big circle no longer answers everything.

**Rejected.**
- A drum that shortens wind-ups: you would lose the time you have to see a blow coming.
- A horn that calls for ever: whoever can't reach him would never finish the fight.
- Fire burning the wheel away: one more rule to read, for later if the wheel proves too strong.

**Open.** No sound of its own for the horn, the drum or the pots before the user has heard it. The numbers are first guesses for the playtest.

**Record.** `game/packages/sim/src/jobs.ts`; try them at `?room=foes&at=horn`.
