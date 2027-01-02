---
status: proposed
date: 2027-01-01
topic: Weapons and guards
---
# Three blows, three sounds: the sword and the maul mixed by Astra

**In the trials with the heavier hits only** (`FRONT.feel`, with the [chain of three](2027-01-01-a-chain-of-three-swings.md)). Each blow of the chain has its own recordings, so the third can be told with closed eyes, and nothing of it hangs over the next blow.

| | First | Back | Last |
| --- | --- | --- | --- |
| Sword | a tight steel nick | a brighter scrape and a knock | a broad chop with weight under it |
| Maul | a dry wooden knock | a swish and a clack | a deep slam that splinters |

Fire adds a short flare, wider on the third blow. Lightning adds two small ticks. Earth drops loose stones, most after the third. A kill adds a second small bite. Water, Cold, Arcane, Life and Shield sound as they do from any weapon. A charged Heavy sounds like the last blow. A swing that meets nobody sounds as before.

**Why.** The user, on the clips of the chain: "Looks pretty good. Could astra do the sound mixing? It's better at evaluating audio" (chat, 2027-01-01). Before this the chain only raised and lowered the pitch of the old takes, mixed by an agent that can't hear.

**How it was judged.** Astra made two rounds. After each, a fresh Astra that was told nothing heard old and new under meaningless names. In the second round it chose the new mix all four times: plain steel (8 of 10 against 4), Fire (7 against 3), the maul with Earth (8 against 4) and a real fight (7 against 5). What it held against the old one each time was the long hiss of the third blow, lying over the next. It liked the old swings through empty air better, so those stayed.

**Costs.** The user has hardly heard it: on the clips they had trouble with the audio, "But probably the new one is better" (chat, 2027-01-02), so it is still to be judged in play. Lightning's ticks can drown under spells. Some of the swings sound like static when heard without their hit, so they are only ever played under one.

**Record.** `BLOWS` and `CARRIED` in `game/packages/client/src/audio/blows.ts`; the clips are `content/audio/sources/made/blow-*.ogg`. Tests: `blow-sounds.test.ts`. Loudness was set by playing four recorded fights through the real audio engine, before and after: the weapon alone is within 0.7 LUFS of what it was.
