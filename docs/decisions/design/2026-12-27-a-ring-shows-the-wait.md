---
status: proposed
date: 2026-12-27
topic: Menus, UI and onboarding
---
# A ring round the cursor shows how long a queued spell still waits

**Context.** The user: "maybe when we have a spell in hand that's currently regenerating, maybe we can put some easy to see indicator that shows us how long left we have to wait. I'm imagining a round progress bar around the cursor or something like that". Until now you had to look down at the key's fill, in the middle of a fight.

**Decision.** While a queued spell can't go yet, a ring round the cursor fills over exactly the time left, in the colour of the element it waits for, and pops when the spell can be cast. It covers runes and a Sigil's Binding alike.

**Claude's calls at the edges** (the user can change them after playing):
- *Full means "you can cast"*, not "every rune is in", because [a cast goes with the runes you have](2026-12-26-cast-with-the-runes-you-have.md). While the rest come in, a thin faint ring runs towards full strength. With a weapon in hand, a queued Sigil can swap it at once, so the wait for a Binding is the thin ring too.
- The time follows the regen you have now. If it changes (an Opening, tiredness) or you queue another rune while the ring runs, it moves to the new share of the wait and doesn't start over.
- No ring for a wait under 0.15 s, or while the cursor is on a panel.
- Only you see it. A partner's waiting isn't shown.
- Shield short of Concentration has no ring: what it needs depends on which cast you press.

**Record.** `waitLeft` in `game/packages/sim/src/cast.ts` runs the regen ahead; `wait-ring.ts` in the client draws it.
