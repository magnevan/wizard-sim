---
status: superseded
superseded-by: code/2026-12-26-no-sigil-flag
date: 2026-12-21
topic: Sim and determinism
---
# The route's unlocks are the party's pools plus one Sigil flag

**Context.** The opening became a campaign area: runes are earned on the way, and Sigil starts with its weapon casts only.

**Decision.** `OPENING_MODE` has a party (`world.ts` `Party`), whose pools are the seats' `runeMax`; `route.ts` holds what each stop gives. `Party.sigilFull` is one byte of state: while 0, `cast.ts` refuses a cast with Sigil in it whose shape isn't a weapon. In the one world the yard is laid out as a wizard comes near, its bodies don't count as the battery's enemies (`encounter.ts` `remaining`), and `Mode.sheltered` keeps anyone in it from being downed while the battery's fight runs.

**Why.** A per-seat unlock mask would be the same for every seat, since the party unlocks together. The check sits where the cast resolves, so queueing and the HUD need nothing new.

**Rejected.** A mode-only rule with no state: free play (the `freeplay` checkpoint, `?runes=1`) has to lift it. Laying the yard out on the first tick: its bodies would stand in every run of the world.

**Consequences.** A later class opens Sigil by setting the flag; the shield encounter grants Shield with `grantRoute`. The party hashes moved in the battery, yard and court trails. A campaign world with no flag carried in has a weapons-only Sigil.
