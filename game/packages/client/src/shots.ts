/**
 * The ?shot= scenes for scripts/play3d-shot.mjs and the clip scripts, loaded only when a page asks for one (main3d.ts),
 * so they stay out of the entry chunk. A shot's window.__advance(n) steps it on n ticks with the same casts and draws
 * (scripts/arcane3d-clips.mjs's clips), and with ?clip=1 a shot's spell is filmed (window.__seek,
 * scripts/cold3d-clips.mjs).
 */
import { AIM_UNIT, BSTEP, WELL, STRAW_DID, DRUM_PHASE, ARCH, BRAM_AT, BOUT_PHASE, BOUT_SEAT, BS, BTN, EL, KIND, MAX_WALLS, chargeCap, MAX_SEATS, NO_INPUT, PHASE, DRUM, DS, T, breakLoose, endDrum, LESSON, LESSON_PHASE, TS, LINE, lineAt, orderlyAt, devDirectorDrill, devRefillRunes, devSpawnAlly, devSpawnEnemy, devStage, elementId, drumAt, restore, siteOf, snapshot, step, CAMP, OLD, INF, wellKnot, PATIENT, PATIENTS, PT, quantize, quietLine, LINES, lineId, linePlace, say, spokenIn, type LineKey, type World } from '@wizard-sim/sim';
import { demoInput, parseDemo } from './demo';
import { optNum, optOn } from './dev-options';
import { setSceneOrigin, simX, simY } from './view3d/scene-map';
import type { View3D } from './view3d/view3d';

/**
 * A shot's scene: its room (default the court), where the wizards and goblins stand (scene u, so it doesn't move with
 * the offset). With `spell`, seat 0 casts it (demo.ts's notation, aimed at `at`, scene u) and the sim runs `ticks`
 * before the shot, the court's no-runes rule lifted for it; with `casts`, each seat casts its own (`lag` ticks behind the
 * clock; demoInput's own lag of 37 ticks a seat is undone); otherwise nobody moves. With `hold`, the goblins stand
 * where they were put (sim dev.ts devStage) instead of walking at the caster. `ally`: soldiers on the wizards' side.
 * `archers`: archers, shooting from where they stand while nobody else moves, `ticks` in.
 * `say`: that line is said, and shown as the still is taken.
 * `repair`: X pressed at the battery's well (with &at=battery-repair), then `ticks` of nobody moving.
 * `well`: at the choked well, the knot nearest seat 0 cut and nobody cutting on until the arrow shows.
 * `down`: on foot in the battery's fight, a wizard below zero (sim sink.ts): you, alone with it or healed; your friend, as you heal them; you, out.
 * `drill`: the director's drill (sim director-drill.ts) staged round that spot, then `ticks` of nobody moving.
 */
export interface Shot { room?: string; wiz: [number, number][]; gob: [number, number][]; face?: number; spell?: string; at?: [number, number]; ticks?: number; /** Nobody does anything: it runs on `ticks`, and __advance steps it. */ stand?: boolean; hud?: boolean; casts?: ShotCast[]; hold?: boolean; ally?: [number, number][]; archers?: [number, number][]; drill?: [number, number]; line?: 'show' | 'beaten' | 'wait' | 'raise' | 'fall' | 'open' | 'thrown' | 'tap' | 'sit'; orderly?: 'lit' | 'dark'; yard?: 'loose' | 'over' | 'run' | 'kneel' | 'out'; court?: CourtMoment; lead?: 'guard' | 'nurse'; then?: [number, number][]; struck?: boolean; say?: LineKey; repair?: boolean; hurt?: 'lying' | 'coming' | 'sinking' | 'healing' | 'low' | 'nurse' | 'led' | 'cot' | 'mended' | 'thanks' | 'way' | 'down'; camp?: 'free' | 'beam' | 'aim' | 'spring' | 'crowd' | 'ringed' | 'far' | 'mended'; well?: 'stuck'; down?: 'sinking' | 'healing' | 'friend' | 'out' }
/** Graduation, moment by moment: before anything, the first lantern, the teacher's call, a spark on its way, everybody's lit, yours surging, bursting, the birds, sent off, the graduates away. */
type CourtMoment = 'on' | 'first' | 'call' | 'spark' | 'lit' | 'surge' | 'burst' | 'birds' | 'dead' | 'run';
interface ShotCast { spell: string; at: [number, number]; lag?: number }

const SHOTS: Record<string, Shot> = {
  // the sergeant playing the goblin at the practice room's line (sim line-bout.ts, stageLine): the old soldier barring her in
  // the show and beaten in it, her saying why, then with two wizards: maul up, the opening, thrown back, a tap, and sat down
  'line-show': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'show' },
  'line-beaten': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'beaten' },
  'line-wait': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'wait' },
  'line-raise': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'raise' },
  'line-fall': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'fall' },
  'line-open': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'open' },
  'line-thrown': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'thrown' },
  'line-tap': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'tap' },
  'line-sit': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], line: 'sit' },
  // the same in the guards' yard of the one world
  'yard-show': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'show' },
  'yard-beaten': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'beaten' },
  'yard-wait': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'wait' },
  'yard-raise': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'raise' },
  'yard-fall': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'fall' },
  'yard-open': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'open' },
  'yard-thrown': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'thrown' },
  'yard-tap': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'tap' },
  'yard-sit': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], line: 'sit' },
  // the drum room's orderly (sim orderly.ts, stageOrderly): lit, a wizard healing beside her and one just got up; dark,
  // with the drum loose and the floor the straw can't reach marked
  'orderly-lit': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], orderly: 'lit' },
  'orderly-dark': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], orderly: 'dark' },
  // the plaza, south of the armillary's dais: two wizards facing an arc of six goblins
  plaza: { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [140.5, 128.8], [149.5, 128.8], [153.5, 129.5], [157, 131]], face: 0.75 },
  // two archers shooting at two wizards, the arrows on their way (--only archers-34,archers-14; archers-battery out on the battery's lawn)
  archers: { wiz: [[141.5, 137], [147, 137.5]], gob: [], archers: [[139, 128.5], [150, 128]], face: 0.75, ticks: 112 },
  'archers-battery': { room: 'opening', wiz: [[590, 66], [596, 66.5]], gob: [], archers: [[587, 57.5], [600, 57]], face: 0.75, ticks: 112 },
  // a wizard at the great hall's arch (the gate hall 24 x 35 u, 26 m to its eaves, towers 34 m), with goblins beside him to compare
  wall: { wiz: [[147, 44], [154, 46]], gob: [[140, 44], [150, 45]], face: 0.25 },
  // Fire spray (three runes) at the goblins, 70 ticks in: the spray at its full length (the goblins held where they
  // stand, as the VFX Lab's crowd is), and the floor it set burning
  fire: { wiz: [[145, 136]], gob: [[140, 129.5], [145, 128.8], [150, 129.5]], face: 0.75, spell: 'fire+fire+fire/force', at: [145, 129], ticks: 70, hold: true },
  // the Arcane beam (three runes) along a file of goblins, 50 ticks in: it lands on the first, and moves on as each falls
  arcane: { wiz: [[141, 137]], gob: [[146, 133.25], [149, 131], [152, 128.75], [155, 126.5], [158, 124.25], [161, 122], [143, 128.5], [150, 135]], face: 0.9, spell: 'arcane+arcane+arcane/force', at: [146, 133.25], ticks: 38, hold: true },
  // an Earth rock (three runes, and one) tapped at a goblin (a quick throw: it breaks on what it hits), in flight; ?shotTicks= runs it on (the impact, a clip's frames)
  earth: { wiz: [[145, 137], [154, 137.5]], gob: [[141, 129.5], [145, 128.8], [149, 129.5]], face: 0.75, spell: 'earth+earth+earth/strike', at: [145, 128.8], ticks: 40 },
  earth1: { wiz: [[145, 137], [154, 137.5]], gob: [[141, 129.5], [145, 128.8], [149, 129.5]], face: 0.75, spell: 'earth/strike', at: [145, 128.8], ticks: 30 },
  // a fight on the plaza, every spell a stand-in but the Fire: an arc, a beam, ice shards and a rock wall drawn, at a warband
  fight: {
    wiz: [[137, 137], [143, 138.5], [149, 138.5], [155, 137]], gob: [[134, 129], [138, 128], [142, 128.5], [147, 128], [151, 128.5], [156, 129], [145, 127]], face: 0.75, ticks: 92,
    casts: [
      { spell: 'lightning+lightning/force', at: [136, 129] },
      { spell: 'arcane+arcane+water/force', at: [142, 128.5], lag: 6 },
      { spell: 'water+cold+water+cold/force', at: [149, 128], lag: 30 },
      { spell: 'shield+earth/drag', at: [155, 133] },
    ],
  },
  // the HUD (view3d/hud3d.ts) mid-fight: seat 0 has sprayed Fire and queues Water + Cold, hurt and burning; seat 1 and a goblin are off screen
  hud: { wiz: [[145, 136], [190, 136]], gob: [[140, 129.5], [145, 128.8], [150, 129.5], [100, 132]], face: 0.75, spell: 'fire+fire/force', at: [145, 129], ticks: 100, hud: true },
  // the practice ground (54 x 40 u; its dummies stand at 18,21 / 27,19 / 36,21): two wizards in the middle of the yard
  practice: { room: 'practice', wiz: [[23, 23.5], [31, 23.5]], gob: [], face: 0.75 },
  // Fire spray from the yard at the middle dummy, 70 ticks in
  'practice-fire': { room: 'practice', wiz: [[27, 25.5], [33, 28]], gob: [], face: 0.75, spell: 'fire+fire+fire/force', at: [27, 19], ticks: 70 },
  // the buildings yard (188 x 80 u; the gatehouses in its east part): one wizard up on stone-demo's porch landing, one on its bottom step
  buildings: { room: 'buildings', wiz: [[44, 36], [46, 40.5]], gob: [], face: 0.75 },
  // the opening's grey walk (746 x 466 u; a paper-map point (x, y) is (x + 310, y + 300) here): the start court, the armillary,
  // the gorge bridge by the battery, the cliff road's middle tier
  district: { room: 'district', wiz: [[342, 168], [344, 169]], gob: [], face: 0.75 },
  // the opening as one world (tools/kit/compose.py; scene points as the district's): the courtyard's main gate, the road
  // down to the infirmary, and the infirmary's north gate
  'opening-gate': { room: 'opening', wiz: [[412, 252], [414, 253]], gob: [], face: 0 },
  'opening-road': { room: 'opening', wiz: [[572, 262], [574, 263]], gob: [], face: 0.25 },
  // the infirmary's well in the one world (&at=infirmary-free for after)
  'opening-well': { room: 'opening', wiz: [[567, 320], [573, 320.5]], gob: [], face: 0.75 },
  'opening-well-stuck': { room: 'opening', wiz: [[562, 324], [577, 323]], gob: [], face: 0.75, well: 'stuck' },
  'opening-infirmary': { room: 'opening', wiz: [[570, 292], [572, 293]], gob: [], face: 0.25 },
  // the start court and the drill yard set into the one world: the court's bench, and the yard's arrival on its rim
  'opening-start': { room: 'opening', wiz: [[342, 168], [344, 169]], gob: [], face: 0.25 },
  // the drill in the guards' yard, by the main gate: the drum loose
  // the start court's people: with the bench dead and the teacher speaking, beside her, and the graduates before it dies
  'opening-court': { room: 'opening', wiz: [[345, 169], [349, 171]], gob: [], court: 'dead' },
  'opening-teacher': { room: 'opening', wiz: [[339, 165], [341, 168]], gob: [], court: 'dead' },
  'opening-graduates': { room: 'opening', wiz: [[352, 167], [356, 168]], gob: [], court: 'on' },
  'graduation-first': { room: 'opening', wiz: [[343, 178], [345, 178]], gob: [], face: 0.75, court: 'first' },
  'graduation-call': { room: 'opening', wiz: [[343, 178], [345, 178]], gob: [], face: 0.75, court: 'call' },
  'graduation-spark': { room: 'opening', wiz: [[342, 172], [346, 175]], gob: [], face: 0.75, court: 'spark' },
  'graduation-lit': { room: 'opening', wiz: [[342, 172], [346, 175]], gob: [], face: 0.75, court: 'lit' },
  'graduation-surge': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'surge' },
  'graduation-burst': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'burst' },
  'graduation-birds': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'birds' },
  'graduation-run': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'run' },
  // following the young guard (sim guide.ts, stageLead): on the north road, the straw by the cart, at the yard's steps,
  // a wizard run ahead of him, and the orderly setting off from the yard
  'lead-road': { room: 'opening', wiz: [[323, 218], [321, 217]], gob: [], face: 0.25, lead: 'guard', ticks: 690 },
  'lead-straw': { room: 'opening', wiz: [[385, 249], [383, 250]], gob: [], face: 0, lead: 'guard', ticks: 1700 },
  'lead-yard': { room: 'opening', wiz: [[415, 248], [414, 249]], gob: [], face: 0, lead: 'guard', ticks: 2200, say: 'theSergeant' },
  'lead-pair': { room: 'opening', wiz: [[401, 250], [400, 253]], gob: [], face: 0, lead: 'guard', ticks: 1700, struck: true },
  // his words: on screen, and from off it once the wizards have run on (`then`: where they are by then)
  'lead-say': { room: 'opening', wiz: [[323, 218], [321, 217]], gob: [], face: 0.25, lead: 'guard', ticks: 690, say: 'thisWay' },
  'lead-say-off': { room: 'opening', wiz: [[385, 249], [383, 250]], gob: [], face: 0, lead: 'guard', ticks: 1700, then: [[372, 231], [370, 229]], say: 'comeOn' },
  // on the paved walk out of the start court
  'lead-court': { room: 'opening', wiz: [[343, 189], [346, 187]], gob: [], face: 0.25, lead: 'guard', ticks: 420, say: 'thisWay' },
  'lead-ahead': { room: 'opening', wiz: [[375, 233], [372, 230]], gob: [], face: 0, lead: 'guard', ticks: 100 },
  'lead-nurse': { room: 'opening', wiz: [[418, 244], [417, 246]], gob: [], face: 0.25, lead: 'nurse', ticks: 420 },
  // past the goblin tied at the main gate (sim captive.ts), which throws itself at its rope
  'gate-goblin': { room: 'opening', wiz: [[418, 252.5], [416, 254]], gob: [], face: 0.9, stand: true, ticks: 90 },
  // the yard's soldiers, by the east wall, and its weapon rack
  'opening-soldiers': { room: 'opening', wiz: [[433, 232], [430, 230]], gob: [] },
  'opening-soldiers-loose': { room: 'opening', wiz: [[435, 228], [433, 231]], gob: [], yard: 'loose' },
  // the old soldier sat hurt in front of the wall, the drum stopped
  'opening-soldier-hurt': { room: 'opening', wiz: [[429, 233], [430.5, 234.5]], gob: [], yard: 'over' },
  // the orderly running to him, by him with her lamp still lit, and it gone out
  'opening-orderly-run': { room: 'opening', wiz: [[429.5, 234], [431, 235]], gob: [], yard: 'run' },
  'opening-orderly-kneel': { room: 'opening', wiz: [[429.5, 234], [431, 235]], gob: [], yard: 'kneel' },
  'opening-orderly-out': { room: 'opening', wiz: [[429.5, 234], [431, 235]], gob: [], yard: 'out' },
  'opening-soldiers-over': { room: 'opening', wiz: [[435, 219], [433, 222]], gob: [], yard: 'over' },
  // somebody speaking (captions.ts): the sergeant's welcome, the old soldier's shout with the drum loose, in view and off it,
  // the wounded guard as the party goes out by the main gate, the infirmary's nurse near, and off the view from its gate
  // (&at=infirmary-free but for the last), and the teacher from across the court
  'say-sergeant': { room: 'opening', wiz: [[424, 240], [421, 242]], gob: [], say: 'gateLine' },
  'say-soldier': { room: 'opening', wiz: [[428, 238], [431, 240]], gob: [], yard: 'loose', say: 'wontShut' },
  'say-soldier-off': { room: 'opening', wiz: [[412, 235], [414, 238]], gob: [], yard: 'loose', say: 'wontShut' },
  'say-guard-off': { room: 'opening', wiz: [[418, 253], [416, 254]], gob: [], yard: 'over', say: 'wellLight' },
  'say-nurse': { room: 'opening', wiz: [[561, 316], [564, 318]], gob: [], face: 0.5, say: 'wholeRow' },
  'say-nurse-off': { room: 'opening', wiz: [[570, 285], [572, 286]], gob: [], face: 0.25, say: 'thorns' },
  'say-teacher-off': { room: 'opening', wiz: [[356, 180], [354, 183]], gob: [], court: 'dead' },
  // the straw bales at the guardhouse's end
  'opening-bales': { room: 'opening', wiz: [[406, 242], [401, 243]], gob: [] },
  'opening-loose': { room: 'opening', wiz: [[424, 243], [426, 243]], gob: [], orderly: 'dark' },
  'opening-yard': { room: 'opening', wiz: [[226, 182], [228, 183]], gob: [], face: 0.5 },
  // the battery set into the one world: its rear yard and well from inside the south gate, and its wall, defences and killing
  // ground with goblins at the stakes
  // walk B half way up its lawn run: the battery's smoking stack ahead over the groves (walker pin p7)
  'opening-battery-cue': { room: 'opening', wiz: [[668, 170], [671, 171]], gob: [], face: 0.625 },
  'opening-battery': { room: 'opening', wiz: [[605, 114], [609, 115]], gob: [], face: 0.75 },
  // going down on foot by the battery's well (&at=battery-well-failing)
  'down-sinking': { room: 'opening', wiz: [[603, 113], [609, 114.5]], gob: [], down: 'sinking' },
  'down-healing': { room: 'opening', wiz: [[603, 113], [609, 114.5]], gob: [], down: 'healing' },
  'down-friend': { room: 'opening', wiz: [[609, 114.5], [603, 113]], gob: [], down: 'friend' },
  'down-out': { room: 'opening', wiz: [[603, 113], [609, 114.5]], gob: [], down: 'out' },
  'opening-battery-wall': { room: 'opening', wiz: [[590, 100], [594, 101]], gob: [[582, 73], [584, 72.5], [626, 71], [628, 71.5], [603, 66]], face: 0.75 },
  // the glass coming back along the battery (sim battery-glass.ts; &at=battery-repair): from between the lotuses, 9.5 s in
  'opening-glass': { room: 'opening', wiz: [[600, 95], [603, 96]], gob: [], face: 0.75, repair: true, ticks: 570 },
  'district-court': { room: 'district', wiz: [[310, 310], [314, 311]], gob: [], face: 0.75 },
  'district-gorge': { room: 'district', wiz: [[520, 108], [524, 109]], gob: [], face: 0.75 },
  'district-cliff': { room: 'district', wiz: [[90, 262], [94, 263]], gob: [], face: 0.75 },
  // the pull-out test's lookouts (view3d/lookout.ts, with &lookout=3): the court's overlook bay above the plaza, and the grey
  // walk's three (the last bend above the infirmary, the harbor stair's head, the ward line's back gate)
  'lookout-plaza': { wiz: [[153, 77], [155, 77.8]], gob: [], face: 0.75 },
  'lookout-infirmary': { room: 'district', wiz: [[570, 244], [572, 244.8]], gob: [], face: 0.75 },
  'lookout-harbor': { room: 'district', wiz: [[158, 262], [160, 262.8]], gob: [], face: 0.75 },
  'lookout-ward': { room: 'district', wiz: [[310, 144], [312, 144.8]], gob: [], face: 0.25 },
  // the infirmary's lawn by the beds (the grass: kit-ground.ts), one wizard standing on it
  infirmary: { room: 'infirmary', wiz: [[150, 70], [152, 70.8]], gob: [], face: 0.75 },
  // the hurt at the freed well (sim patients.ts; open with &at=free, for the bodies' own size &cam=30)
  'hurt-lying': { room: 'infirmary', wiz: [[66, 42], [71, 43]], gob: [], face: 0.6, hurt: 'lying' },
  'hurt-coming': { room: 'infirmary', wiz: [[66, 42], [71, 43]], gob: [], face: 0.1, hurt: 'coming' },
  'hurt-sinking': { room: 'infirmary', wiz: [[66, 42], [71, 43]], gob: [], face: 0.4, hurt: 'sinking' },
  'hurt-healing': { room: 'infirmary', wiz: [[66, 42], [71, 43]], gob: [], face: 0.4, hurt: 'healing' },
  'opening-hurt': { room: 'opening', wiz: [[566, 322], [571, 323]], gob: [], face: 0.4, hurt: 'sinking' },
  'opening-hurt-three': { room: 'opening', wiz: [[566, 322], [571, 323], [569, 326]], gob: [], face: 0.4, hurt: 'low' },
  // all twelve, and the two who are met again at the battery (cam 13)
  'hurt-bunch': { room: 'infirmary', wiz: [[66, 42], [71, 43], [64, 46], [72, 46]], gob: [], face: 0.4, hurt: 'sinking' },
  'hurt-shield': { room: 'infirmary', wiz: [[62.5, 48], [66, 44]], gob: [], face: 0.4, hurt: 'thanks' },
  'hurt-archer': { room: 'infirmary', wiz: [[75, 39.5], [79, 37]], gob: [], face: 0.4, hurt: 'thanks' },
  'hurt-low': { room: 'infirmary', wiz: [[63, 44], [68, 45]], gob: [], face: 0.45, hurt: 'low' },
  // the hurt on the road up (sim wayside.ts; &at=infirmary-free): the two at the ramp's foot, the one on the ledge's bench, and mended
  'road-pair': { room: 'opening', wiz: [[697, 257], [695, 260]], gob: [], face: 0.9, hurt: 'lying' },
  'road-bench': { room: 'opening', wiz: [[655, 247], [658, 250]], gob: [], face: 0.4, hurt: 'lying' },
  'road-pair-mended': { room: 'opening', wiz: [[697, 257], [695, 260]], gob: [], face: 0.9, hurt: 'way' },
  'road-pair-down': { room: 'opening', wiz: [[697, 257], [695, 260]], gob: [], face: 0.4, hurt: 'down' },
  'road-bench-mended': { room: 'opening', wiz: [[655, 247], [658, 250]], gob: [], face: 0.4, hurt: 'way' },
  'hurt-nurse': { room: 'infirmary', wiz: [[63, 44], [68, 45]], gob: [], face: 0.45, hurt: 'nurse' },
  'hurt-led': { room: 'infirmary', wiz: [[60, 44], [65, 45]], gob: [], face: 0.45, hurt: 'led' },
  'hurt-cot': { room: 'infirmary', wiz: [[56, 32], [60, 33]], gob: [], face: 0.6, hurt: 'cot' },
  // the camp (sim camp.ts), each from where its people are: the well just free, Bram and his beam, the row beside him with a
  // spring being placed and at work, the walking hurt round you for a ring and after it, the far row, and the camp as you leave
  'camp-free': { room: 'infirmary', wiz: [[56, 45], [66, 44]], gob: [], face: 0.5, camp: 'free' },
  'camp-beam': { room: 'infirmary', wiz: [[56.5, 41.5], [66, 44]], gob: [], face: 0.55, camp: 'beam' },
  'camp-aim': { room: 'infirmary', wiz: [[46, 43], [56, 46]], gob: [], face: 0.7, camp: 'aim' },
  'camp-spring': { room: 'infirmary', wiz: [[46, 43], [56, 46]], gob: [], face: 0.7, camp: 'spring' },
  'camp-ring': { room: 'infirmary', wiz: [[54, 49], [64, 44]], gob: [], face: 0.25, camp: 'crowd' },
  'camp-ringed': { room: 'infirmary', wiz: [[54, 49], [64, 44]], gob: [], face: 0.25, camp: 'ringed' },
  'camp-far': { room: 'infirmary', wiz: [[92, 57], [66, 44]], gob: [], face: 0.9, camp: 'far' },
  'camp-west': { room: 'infirmary', wiz: [[46, 43], [50, 44]], gob: [], face: 0.6, camp: 'mended' },
  // where two pins on it stood: by the well, and on the way out to the south-east
  'camp-well': { room: 'infirmary', wiz: [[64, 38.3], [66.5, 41]], gob: [], face: 0.5, camp: 'free' },
  'camp-out': { room: 'infirmary', wiz: [[85.9, 54.4], [83, 52]], gob: [], face: 0.1, camp: 'mended' },
  'hurt-mended': { room: 'infirmary', wiz: [[66, 42], [71, 43]], gob: [], face: 0.4, hurt: 'mended' },
  // a Fire spray by the infirmary's lantern post, for the night's light (&mood=night&runes=1)
  'infirmary-fire': { room: 'infirmary', wiz: [[150, 70], [156, 72]], gob: [[146, 63.5], [150, 62.8], [154, 63.5]], face: 0.75, spell: 'fire+fire+fire/force', at: [150, 63], ticks: 70, hold: true },
  // the infirmary's well and its lines (the fix: sim infirmary.ts; &at=free or &at=lit for after), two wizards south of it
  'infirmary-well': { room: 'infirmary', wiz: [[67, 44], [73, 44.5]], gob: [], face: 0.75 },
  // the infirmary's people (view3d/townsfolk.ts): the west ward, the north tent and triage, the field, the road out
  'folk-ward': { room: 'infirmary', wiz: [[42, 42], [44, 43]], gob: [], face: 0.75 },
  'folk-cots': { room: 'infirmary', wiz: [[34, 37], [50, 35]], gob: [], face: 0.75 },
  'folk-north': { room: 'infirmary', wiz: [[56, 30], [59, 30.5]], gob: [], face: 0.75 },
  'folk-field': { room: 'infirmary', wiz: [[32, 40], [34, 41]], gob: [], face: 0.75 },
  'folk-road': { room: 'infirmary', wiz: [[156, 75], [158, 75.5]], gob: [], face: 0.75 },
  // an ally soldier set on by three goblins on the plaza, a wizard's Life beam on him 80 ticks in (sim spawn.ts spawnAlly)
  // the director's drill on the plaza, 3.5 s in: wizard 0 near the scrum has drawn one goblin per wizard off the soldier,
  // and the skulkers, busy to the north-east, have turned on the party (with ?orders=1, each goblin's group and order)
  director: { wiz: [[143, 135], [150, 137]], gob: [], drill: [145, 129], ticks: 210 },
  // a charged rock wall (Shield + Earth + Arcane, dragged) beside its caster; ?chwall=<0..1> fills its stored charge for the look check
  // stone armour with goblins hitting from three sides: slabs hold still and keep their grain (?shot=slabs, game camera)
  slabs: { wiz: [[145, 137], [154, 139]], gob: [[143, 134.8], [147.4, 135.2], [145, 139.6]], face: 0.75, spell: 'shield+earth+earth/self', at: [145, 137], ticks: 150 },
  chwall: { wiz: [[145, 137], [154, 139]], gob: [], face: 0.75, spell: 'shield+earth+arcane/drag', at: [150, 132], ticks: 100 },
  // a wizard in a steam cloud on the plaza, goblins outside it with nobody to go for (the "?" over them, view3d/hud-marks.ts)
  steam: { wiz: [[145, 137], [163, 139]], gob: [[137, 134], [139, 131.5], [152.5, 133], [153, 137.5]], face: 0.75, spell: 'water+fire/place', at: [145, 137], ticks: 75 },
  // the same with the Steam veil worn (Sigil + Water + Fire on yourself): the cloud goes where the wizard goes
  steamveil: { wiz: [[145, 137], [163, 139]], gob: [[137, 134], [139, 131.5], [152.5, 133], [153, 137.5]], face: 0.75, spell: 'sigil+water+fire/self', at: [145, 137], ticks: 90 },
  // a rock ring raised on yourself (Shield + Earth, on the caster), for the self-ring radius look check
  selfring: { wiz: [[145, 135], [156, 139]], gob: [], face: 0.75, spell: 'shield+earth/area', at: [145, 135], ticks: 40 },
  ally: { wiz: [[145, 134.5], [150.5, 134]], gob: [[142.5, 130], [147.5, 129.5], [145, 127.5]], ally: [[145, 130]], face: 0.75, spell: 'life+life/force', at: [145, 130], ticks: 80 },
  // the ally fight above with a fourth goblin and no heal on him (the wizard heals itself: a cast gives the shot its __advance), for filming his
  // blows, flinches and fall (scripts/ally-film.mjs)
  'ally-fight': { wiz: [[145, 136], [180, 140]], gob: [[142.5, 130], [147.5, 129.5], [145, 127.5], [143, 127.8]], ally: [[145, 130]], face: 0.75, spell: 'life/self', at: [145, 136], ticks: 1 },
  // a three-rune Frost ring among goblins on the plaza, just after it went off (with ?clip=1, a film: scripts/cold3d-clips.mjs)
  cold: { wiz: [[145, 135], [156, 139]], gob: [[140.5, 131], [145, 130], [149.5, 131.5], [142, 138.5], [149, 138]], face: 0.75, spell: 'cold+cold+cold/area', at: [145, 135], ticks: 36 },
};

/** The ?shot= scene asked for, if any (undefined for a name it doesn't know). */
export function shotNamed(name: string): Shot | undefined { return SHOTS[name]; }

/**
 * The HUD shot's state after its cast: the goblins back where they stood (scene u, in spawn order), seat 0 done casting,
 * hurt, burning and queueing Water + Cold, the east goblin chilled.
 */
function hudShot(w: World, gob: [number, number][]): void {
  const b = w.bodies, s = w.seats;
  b.hp[0] = b.maxHp[0] * 0.55; b.burn[0] = 120; b.burnPool[0] = 18;
  // the casting styles' bars: Concentration spent, a conjured weapon and an aura held, one Binding coming back
  s.conc[0] = 62; s.weapon[0] = elementId('fire'); s.weaponUses[0] = 4; s.aura[0] = 600; s.bindCool[0] = 150; s.bindHeld[0] = 2;
  s.phase[0] = PHASE.idle; s.queue[0] = elementId('water'); s.queue[1] = elementId('cold'); s.queueLen[0] = 2;
  let k = 0;
  for (let i = MAX_SEATS; i < b.kind.length && k < gob.length; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    b.x[i] = simX(gob[k][0]); b.y[i] = simY(gob[k][1]); k++;
    if (b.x[i] > simX(148)) { b.chill[i] = 0.6; b.hp[i] = Math.min(b.hp[i], b.maxHp[i] * 0.7); }
  }
}

/** The line's stills: played from the show, or from two wizards in front of the line hopping her swings, to the moment asked for. */
function stageLine(world: World, view: View3D, moment: NonNullable<Shot['line']>): void {
  if (world.bout!.state[BS.her] < 0) { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); } // the yard wakes
  const b = world.bodies, s = world.seats, bt = world.bout!, st = bt.state, [lx, ly] = lineAt(world), show = moment === 'show' || moment === 'beaten';
  const want = { show: BOUT_PHASE.swing, beaten: BOUT_PHASE.tap, wait: BOUT_PHASE.back, raise: BOUT_PHASE.raise, fall: BOUT_PHASE.swing, open: BOUT_PHASE.open, thrown: BOUT_PHASE.thrown, tap: BOUT_PHASE.tap, sit: BOUT_PHASE.kneel }[moment];
  const after = { show: 10, beaten: 30, wait: 130, raise: 70, fall: 8, open: 45, thrown: 14, tap: 30, sit: 60 }[moment];
  [[0.2, show ? 4.2 : -0.9], [-1.7, show ? 5 : -0.4]].forEach(([dx, dy], i) => { b.x[i] = lx + dx; b.y[i] = ly + dy; b.face[i] = 0.75; s.weapon[i] = EL.sigil; s.weaponUses[i] = 30; });
  for (let k = 0; k < 2400 && !(st[BS.phase] === want && st[BS.t] >= after && !!st[BS.show] === show); k++) {
    const p = st[BS.phase], her = st[BS.her];
    if (moment === 'sit' && p === BOUT_PHASE.recover) { st[BS.throws] = LINE.throws; bt.seat[0] |= BOUT_SEAT.done; bt.seat[1] |= BOUT_SEAT.done; }
    const inputs = Array.from({ length: MAX_SEATS }, (_, i) => {
      const hop = p === BOUT_PHASE.swing && moment !== 'tap' && !show && st[BS.t] === 15, heavy = i === 0 && p === BOUT_PHASE.open && (moment === 'thrown' || moment === 'sit');
      const near = Math.hypot(b.x[her] - b.x[0], b.y[her] - b.y[0]) < 2.5, dx = b.x[her] - b.x[i], dy = b.y[her] - b.y[i], d = Math.hypot(dx, dy) || 1;
      const go = heavy && !near ? { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } : { moveX: k & 1 ? 1 : -1 };
      return { ...NO_INPUT, ...go, buttons: hop ? BTN.weapon : heavy && near && st[BS.t] % 60 < 30 ? BTN.force : 0, aimX: Math.round(dx * 32), aimY: Math.round(dy * 32) };
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
  }
}

/** The drill's drum broken loose, or stopped, for the soldiers' stills. */
function stageYard(world: World, view: View3D, moment: NonNullable<Shot['yard']>): void {
  const run = (n: number) => { for (let k = 0; k < n; k++) { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); } };
  run(1);
  if (moment === 'loose') { breakLoose(world); run(T(DRUM.stillMax) + 20); } else {
    endDrum(world); quietLine(world);
    const at = world.bout!.at, [x, y] = drumAt(world);
    at[0] = x + BRAM_AT.sideX; at[1] = y + BRAM_AT.sideY;
    world.drum!.state[DS.t] = T({ over: DRUM.over, run: 4, kneel: 5.9, out: 9.5 }[moment]) - 1;
    run(1);
  }
}

/** The hurt at the freed well (sim patients.ts), for a room opened with the well free: run on to the moment, the old soldier mended first. */
function stageHurt(world: World, view: View3D, moment: NonNullable<Shot['hurt']>): void {
  const inf = world.inf!, b = world.bodies, idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT), SHIELD = PATIENTS.findIndex((p) => p.sinking);
  const run = (n: number) => { for (let k = 0; k < n; k++) { view.beforeStep(world); step(world, idle); view.afterStep(world); } };
  const until = (there: () => boolean) => { for (let k = 0; k < 6000 && !there(); k++) run(1); };
  const mend = (k: number) => { if (inf.slot[k] >= 0) b.hp[inf.slot[k]] = b.maxHp[inf.slot[k]]; };
  const down = (share: number) => () => inf.phase[SHIELD] === PT.down && inf.sink[SHIELD] < T(PATIENT.sink) * share;
  run(60);
  if (moment === 'lying') return;
  if (moment === 'way' || moment === 'down') { inf.waySlot.forEach((i, k) => { if (i >= 0) { b.hp[i] = b.maxHp[i]; inf.wayBy[k] = 0; } }); run(T(moment === 'way' ? 3 : 9)); return; }
  mend(OLD);
  if (moment === 'coming') { until(() => inf.phase[SHIELD] === PT.coming && inf.phaseT[SHIELD] > T(8)); return; }
  if (moment === 'sinking') { until(down(0.55)); return; }
  if (moment === 'healing') {   // seat 0's beam on her, its first second and a half
    until(down(0.35));
    const s = world.seats, at = () => ({ aimX: (b.x[inf.slot[SHIELD]] - b.x[0]) * 32, aimY: (b.y[inf.slot[SHIELD]] - b.y[0]) * 32 });
    for (let k = 0; k < 110; k++) {
      const go = s.queueLen[0] > 0 || s.phase[0] !== 0;
      view.beforeStep(world); step(world, [quantize({ ...NO_INPUT, ...at(), press0: go || k % 8 ? 0 : EL.life, buttons: go ? BTN.force : 0 }), ...idle.slice(1)]); view.afterStep(world);
    }
    return;
  }
  if (moment === 'low') { until(down(0.08)); return; }
  if (moment === 'thanks') { until(down(0.4)); PATIENTS.forEach((_, k) => { mend(k); inf.by[k] = 0; }); run(T(5)); return; }   // on their feet, looking at wizard 0
  if (moment === 'mended') { until(down(0.4)); PATIENTS.forEach((_, k) => mend(k)); until(() => inf.phase.every((p) => p !== PT.coming)); run(60); PATIENTS.forEach((_, k) => mend(k)); run(T(6)); return; }
  until(() => inf.phase[SHIELD] === PT.out && inf.phaseT[SHIELD] > T(3));
  if (moment === 'led') until(() => inf.phase[SHIELD] === PT.led && inf.phaseT[SHIELD] > T(2));
  if (moment === 'cot') { until(() => inf.phase[SHIELD] === PT.cot); run(30); }
}

/** The camp once the well is free (sim camp.ts), run on to the moment. */
function stageCamp(world: World, view: View3D, moment: NonNullable<Shot['camp']>): void {
  const inf = world.inf!, b = world.bodies, s = world.seats, idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT), home = [b.x[0], b.y[0]];
  const one = (input = NO_INPUT) => { view.beforeStep(world); step(world, [input, ...idle.slice(1)]); view.afterStep(world); };
  const run = (n: number) => { for (let k = 0; k < n; k++) one(); };
  const mend = (group: (k: number) => boolean) => { CAMP.forEach((_, k) => { const i = inf.campSlot[k]; if (group(k) && i >= 0) { b.hp[i] = b.maxHp[i]; inf.campBy[k] = 0; } }); };
  // seat 0 casts Life by `button` at (dx, dy) from itself, over `n` ticks, held for the first `held` of them
  const cast = (button: number, dx: number, dy: number, n: number, held: number) => {
    const aim = { aimX: Math.round(dx / AIM_UNIT), aimY: Math.round(dy / AIM_UNIT) };
    for (let k = 0; k < 60 && !s.queueLen[0]; k++) one(quantize({ ...NO_INPUT, ...aim, press0: k % 8 ? 0 : EL.life }));
    for (let k = 0; k < n; k++) one(quantize({ ...NO_INPUT, ...aim, buttons: k > 2 && k < held ? button : 0 }));
  };
  run(T(2.2));
  if (moment === 'free') return;
  const bram = () => [b.x[inf.slot[OLD]] - b.x[0], b.y[inf.slot[OLD]] - b.y[0]] as const, row = (r: number) => { const i = inf.campSlot[CAMP.findIndex((p) => p.row === r) + 1]; return [b.x[i] - b.x[0], b.y[i] - b.y[0] + 0.6] as const; };
  if (moment === 'beam') { cast(BTN.force, ...bram(), 70, 999); return; }
  b.hp[inf.slot[OLD]] = b.maxHp[inf.slot[OLD]]; inf.by[OLD] = 0;
  run(T(1.5));
  if (moment === 'aim') { cast(BTN.area, ...row(0), 30, 999); return; }
  if (moment === 'spring') { cast(BTN.area, ...row(0), 170, 12); return; }
  mend((k) => CAMP[k].row === 0); run(1);
  if (moment === 'far') { run(T(1)); cast(BTN.area, ...row(2), 30, 999); return; }
  if (moment === 'crowd' || moment === 'ringed') {
    for (let k = 0; k < T(7); k++) { one(); b.x[0] = home[0]; b.y[0] = home[1]; }
    if (moment === 'ringed') { cast(BTN.weapon, 0, 0, 20, 12); run(T(1)); }
    return;
  }
  mend(() => true); run(T(9));
}

/** The choked well with one knot cut and the cutting stopped, for the arrow's still. */
function stageWell(world: World, view: View3D): void {
  const run = (n: number) => { for (let k = 0; k < n; k++) { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); } };
  run(2);
  const b = world.bodies, near = (i: number) => Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]);
  const knot = Array.from(b.kind.keys()).filter((i) => wellKnot(world, i) && b.kind[i] === KIND.enemy).sort((i, j) => near(i) - near(j))[0];
  b.hp[knot] = 0;
  run(T(INF.hint) + 30);
}

/** The start court's graduation, at a moment of it. */
function stageCourt(world: World, view: View3D, moment: CourtMoment): void {
  const run = (s: number) => { for (let k = 0; k < Math.max(1, T(s)); k++) { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); } };
  run(0);
  if (moment === 'on') return;
  if (moment === 'first') { run(LESSON.first + 0.9); return; }
  if (moment === 'call') { run(LESSON.call + 1.9); return; }
  run(LESSON.call + 4);
  const blade = (i: number) => { world.seats.weapon[i] = EL.sigil; world.seats.weaponUses[i] = 30; };
  if (moment === 'spark') { blade(0); run(LESSON.fly * 0.6); return; }
  for (let i = 0; i < MAX_SEATS; i++) if (world.seats.active[i]) blade(i);
  run(0);
  const dies = { lit: LESSON.fly + 0.3,  surge: LESSON.burst - 0.25, burst: LESSON.burst + 0.12, birds: LESSON.burst + 0.9, dead: LESSON.dies + 1, run: LESSON.dies + LESSON.run + 1.6 };
  run(dies[moment]);
}

/** Following: the lamps burst (or the drum stopped) and the world run on; the plain blade drawn for the straw's prompt. */
function stageLead(world: World, view: View3D, moment: NonNullable<Shot['lead']>, ticks: number): void {
  if (moment === 'guard') world.teach!.state[TS.phase] = LESSON_PHASE.dead;
  else { const d = world.drum!.state; d[DS.entered] = 1; d[DS.phase] = DRUM_PHASE.done; d[DS.t] = T(DRUM.replay); }
  for (let i = 0; i < 2; i++) { world.seats.weapon[i] = EL.sigil; world.seats.weaponUses[i] = 30; }
  for (let k = 0; k < ticks; k++) { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); }
}

/** A line said now, ahead of any waiting there, once whoever is speaking has done. */
function stageSay(world: World, view: View3D, key: LineKey): void {
  const run = (n: number) => { for (let k = 0; k < n; k++) { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); } };
  run(1);
  const place = linePlace(LINES[lineId(key)]);
  world.talk!.told[lineId(key)] = 0;
  say(world, key, 60, { first: true });
  for (let k = 0; k < T(20) && spokenIn(world, place)?.key !== key; k++) run(1);
  run(20);
}

/** The orderly's stills: her light on over a healing wizard and a raise, or out with the drum wild. */
function stageOrderly(world: World, view: View3D, moment: NonNullable<Shot['orderly']>): void {
  const b = world.bodies, s = world.seats, d = world.drum!, [cx, cy] = drumAt(world), [ox, oy] = orderlyAt(world);
  const put = (i: number, x: number, y: number) => { b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; s.weapon[i] = EL.sigil; s.weaponUses[i] = 30; };
  const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
  const run = (n: number) => { for (let k = 0; k < n; k++) { view.beforeStep(world); step(world, idle); view.afterStep(world); } };
  run(1);
  put(0, ox + 2, oy - 0.5);
  if (moment === 'lit') {
    put(1, ox + 4.5, oy - 3.5);
    b.hp[0] = b.maxHp[0] * 0.3; b.hp[1] = 0;
    for (let k = 0; k < 200 && !d.raiseT[1]; k++) run(1);
    run(8);
  } else {
    put(1, cx - 1, cy + 3);
    breakLoose(world);
    run(T(DRUM.stillMax) + 40);
    b.hp[0] = b.maxHp[0] * 0.3;
  }
}

/** On foot with goblins about, seat 1's Life beam on seat 0 or the other way about. */
function stageDown(world: World, view: View3D, moment: NonNullable<Shot['down']>): () => void {
  const b = world.bodies, st = world.enc.state, at = [b.x[0], b.y[0], b.x[1], b.y[1]];
  const faller = moment === 'friend' ? 1 : 0, healer = 1 - faller, heals = moment === 'healing' || moment === 'friend';
  const hold = () => { [b.x[0], b.y[0], b.x[1], b.y[1]] = at; b.hp[healer] = b.maxHp[healer]; };
  let k = 0;
  const run = () => {
    const beam = { ...NO_INPUT, ...quantize({ ...NO_INPUT, aimX: (b.x[faller] - b.x[healer]) / AIM_UNIT, aimY: (b.y[faller] - b.y[healer]) / AIM_UNIT }), press0: heals && k === 1 ? elementId('life') : 0, buttons: heals && k > 2 ? BTN.force : 0 };
    view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, (_, i) => (i === healer ? beam : i === faller ? { ...NO_INPUT, aimY: 1 } : NO_INPUT))); view.afterStep(world);
    hold();
  };
  st[1] = BSTEP.dry; world.battery!.flow[0] = 0; world.battery!.wellT[1] = T(WELL.surge) - 1;
  for (let i = 0; i < T(5); i++) run();
  b.hp[faller] = 0;
  k = 0;
  for (let i = 0, n = optNum('shotTicks', moment === 'out' ? T(14) : moment === 'sinking' ? T(4) : 100); i < n; i++) { k++; run(); }
  return () => { k++; run(); };
}

/**
 * Sets the shot's scene in `world` and runs its casts to the moment of the shot. Returns its next tick (its casts'
 * inputs, drawn), for window.__advance, or null for a shot with no casts.
 */
export function stageShot(world: World, view: View3D, shot: Shot): (() => void) | null {
  let shotStep: (() => void) | null = null;
  setSceneOrigin(world.def);
  shot.wiz.forEach(([x, y], s) => { world.bodies.x[s] = simX(x); world.bodies.y[s] = simY(y); world.bodies.face[s] = shot.face ?? 0.75; });
  for (const [x, y] of shot.ally ?? []) { const i = devSpawnAlly(world, ARCH.soldier, simX(x), simY(y)); if (i >= 0) world.bodies.face[i] = ((shot.face ?? 0.75) + 0.5) % 1; }
  for (const [x, y] of shot.gob) { const i = devSpawnEnemy(world, ARCH.swarmer, simX(x), simY(y)); if (i >= 0) world.bodies.face[i] = ((shot.face ?? 0.75) + 0.5) % 1; }
  for (const [x, y] of shot.archers ?? []) devSpawnEnemy(world, ARCH.caster, simX(x), simY(y));
  view.beforeStep(world);
  if (shot.archers) {
    shotStep = () => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); };
    for (let k = 0, n = optNum('shotTicks', shot.ticks ?? 0); k < n; k++) shotStep();
  }
  if (shot.line) {
    stageLine(world, view, shot.line);
    shotStep = () => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); };
  }
  if (shot.stand) {
    shotStep = () => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); };
    for (let k = 0, n = optNum('shotTicks', shot.ticks ?? 0); k < n; k++) shotStep();
  }
  if (shot.orderly) stageOrderly(world, view, shot.orderly);
  if (shot.court) stageCourt(world, view, shot.court);
  if (shot.lead) stageLead(world, view, shot.lead, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.yard) stageYard(world, view, shot.yard);
  if (shot.hurt) stageHurt(world, view, shot.hurt);
  if (shot.camp) stageCamp(world, view, shot.camp);
  if (shot.well) stageWell(world, view);
  if (shot.down) shotStep = stageDown(world, view, shot.down);
  // (the single one has been struck: the pair's prompt is next)
  if (shot.struck) shot.wiz.forEach((_, s) => { world.road!.state[1 + MAX_SEATS + s] |= STRAW_DID.strike; });
  shot.then?.forEach(([x, y], s) => { world.bodies.x[s] = simX(x); world.bodies.y[s] = simY(y); });
  if (shot.say) stageSay(world, view, shot.say);
  if (shot.drill) {
    devDirectorDrill(world, simX(shot.drill[0]), simY(shot.drill[1]));
    const inputs = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
    for (let k = 0, n = optNum('shotTicks', optNum('ticks', shot.ticks ?? 0)); k < n; k++) { view.beforeStep(world); step(world, inputs); view.afterStep(world); }
  }
  if (shot.repair) {
    const press = (buttons: number) => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, (_, i) => (i ? NO_INPUT : { ...NO_INPUT, buttons }))); view.afterStep(world); };
    const [x, y] = siteOf(world.def).well!, b = world.bodies, at = [b.x[0], b.y[0]];
    b.x[0] = x; b.y[0] = y + 3;
    press(0); press(BTN.use);
    [b.x[0], b.y[0]] = at;
    for (let k = 0, n = optNum('shotTicks', shot.ticks ?? 0); k < n; k++) press(0);
    shotStep = () => press(0);
  }
  const casts = shot.casts ?? (shot.spell ? [{ spell: shot.spell, at: shot.at! }] : []);
  if (casts.length) {
    world.mode = { ...world.mode, runeMax: () => 5 };   // the court (and the party's pools) give no runes: five each, for this shot only
    if (world.party) world.party.sigilFull[0] = 1;   // and Sigil's other casts open
    casts.forEach((_, p) => devRefillRunes(world, p));
    if (shot.hold) devStage(world, { hold: true, puppet: -1, goal: null, aim: 0 });   // `hold`: the goblins stand where they were put
    const ds = casts.map((c) => parseDemo(`${c.spell}@${simX(c.at[0])},${simY(c.at[1])}`)!);
    let k = 0;
    const stepShot = (withView: boolean) => {
      const inputs = Array.from({ length: MAX_SEATS }, (_, p) => (ds[p] && k >= (casts[p].lag ?? 0) ? demoInput(world, k - (casts[p].lag ?? 0) + p * 37, p, ds[p]) : NO_INPUT));
      if (withView) view.beforeStep(world);
      step(world, inputs);
      if (withView) view.afterStep(world);
      k++;
    };
    // ?clip=1: the tick seat 0's spell goes off (found on a scratch run), and __seek(t) to step on to t s after it
    let end = optNum('shotTicks', optNum('ticks', shot.ticks ?? 60));
    if (optOn('clip')) {
      const start = snapshot(world);
      let castAt = -1;
      while (castAt < 0 && k < 600) { stepShot(false); if (world.events.some((e) => e.who === 0 && e.kind === 'cast')) castAt = world.clock[0]; }
      restore(world, start); k = 0;
      end = Math.max(0, castAt - world.clock[0] - 30);   // the film starts half a second before the spell
      const film = window as unknown as { __ready: boolean; __seek: (t: number) => void };
      film.__seek = (t) => {
        film.__ready = false;
        while (k < 2000 && world.clock[0] < castAt + Math.round(t * 60)) stepShot(true);
        // posed on the sim's clock, so a frame looks the same however long it took
        view.draw(world, 0, (world.clock[0] * 1000) / 60);
        film.__ready = true;
      };
    }
    shotStep = () => stepShot(true);
    while (k < end) stepShot(true);
    const fill = optNum('chwall', -1);
    if (fill >= 0) for (let w = 0; w < MAX_WALLS; w++) if (world.walls.type[w]) world.walls.charge[w] = fill * chargeCap(world, w);
  }
  if (shot.hud) { hudShot(world, shot.gob); view.beforeStep(world); }
  return shotStep;
}
