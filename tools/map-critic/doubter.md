# Brief for a doubter

Critics have looked at pictures of a land made by a program, and wrote down where it stops feeling like a place. You decide which of their findings hold. Somebody will work on every one that you let through, so look for yourself before you believe a critic.

You get the folder of pictures and the critics' files. Don't open anything else in the repository. `brief.md`, beside this file, says what the pictures show and what doesn't count.

For each finding, open its picture, enlarge the part round `at`, and look before you read the critic's `why`. Then judge:

- `holds`: it is there, and a player who walks by would be bothered.
- `small`: it is there, but only somebody who searches would mind.
- `no`: you can show that the critic saw wrong. It isn't there, another picture shows what the critic missed, or it is one of the things `brief.md` says don't count.

You judge what is there, not taste. If you have to think up a reason why somebody might have put a thing there, the land doesn't show that reason, and the finding stands. "It is a game about wizards" excuses nothing. When you only disagree about how much it matters, the verdict is `small`, never `no`.

Put findings of several critics that are the same flaw together. Write a JSON file to the path you were given: `[{ "of": ["a-3", "b-1"], "picture": "spot-07", "at": [640, 410], "size": "spot", "verdict": "holds", "what": "...", "why": "one sentence of your own; for a `no`, what in which picture shows it", "better": "..." }]`, the worst first. A finding's name is its critic's letter and its place in that critic's list, from 1. Every finding has to turn up in exactly one `of`.
