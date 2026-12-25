# The opening's district

Where every stop of the opening stands, how big it is, how high, and how long each walk between them is. Locked from the [Opening paper map](https://claude.ai/artifact/PmTDysdYYuw62Tf8AyZ3SE), fourth drawing (2026-12-11), which `tools/opening-paper-map/make.py` draws and measures. Positions are in game units, x east and y south, with the armillary at (0, 0). One screen is 30 u wide, about seven seconds of walking.

Where two places meet is on [the seams page](seams.md). The first district (2026-11-22, seven walks, 5.5 minutes) is in this file's git history.

## What a player walks through

You start in a court off the north road, on the morning of your graduation, and walk down the north road, a street through the academy, and along the courtyard's balcony to the main gate. The gate guards' yard stands just outside it, and the drill is there ([since 2026-12-22](../../decisions/design/2026-12-22-guards-yard-by-the-main-gate.md)). From the armillary in the courtyard the hour is five trips out and back: east down to the infirmary on the shore, crossing the river's gorge on a bridge; north-east up to the battery on its bluff; along the lit ward line behind the academy; down the log road's ramp to the dry basin by the gorge and back to the main gate; west down the stair to the harbor; and home up the cliff road to the west gate for the finale at the armillary.

## The stops

| Stop | Place | Centre (u) | Size (u) | Height | State |
|---|---|---|---|---|---|
| S | The start: the graduation court | (34, −132) | 48 × 32 | 0 m | Built (`tools/kit/scenes/start.scene.json`): ranges on three sides, open to the south, where an inlaid walk leads from the star over the lawns to the north road (seam 1). The lawns are railed on their far sides ([why](../../decisions/code/2026-12-22-graduation-court-ground.md)) |
| 0 | The guards' yard, where the drill is | (116, −72) | 28 across | 0 m (the floor −0.5 m) | Built, with its models: the drum, its straw goblins, the sergeant, three soldiers, weapon racks and straw bales ([place](../../explorations/2026-12-22-where-the-yard-belongs.md)) |
| – | The old drill yard, now the students' proving pit, shut | (−120, −136) (the pit's centre) | about 75 across | 0 m (the pit −3 m) | Kit scene traced from plan D (`tools/kit/scenes/yard.scene.json`), set in woods; placed so its gate lands on seam 2 |
| 0, 7 | The courtyard and the armillary | (7, 1) | 204 × 162 | 0 m at its gates | Built |
| 1 | The infirmary | (278, 31) | 176 × 102 | −8.5 m | Built |
| 2 | The battery | (297, −214) | 84 × 72 | +6 m | Grey kit scene (`tools/kit/scenes/battery.scene.json`), the battery room's layout; its fight runs in the one world ([plan](../../explorations/2026-12-15-battery-plan.md)) |
| 3 | The ward line | (1, −200) | 390 × 115 | +4 m | Grey ground east of x 62: [the shield fight's place](../../decisions/design/2026-12-23-shield-fight-on-the-map.md) |
| 4 | The waterworks: the dry basin, its well and the chain house | (184, −106), the well at (206, −118) | 60 × 45 | 0 m (the basin −0.9 m) | Grey ground: [the dry basin](../../decisions/design/2026-12-23-the-dry-basin.md) |
| 5 | The harbor: the quay, the icehouse, the bay and the lighthouse's rock | the quay (−157, 24), the icehouse (−162, −11), the lighthouse (−239, 37) | 110 × 86 | −12 m | [The harbor under the west wall](../../decisions/design/2026-12-23-the-harbor-under-the-west-wall.md); its real look: [the lighthouse's rock](../../decisions/design/2026-12-23-the-lighthouse-rock.md), [the icehouse, the shore and the thaw](../../decisions/design/2026-12-24-the-harbor-thaws.md) |
| 6 | The quarry | (−236, −40) | a floor of 38 × 30, the haul road up to it and the bend above | −12 m to 0 m, the floor at −8 m | Plain ground; snowy rocks shut the road's foot |

Heights are against the courtyard's gates. The infirmary's drop is as built; every other height is a proposal for the grey walk to test.

## The walks

| Walk | From, to | Length | Screens | Seconds | On ground walked before |
|---|---|---|---|---|---|
| S | The start to the yard | 250 u | 8 | 60 | 0% |
| A | The yard to the infirmary | 242 u | 8 | 58 | 12% |
| B | The infirmary to the battery | 396 u | 13 | 94 | 0% |
| C | The battery to the ward line | 191 u | 6 | 45 | 0% |
| D | The ward line to the waterworks, by [the log road's ramp](../../decisions/design/2026-12-23-shield-fight-on-the-map.md) | 184 u | 6 | 44 | 0% |
| E | The waterworks to the harbor | 497 u | 17 | 118 | 14% |
| F | The haul road home through the quarry, from above the rocks | 423 u | 14 | 101 | 19% |
| | **All seven** | 2,182 u | 72 | 8.7 min | 8% |

About 235 u of walk F is the haul road and the quarry, which is a stop. The walks follow [rules 24 and 25](../level-design.md#between-places): a walk's length follows the spell list, and no long direct return.

## What is fixed, and what is still free

**Fixed, by the user's decisions:**
- [The battery at the east end of the ward line](../../decisions/design/2026-12-11-battery-at-the-end-of-the-ward-line.md), across the gorge.
- [The cliff road in three tiers](../../decisions/design/2026-12-11-cliff-road-in-three-tiers.md), coming home by the west gate; its lowest straight went when [the harbor](../../decisions/design/2026-12-23-the-harbor-under-the-west-wall.md) moved, and the rest when [the quarry](../../decisions/design/2026-12-24-the-quarry-on-the-haul-road.md) took its place.
- [The guards' yard beside the main gate](../../decisions/design/2026-12-22-guards-yard-by-the-main-gate.md), with the start an open court.
- [Fire creatures at the basin](../../decisions/design/2026-12-10-waterworks-fire-creatures-not-spreading-fire.md), not a spreading fire.
- [The camera may pull out at lookouts](../../decisions/design/2026-12-10-camera-pulls-out-at-lookouts.md).

**Fixed by this page, for the grey walk:** each stop's place and footprint, and each seam's place.

**Free:** everything inside a footprint. Each place still gets its own read, plans and concept rounds ([making a place](../making-a-place.md)). A place's plan may change its footprint; if it moves a seam, the neighbour on the other side is checked too.

**Proposals in the fourth drawing**, taken loosely from [five Codex paintings of the district](../../reference/opening-district/) (the user: far more compressed than the game wants, so loose inspiration only):
- The campus as a band of ranges and quads between the courtyard and the back wall, running off the west edge, so the academy reads as larger than the walk shows.
- Height as the divider between places.
- The river running down its gorge to the sea between the academy and the infirmary, so walk A crosses it on a bridge long before the basin fills.

## Open

- **Walks A and B go down and up the cliff by road** (2026-12-15): each is a hairpin of two ramps at 1 in 5 along the cliff face, with a ledge at half height (`greybox.py`, the kit's ramps), in place of a flight. Each hairpin adds about 85 u (20 s): walk A is about 340 u as built and walk B about 490 u (`walk_check.py`). Walk B's ambush has a marker, `ambush-b`, on the lawn run; its design is [walk B's ambush](../../explorations/2026-12-18-walk-b-ambush.md).

- The camera pull-out and its 3× factor are untested in the game ([the thread's to-do](../../threads/opening.md)).
- Walk B is the longest early walk, with one element in hand. It wants one small beat, or the battery brought closer. **The user, 2026-12-15:** a small enemy ambush on the lawn run after the flight up from the shore (pin p17 on the grey walk, near sim (310, −27)); Heal is in hand, so it is survivable, it breaks up the walk and shows the district is dangerous now. Designed with the user on 2026-12-18 ([walk B's ambush](../../explorations/2026-12-18-walk-b-ambush.md)); first playable version built on 2026-12-22.
