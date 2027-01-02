---
status: proposed
date: 2027-01-02
topic: Enemies
supersedes: [design/2027-01-02-who-gets-harder-where]
---
# Principles instead of a table

**Decision.** The library of fight pieces is about eight principles. Each gives its reason, when it stops being true, which of the user's fights speak for and against it, and a question to ask of a new fight. What was tested, what rests on the user's plays and what is a guess are kept apart, claim by claim. Distances are in seconds of walking and in Blinks. The table of enemies against fixed rooms, its numbers and its replays are gone from the page; they are in the history at `ae9d4900a` (`game/tools/pieces/measured.json`, `films.json`). How it is made: [`game/tools/pieces`](../../../game/tools/pieces/README.md).

**Why.** The user on the table (2027-01-02): "I suspect that is so detailed with the map geometry that it risks being more harmful than helpful", and "I'm not sure this gives us generalizable understanding". A [test in random rooms](../../explorations/2027-01-02-random-rooms.md) bore that out: what walls cost was far less than one hall had said, and the reason we had given for it was wrong. On the library's way round a gap, some two seconds long: "Nonsensical". The coordinator picked this way, not the user, who may still change it.

**Scripts only rule out.** They play a belief in rooms drawn at random, with the expectation written down before. They don't say how hard a fight is or whether it's any good.

**Rejected.**
- More rooms in the table, or more tries a cell: it would say more about those rooms and still nothing about the next.
- One mark of certainty for a whole principle: of the four we tested two held, one of them for another reason than ours, one was half true and one was wrong, and each has parts nobody tested, so the marks go on the parts.
- Keeping the table behind a link on the page: it reads as something to build on.
