---
status: accepted
date: 2027-01-01
topic: Weapons and guards
---
# Three blows, three sounds: the sword and the maul mixed by Astra

**In the trials with the heavier hits only** (`FRONT.feel`, with the [chain of three](2027-01-01-a-chain-of-three-swings.md)). Each blow of the chain has its own recordings, so the third can be told with closed eyes.

| | First | Back | Last |
| --- | --- | --- | --- |
| Sword | a tight smack | a hollower backhand | a heavy chop that splits after contact |
| Maul | a blunt knock | a sideways clack | a long crushing slam |

- **A blow that lands is all impact.** No swing is heard under it. A swing that meets nobody sounds as before.
- **It can be heard on a phone's speaker.** The knock and the crack lie at 600 to 3000 Hz, and the weight below is for headphones.
- **Your own blows come first.** They count as yours in the mix, like your swings do, so a crowd doesn't turn them down.
- Fire adds a quiet crackle, Lightning two small ticks, Earth loose stones, most after the third. A kill adds a second small bite. The other elements sound as they do from any weapon. A charged Heavy sounds like the last blow.

**Why.** The user, on the clips of the chain: "Could astra do the sound mixing? It's better at evaluating audio" (chat, 2027-01-01).

**The first mix came out again** (#1387, #1392). The user: "new fire sword sounds a little weird. Kinda bugged? It's silent sometimes", and "it was just swinging in the air, doesn't feel like there's any impact" (chat, 2027-01-02), on a phone's own speaker. Every hit did play, but nearly all its power lay under 250 Hz. With what a phone can't play taken away, half of the hits were no louder than the fight round them, and the swish was left.

**How this one was judged.** In the same four fights, cut the same way, 2 % of the hits are now less than 3 dB over the rest, from 52 %. A fresh Astra that was told nothing heard about 26 of 28 blows land, from 19, and put their weight at 8 of 10, from 4. The user: "I think the new sounds are good" (chat, 2027-01-02).

**Costs.** The fresh listener heard no real fire in the Fire blows, only a crackle. Louder flames were tried twice and were heard as static. The hits are louder than they were, by about 4 dB, and the same listener found them a little tiring over five minutes.

**Record.** `BLOWS` and `CARRIED` in `game/packages/client/src/audio/blows.ts`; the clips are `content/audio/sources/made/blow-*.ogg`. Tests: `blow-sounds.test.ts`.
