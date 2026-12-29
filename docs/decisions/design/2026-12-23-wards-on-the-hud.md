---
status: accepted
date: 2026-12-23
topic: Menus, UI and onboarding
---
# The HUD shows your wards, and a click ends one

*Since 2026-12-29 the chips are shields over the rune keys, with no hats: [the screen round your wizard](2026-12-29-the-screen-round-your-wizard.md).*

**Decision.** A row of chips over the health and Concentration panel shows every ward you hold: your own first, then the ones on friends, each with its elements, its wearer's colour and a small hat in that colour. After a gap come the ones friends keep on you, round and filled in the giver's colour, with their hat on top. Pointing at a chip says what it is; a click ends that ward, wherever its wearer stands.

**Why.** The user asked for "an UI component that shows active wards with click to cancel". A ward on a friend out of sight costs you Concentration all the while, and until now nothing said it was still there. Taking it back took a double tap with the cursor on them. A plain Shield under an elemental ward doesn't show on the body either; here it does.

**Trade-offs.** A press on a chip belongs to the HUD, so the wizard doesn't walk that way. The row is only as wide as the wards you have, and empty with none. A friend's ward on you can be ended too, as a double tap on yourself already allowed.

**Left out.** Barriers and walls: they stand in view and a double tap ends them. Sigil's creations keep their rings on the right.

**Record.** Thread "Design buffing friends in co-op", 2026-12-23. The click travels as `WARD_CLICK` in the two rune presses of one tick (`sim/src/input.ts`), so the input stays nine bytes. Code: `client/src/ward-chips.ts`.
