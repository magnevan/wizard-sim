---
status: accepted
date: 2026-12-30
topic: Process and repo
supersedes: [design/2026-12-21-one-task-per-session-sonnet-where-enough]
---
# A session hands over when its task ends, not at 150k tokens

**Decision.** One task per session, and each story or feature is a task of its own. A session finishes its task before it hands over; only past about 300k tokens of context does it hand over earlier, at a natural break. A helper that has been idle for over an hour with more than about 200k tokens isn't woken for a new round. Sonnet wherever it's enough and Opus for the rest, as before. The rules are in the root `CLAUDE.md`, under "Usage".

**Why.** The old limit of about 150k tokens had no measurement behind it, and the user, 2026-12-30: "I didn't really define the rule about 150k tokens, it's something another agent has written so I can't really vouch for it". About the other improvements from the usage review: "I think we can do your other improvements as well". Those were a session of its own for each story, handing over sooner, and Sonnet for routine work.

**Worked out here, not said by the user.** The 300k and 200k marks and the hour. They replace "handing over sooner", which the measurement below didn't bear out, and the user can veto them.

Measured the same day, on 265 calls of main conversations and the start of one: the first call already held about 112k tokens (instructions, tools, project notes), and the context grew by about 3k a call. So a 150k limit leaves room for about a dozen calls before the next start is paid for. Reading a long context costs a little on every call, and starting over costs a lot once. At list prices (a cached token read at $0.20 per million, one stored for an hour at $8) and about $1 to $2.50 for starting over, the two balance at roughly 300k, and anywhere from 250k to 400k costs about the same.

**Rejected.** 150k, for the reason above. No limit: past 400k each call and each return after a long wait keeps getting dearer.

**Limits.** An estimate from list prices and one session's start, and it says nothing about whether long contexts make the work worse. Nothing checks the rules.

**Record.** The project thread "Cut this week's token usage", 2026-12-30.
