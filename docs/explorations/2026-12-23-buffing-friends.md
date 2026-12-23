# Buffing friends in co-op

What it means for wizards to ward each other and to put Sigil's buffs on each other. The user and Claude, in chat. Touches the co-op pillar: helping a friend should never feel like griefing them.

## What was wrong

- A friend's ward replaced yours, so help could take your defence away.
- One Sigil buff at a time on a wizard: a friend's Haste wiped your own Regeneration.
- Opening (Sigil + Arcane) dropped the wards of the friend you cast it on.

## Wards

Decided and built: [wards from several casters](../decisions/design/2026-12-23-wards-from-several-casters.md). Each caster keeps one ward on you. The best one answers each part of a hit, and those of the same kind split its cost.

Every ward you hold is paid from your own Concentration, wherever it sits, and they drop together when it runs out. Shield, Sigil and the runes stay three separate resources.

## Sigil's buffs

Agreed with the user and built: [several buffs](../decisions/design/2026-12-23-several-sigil-buffs.md), [Opening a friend](../decisions/design/2026-12-23-opening-a-friend.md).

- **As many buffs on a wizard as their casters have Bindings for.** The user: "That's one mechanism through which you get stronger."
- **The same buff twice:** one that costs runes grows stronger. Haste costs none, so it lasts longer and never runs faster. The user is open to a Concentration cost on Haste, "but binding a sigil is a pretty big cost already".
- **Opening a friend:** their runes come back 1.5 times as fast. Every hit on them also costs whoever opened them a quarter of it, and no ward stops that part. The friend's own wards stay up. The user's idea, so that opening a friend and hiding isn't free.
- **Its reach:** opening a friend holds only while you are in the same fight, with a faint Arcane link between you.

## On screen

- The wards you hold, each with who wears it; a click cancels one (the user's ask, built: [wards on the HUD](../decisions/design/2026-12-23-wards-on-the-hud.md)).
- Several buffs on one wizard need a look of their own. Pictures first, then the user picks.
