---
status: accepted
date: 2026-12-26
topic: Spell grammar and elements
---
# Fire on yourself dries you, a ward clears its element, buffs last 15 s

**Decision.** From the user's playtest notes:

- **"When you cast fire on yourself, I think it should dry you off fully no matter how wet you are."** It does, through a Fire ward, a chill or stone armour as well, and it still doesn't light you while you're wet. Steam on yourself doesn't dry: it is vapour.
- **"When you apply a ward against an element, I think it should remove your current affliction of that element (i.e water ward dries you)."** Water dries, Fire puts out burning and scalds, Cold or Ice takes off chill and a freeze. It works on whoever the ward goes up on, so a Cold ward frees a frozen friend.
- **"We could potentially make that cost a small chunk of concentration."** It costs 10 (`CASTING.wardClears`), a second of regen, and only when something was cleared. It never blocks the cast or takes the caster below the reserve, where the ward would fall at once.
- **"Maybe increase buffs to 15s? 12 feels a little short."** `STRUCT.auraTime` is 15: every aura, Haste and Opening.

**Why the cost.** The number is Claude's pick. One rune now clears a full soak or a freeze that a whole spell built up, from any distance, and leaves a ward behind. Without a price it would always beat Fire on yourself, which costs a rune and some health.

**Left out.** Lightning clears nothing: a shock is over in 0.4 s. Stone armour clears nothing either, since it stops matter, not elements.

**Trade-off.** A quarter more of every aura for the same runes and Binding, damaging ones included.
