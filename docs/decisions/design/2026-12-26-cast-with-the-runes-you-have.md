---
status: accepted
date: 2026-12-26
topic: Balance and tuning
---
# A cast goes with the runes you have

**Decision.** Press a cast with runes still missing from the queue and it goes at once with the ones you have, as long as there is at least one of every element queued. The missing ones are let go (your regen returns to all pools). With an element at no rune at all it doesn't go: [a click is refused](2026-12-26-a-click-short-of-runes-is-refused.md), and a held spell waits.

**Why.** The user: "Currently if you cue up runes you don't have and try to cast, you're blocked until you've regened. However, I think that we can make it so that if you have at least 1 of each rune in the cast, it'll still cast. The logic being that it'll still be the same spell, just at a lower strength".

**Claude's calls at the edges** (the user can change them after playing):
- *Mixes that would change.* In some mixes of three or more elements the most numerous one bends the spell: Life + three Cold + Earth sprays, one of each is a heal-stone. There the cast doesn't go until the runes you have make the same spell as the whole queue. The spell inside a device, a glyph or a blink counts too.
- *Wards, weapons and devices* follow the same rule, so one made short stays that strong until it is made again. Their Concentration or Binding is the same either way.
- *Waiting for full strength* is not pressing yet: the unpaid runes blink in the queue.
- *Ice and Steam* count as had when both halves are paid. A rune paid for a second Cold moves to an Ice that has none, and the paid half of an Ice left out goes back to its pool.
- *Previews and charging* (a held Place, burst or Arcane ring) show and charge what would go off now. When a rune comes in while you hold, the spell gets bigger and its full charge takes longer, so a full Arcane ring drops below full.

**Rejected.** Making lasting things (wards, weapons, devices) wait for all their runes: two rules to learn, and a ward is often wanted most when runes are short.

**Record.** `loaded` and `paidSlots` in `game/packages/sim/src/cast.ts`; `paidSlots` says, slot by slot, which queued runes a cast would leave out.
