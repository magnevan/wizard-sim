# Walk B's ambush

Design session with the user, 2026-12-18, in the project thread "Design the first encounters". The start court's beat (the bench machine, the postings) was set aside for later in the same thread. The first playable version was built on 2026-12-22 ([how it runs](../decisions/code/2026-12-22-lawn-ambush.md)).

## The question

Walk B, from the infirmary up to the battery, is the longest early walk with one element in hand ([the district](../campaign/01-opening/district.md#open)). The user's pin p17 on the grey walk (2026-12-15): "a small enemy ambush on the walk from the infirmary to the battery, on the long lawn run after the flight up from the shore. The wizards have Heal by now, so it is survivable; it breaks up the walk and shows the district is dangerous now." What do the players feel and do there, and what does a co-op partner see? Pillars: 3 (co-op, support), 5 (told through places), 7 (visible approaches).

A draft from 2026-12-15 is parked on the laptop's local branch `wip/walk-b-ambush`, untested and never regenerated. This session didn't read it; the design below replaces it.

## The design (agreed)

- **Where:** the lawn run at the top of walk B's ramps from the shore (marker `ambush-b`, near sim (310, −27)).
- **You see them first.** Coming up onto the lawn, the goblins are already in view at the edge of the screen, busy with something: a soldier at bay against goblins, and others skulking at the wood edge beside the lawn, climbing a wall or breaking something. They notice you only after a few seconds of being visible. The user: "conceptually it would make sense that you see the enemies are visible for a little bit before they get to you. It could be 'skulking' a little bit in a forested area at the edge of the screen, climbing a wall, doing something else like breaking something, hitting a door etc."
- **The goblins are the first real goblins of the game** (the user: "yes"). The battery's goblins at the stakes become the second sighting: the same band, more of them.
- **How many:** 1 + 2n for n players (3 solo, 5 for two, 7 for three, 9 for four). The user: "5 is too many for 1 player. Maybe like 1+2n." Plain melee goblins, no archer.
- **A soldier who fights beside you.** An academy soldier is set on by the goblins as you arrive and fights them with you. He can be hurt and healed; you can fight, heal him, or both. If you stall he can die, and nothing blocks the walk if he does. If he lives he says a word of thanks; nothing else acknowledges it. (The user: "Maybe instead of a mender it's a soldier who helps you fight. You can heal him or fight (or both)." and "Its also fine if he dies if you stall".)
- **What it's for:** the first time you use Life under a little pressure. At the infirmary you cut vines and healed your own thorn scratches at your own pace; here you heal yourself, your partner or the soldier while goblins hit you. Your damage is the staff and the flame sword from the yard.
- **In the hands:** a short melee fight, about 45 to 60 s. A Life beam heals any body it touches, goblins included, so healing the soldier in the middle of the scrum takes aim.
- **What a co-op partner sees:** nobody is given a role. One of you can hold the goblins off while the other keeps the soldier and the fighter standing, or both fight and heal in turns.

## Trade-offs

- **First goblins here, not at the battery.** It spends the battery's first sighting; in exchange the battery reads as the band you already met, in force.
- **A fighting ally is new to the sim.** Bodies today are wizards (seats) or enemies; the yard's soldiers are enemies scripted to spar. The soldier needs to be on your side: goblins target him, your heals and friendly fire reach him, and he fights back. The ward line's planned "guards beside you" ([the brief](../campaign/01-opening/brief.md#the-route)) will want the same thing, so it's worth building once.
- **Friendly fire on the soldier:** your flame sword and blows hit him too, as they would a friend (pillar 3). Fine with a light touch; worth watching in the first playtest.
- **Scaling 1 + 2n** gives 9 goblins with four wizards; more bodies on the lawn than any fight before the battery. Check it reads at play zoom.

## Rejected in the session

- A road mender sheltering behind an overturned cart, who only takes hits and gets healed: the user preferred a soldier who fights.
- A fixed count of 5 for any number of players: too many for one player.
- Reading the user's drill yard note ("We can't just walk over and have someone suddenly shoot arrows at us") as a rule for every fight: it was about a seemingly friendly training ground with no context, not about enemies in the wild.
- The overloaded battery misfiring onto the lawn: not taken up.

## Build list

1. **An allied soldier body:** on the wizards' side (goblins target him; heals and friendly fire reach him), fights goblins in melee, has HP and can die. Reuse the yard soldier's model and the goblin's melee where possible.
2. **The ambush encounter at `ambush-b`:** starts when a wizard comes onto the lawn run; spawns 1 + 2n goblins (n = wizards in the world), some on the soldier at once and some skulking at the wood edge (busy at a wall, a fence or a door) with a delay of a few seconds before they notice the party.
3. **The soldier's thanks** when the last goblin falls and he is alive: one line (placeholder words).
4. **Staging on the lawn:** the soldier's spot, a wood edge or wall for the skulkers within view from the ramp head, and enough open lawn for a melee of up to 10 bodies.
5. **A scripted run** through it for one and two wizards (counts 3 and 5), checked at play zoom.
