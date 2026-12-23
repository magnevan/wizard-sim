---
status: accepted
date: 2026-12-23
topic: Sound
---
# A cast is one sound, a plain kill has no bell, and taking things back is quiet

**Decision.**
- Nothing older plays over a cast. Area and placed casts no longer add their element's landing to themselves, an imbued burst adds no weapon swing, a cast on yourself no punch, and a Blink no Shield bell. A beam's or spray's steady touch has no fist in it, and a Lightning zap lands once.
- The healing burst (the cone) plays the beam's own parts in one breath: Grace's bow and Canopy's leaves.
- A goblin killed by a plain blow (the blade, the staff, a guard's weapon) dies with its voice and its fall only. A spell's kill still brings its element.
- Dismissing is one short, dull ring, about 10 dB under what it was (Sigil's cut the most). The tone of two runes cancelling no longer plays with it, and several things taken back at once make one sound.

**Why.** Magne, after playtests on 2026-12-23: "heal burst/arc still uses old sound effect"; "there's some weird ding sounds when killing goblins"; "I have this feeling that for certain sound effects, we're playing a legacy sound effect on top of a new sound effect"; and of dismissing, "its kind of loud and intense. Gets annoying after a while. Both for shield and sigil, sigil is a little worse".

The sim reports a burst before its cast, so the check meant to drop the burst's landing never matched. A blade's kill rang Sigil's bell, and a guard's or a staff's could be a pick on rock.

**Trade-off.** Area casts are quieter than they were, as they played twice. No new recordings: only a new arrangement and levels, which Magne hasn't judged in play yet.

**How.** `heardIn` and `struckBy` in `director.ts`, `LIFE_KIT.force` in `kits.ts`, `composeDismiss` in `recipes.ts`, all in `game/packages/client/src/audio/`.
