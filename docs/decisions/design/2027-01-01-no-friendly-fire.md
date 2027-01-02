---
status: accepted
date: 2027-01-01
topic: Balance and tuning
---
# The game has no friendly fire

**Decision.** In every mode, your spells, blows, auras and walls do nothing bad to a friend or to a soldier on your side: no damage, no burning, no shove, no chill or soak, no stun or knockdown, and no wear on their wards. `FRIENDLY` in `game/packages/sim/src/config.ts` is 0 for `damage`, `push` and `control`; before this it was 1.

The ground is the same for everybody: fire and ice on the floor, puddles and rain still reach friends, and you, whoever made them. Healing, and putting out or thawing a friend, work as before.

Lightning passes friends by: its bolts and jumps pick enemies only, so a friend beside you doesn't use up the spell. The wand's Siphon doesn't draw on a friend either. An Arcane Self cast on a friend still strips the magic they wear, good and bad, since you aim it at them to help.

A weather somebody calls (Hail, Storm, Rockfall) counts as their spell: it spares their friends, and still hits them.

The three knobs stay in the Tune panel, Friendly fire. The user wants to be able to try some of it later: reduced friendly fire, or effects without damage. Pillar 3 of the [vision](../../vision.md) is rewritten.

**Why.** The user (chat, 2027-01-01): "I modeled after magicka where there is a more chaotic arcady vibe, but i think for where this game is headed it hurts fun more than it helps." And: "I think there's still around the margins if want to explore, like if effects should have FF. Or if we have FF but it's reduced. But the new baseline i think should be without FF". On an evening of co-op the two had mostly tried "to stay out of each others way" ([measurements](../../explorations/2026-12-31-room-for-roles-in-co-op.md)).

**Costs.**
- Nobody has to look where a friend stands before casting, so a crowded fight asks less care of the players.
- Friends still stand in the way: a shot or a beam stops at a friend it can't hurt. *(Changed the same day, as a trial: [they go through](2027-01-01-shots-go-through-friends.md).)*
- Spell shaping, the plain blade's technique of sparing allies, now only keeps your heals off enemies. Whether it gets another job is open.

**Rejected.** Damage off and effects on, as the normal rule: the user leaves it open. Until it has been tried, effects follow the set that took friendly fire out first, [Side by side](2026-12-31-changes-tried-together.md). That set no longer needs to turn it off.

**Record.** The knobs: [Friendly fire is three knobs](../code/2026-12-28-friendly-fire-in-three.md).
