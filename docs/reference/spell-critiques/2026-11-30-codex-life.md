# Codex on Life's beam, ring, palm and Heal, 2026-11-30

The user, after rounds `life-3` and `life-4`: "I'm going to need you to iterate a bit with a reviewer before you get back to me". So five rounds before the user saw it again (round `life-5`). Each round rendered the same evidence (`fx-sheet`: the beam at game distance and close beside the concept's panel 3, a motion strip, the ring, the palm, Heal) and sent it to a Codex critic, text only, with the concept panels and every verbatim note the user had given on Life. The critic suggests three ranked code changes and never grades. A fresh Codex on another model (`gpt-6.2-astra`, no history) judged unlabeled, shuffled A/B sheets against the concepts twice. A Claude subagent was not available to the loop.

The starting point (r0) was `life-4` (`40c843cc`): the beam rebuilt after the user's note ("The cone the core beam is very thin, and the chords move outside of it. There's pollen at the core and leafs moving outside"), the ring and palm from `life-3`, Heal from `life-3`.

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| 1 | The beam is a cream bar with white loops; added light can't make gold on sand: give the core and cords a covering gold body. The ring is a pale hoop of mint slivers: give it a coloured body with a gold curl. Heal's petals rise as one hoop: stagger them and point them out from one centre | A covering green-to-gold bed under the core, covering gold cords; the ring's air as a covering green body with a gold curl, leaves rolling with the wave; Heal staggered, petals pointing outward, gold-edged | Structure kept. The critic also lowered every glow knob (cords, core, ring 1.8 to 1.2): the beam went dull and the ring fainter than the user's "too faint". Glows restored, a bright glint added back on the core |
| 2 | The beam's core needs width and colour weight, its cords thickness; the ring is an olive bubble rim with dots: break it into rolling folds with gold crests and fewer, larger leaves; Heal reads as a flat green rosette: lighter interiors, brighter edges, a longer stagger | A broader gold river (kept narrower than asked: the user wants the pollen at the core), thicker cords, the ring as folds broken by the swirl with gold crests and larger covering leaves, Heal's petals translucent with gold edges | Kept, except the beam's glint: the critic asked to cut it to 0.18; I kept 0.6 (the blind judge chose the beam for it) |
| 3 | The beam still a cream filament: widen the body further, thicker cords, let the larger motes trail; the ring's leaves dominate the air: fewer leaves (0.22), broader folds; Heal jumps from h + 0.6 to h + 0.3 when it opens: make the climb end where the blossom starts | Wider body (0.75), cords 0.06, a short trail on large motes; leaves 0.3 of the ring's particles (the blind judge liked distinct leaves); broader folds; Heal continuous, its petals larger, a brief ascent trail | Beam and Heal kept |
| 4 | none: the ring and palm lost twice to r0 in the blind verdicts | A bright sweeping crest brought back on the round-4 ring | Lost again in the final verdict; the ring and palm reverted to r0 |

**Blind verdicts** (Codex `gpt-6.2-astra`, no history, A/B shuffled each time):

| Pair | Beam | Ring | Palm | Heal | Overall |
|---|---|---|---|---|---|
| A = r2, B = r0 | A | B | B | A | A, medium |
| A = r0, B = r4 | B | A | A | B | B, medium |
| A = r5, B = r0 | A | B | B | A | A, medium |

So the loop improved the beam and Heal every time, and never beat `life-3`'s ring and palm: the judge read its bright, curved rim as the clearer wave each time. The final build keeps the loop's beam and Heal, and `life-3`'s ring and palm.

**Where I disagreed with the critic.** It lowered the glows in round 1 (the user had just called the ring "too faint"); it widened the pollen river toward the cords (the user wants pollen at the core); it cut the core's bright glint twice (the blind judge chose the beam for it); and it cut the ring's leaves to 0.22 (the judge preferred distinct leaves). Each time I took the structure and kept the brightness.

**Lessons.** On bright sand a gold that reads needs a covering layer plus a narrow bright highlight; a covering layer alone looks dull, added light alone looks cream. A critic shown still frames drifts toward darker, more saturated looks; a blind A/B against the previous build catches when that loses readability.
