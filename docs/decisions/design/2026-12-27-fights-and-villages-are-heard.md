---
status: proposed
date: 2026-12-27
topic: Sound
---
# The fights you can't leave are heard, and so are villagers

**Context.** The [fights you can't walk away from](2026-12-27-fights-you-cant-leave.md) and the [villagers who go on with their day](2026-12-27-a-village-that-goes-on.md) came in silent, or with the wrong sound: when a ring of thorns opened, twenty rocks were heard breaking.

**Decision.**
- **The sledge** is heard drawn tight, dragged and dropped, also from behind houses, so you can chase it by ear. Whoever lies on it calls through a gag every few seconds, and breathes out once freed.
- **A necromancer's dead** fall apart in one long clatter when he does.
- **A skeleton that leaps** draws itself together with a dry ratchet, which sounds like nothing else it does, and jars as it lands.
- **The thorns** creak as they grow, snap shut once as the last gap closes, and wither all at once. A gap you burn or cut breaks like a vine.
- **The gate's stone** wakes, clicks as the light passes each carving, slides once when you leave it, and then the doors grind open. The clicks tell you how far it is without looking.
- **Villagers** are heard at what their hands do (a bucket, a basket, a barrel, the graves), and two of them talking, one soft thing every three to seven seconds and only near you. Whoever turns to you says a word that isn't one. They catch their breath when an enemy comes, and their doors open and shut.

**Why.** Each of these fights asks you to be somewhere: after the sledge, by the stone, inside the ring. In a crowd of enemies the ear can tell you how that goes when the eye is busy. Villagers follow the user's wish for single, plain sounds with quiet between.

**Trade-off.** The gate clicks twenty times over half a minute while a fight goes on. It is kept low, eight takes deep, and stops the moment the light does. Villagers speak no language, so a line of text over a head comes with only one murmur and not a voice reading it.

**How.** `audio/road-fights.ts` and `audio/village-life.ts` compare the sim's state with the last step they saw. Nothing in a fight depends on them.
