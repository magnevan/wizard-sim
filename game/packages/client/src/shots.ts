/**
 * The ?shot= scenes for scripts/play3d-shot.mjs and the clip scripts, loaded only when a page asks for one (main3d.ts),
 * so they stay out of the entry chunk. A shot's window.__advance(n) steps it on n ticks with the same casts and draws
 * (scripts/arcane3d-clips.mjs's clips), and with ?clip=1 a shot's spell is filmed (window.__seek,
 * scripts/cold3d-clips.mjs).
 */
import { stageFurrowLand, stageOx, type FurrowLandMoment } from './shots-ox';
import { stageLake, type LakeMoment } from './shots-lake';
import { FRONT_MOMENTS, stageFront, type FrontMoment } from './shots-front';
import { WARN_KINDS, stageWarn, type WarnKind } from './shots-warn';
import { stageStag, type StagMoment } from './shots-stag';
import { stageNecromancer, type NecromancerMoment } from './shots-necromancer';
import { stageWar, type WarMoment } from './shots-sledge';
import { stageClass, type ClassMoment } from './shots-class';
import { DARK, TOWN_DARK, stageDark, stageTown, type DarkShot, type TownShot } from './shots-shades';
import { RIVAL_SHOTS, stageRival, type RivalShot } from './shots-rival';
import { CISTERN_SHOTS, stageCistern, type CisternShot } from './shots-cistern';
import { TRADES, endTrades, stageTrade, type TradeShot } from './shots-trade';
import { stageSun, type SunMoment } from './shots-sun';
import { BELL_PARTS, stageBellLand, type BellPart } from './shots-bell-land';
import { OATH_PARTS, stageOathLand, type OathPart } from './shots-oath-land';
import { stageYoke } from './shots-yoke';
import { stageOath } from './shots-oath';
import { stageBell } from './shots-bell';
import { CAMP_PRESS, CAMP_SAY, setTired, NIGHT_PHASE, NIGHT_VISITOR, nightFire, nightPhase, ringWorks, freeBindings, HOME_LONG, homeFor, homeLamp, homeWayLeft, lanternAt, lanternFor, markerOf, BS_BEND, BEND_PHASE, bendPhase, QS, bySlab, hammerStopped, AI, CF, castTime, FIGHT, LAST, courtBram, fightShove, ringSergeant, courtCalm, courtFoe, riftDone, LOOSE, RING_PHASE, RS, byRing, onRing, ringPhase, RIFT, paneOf, BAY, LAMP, lampAt, LAMP_PHASE, LS, underWave, freezeRound, byStore, floeAt, floeSize, ICE, ICE_PHASE, IS, grantRoute, openWater, BA, BASIN, BASIN_PHASE, BTAG, basinRunner, byWell, YF, YF_PHASE, PU, PICK_LOG, AIM_UNIT, BSTEP, WELL, CART, FLAME, FLAME_PHASE, FS, FTAG, FW, WALL, DEVICE, STRUCT, WARD, flameSite, glassStopped, DRUM_PHASE, ARCH, BOUT_PHASE, BS, BTN, DA, DID, EL, KIND, MAX_WALLS, N_EL, chargeCap, MAX_SEATS, NO_INPUT, PHASE, DRUM, DS, ORDERLY, T, YARD_LESSON, benchAt, breakLoose, LESSON, LESSON_PHASE, TS, lampSpent, lineBegun, orderlyAt, orderlyPlace, devDirectorDrill, devRefillRunes, devSpawnAlly, devSpawnEnemy, devStage, elementId, drumAt, restore, siteOf, snapshot, step, strawPos, CAMP, OLD, INF, wellKnot, PATIENT, PATIENTS, PT, quantize, inFight, leadBody, leadRoutes, LEAD_GUARD, routeAt, routePoint, WEST_LEAD, LINES, lineId, linePlace, say, spokenIn, type LineKey, type PlayerInput, type World, PHASE_ENC, newBotMemory, botInput, devHeal, floorDisc, kindle, BEAT, HARBOR_WAY, bramAtGate, fireBram, FL, FLOE_PHASE, isWet, floePhase, STACK, STRAW } from '@wizard-sim/sim';
import { tugging } from './view3d/portal';
import { demoInput, parseDemo } from './demo';
import { opt, optNum, optOn } from './dev-options';
import { isLand } from './scenario-list';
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
 * `repair`: Fire come to the battery's crystal (with &at=battery-repair), then `ticks` of nobody moving.
 * `basin`: the dry basin played through, `ticks` of it (with &at=water): stageBasin.
 * `shield`: the shield fight at the dark pylon played through, `ticks` of it (with &at=shield): stageShield.
 * `ending`: the battery's end played through, `ticks` of it (with &at=battery-well-failing or later): stageEnding.
 * `well`: at the choked well, the knot nearest seat 0 cut and nobody cutting on until the arrow shows.
 * `down`: on foot in the battery's fight, a wizard below zero (sim sink.ts): you, alone with it or healed; your friend, as you heal them; you, out.
 * `run`: Survive as bots play it (nobody dies): `lull`, at a portal of the first wave; `fight`, `ticks` into the first wave; `altars`, at them, `ticks` into its pick.
 * `drill`: the director's drill (sim director-drill.ts) staged round that spot, then `ticks` of nobody moving.
 */
export interface Shot {
  /** Fighting up close by the trial's rules (shots-front.ts). */ front?: FrontMoment;
  /** An enemy about to strike (shots-warn.ts). */ warn?: WarnKind;
  /** The necromancer at the stones, once he casts that (shots-necromancer.ts). */ necromancer?: NecromancerMoment;
  /** A place or moment on the land of the oath (shots-oath-land.ts). */
  oathLand?: OathPart;
  /** A place or moment on the land of the supper bell (shots-bell-land.ts). */
  bellLand?: BellPart;
  /** The lobby's great door is turned to a fight (sim lobby.ts). */
  book?: boolean;
  /** How far each stack of straw has burnt: 0 whole, 1 ash (sim straw.ts). */
  straw?: readonly number[];
  /** The dark town, with its shades (shots-shades.ts; with &at=town). */ town?: TownShot;
  /** An enemy wizard as he does that (shots-rival.ts). */ rival?: RivalShot; /** The lake, once it has come to that (shots-lake.ts). */ lake?: LakeMoment; /** Seat 0 loads these runes (with `+`) and casts nothing, its cursor at `at`. */ queue?: string; /** With `stand`: at that tick every enemy but the first falls dead (what they leave, and how they fall). */ fells?: number; /** The fight for the yoke, `ticks` into that part of it (shots-yoke.ts; with &at=yoke, yoke-2 or yoke-3). */ yoke?: string; /** A moment on a land of the long furrow (shots-ox.ts stageFurrowLand), whose id is in the address as `land`. */ furrowLand?: FurrowLandMoment; /** The stag at the old stones, once it has come to that (shots-stag.ts). */ stag?: StagMoment; /** The warlord's wagon, once it has come to that (shots-sledge.ts; with &at=wagon or foot). */ war?: WarMoment; /** Vidar and his class, once it has come to that (shots-class.ts). */ klass?: ClassMoment; /** The high priest in his light (shots-sun.ts), played until it comes to this. */ sun?: SunMoment; /** The oath, `ticks` into that part of it (shots-oath.ts; with &at=king or king-5, but for `row`). */ oath?: string; /** The supper bell, `ticks` into that part of it (shots-bell.ts; with &at=yard, larder or larder-fed). */ bell?: string; /** The ox led by his bell until seat 0 has come to that marker (shots-ox.ts). */ ox?: string; /** The shadow town: a wizard by one of its dark lamps with shades about (stageShades). */ shades?: boolean; /** A night camp, at one of its moments (stageNight). */ night?: NightMoment; /** The way back from the armillary, from one of its moments (stageHome). */ home?: HomeMoment; /** The haul road, from one of its checkpoints. */ haul?: 'wagons' | 'wreck' | 'bend' | 'lamps' | 'way'; /** The opening's quarry, played through (stageQuarry). */ quarry?: boolean; /** The opening's harbor, from one of its moments. */ harbor?: 'haul' | 'up' | 'stair' | 'calm' | 'crack' | 'over' | 'look' | 'gap' | 'crossing' | 'saddle' | 'arch' | 'road' | 'wave' | 'thrown' | 'stung' | 'flare' | 'falter' | 'flash' | 'dark' | 'lightning' | 'floes' | 'pack' | 'bolt' | 'held' | 'brute' | 'clear' | 'braced' | 'over-ice' | 'melts'; /** The court with the armillary's ring off its track (stageRing). */ ring?: RingMoment; /** The flooded cistern (shots-cistern.ts; with &at=flooded-cistern). */ cistern?: CisternShot; /** A caster at his trade (shots-trade.ts). */ trade?: TradeShot; /** The room of glass and portals, by what is to be seen (stageMagic). */ magic?: 'glass' | 'crack' | 'burst' | 'rip' | 'open' | 'held' | 'shut' | 'left' | 'fire' | 'cold' | 'life' | 'shield' | 'undone'; /** The grey ice room's stretch to play. */ ice?: 'quay' | 'store' | 'swim' | 'cross'; room?: string; wiz: [number, number][]; gob: [number, number][]; face?: number; spell?: string; at?: [number, number]; ticks?: number; /** Nobody does anything: it runs on `ticks`, and __advance steps it. */ stand?: boolean; hud?: boolean; /** With `hud`: wards and buffs worn, one of them a friend's, and every Binding holding something (buffShot). */ buffs?: boolean; casts?: ShotCast[]; hold?: boolean; ally?: [number, number][]; archers?: [number, number][]; brutes?: [number, number][]; /** A raised rock wall, from there to there. */ wall?: [number, number, number, number]; /** Goblins with torches there, and a fire burning on the floor. */ torchbearers?: [number, number][]; blaze?: [number, number]; drill?: [number, number]; lesson?: LessonMoment; orderly?: 'lit' | 'dark'; court?: CourtMoment; lead?: 'guard' | 'nurse'; /** With `lead: 'guard'`, once he has come: every wizard walks after him along his route, this many ticks and on as it is stepped. */ follow?: number; then?: [number, number][]; say?: LineKey; ending?: boolean; repair?: boolean; shield?: boolean; basin?: boolean; yard?: boolean | 'enter' | 'won' | 'breath'; /** The yard is saved, the old soldier opens the main gate, and the wizards walk on through it to the quay. */ road?: boolean; hurt?: 'lying' | 'coming' | 'sinking' | 'healing' | 'low' | 'nurse' | 'led' | 'cot' | 'mended' | 'thanks' | 'way' | 'down'; camp?: 'free' | 'beam' | 'aim' | 'spring' | 'crowd' | 'ringed' | 'far' | 'mended'; well?: 'stuck'; down?: 'sinking' | 'healing' | 'friend' | 'out'; run?: 'lull' | 'fight' | 'altars' | 'apart' | 'over'; /** The shades at one of their moments (shots-shades.ts). */ dark?: DarkShot }
/**
 * The yard's lesson, in order: told to make a blade, told to hit a goblin, shown the Sweep, about to Sweep, that Sweep breaking
 * the drum loose, wild, cracked, stopped, her maul up, falling, the orderly by the old soldier, her lamp out, and all of it over.
 */
const LESSON_MOMENTS = ['blade', 'bound', 'strike', 'show', 'sweep', 'breaks', 'wild', 'crack', 'stopped', 'raise', 'fall', 'kneel', 'out', 'over'] as const;
type LessonMoment = (typeof LESSON_MOMENTS)[number];
/** Graduation, moment by moment: before anything, the first lantern, the teacher's call, everybody's lit, yours surging, bursting, the birds, sent off, the graduates away. */
type CourtMoment = 'on' | 'first' | 'call' | 'lit' | 'surge' | 'burst' | 'birds' | 'dead' | 'run';
/** The way back: its first lamps as the view goes to them; in the passage; coming into the graduation court; a lantern lighting; the letter open. */
type HomeMoment = 'road' | 'passage' | 'court' | 'lantern' | 'letter';
/** The court's last fight (sim court-fight.ts): the near portal behind its glass, shut, the wide one hauled open, Arcane at it before it can shut, goblins out of it, the four soldiers coming, the brute's fists on it, the last portal shut, and Bram's blow and the sergeant's shove at the edges. */
const FIGHT_MOMENTS = ['glass', 'first', 'wide', 'bites', 'pours', 'friends', 'fists', 'last', 'bram', 'her'] as const;
/** The court's ring: the party coming on to the round steps, the sergeant with her shoulder to it, the portals with their casters beaten, her first shove, struck by Earth (`one`: once, `three`: the last time), what glances off it, and Arcane as it comes; then the last fight's. */
type RingMoment = 'arrive' | 'works' | 'ajar' | 'shove' | 'one' | 'glance' | 'three' | 'arcane' | (typeof FIGHT_MOMENTS)[number];
/** A night camp (sim night-camp.ts): a place being picked, asked for, just set up, a bell in hand, its cord half drawn, pointing at it once it is set, everything set, by the fire, woken by the bells, by the watch, with nothing set, and the morning. */
type NightMoment = 'hold' | 'ask' | 'lit' | 'trap' | 'draw' | 'take' | 'set' | 'sit' | 'bells' | 'watch' | 'open' | 'morning';
/** `on`: the soldier it goes to (his place in `ally`), wherever he walks; else it goes to `at`. */
interface ShotCast { spell: string; at: [number, number]; lag?: number; on?: number }

const SHOTS: Record<string, Shot> = {
  // the sergeant's lesson in the guards' yard (sim yard-lesson.ts, stageLesson), step by step, and in the practice room; `yard-breaks` is
  // the Sweep's own tick, to be run on (window.__advance)
  'yard-blade': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'blade' },
  'yard-strike': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'strike' },
  'yard-show': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'show' },
  'yard-sweep': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'sweep' },
  'yard-breaks': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'breaks' },
  'yard-wild': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'wild' },
  'yard-crack': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'crack' },
  'yard-stopped': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'stopped' },
  'yard-raise': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'raise' },
  'yard-fall': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'fall' },
  'yard-kneel': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'kneel' },
  'yard-out': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'out' },
  'yard-over': { room: 'opening', wiz: [[424, 251], [426, 251]], gob: [], lesson: 'over' },
  'drum-blade': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], lesson: 'blade' },
  'drum-bound': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], lesson: 'bound' },
  'drum-wild': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], lesson: 'wild' },
  'drum-raise': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], lesson: 'raise' },
  // the drum room's orderly (sim orderly.ts, stageOrderly): lit, a wizard healing beside her and one just got up; dark,
  // with the drum loose
  'orderly-lit': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], orderly: 'lit' },
  'orderly-dark': { room: 'drum', wiz: [[0, 0], [0, 0]], gob: [], orderly: 'dark' },
  // Survive's river crossing: the first portals, the first wave, and the altars after it
  'survive-lull': { room: 'survive', wiz: [], gob: [], run: 'lull', ticks: 90 },
  'survive-fight': { room: 'survive', wiz: [], gob: [], run: 'fight', ticks: 600 },
  'survive-altars': { room: 'survive', wiz: [], gob: [], run: 'altars', ticks: 95 },
  // the HUD: power-ups taken, a friend, gates and foes off screen; and the run's last card
  'survive-apart': { room: 'survive', wiz: [], gob: [], run: 'apart', ticks: 400 },
  'survive-over': { room: 'survive', wiz: [], gob: [], run: 'over', ticks: 100 },
  // and its places with nobody about: the bridge, the ford, the garden, the mill
  'survive-bridge': { room: 'survive', wiz: [[80, 53], [83, 53]], gob: [], face: 0.25 },
  'survive-ford': { room: 'survive', wiz: [[84, 80], [87, 80]], gob: [], face: 0.25 },
  // a beam from bank to bank
  'survive-river': { room: 'survive', wiz: [[76, 45], [73, 41]], gob: [[90, 44.5]], face: 0, spell: 'arcane+arcane+arcane/force', at: [90, 44.5], ticks: 60, hold: true },
  // a weather (weather.ts) over a fight, 5 s after it is called: in the plaza by its steps, and at the river
  'sky-call': { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [153.5, 129.5]], face: 0.75, spell: 'sigil+fire+fire+fire/world', at: [145, 129], ticks: 20 },
  'sky-rain': { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [153.5, 129.5], [157, 131]], brutes: [[145, 127]], face: 0.75, spell: 'sigil+water+water+water/world', at: [145, 129], ticks: 460 },
  'sky-drought': { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [153.5, 129.5], [157, 131]], brutes: [[145, 127]], face: 0.75, spell: 'sigil+fire+fire+fire/world', at: [145, 129], ticks: 460 },
  'sky-bloom': { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [153.5, 129.5], [157, 131]], brutes: [[145, 127]], face: 0.75, spell: 'sigil+life+life+life/world', at: [145, 129], ticks: 460 },
  'sky-stillness': { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [153.5, 129.5], [157, 131]], brutes: [[145, 127]], face: 0.75, spell: 'sigil+cold+cold+cold/world', at: [145, 129], ticks: 460 },
  'sky-fog': { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [153.5, 129.5], [157, 131]], brutes: [[145, 127]], face: 0.75, spell: 'sigil+water+fire+water+fire+water+fire/world', at: [145, 129], ticks: 460 },
  'sky-rain-river': { room: 'survive', wiz: [[84, 80], [87, 80]], gob: [[92, 76], [90, 84], [78, 75]], face: 0.25, spell: 'sigil+water+water+water/world', at: [92, 76], ticks: 20 },
  'sky-storm': { room: 'survive', wiz: [[84, 80], [87, 80]], gob: [[92, 76], [90, 84], [78, 75]], face: 0.25, spell: 'sigil+lightning+lightning+lightning/world', at: [92, 76], ticks: 460 },
  'sky-rocks': { room: 'survive', wiz: [[84, 80], [87, 80]], gob: [[92, 76], [90, 84], [78, 75]], face: 0.25, spell: 'sigil+earth+earth+fire+fire/world', at: [92, 76], ticks: 460 },
  'sky-hail': { room: 'survive', wiz: [[84, 80], [87, 80]], gob: [[92, 76], [90, 84], [78, 75]], face: 0.25, spell: 'sigil+ice+ice+ice/world', at: [92, 76], ticks: 460 },
  'sky-clear': { room: 'survive', wiz: [[84, 80], [87, 80]], gob: [[92, 76], [90, 84], [78, 75]], face: 0.25, spell: 'sigil+arcane+arcane+arcane/world', at: [92, 76], ticks: 460 },
  'survive-garden': { room: 'survive', wiz: [[27, 29], [31, 29]], gob: [], face: 0.25 },
  'survive-mill': { room: 'survive', wiz: [[94, 46], [97, 46]], gob: [], face: 0.25 },
  // the plaza, south of the armillary's dais: two wizards facing an arc of six goblins
  plaza: { wiz: [[141.5, 135.5], [148.5, 135.5]], gob: [[133, 131], [136.5, 129.5], [140.5, 128.8], [149.5, 128.8], [153.5, 129.5], [157, 131]], face: 0.75 },
  // a pack of twelve goblins round one wizard, 5 s in: do they stand in each other (body-ticks.ts spread; --only pack-20,pack-12)
  pack: { wiz: [[145, 137], [175, 137]], gob: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k): [number, number] => [141 + (k % 4) * 1.3, 126 + Math.floor(k / 4) * 1.3]), face: 0.75, stand: true, ticks: 270 },
  // the same pack on its way in, and with a brute shoving through it (fan.ts, body-ticks.ts; --only pack-come,pack-brute)
  // a fight to rate, by &at=<its id>, with nobody doing anything (put the wizards near enough to be noticed: &stand=)
  rated: { room: 'challenge', wiz: [], gob: [], stand: true, ticks: 0 },
  // the harvest barn (&at=harvest-barn) as its straw burns
  'rated-straw': { room: 'challenge', wiz: [], gob: [], stand: true, straw: [0, 0, 0.25, 0.7, 0, 0.05, 0, 1], ticks: 0 },
  // an enemy wizard with runes queued, casting, in his ward, by his turret or behind his glass: with &at=a-duel, or another fight that has one
  ...Object.fromEntries(RIVAL_SHOTS.map((rival) => [`rival-${rival}`, { room: 'challenge', wiz: [], gob: [], rival, ticks: 0 }])),
  // a shaman (or -priest) at his trade, and the necromancer with the fallen: &shotTicks= for how far into it
  ...Object.fromEntries(DARK.map((dark) => [`dark-${dark}`, { room: 'challenge', wiz: [], gob: [], dark, ticks: 0 }])),
  ...Object.fromEntries(CISTERN_SHOTS.map((cistern) => [`cistern-${cistern}`, { room: 'challenge', wiz: [], gob: [], cistern, ticks: 78 }])),
  ...Object.fromEntries(TOWN_DARK.map((town) => [`town-${town}`, { room: 'trip', wiz: [], gob: [], town, ticks: town === 'after' ? 60 : 0 }])),
  ...Object.fromEntries(TRADES.flatMap((t): TradeShot[] => (t === 'bones' ? [t] : [t, `${t}-priest`])).map((trade) => [`trade-${trade}`, { room: 'challenge', wiz: [], gob: [], trade, ticks: 45 }])),
  'pack-come': { wiz: [[145, 137], [175, 137]], gob: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k): [number, number] => [141 + (k % 4) * 1.3, 126 + Math.floor(k / 4) * 1.3]), face: 0.75, stand: true, ticks: 130 },
  'pack-brute': { wiz: [[145, 137], [175, 137]], gob: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k): [number, number] => [141 + (k % 4) * 1.3, 126 + Math.floor(k / 4) * 1.3]), brutes: [[143, 124.5]], face: 0.75, stand: true, ticks: 390 },
  // six on one wizard, two of them skulking (fan.ts; --only pack-skulk)
  'pack-skulk': { wiz: [[145, 137], [175, 137]], gob: [0, 1, 2, 3, 4, 5].map((k): [number, number] => [143 + (k % 3) * 1.3, 127 + Math.floor(k / 3) * 1.3]), face: 0.75, stand: true, ticks: 330 },
  // a pack and a brute going round a raised wall (nav.ts, enemies.ts; --only pack-wall)
  'pack-wall': { wiz: [[145, 137], [175, 137]], gob: [0, 1, 2, 3, 4, 5].map((k): [number, number] => [143.2 + (k % 3) * 1.5, 128.6 + Math.floor(k / 3) * 1.3]), brutes: [[148.4, 128.4]], wall: [141, 133, 149, 133], face: 0.75, stand: true, ticks: 50 },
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
  // the same with a ward and three buffs on you, one a friend's and one nearly over (ward-chips.ts, binding-rings.ts)
  'hud-buffs': { wiz: [[145, 136], [150, 137]], gob: [[140, 129.5], [145, 128.8], [150, 129.5], [100, 132]], face: 0.75, spell: 'fire+fire/force', at: [145, 129], ticks: 100, hud: true, buffs: true },
  // the practice ground (54 x 40 u; its dummies stand at 18,21 / 27,19 / 36,21): two wizards in the middle of the yard
  // two wards on one wizard, their own Fire ward and a friend's Cold ward (sim wards.ts)
  'two-wards': { room: 'practice', wiz: [[25.5, 24], [28.5, 24]], gob: [], face: 0.75, casts: [{ spell: 'shield+fire/self', at: [25.5, 24] }, { spell: 'shield+cold/self', at: [25.5, 24], lag: 60 }], ticks: 170 },
  // your own stone armour and Fire ward together (sim wards.ts); a Fire burst held with the cursor 1.6 u off your feet (SHAPES.selfBurst)
  'ward-and-stone': { room: 'practice', wiz: [[25.5, 24]], gob: [], face: 0.75, casts: [{ spell: 'shield+earth+earth/self;shield+fire/self;x/wait', at: [25.5, 24] }], ticks: 230 },
  'burst-near': { room: 'practice', wiz: [[25.5, 24]], gob: [[27.6, 24.3], [23.6, 23], [25, 26.2], [26.8, 21.9]], face: 0, casts: [{ spell: 'fire/burstheld', at: [27.1, 24] }], ticks: 100, hold: true },
  // a wizard opened by a friend, the link between them, with a third's Fire aura on the same wizard (sim auras.ts)
  'friend-opened': { room: 'practice', wiz: [[25.5, 24], [32, 27], [21, 28]], gob: [], face: 0.75, casts: [{ spell: 'sigil+life/self', at: [25.5, 24] }, { spell: 'sigil+arcane/self', at: [25.5, 24], lag: 20 }, { spell: 'sigil+fire/self', at: [25.5, 24], lag: 40 }], ticks: 190 },
  practice: { room: 'practice', wiz: [[23, 23.5], [31, 23.5]], gob: [], face: 0.75 },
  // Fire spray from the yard at the middle dummy, 70 ticks in
  'practice-fire': { room: 'practice', wiz: [[27, 25.5], [33, 28]], gob: [], face: 0.75, spell: 'fire+fire+fire/force', at: [27, 19], ticks: 70 },
  // the court's sea stair (scene x 52 to 76, its head at y 127 and its foot at y 143.5, 8.3 u down): glass running down it and glass
  // across its side, and rocks thrown down and up it (&shotTicks= or window.__advance to where you want them)
  'stairs-glass': { wiz: [[67, 136], [75, 141]], gob: [], face: 0, casts: [{ spell: 'shield/place', at: [71, 136] }, { spell: 'shield/place', at: [76, 137] }], ticks: 110 },
  'stairs-shot': { wiz: [[60, 142], [66, 126]], gob: [], face: 0.75, casts: [{ spell: 'earth+fire/strike', at: [60, 118] }, { spell: 'earth/strike', at: [66, 150] }], ticks: 30 },
  // the buildings yard (188 x 80 u; the gatehouses in its east part): one wizard up on stone-demo's porch landing, one on its bottom step
  buildings: { room: 'buildings', wiz: [[44, 36], [46, 40.5]], gob: [], face: 0.75 },
  // the opening's grey walk (746 x 466 u; a paper-map point (x, y) is (x + 310, y + 300) here): the start court, the armillary,
  // the gorge bridge by the battery, the quarry floor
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
  'graduation-lit': { room: 'opening', wiz: [[342, 172], [346, 175]], gob: [], face: 0.75, court: 'lit' },
  'graduation-surge': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'surge' },
  'graduation-burst': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'burst' },
  'graduation-birds': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'birds' },
  'graduation-run': { room: 'opening', wiz: [[344, 170]], gob: [], face: 0.75, court: 'run' },
  // following the young guard (sim guide.ts, stageLead): on the north road, at the yard's steps,
  // a wizard run ahead of him, and the orderly setting off from the yard
  'lead-road': { room: 'opening', wiz: [[323, 218], [321, 217]], gob: [], face: 0.25, lead: 'guard', ticks: 690 },
  'lead-yard': { room: 'opening', wiz: [[415, 248], [414, 249]], gob: [], face: 0, lead: 'guard', ticks: 2200, say: 'theSergeant' },
  // his words: on screen, and from off it once the wizards have run on (`then`: where they are by then)
  'lead-say': { room: 'opening', wiz: [[323, 218], [321, 217]], gob: [], face: 0.25, lead: 'guard', ticks: 690, say: 'thisWay' },
  'lead-say-off': { room: 'opening', wiz: [[385, 249], [383, 250]], gob: [], face: 0, lead: 'guard', ticks: 1700, then: [[372, 231], [370, 229]], say: 'comeOn' },
  // on the paved walk out of the start court
  'lead-court': { room: 'opening', wiz: [[343, 189], [346, 187]], gob: [], face: 0.25, lead: 'guard', ticks: 420, say: 'thisWay' },
  'lead-ahead': { room: 'opening', wiz: [[375, 233], [372, 230]], gob: [], face: 0, lead: 'guard', ticks: 100 },
  'lead-nurse': { room: 'opening', wiz: [[418, 244], [417, 246]], gob: [], face: 0.25, lead: 'nurse', ticks: 420 },
  // running after him through the court's garden (sim garden.ts): past the bent railing and the gardener, and the goblin
  // with the tower's lantern half a second into its run (&shotFollow= ticks on the way; window.__advance runs on)
  'garden-railing': { room: 'opening', wiz: [[330, 224], [328, 226]], gob: [], face: 0, lead: 'guard', ticks: 900, follow: 215 },
  'garden-goblin': { room: 'opening', wiz: [[330, 224], [328, 226]], gob: [], face: 0, lead: 'guard', ticks: 900, follow: 640 },
  // up the road to the main gate, where a goblin has a guard down (sim gate-fight.ts): it starts as you walk on
  'gate-fight': { room: 'opening', wiz: [[405, 251.5], [403, 253]], gob: [], face: 0, lead: 'guard', stand: true, ticks: 1500 },
  // the yard's soldiers, by the east wall, and its weapon rack
  'opening-soldiers': { room: 'opening', wiz: [[433, 232], [430, 230]], gob: [] },
  // somebody speaking (captions.ts): the sergeant's welcome,
  // the wounded guard as the party goes out by the main gate, the infirmary's nurse near, and off the view from its gate
  // (&at=infirmary-free but for the last), and the teacher from across the court
  'say-sergeant': { room: 'opening', wiz: [[424, 240], [421, 242]], gob: [], say: 'dangerous' },
  'say-guard-off': { room: 'opening', wiz: [[418, 253], [416, 254]], gob: [], lesson: 'over', say: 'wellLight' },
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
  // the torchbearers (view3d/torchbearers.ts): coming for you, round a fire, one put out by Water; &shotTicks= or window.__advance
  'torchbearer-run': { room: 'opening', wiz: [[226, 182], [229, 184]], gob: [], torchbearers: [[218, 177], [220, 181], [216, 182], [221, 176], [233, 176], [234, 180]], face: 0.5, ticks: 45 },
  'torchbearer-fire': { room: 'opening', wiz: [[226, 183], [229, 185]], gob: [], torchbearers: [[215, 178], [219, 175], [214, 182], [222, 176], [225, 175], [217, 184]], blaze: [221, 180], face: 0.55, ticks: 200 },
  'torchbearer-out': { room: 'opening', wiz: [[226, 182], [229, 185]], gob: [], torchbearers: [[220.5, 182], [218, 178], [221, 187]], casts: [{ spell: 'water/force', at: [220.5, 182] }], face: 0.5, ticks: 0 },
  'opening-battery-wall': { room: 'opening', wiz: [[590, 100], [594, 101]], gob: [[582, 73], [584, 72.5], [626, 71], [628, 71.5], [603, 66]], face: 0.75 },
  // the glass coming back along the battery (sim battery-glass.ts; &at=battery-repair): from between the lotuses, 9.5 s in
  'opening-glass': { room: 'opening', wiz: [[600, 95], [603, 96]], gob: [], face: 0.75, repair: true, ticks: 570 },
  // the guards' yard on fire (sim yard-fire.ts; &at=yard-fire): seat 0 sprays what is nearest, both stay whole; &shotTicks= or window.__advance
  'yard-fire': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, yard: true, ticks: 0 },
  // as you come up its steps, nothing cast; and won, the old soldier at the main gate
  'yard-enter': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, yard: 'enter', ticks: 0 },
  'yard-breath': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, yard: 'breath', ticks: 0 },
  'yard-won': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, yard: 'won', ticks: 0 },
  // the last fire out, the main gate, and the way down to the quay (sim main-gate.ts, harbor-folk.ts; &at=gate): &shotTicks= or window.__advance
  'main-gate': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, road: true, ticks: 0 },
  // the shield fight past the bridge (sim flame.ts; &at=shield), moment by moment: &shotTicks= or window.__advance
  'opening-shield': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, shield: true, ticks: 0 },
  // the dry basin (sim basin.ts; &at=water), moment by moment: &shotTicks= or window.__advance
  'opening-basin': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, basin: true, ticks: 0 },
  // the haul road's wagons, and the bend above the quarry with the road on to the court (sim wagons.ts, bend.ts), played on with window.__advance
  'haul-wagons': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], haul: 'wagons', ticks: 0 },
  'haul-wreck': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], haul: 'wreck', ticks: 0 },
  'haul-bend': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], haul: 'bend', ticks: 0 },
  'haul-way': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], haul: 'way', ticks: 0 },
  'haul-lamps': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], haul: 'lamps', ticks: 0 },
  // the opening's harbor (sim harbor.ts; &at=harbor), played from one of its moments on; &shotTicks= or window.__advance
  'harbor-up': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, harbor: 'up', ticks: 0 },
  'harbor-stair': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, harbor: 'stair', ticks: 0 },
  // both hauling the store's doors to by hand
  'harbor-haul': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, harbor: 'haul', ticks: 0 },
  'harbor-calm': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.75, harbor: 'calm', ticks: 0 },
  'harbor-crack': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, harbor: 'crack', ticks: 0 },
  'harbor-over': { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, harbor: 'over', ticks: 0 },
  // the look round from the stair, and stood still at the broken causeway, on ice half-way over, on the wet rock, before the lighthouse, and by the iced road; and the lighthouse's: a wave over the rock, somebody wet struck and somebody dry (from 0.45 s before), Fire and spray on its crystal, Water on it, dark, and mended; then the last fight: floes going by the crossing, a soaked pack landing, Lightning in it, Cold on it, the brute's landing, the road clear, and Fire on the brute's floe
  ...Object.fromEntries((['look', 'gap', 'crossing', 'saddle', 'arch', 'road', 'wave', 'thrown', 'stung', 'flare', 'falter', 'flash', 'dark', 'lightning', 'floes', 'pack', 'bolt', 'held', 'brute', 'clear', 'braced', 'over-ice', 'melts'] as const).map((harbor) => [`harbor-${harbor}`, { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.5, harbor, ticks: 0 }])),
  quarry: { room: 'opening', wiz: [[0, 0], [0, 0]], gob: [], face: 0.6, quarry: true, ticks: 0 },
  // the grey ice room (sim ice.ts), played by stageIce; &shotTicks= or window.__advance
  'ice-quay': { room: 'ice', wiz: [], gob: [], ice: 'quay', ticks: 300 },
  'ice-store': { room: 'ice', wiz: [], gob: [], ice: 'store', ticks: 300 },
  'ice-swim': { room: 'ice', wiz: [], gob: [], ice: 'swim', ticks: 300 },
  'ice-cross': { room: 'ice', wiz: [], gob: [], ice: 'cross', ticks: 150 },
  // the court with its ring off its track (sim court-ring.ts; &at=court), played by stageRing; &shotTicks= or window.__advance runs it on
  ...Object.fromEntries((['arrive', 'works', 'ajar', 'shove', 'one', 'glance', 'three', 'arcane', ...FIGHT_MOMENTS] as const).map((ring) => [`ring-${ring}`, { room: 'opening', wiz: [], gob: [], ring, ticks: 0 }])),
  // the way back to the graduation court (sim homecoming.ts; &at=end), walked by stageHome; &shotTicks= or window.__advance runs it on
  ...Object.fromEntries((['road', 'passage', 'court', 'lantern', 'letter'] as const).map((home) => [`home-${home}`, { room: 'opening', wiz: [], gob: [], home, ticks: 0 }])),
  // the dead and the sun cult (sim foes.ts): the row, or &at=cult and &at=dead; nobody does anything, &shotTicks= runs it on
  'foes-fall': { room: 'foes', wiz: [[31, 20.5], [33, 20.5]], gob: [], face: 0.75, stand: true, fells: 45, ticks: 80 },
  'foes-wall': { room: 'foes', wiz: [[31, 20.5], [31.6, 21.2]], gob: [], face: 0.75, casts: [{ spell: 'shield+earth/area;x/wait', at: [31, 20.5], lag: 50 }], ticks: 170 },
  'foes-life': { room: 'foes', wiz: [[26, 20.5], [37, 19.5]], gob: [], face: 0.75, casts: [{ spell: 'x/wait', at: [31, 14] }, { spell: 'life+life/self', at: [37, 19.5] }], ticks: 110 },
  foes: { room: 'foes', wiz: [[31, 20.5], [33, 20.5]], gob: [], face: 0.75, stand: true, ticks: 20 },
  // the toll gate in three lengths (sim lengths.ts): coming up to it, or &at=standard and &at=long; `lengths-on` near enough to be seen, so it begins
  // the barrow in plain blocks (sim barrow.ts): its first chamber, or &at=gallery and &at=hall; each fight as it begins; the view from its middle
  // Vidar and his class in the mine (shots-class.ts), `ticks` on
  'class-mill': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'waterclass', ticks: 150 }, // (only on a land)
  'class-dairy': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'coldclass', ticks: 150 }, // (only on a land)
  'class-cliff': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'cliff', ticks: 240 }, // (only on a land)
  'class-overlook': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'overlook', ticks: 60 }, // (only on a land)
  'class-solfrid': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'solfrid', ticks: 150 }, // (only on a land)
  'class-poles': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'poles', ticks: 150 }, // (only on a land)
  'class-home': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'vidar-home-0', ticks: 150 }, // (only on a land)
  'class-place': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'place', ticks: 30 },
  'class-saws': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'saws', ticks: 40 },
  'class-water': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'water', ticks: 22 },
  'class-cold': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'cold', ticks: 22 },
  'class-earth': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'earth', ticks: 30 },
  'class-himself': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'himself', ticks: 50 },
  'class-village': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'slides', ticks: 110 },
  'class-slides': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'slides', ticks: 235 },
  'class-prepared': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'prepared', ticks: 60 },
  'class-worn': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'worn', ticks: 2 },
  'class-broken': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'broken', ticks: 10 },
  'class-runs': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'runs', ticks: 120 },
  'class-rocks': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'rocks', ticks: 60 },
  'class-chalk': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'chalk', ticks: 90 },
  'class-glow': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'glow', ticks: 80 },
  'class-blast': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'blast', ticks: 8 },
  'class-spent': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'spent', ticks: 90 },
  'class-end': { room: 'class', wiz: [[41, 52.5], [51.5, 51.5]], gob: [], klass: 'end', ticks: 150 },
  // the high priest in his light (shots-sun.ts), `ticks` on
  'sun-place': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'place', ticks: 30 },
  'sun-lit': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'lit', ticks: 120 },
  'sun-light': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'light', ticks: 90 },
  'sun-mark': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'mark', ticks: 30 },
  'sun-broken': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'broken', ticks: 50 },
  'sun-hood': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'hood', ticks: 22 },
  'sun-down': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'down', ticks: 110 },
  'sun-edge': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'edge', ticks: 60 },
  'sun-warns': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'warns', ticks: 50 },
  'sun-holds': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'holds', ticks: 90 },
  'sun-kneels': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'kneels', ticks: 130 },
  'sun-lid': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'lid', ticks: 110 },
  'sun-shut': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'shut', ticks: 30 },
  // (only on the story's land)
  'sun-arvid': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'arvid', ticks: 0 },
  'sun-spade': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'spade', ticks: 0 },
  'sun-wagon': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'wagon', ticks: 0 },
  'sun-pond': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'pond', ticks: 0 },
  'sun-ragna': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'ragna', ticks: 0 },
  'sun-ends': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'ends', ticks: 0 },
  'sun-calls': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'calls', ticks: 0 },
  'sun-block': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'light', ticks: 600 },
  'sun-take': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'holds', ticks: 60 },
  'sun-letter': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'letter', ticks: 0 },
  'sun-asleep': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'asleep', ticks: 0 },
  'sun-supper': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'supper', ticks: 0 },
  'sun-hill': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'hill', ticks: 0 },
  'sun-sunrise': { room: 'pit', wiz: [[40, 62], [44, 62]], gob: [], sun: 'sunrise', ticks: 0 },
  // what warns of an enemy's blow (shots-warn.ts; --also "a=shot=warn-keg&shotTicks=40&frames=30&cam=16&local=0")
  ...Object.fromEntries(WARN_KINDS.map((warn): [string, Shot] => [`warn-${warn}`, { room: 'challenge', wiz: [], gob: [], warn, ticks: 30 }])),
  // the sword, the maul and the guard by the trial's rules (shots-front.ts; --also "a=shot=front-swing&shotTicks=14&cam=10&local=0")
  ...Object.fromEntries(FRONT_MOMENTS.map((front): [string, Shot] => [`front-${front}`, { room: 'foes', wiz: [[31, 20.5], [20, 20.5]], gob: [], front, ticks: 14 }])),
  // the necromancer at the stones as he casts (shots-necromancer.ts), `ticks` on; only on a land that has him
  ...Object.fromEntries((['mends', 'fire', 'cold'] as const).map((necromancer): [string, Shot] => [`necromancer-${necromancer}`, { room: 'trip2', wiz: [[0, 0], [2, 0]], gob: [], necromancer, ticks: 80 }])),
  // the warlord's wagon before the fort (shots-sledge.ts), `ticks` on
  'war-place': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'place', ticks: 30 },
  'war-letter': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'letter', ticks: 130 },
  'war-eskil': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'eskil', ticks: 90 }, // (only on a land)
  'war-tormod': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'tormod', ticks: 60 }, // (only on a land)
  'war-straw': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'straw', ticks: 4 }, // (only on a land)
  'war-waterhole': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'waterhole', ticks: 150 }, // (only on a land)
  'war-bridge': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'bridge', ticks: 4 }, // (only on a land)
  'war-drill': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'drill', ticks: 4 }, // (only on a land)
  'war-tarn': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'tarn', ticks: 50 }, // (the same, with its ice opened)
  'war-overlook': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'overlook', ticks: 60 }, // (only on a land)
  'war-line': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'line', ticks: 200 },
  'war-top': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'top', ticks: 60 },
  'war-worn': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'worn', ticks: 60 },
  'war-slides': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'slides', ticks: 40 },
  'war-rams': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'rams', ticks: 14 },
  'war-hauled': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'hauled', ticks: 150 },
  'war-open': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'open', ticks: 40 },
  'war-wreck': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'wreck', ticks: 50 },
  'war-foot': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'foot', ticks: 60 },
  'war-winds': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'winds', ticks: 50 },
  'war-swing': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'swing', ticks: 4 },
  'war-coat': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'coat', ticks: 30 },
  'war-pours': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'pours', ticks: 34 },
  'war-throws': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'throws', ticks: 24 },
  'war-home': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'home', ticks: 200 },
  'war-pot': { room: 'sledge', wiz: [[46, 60], [50, 60]], gob: [], war: 'pot', ticks: 30 },
  // the stag at the old stones (shots-stag.ts): one moment of its fight, then `ticks` on
  // the lake (shots-lake.ts): one moment of the Landlord's fight, then `ticks` on
  'lake-calm': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'calm', ticks: 30 },
  'lake-tilt': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'tilt', ticks: 150 },
  'lake-bell': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'bell', ticks: 30 },
  'lake-wave': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'wave', ticks: 40 },
  'lake-lane': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'lane', ticks: 110 },
  'lake-bares': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'bares', ticks: 30 },
  'lake-tears': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'tears', ticks: 90 },
  'lake-bubbles': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'bubbles', ticks: 50 },
  'lake-climbs': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'climbs', ticks: 30 },
  'lake-sweeps': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'sweeps', ticks: 50 },
  'lake-slips': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'slips', ticks: 70 },
  'lake-sits': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'sits', ticks: 60 },
  'lake-runs': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'runs', ticks: 60 },
  'lake-charges': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'charges', ticks: 30 },
  'lake-beaten': { room: 'lake', wiz: [[94, 51], [98, 51]], gob: [], lake: 'beaten', ticks: 60 },
  'stag-waits': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'waits', ticks: 90 },
  'stag-runs': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'runs', ticks: 170 },
  'stag-paws': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'paws', ticks: 45 },
  'stag-charges': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'charges', ticks: 14 },
  'stag-lies': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'lies', ticks: 90 },
  'stag-dark': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'dark', ticks: 40 },
  'stag-wolves': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'wolves', ticks: 240 },
  'stag-broken': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'broken', ticks: 60 },
  'stag-kneels': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'kneels', ticks: 90 },
  'stag-home': { room: 'stag', wiz: [[40, 60], [42, 41]], gob: [], stag: 'home', ticks: 330 },
  // the ox and his bell (shots-ox.ts): led to a place along the road, then `ticks` of standing
  ...Object.fromEntries((['start', 'knee', 'tall', 'camp', 'shifts', 'loading', 'fire', 'burnt', 'field', 'well', 'wallow', 'charge', 'runner', 'road', 'farm', 'round-1', 'round-2', 'round-3', 'end', 'stone', 'gift', 'after'] as const).map((m): [string, Shot] => [`long-furrow-${m}`, { wiz: [[0, 0], [2, 1]], gob: [], furrowLand: m }])),
  'furrow-start': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], stand: true, ticks: 20 },
  'furrow-bend': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], ox: 'way-1' },
  'furrow-beside': { room: 'furrow', wiz: [[27, 84], [24, 87], [24, 81]], gob: [], ox: 'way-0' },
  'furrow-gate': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], ox: 'way-3' },
  // the fight for the yoke (shots-yoke.ts)
  'yoke-slack': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'slack', ticks: 100 },
  'yoke-taut': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'taut', ticks: 40 },
  'yoke-open': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'open', ticks: 60 },
  'yoke-tears': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'tears', ticks: 45 },
  'yoke-ferns': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'ferns', ticks: 20 },
  'yoke-hung': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'hung', ticks: 100 },
  'yoke-end': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], yoke: 'end', ticks: 260 },
  // the troll and the Cook (shots-bell.ts)
  'bell-knock': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'knock', ticks: 0 },
  'bell-comes': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'comes', ticks: 0 },
  'bell-batters': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'batters', ticks: 3 },
  'bell-ring': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'ring', ticks: 0 },
  'bell-gate': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'gate', ticks: 3 },
  'bell-falls': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'falls', ticks: 0 },
  'bell-tower': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'tower', ticks: 0 },
  'bell-down': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'down', ticks: 24 },
  'bell-empty': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'empty', ticks: 0 },
  'bell-smell': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'smell', ticks: 14 },
  'bell-bare': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'bare', ticks: 30 },
  'bell-sits': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'sits', ticks: 0 },
  'bell-shake': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'shake', ticks: 0 },
  'bell-rush': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'rush', ticks: 0 },
  'bell-swat': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'swat', ticks: 12 },
  'bell-shut': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'shut', ticks: 0 },
  // films of each move, from where it begins (with &frames=)
  'bell-film-comes': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-comes', ticks: 0 },
  'bell-film-batter': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-batter', ticks: 0 },
  'bell-film-sniff': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-sniff', ticks: 0 },
  'bell-film-sulk': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-sulk', ticks: 0 },
  'bell-film-wash': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-wash', ticks: 0 },
  'bell-film-splash': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-splash', ticks: 0 },
  'bell-film-drop': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-drop', ticks: 0 },
  'bell-film-swing': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-swing', ticks: 0 },
  'bell-film-struck': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-struck', ticks: 0 },
  'bell-film-pleads': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-pleads', ticks: 0 },
  'bell-film-take': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-take', ticks: 0 },
  'bell-film-sits': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-sits', ticks: 0 },
  'bell-film-rush': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-rush', ticks: 0 },
  'bell-film-shut': { room: 'bell', wiz: [[46, 60], [50, 60]], gob: [], bell: 'film-shut', ticks: 0 },
  // the bridge and the king's ring (shots-oath.ts)
  'oath-row': { room: 'oath', wiz: [[42, 108], [46, 108]], gob: [], oath: 'row', ticks: 10 },
  'oath-walks': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'walks', ticks: 30 },
  'oath-sword': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'sword', ticks: 0 },
  'oath-inside': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'inside', ticks: 0 },
  'oath-hands': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'hands', ticks: 42 },
  'oath-burns': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'burns', ticks: 40 },
  'oath-open': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'open', ticks: 70 },
  'oath-holds': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'holds', ticks: 14 },
  'oath-yrsa': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'yrsa', ticks: 6 },
  'oath-mark': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'mark', ticks: 6 },
  'oath-ward': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'ward', ticks: 6 },
  'oath-film': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'film', ticks: 0 },
  'oath-horn': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'horn', ticks: 75 },
  'oath-army': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'army', ticks: 30 },
  'oath-stone': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'stone', ticks: 0 },
  'oath-drum': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'drum', ticks: 0 },
  'oath-down': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'down', ticks: 6 },
  'oath-tears': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'tears', ticks: 200 },
  'oath-door': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'door', ticks: 4 },
  'oath-turns': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'turns', ticks: 4 },
  'oath-goes': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'goes', ticks: 0 },
  'oath-home': { room: 'oath', wiz: [[42, 44], [46, 44]], gob: [], oath: 'home', ticks: 150 },
  'oath-four': { room: 'oath', wiz: [[42, 44], [46, 44], [40, 46], [48, 46]], gob: [], oath: 'walks', ticks: 30 },
  'furrow-yard': { room: 'furrow', wiz: [[27, 84], [24, 87]], gob: [], ox: 'way-4', ticks: 60 },
  barrow: { room: 'barrow', wiz: [[12, 34], [14, 34.5]], gob: [], face: 0.75, stand: true, ticks: 20 },
  // the hall of doors (sim lobby.ts): where everybody begins, on a door's step, at the great one turned by the book, among the dummies and by the table
  lobby: { room: 'lobby', wiz: [[33.8, 19.2]], gob: [], face: 0.75, stand: true, ticks: 20 },
  'lobby-door': { room: 'lobby', wiz: [[26, 10]], gob: [], face: 0.75, stand: true, ticks: 60 },
  'lobby-great': { room: 'lobby', wiz: [[35, 10.6], [37, 11]], gob: [], face: 0.75, stand: true, book: true, ticks: 60 },
  'lobby-dummies': { room: 'lobby', wiz: [[47, 26], [46, 32]], gob: [], face: 0, stand: true, ticks: 20 },
  'lobby-cast': { room: 'lobby', wiz: [[47, 26]], gob: [], face: 0, spell: 'fire+fire+fire/force', at: [57, 26], ticks: 50 },
  'lobby-blast': { room: 'lobby', wiz: [[57.5, 31]], gob: [], face: 0.75, spell: 'cold+cold+arcane/area', at: [57, 26], ticks: 30 },
  'lobby-table': { room: 'lobby', wiz: [[16, 26], [14, 21]], gob: [], face: 0.5, stand: true, ticks: 20 },
  'barrow-gallery': { room: 'barrow', wiz: [[45, 32], [43, 33.5]], gob: [], face: 0.6, stand: true, ticks: 20 },
  'barrow-fire': { room: 'barrow', wiz: [[45, 17], [42, 18]], gob: [], face: 0.75, casts: [{ spell: 'fire+fire+fire/force', at: [43, 10] }, { spell: 'x/wait', at: [43, 10] }], ticks: 50 },
  'barrow-bolt': { room: 'barrow', wiz: [[45, 17], [42, 18]], gob: [], face: 0.75, casts: [{ spell: 'lightning+lightning+lightning/area', at: [43, 10] }, { spell: 'arcane+arcane/force', at: [38, 10] }], ticks: 50 },
  // spells by night in the wilds: with &local=0&hour=7&kitnear=222,56,322,146&groundbake=0
  'dark-none': { room: 'trip3', wiz: [[608.1, 345.9], [606.1, 347.0]], gob: [[607, 334], [609, 333], [610.5, 335], [605.5, 335.5]], face: 0.75, casts: [{ spell: 'x/wait', at: [608, 336] }, { spell: 'x/wait', at: [606, 336] }], ticks: 70 },
  'dark-fire': { room: 'trip3', wiz: [[608.1, 345.9], [606.1, 347.0]], gob: [[607, 334], [609, 333], [610.5, 335], [605.5, 335.5]], face: 0.75, casts: [{ spell: 'fire+fire+fire/force', at: [608, 336] }, { spell: 'x/wait', at: [606, 336] }], ticks: 70 },
  'dark-bolt': { room: 'trip3', wiz: [[608.1, 345.9], [606.1, 347.0]], gob: [[607, 334], [609, 333], [610.5, 335], [605.5, 335.5]], face: 0.75, casts: [{ spell: 'lightning+lightning+lightning/force', at: [608, 336] }, { spell: 'x/wait', at: [606, 336] }], ticks: 60 },
  // a floating light, alone and with a friend's spell passing through it: with the same query, and mood=day for the day
  'light-plain': { room: 'trip3', wiz: [[608.1, 345.9], [603.6, 343.5]], gob: [[607, 332], [610.5, 333]], face: 0.75, casts: [{ spell: 'sigil/force', at: [613, 338.5] }, { spell: 'x/wait', at: [613, 338.5] }], ticks: 80 },
  'light-life': { room: 'trip3', wiz: [[608.1, 345.9], [603.6, 343.5]], gob: [[607, 332], [610.5, 333]], face: 0.75, casts: [{ spell: 'sigil/force', at: [613, 338.5] }, { spell: 'life+life/force', at: [613, 338.5] }], ticks: 80 },
  'light-fire': { room: 'trip3', wiz: [[608.1, 345.9], [603.6, 343.5]], gob: [[607, 332], [610.5, 333]], face: 0.75, casts: [{ spell: 'sigil/force', at: [608, 340.5] }, { spell: 'fire+fire/force', at: [608, 340.5] }], ticks: 80 },
  // on the way into the gallery, and into the hall: what is seen of them from outside
  'barrow-into': { room: 'barrow', wiz: [[19, 31], [17.5, 32]], gob: [], face: 0, stand: true, ticks: 50 },
  'barrow-into-hall': { room: 'barrow', wiz: [[52, 27.5], [50, 28.5]], gob: [], face: 0.75, stand: true, ticks: 50 },
  'barrow-tomb': { room: 'barrow', wiz: [[59.5, 31], [59.5, 33]], gob: [], face: 0, stand: true, ticks: 20 },
  'barrow-hall': { room: 'barrow', wiz: [[45, 17], [42, 18]], gob: [], face: 0.75, stand: true, ticks: 20 },
  lengths: { room: 'lengths', wiz: [[465.5, 286]], gob: [], face: 0.25, stand: true, ticks: 20 },
  'lengths-on': { room: 'lengths', wiz: [[466, 295], [463, 294]], gob: [], face: 0.25, stand: true, ticks: 20 },
  // goblins that hold magic (sim portals.ts), played by stageMagic; &shotTicks= runs it on, or window.__advance
  // a night camp on a generated road (stageNight): as one asks the other; just set up; everything set and supper on, about to sleep; woken with
  // the bells set, on watch behind a snare, and with nothing set; and the morning after
  'night-ask': { room: 'trip4', wiz: [], gob: [], night: 'ask' }, 'night-lit': { room: 'trip4', wiz: [], gob: [], night: 'lit' }, 'night-set': { room: 'trip4', wiz: [], gob: [], night: 'set' },
  'night-bells': { room: 'trip4', wiz: [], gob: [], night: 'bells' }, 'night-watch': { room: 'trip4', wiz: [], gob: [], night: 'watch' }, 'night-open': { room: 'trip4', wiz: [], gob: [], night: 'open' },
  'night-hold': { room: 'trip4', wiz: [], gob: [], night: 'hold' }, 'night-trap': { room: 'trip4', wiz: [], gob: [], night: 'trap' }, 'night-draw': { room: 'trip4', wiz: [], gob: [], night: 'draw' }, 'night-take': { room: 'trip4', wiz: [], gob: [], night: 'take' }, 'night-sit': { room: 'trip4', wiz: [], gob: [], night: 'sit' }, 'night-morning': { room: 'trip4', wiz: [], gob: [], night: 'morning' },
  merchant: { room: 'trip4', wiz: [[395.5, 360.2], [398.8, 360.8]], gob: [], face: 0.75, stand: true, ticks: 40 },   // by a travelling merchant's wagon (sim merchant.ts)
  shades: { room: 'trip', wiz: [[378.5, 80], [381, 81]], gob: [], shades: true, ticks: 60 },   // shades in the shadow town, coming at two wizards beside its light
  mates: { room: 'trip3', wiz: [[608.1, 345.9], [604.6, 347.4], [566, 338], [622, 384]], gob: [[602.5, 338], [606, 336.5], [611, 337.5], [614.5, 340.5], [600, 341]], face: 0.75, stand: true, ticks: 8 },   // two friends in view and two off screen, for their marks and (with tired=) the tired edges; kitnear=222,56,322,146 loads it fast
  trip: { room: 'trip', wiz: [], gob: [], stand: true },   // the road through generated land as it starts (sim trip.ts)
  trip3: { room: 'trip3', wiz: [[608.1, 345.9], [606.1, 347.0]], gob: [], stand: true }, trip4: { room: 'trip4', wiz: [[480.0, 63.9], [482.0, 65.0]], gob: [], stand: true }, land: { room: 'trip2', wiz: [[536.6, 160.5], [534.4, 161.8]], gob: [], stand: true },   // two more roads near their starts, and a ring of stones beside a third for the unknown land: their cards in the lobby
  wilds: { room: 'wilds', wiz: [], gob: [] },   // the generated goblin camp as it starts (sim wilds.ts)
  'magic-glass': { room: 'portals', wiz: [], gob: [], magic: 'glass' },
  'magic-crack': { room: 'portals', wiz: [], gob: [], magic: 'crack' },
  'magic-burst': { room: 'portals', wiz: [], gob: [], magic: 'burst', ticks: 10 },
  'magic-rip': { room: 'portals', wiz: [], gob: [], magic: 'rip', ticks: 70 },
  'magic-open': { room: 'portals', wiz: [], gob: [], magic: 'open' },
  'magic-held': { room: 'portals', wiz: [], gob: [], magic: 'held' },
  'magic-shut': { room: 'portals', wiz: [], gob: [], magic: 'shut', ticks: 9 },
  'magic-left': { room: 'portals', wiz: [], gob: [], magic: 'left', ticks: 90 },
  // the goblins who cast (sim casters.ts), each as he begins; and one whom Arcane has just undone
  ...Object.fromEntries((['fire', 'cold', 'life', 'shield', 'undone'] as const).map((magic) => [`magic-${magic}`, { room: 'portals', wiz: [], gob: [], magic, ticks: magic === 'undone' ? 12 : 45 }])),
  // the battery's end, moment by moment: &shotTicks= or window.__advance to where you want it
  'battery-end': { room: 'opening', wiz: [[600, 91], [582, 91], [614, 91], [632, 91]], gob: [], face: 0.75, ending: true, ticks: 0 },
  'battery-end-one': { room: 'opening', wiz: [[600, 91]], gob: [], face: 0.75, ending: true, ticks: 0 },
  'district-court': { room: 'district', wiz: [[310, 310], [314, 311]], gob: [], face: 0.75 },
  'district-gorge': { room: 'district', wiz: [[520, 108], [524, 109]], gob: [], face: 0.75 },
  'district-cliff': { room: 'district', wiz: [[70, 258], [74, 259]], gob: [], face: 0.75 },
  // the pull-out test's lookouts (view3d/lookout.ts, with &lookout=3): the court's overlook bay above the plaza, and the grey
  // walk's three (the last bend above the infirmary, the harbor stair's head, the ward line's back gate)
  'lookout-plaza': { wiz: [[153, 77], [155, 77.8]], gob: [], face: 0.75 },
  'lookout-infirmary': { room: 'district', wiz: [[570, 244], [572, 244.8]], gob: [], face: 0.75 },
  'lookout-harbor': { room: 'district', wiz: [[162, 291], [164, 291.8]], gob: [], face: 0.75 },
  'lookout-ward': { room: 'district', wiz: [[310, 144], [312, 144.8]], gob: [], face: 0.25 },
  // the infirmary's lawn by the beds (the grass: kit-ground.ts), one wizard standing on it
  // a Blink over the lawn past three goblins, run by the body (view3d/dash.ts); dash-stone: on the plaza; dash-wall: through a rock wall, so it vanishes and comes back (a film from its first tick)
  'dash-lawn': { room: 'survive', wiz: [[97, 72]], gob: [[103.5, 70.6], [106, 73.2], [109, 69.6]], face: 0, spell: 'shield/tap', at: [113, 71], ticks: 14, hold: true },
  'dash-stone': { wiz: [[137, 135.5]], gob: [[143.5, 134.4], [146, 136.6]], face: 0, spell: 'shield/tap', at: [153, 134.5], ticks: 14, hold: true },
  'dash-wall': { wiz: [[137, 135.5]], gob: [], face: 0, spell: 'shield/tap', at: [153, 134.5], wall: [145, 131.5, 145, 138.5], ticks: 14, hold: true },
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
  // four warded wizards in a fight: Fire, Water + Arcane, Fire + Lightning + Arcane, Life (view3d/fx/ward.ts)
  'ward-fight': {
    wiz: [[141.5, 134], [145.5, 136.5], [150, 134], [146, 131.5]], gob: [[139, 129], [142, 128], [146, 126.5], [149, 128], [152.5, 129.5], [138, 132], [154, 133], [144, 126.5]], face: 0.75, ticks: 190,
    casts: [{ spell: 'shield+fire+fire/self;fire+fire/force', at: [140, 129] }, { spell: 'shield+water+arcane/self;cold+cold/force', at: [145, 129] }, { spell: 'shield+fire+lightning+arcane/self;lightning+lightning/force', at: [152, 129] }, { spell: 'shield+life/self;x/strike', at: [146, 128] }],
  },
  // a Fire ward by a storehouse door in the opening's own light, on the lawn and the warm paving (view3d/fx/ward-arc.ts, world/building/openings.ts)
  'fire-ward': { room: 'opening', wiz: [[486, 235], [489.5, 237]], gob: [], face: 0.75, casts: [{ spell: 'shield+fire/self', at: [486, 235] }, { spell: 'shield+fire/self', at: [489.5, 237] }], ticks: 150 },
  // Life wards side by side: one rune, healed into by a friend's beam as it steps on; two runes; Life + Fire (the gold rim and the extra health, view3d/hud-marks.ts)
  'ward-life': {
    wiz: [[143, 133], [147, 133], [151, 133], [143, 137]], gob: [], face: 0.75, ticks: 60,
    casts: [{ spell: 'shield+life/self;x/wait', at: [143, 129] }, { spell: 'shield+life+life/self;x/wait', at: [147, 129] }, { spell: 'shield+life+fire/self;x/wait', at: [151, 129] }, { spell: 'life+life/force', at: [143, 133], lag: 40 }],
  },
  // a wizard in a steam cloud on the plaza, goblins outside it with nobody to go for (the "?" over them, view3d/hud-marks.ts)
  steam: { wiz: [[145, 137], [163, 139]], gob: [[137, 134], [139, 131.5], [152.5, 133], [153, 137.5]], face: 0.75, spell: 'water+fire/place', at: [145, 137], ticks: 75 },
  // the same with the Steam veil worn (Sigil + Water + Fire on yourself): the cloud goes where the wizard goes
  steamveil: { wiz: [[145, 137], [163, 139]], gob: [[137, 134], [139, 131.5], [152.5, 133], [153, 137.5]], face: 0.75, spell: 'sigil+water+fire/self', at: [145, 137], ticks: 90 },
  // a rock ring raised on yourself (Shield + Earth, on the caster), for the self-ring radius look check
  selfring: { wiz: [[145, 135], [156, 139]], gob: [], face: 0.75, spell: 'shield+earth/area', at: [145, 135], ticks: 40 },
  ally: { wiz: [[145, 134.5], [150.5, 134]], gob: [[142.5, 130], [147.5, 129.5], [145, 127.5]], ally: [[145, 130]], face: 0.75, spell: 'life+life/force', at: [145, 130], ticks: 80 },
  // whom a queued ward or buff would land on (view3d/fx/standins.ts wearerMark): a soldier among goblins, and a friend
  'mark-soldier': { wiz: [[145, 135], [156, 134]], gob: [[142.5, 129], [147.8, 128.8]], ally: [[146, 131.5]], face: 0.75, queue: 'shield+fire', at: [146, 131.5], hud: true },
  'mark-friend': { wiz: [[145, 135], [147.5, 131.5]], gob: [[142.5, 128], [147.8, 127.5]], face: 0.75, queue: 'sigil', at: [147.5, 131.5] },
  // soldiers wearing what four wizards gave them: a plain ward, a Cold ward, stone armour, Regeneration; and Haste on one who runs at goblins
  'ally-worn': { wiz: [[141, 136], [144, 136], [147, 136], [150, 136]], gob: [], ally: [[141, 132], [144, 132], [147, 132], [150, 132]], face: 0.75, ticks: 90, casts: [{ spell: 'shield/self;x/wait', at: [141, 132], on: 0 }, { spell: 'shield+cold/self;x/wait', at: [144, 132], on: 1 }, { spell: 'shield+earth/self;x/wait', at: [147, 132], on: 2 }, { spell: 'sigil+life/self;x/wait', at: [150, 132], on: 3 }] },
  'ally-haste': { wiz: [[145, 136], [190, 136]], gob: [[136, 130], [135, 131]], ally: [[146, 133]], face: 0.75, ticks: 75, casts: [{ spell: 'sigil/self;x/wait', at: [146, 133], on: 0 }] },
  // the ally fight above with a fourth goblin and no heal on him (the wizard heals itself: a cast gives the shot its __advance), for filming his
  // blows, flinches and fall (scripts/ally-film.mjs)
  'ally-fight': { wiz: [[145, 136], [180, 140]], gob: [[142.5, 130], [147.5, 129.5], [145, 127.5], [143, 127.8]], ally: [[145, 130]], face: 0.75, spell: 'life/self', at: [145, 136], ticks: 1 },
  // a three-rune Frost ring among goblins on the plaza, just after it went off (with ?clip=1, a film: scripts/cold3d-clips.mjs)
  // five runes on the opening's road: a ring's reach, and a rock held at its charge, whose mark on the ground is its splash (&shotTicks= or window.__advance)
  'big-ring': { room: 'opening', wiz: [[572, 262], [579, 270]], gob: [[568, 258], [577, 259], [571, 267], [565, 263], [578.5, 265], [572, 254.5]], face: 0.75, spell: 'fire+fire+fire+fire+fire/area', at: [572, 262], ticks: 60, hold: true },
  'big-rock': { room: 'opening', wiz: [[566, 266], [560, 270]], gob: [[568, 258], [577, 259], [578.5, 265], [572, 254.5]], face: 0.9, spell: 'earth+earth+earth+earth+earth/force', at: [577, 259], ticks: 90, hold: true },
  cold: { wiz: [[145, 135], [156, 139]], gob: [[140.5, 131], [145, 130], [149.5, 131.5], [142, 138.5], [149, 138]], face: 0.75, spell: 'cold+cold+cold/area', at: [145, 135], ticks: 36 },
};

/** The ?shot= scene asked for, if any (undefined for a name it doesn't know). */
/** A shot by its name; a dealt land's own id (lands.ts) is that land as it starts. */
export function shotNamed(name: string): Shot | undefined {
  const [land, on] = name.split(':'); // (landb166bef1:war-line is that still on that land)
  const part = on?.startsWith('oath-') && OATH_PARTS.find((p) => `oath-${p}` === on);
  if (part && isLand(land)) return { room: land as Shot['room'], wiz: [], gob: [], stand: true, oathLand: part };
  const bell = on?.startsWith('bell-') && BELL_PARTS.find((p) => `bell-${p}` === on);
  if (bell && isLand(land)) return { room: land as Shot['room'], wiz: [], gob: [], stand: true, bellLand: bell };
  if (on && isLand(land) && SHOTS[on]) return { ...SHOTS[on], room: land as Shot['room'] };
  return SHOTS[name] ?? (isLand(name) ? { room: name as Shot['room'], wiz: [], gob: [], stand: true } : undefined);
}

/**
 * The HUD shot's state after its cast: the goblins back where they stood (scene u, in spawn order), seat 0 done casting,
 * hurt, burning and queueing Water + Cold, the east goblin chilled.
 */
function hudShot(w: World, gob: [number, number][]): void {
  const b = w.bodies, s = w.seats;
  b.hp[0] = b.maxHp[0] * 0.55; b.burn[0] = 120; b.burnPool[0] = 18;
  // the casting styles' bars: Concentration spent, a conjured weapon and an aura held, one Binding coming back
  s.conc[0] = 62; s.weapon[0] = elementId('fire'); s.weaponUses[0] = 4; s.aura[0] = 600; s.bindCool[0] = 150; s.bindHeld[0] = 2;
  // the rune keys: none, a part of the first, some with the next on its way, full
  for (const [el, v] of [['water', 2.4], ['life', 0.6], ['cold', 4], ['lightning', 1.7], ['arcane', 0.25], ['fire', 3.5]] as const) s.runes[elementId(el) - 1] = v;
  s.phase[0] = PHASE.idle; s.queue[0] = elementId('water'); s.queue[1] = elementId('cold'); s.queueLen[0] = 2;
  // `hudRunes=wait`: a queued Fire waits for its rune, so Fire takes all the regen; `hudRunes=rich`: the place feeds Cold and Life;
  // `hudRunes=sigil`: a queued Sigil waits for a Binding, two of which are cooling; `hudRunes=one`: the only Sigil is in use;
  // `hudRunes=more`: 5 ticks on, half as much health again on top (step it on: &frames=2&step=30)
  const runes = opt('hudRunes');
  if (runes === 'wait') { s.runes[elementId('fire') - 1] = 0.6; s.queue[1] = elementId('fire'); s.owe[1] = 1; }
  if (runes === 'sigil') {
    s.weapon[0] = 0; s.bindCool[1] = 60; s.bindHeld[0] = 3; s.queue[0] = EL.sigil; s.queue[1] = EL.fire;
    for (const [k, x] of [[0, -5], [1, 5]] as const) { w.devices.type[k] = DEVICE.glyph; w.devices.owner[k] = 0; w.devices.x[k] = b.x[0] + x; w.devices.y[k] = b.y[0]; w.devices.els[k * N_EL + EL.fire - 1] = 1; w.devices.life[k] = 600; w.devices.charges[k] = 3; }
  }
  if (runes === 'one') { s.weapon[0] = 0; s.bindCool[0] = 0; s.bindHeld[0] = 1; w.cheats.runes[EL.sigil - 1] = -4; }
  if (runes === 'more') { const from = w.clock[0] + 5; w.mode = { ...w.mode, extraLife: () => (w.clock[0] > from ? 0.5 : 0) }; }
  if (runes === 'rich') { s.runes[elementId('cold') - 1] = 2.5; w.mode = { ...w.mode, feeds: (_w, _i, id) => (id === elementId('cold') || id === elementId('life') ? 0.5 : 0) }; }
  let k = 0;
  for (let i = MAX_SEATS; i < b.kind.length && k < gob.length; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    b.x[i] = simX(gob[k][0]); b.y[i] = simY(gob[k][1]); k++;
    if (b.x[i] > simX(148)) { b.chill[i] = 0.6; b.hp[i] = Math.min(b.hp[i], b.maxHp[i] * 0.7); }
  }
}

/** The HUD shot with a ward and buffs on seat 0: its own Haste and nearly spent Regeneration, seat 1's Fire aura, and a turret in the third Binding. */
function buffShot(w: World): void {
  const s = w.seats, dv = w.devices, full = T(STRUCT.auraTime), at = [0, MAX_SEATS, 2 * MAX_SEATS];
  s.weapon[0] = 0; s.bindCool[0] = 0; s.bindHeld[0] = 3; s.queueLen[0] = 0;
  s.ward[0] = WARD.ward; s.wardBy[0] = 0; s.wardHp[0] = s.wardMax[0] = 60; s.wardEls[EL.cold - 1] = 1;
  ([[0, 0.7, 0], [0, 0.15, EL.life], [1, 0.45, EL.fire]] as const).forEach(([by, left, el], n) => {
    const k = at[n];
    s.auraEls.fill(0, k * N_EL, (k + 1) * N_EL);
    s.aura[k] = Math.round(full * left); s.auraBy[k] = by;
    if (el) s.auraEls[k * N_EL + el - 1] = 1;
  });
  dv.type[0] = DEVICE.turret; dv.owner[0] = 0; dv.x[0] = w.bodies.x[0] - 4; dv.y[0] = w.bodies.y[0] - 3; dv.els[EL.fire - 1] = 1; dv.life[0] = dv.timer[0] = 600;
}

/** The lesson's stills: two wizards taken through it, step by step, to the moment asked for. */
function stageLesson(world: World, view: View3D, moment: LessonMoment): void {
  const b = world.bodies, s = world.seats, d = world.drum!, [cx, cy] = drumAt(world), at = LESSON_MOMENTS.indexOf(moment);
  const tick = (by: (i: number) => Partial<PlayerInput> = () => ({})) => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, (_, i) => ({ ...NO_INPUT, moveX: i < 2 && world.clock[0] & 1 ? 1 : 0, ...(i < 2 ? by(i) : {}) }))); view.afterStep(world); };
  const until = (there: () => boolean, by?: (i: number) => Partial<PlayerInput>) => { for (let k = 0; k < 3000 && !there(); k++) tick(by); };
  const run = (sec: number) => { for (let k = 0; k < T(sec); k++) tick(); };
  const put = (i: number, x: number, y: number, tx: number, ty: number) => { b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = Math.atan2(ty - y, tx - x) / (2 * Math.PI); };
  const aim = (i: number, x: number, y: number) => { const q = quantize({ ...NO_INPUT, aimX: (x - b.x[i]) / AIM_UNIT, aimY: (y - b.y[i]) / AIM_UNIT }); return { aimX: q.aimX, aimY: q.aimY }; };
  put(0, cx - 0.6, cy + 8.2, cx, cy); put(1, cx - 2.4, cy + 9, cx, cy);
  until(() => lineBegun(world, 'dangerous')); run(1.5);
  if (moment === 'blade') return;
  if (moment === 'bound') { // the one Binding is in a snare on the floor
    let k = 0;
    until(() => freeBindings(world, 0) < 1, (i) => (i ? {} : { aimX: 120, press0: k++ ? 0 : EL.sigil, buttons: k > 2 && k < 9 ? BTN.area : 0 }));
    run(1); return;
  }
  for (let i = 0; i < 2; i++) { s.weapon[i] = EL.sigil; s.weaponUses[i] = 30; }
  until(() => lineBegun(world, 'hitOne')); run(1);
  if (moment === 'strike') return;
  d.did[0] |= DID.strike; d.did[1] |= DID.strike;
  until(() => world.bout!.state[BS.phase] === BOUT_PHASE.spin); run(YARD_LESSON.wind + YARD_LESSON.spin * 0.45);
  if (moment === 'show') return;
  run(1.5);
  // the pair nearest the way in, felled from just outside the ring; the other wizard has had theirs
  const arm = [0, 1, 2, 3].sort((p, q) => mid(q)[1] - mid(p)[1])[0];
  function mid(k: number): [number, number] { const [x0, y0] = strawPos(world, k * 2, d.arm[DA.angle]), [x1, y1] = strawPos(world, k * 2 + 1, d.arm[DA.angle]); return [(x0 + x1) / 2, (y0 + y1) / 2]; }
  const [mx, my] = mid(arm), out = 7.3 / DRUM.ring;
  put(0, cx + (mx - cx) * out, cy + (my - cy) * out, mx, my);
  d.did[1] |= DID.fold;
  if (moment === 'sweep') { run(0.2); return; }
  let k = 0;
  until(() => d.state[DS.phase] === DRUM_PHASE.breaking, (i) => (i ? {} : { ...aim(0, mx, my), buttons: k++ % 60 < 2 ? BTN.area : 0 }));
  if (moment === 'breaks') return;
  until(() => d.state[DS.phase] === DRUM_PHASE.wild); run(0.6);
  put(0, cx - 0.8, cy + 2.6, cx, cy);
  run(0.2);
  if (moment === 'wild') return;
  let held = 0;
  until(() => d.state[DS.cracks] > 0, () => ({ ...aim(0, cx, cy), buttons: held++ % 90 < 75 ? BTN.force : 0 }));
  if (moment === 'crack') { run(0.3); return; }
  d.state[DS.bursts] = 1; d.state[DS.shudder] = 0; d.state[DS.cracked] = 0; d.state[DS.need] = 2;
  until(() => d.state[DS.phase] === DRUM_PHASE.split, (i) => { put(i, cx + (i ? 1.6 : -0.8), cy + 2.6, cx, cy); return { ...aim(i, cx, cy), buttons: held++ % 180 < 150 ? BTN.force : 0 }; });
  run(0.8);
  if (moment === 'stopped') return;
  const her = world.bout!.state[BS.her], [hx, hy] = [b.x[her], b.y[her]];
  put(0, hx - 2.4, hy + 0.8, hx, hy); put(1, cx - 1, cy + 9, hx, hy);
  until(() => world.bout!.state[BS.phase] === BOUT_PHASE.raise); run(1.2);
  if (moment === 'raise') return;
  until(() => world.bout!.state[BS.phase] === BOUT_PHASE.swing); run(0.25);
  if (moment === 'fall') return;
  put(0, cx + 0.4, cy + 9, cx + 5, cy + 9); put(1, cx - 1.2, cy + 10, cx + 5, cy + 9);
  until(() => orderlyPlace(world).knelt > 1);
  if (at <= LESSON_MOMENTS.indexOf('kneel')) return;
  d.state[DS.split] = T(YARD_LESSON.longest);
  until(() => lampSpent(world) > ORDERLY.flicker + ORDERLY.dying + 0.3);
  if (moment === 'over') run(DRUM.over);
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

/** Survive played by bots that can't die, to a moment of its first wave. */
function stageRun(world: World, view: View3D, to: NonNullable<Shot['run']>, ticks: number): void {
  const phase = { lull: PHASE_ENC.lull, fight: PHASE_ENC.wave, altars: PHASE_ENC.pick, apart: PHASE_ENC.wave, over: PHASE_ENC.wave }[to];
  const seats = Array.from({ length: MAX_SEATS }, (_, s) => s), mem = seats.map(() => newBotMemory());
  const tick = (drawn: boolean) => {
    const inputs = seats.map((s) => { if (world.bodies.kind[s] !== KIND.wizard) return NO_INPUT; devHeal(world, s); return botInput(world, s, mem[s]); });
    if (drawn) view.beforeStep(world);
    step(world, inputs);
    if (drawn) view.afterStep(world);
  };
  for (let k = 0; (world.enc.state[0] !== phase || !world.enc.total.some((n) => n > 0)) && k < T(180); k++) tick(false);
  // (put before what there is to see: the pick's altars, the first portal)
  const r = world.run!, e = world.enc, p = e.total.findIndex((n) => n > 0);
  const [x, y] = to === 'altars' ? [r.ax[1], r.ay[1] + 3.5] : [e.px[p], e.py[p] + 4];
  if (to === 'apart' || to === 'over') {
    const took = [[PU.pyre, 0], [PU.wellspring, 0], [PU.pyre, 0], [PU.quickstep, 0], [PU.deepEl, EL.fire], [PU.clockwork, 0]];
    took.forEach(([pu, el], k) => { const s = k % 2, at = s * PICK_LOG + r.logN[s]++; r.log[at] = pu; r.logEl[at] = el; });
  }
  if (to === 'over') { e.state[0] = PHASE_ENC.over; r.state[1] = 6; r.state[4] = 7; }
  if (to === 'apart') { world.bodies.x[1] = world.bodies.x[0] + 60; }
  else if (to !== 'fight') seats.forEach((s) => { if (world.bodies.kind[s] === KIND.wizard) { world.bodies.x[s] = x + s * 2 - 1; world.bodies.y[s] = y; } });
  for (let k = 0; k < ticks; k++) tick(k > ticks - T(1.5));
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
  const at = benchAt(world)!, b = world.bodies;
  for (let i = 0; i < MAX_SEATS; i++) if (world.seats.active[i]) { b.x[i] = at.x + LESSON.lamps[i + 1]; b.y[i] = at.y + LESSON.front + 0.6; b.face[i] = 0.75; }
  run(0);
  const dies = { lit: 0.5, surge: LESSON.burst - 0.25, burst: LESSON.burst + 0.12, birds: LESSON.burst + 0.9, dead: LESSON.dies + 1, run: LESSON.dies + LESSON.run + 1.6 };
  run(dies[moment]);
}

/** Following: the lamps burst (or the drum stopped) and the world run on. */
function stageLead(world: World, view: View3D, moment: NonNullable<Shot['lead']>, ticks: number): void {
  if (moment === 'guard') world.teach!.state[TS.phase] = LESSON_PHASE.dead;
  else { const d = world.drum!.state; d[DS.entered] = 1; d[DS.phase] = DRUM_PHASE.done; d[DS.t] = T(DRUM.replay); d[DS.split] = T(DRUM.long); }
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
    run(T(DRUM.breaking) + 40);
    b.hp[0] = b.maxHp[0] * 0.3;
  }
}

/**
 * The battery's end, played: everybody takes a lotus, each group on the field falls a while after it is out, seat 0 casts
 * Fire at the crystal once the sergeant has asked, and they follow whoever leads west. Returns its next tick.
 */
function stageEnding(world: World, view: View3D, ticks: number): () => void {
  const b = world.bodies, d = world.battery!, st = world.enc.state, [wx, wy] = siteOf(world.def).well!;
  let k = 0, out = 0;
  const next = () => {
    const about: number[] = [];
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (inFight(world, i)) about.push(i);
    out = about.length ? out + 1 : 0;
    if (out > T(st[1] === BSTEP.hands ? 14 : 6)) { for (const i of about) b.kind[i] = KIND.none; out = 0; }
    const g = leadBody(world, WEST_LEAD), inputs = Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = b.maxHp[i];
      if (st[1] < BSTEP.breath) return k % 30 === 1 && d.drive[i] < 0 ? { ...NO_INPUT, buttons: BTN.use } : { ...NO_INPUT, aimY: -320 };
      const [x, y] = g >= 0 ? [b.x[g], b.y[g]] : [wx, wy], dx = x - b.x[i], dy = y - b.y[i], r = Math.hypot(dx, dy) || 1, far = g >= 0 ? 2.2 + i * 0.7 : 6;
      const go = (g >= 0 || st[1] === BSTEP.after) && r > far ? 127 : 0, cast = st[1] === BSTEP.after && d.mend[2] && i === 0 && !go ? k % 60 : -1;
      return quantize({ ...NO_INPUT, moveX: dx / r * go, moveY: dy / r * go, aimX: dx / AIM_UNIT, aimY: dy / AIM_UNIT, press0: cast === 0 ? EL.fire : 0, buttons: cast > 3 && cast < 45 ? BTN.force : 0 });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    k++;
  };
  while (k < ticks) next();
  return next;
}

/** The burning yard from beside the drum: seat 0 sprays Water at the nearest torchbearer every few seconds, seat 1 lays some on the ground at the nearest bale 7 s in, and nothing hurts either. Returns its next tick. */
function stageYardFire(world: World, view: View3D, at: boolean | 'enter' | 'won' | 'breath', ticks: number): () => void {
  const won = at === 'won' || at === 'breath';   // `breath`: beside the old soldier as the last fire goes out
  const b = world.bodies, [cx, cy] = drumAt(world);
  if (at === true || at === 'breath') for (let i = 0; i < MAX_SEATS; i++) { b.x[i] = cx + 2.5 + i * 2.7; b.y[i] = cy + 3.2 + i * 3.2; }
  else if (at === 'enter') for (let i = 0; i < MAX_SEATS; i++) { b.x[i] = cx - 0.8 + i * 1.6; b.y[i] = cy + 12.5; }
  else if (at === 'won') for (let i = 0; i < MAX_SEATS; i++) { b.x[i] = cx - 8 + i * 1.5; b.y[i] = cy + 21; }
  let k = 0;
  const next = () => {
    const lays = k - 420, c = k++ % 200, near = [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy && b.arch[i] === ARCH.torchbearer).sort((p, q) => Math.hypot(b.x[p] - b.x[0], b.y[p] - b.y[0]) - Math.hypot(b.x[q] - b.x[0], b.y[q] - b.y[0]))[0];
    for (let i = 0; i < MAX_SEATS; i++) b.hp[i] = b.maxHp[i];
    const aim = near === undefined ? {} : { aimX: (b.x[near] - b.x[0]) / AIM_UNIT, aimY: (b.y[near] - b.y[0]) / AIM_UNIT };
    if (won && k > 2 && world.yardFire!.state[YF.phase] < YF_PHASE.out) { world.yardFire!.state[YF.phase] = YF_PHASE.out; world.yardFire!.state[YF.t] = 0; world.yardFire!.lit.fill(0); world.yardFire!.out.fill(1); for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.torchbearer) b.kind[i] = KIND.none; }
    const inputs = Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => (at !== true ? NO_INPUT : i === 1 ? quantize({ ...NO_INPUT, aimX: 2 / AIM_UNIT, press0: lays === 0 ? EL.water : 0, buttons: lays > 1 && lays < 14 ? BTN.area : 0 }) : i ? NO_INPUT : quantize({ ...NO_INPUT, ...aim, press0: c === 120 ? EL.water : 0, buttons: c > 122 && c < 185 ? BTN.force : 0 })));
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
  };
  while (k < ticks) next();
  return next;
}

/** The yard saved: two wizards follow the old soldier to the main gate, see it pushed open, and walk the harbor people's way down to the quay. Returns its next tick. */
function stageRoad(world: World, view: View3D, ticks: number): () => void {
  const b = world.bodies, road = [[53, 10], [53, 19], ...HARBOR_WAY.slice(0, 17).reverse()] as const, leg = Array.from({ length: MAX_SEATS }, () => 0), [cx, cy] = drumAt(world);
  for (let i = 0; i < MAX_SEATS; i++) { b.x[i] = cx - 1 + i * 1.8; b.y[i] = cy + 8; }
  const next = () => {
    const inputs = Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard || leg[i] >= road.length || (leg[i] === 0 && world.yardFire!.state[YF.beat] < BEAT.walk) || (leg[i] === 2 && !bramAtGate(world))) return b.kind[i] === KIND.wizard && fireBram(world) >= 0 ? { ...NO_INPUT, aimX: (b.x[fireBram(world)] - b.x[i]) / AIM_UNIT, aimY: (b.y[fireBram(world)] - b.y[i]) / AIM_UNIT } : NO_INPUT;
      const [x, y] = road[leg[i]], dx = x + (leg[i] < 3 ? i * 1.8 : 0) - b.x[i], dy = y + (i - 0.5) * 1.6 - b.y[i], d = Math.hypot(dx, dy) || 1;
      if (d < 1.2) { leg[i]++; return NO_INPUT; }
      return quantize({ ...NO_INPUT, moveX: dx / d * 127, moveY: dy / d * 127, aimX: dx / AIM_UNIT, aimY: dy / AIM_UNIT });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
  };
  for (let k = 0; k < ticks; k++) next();
  return next;
}

/** The shadow town with shades about: they hunt the two wizards, whom nothing hurts and who stand still. Returns its next tick. */
function stageShades(world: World, view: View3D, ticks: number): () => void {
  const b = world.bodies, idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT), stood = [0, 1].map((i) => [b.x[i], b.y[i]] as const);
  const next = () => {
    view.beforeStep(world); step(world, idle); view.afterStep(world);
    for (const i of [0, 1]) { b.hp[i] = b.maxHp[i]; [b.x[i], b.y[i]] = stood[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; }
  };
  for (let k = 0; k < ticks; k++) next();
  return next;
}

/** The spot on trip4's road where the camp's shots make theirs (the marker way-<n>). */
const CAMP_WAY = 15;
/** A night camp, played up to one of its moments by a party of two, then `ticks` more. Returns its next tick. */
function stageNight(world: World, view: View3D, moment: NightMoment, ticks: number): () => void {
  const b = world.bodies, n = world.night!, aim = [[0, -5], [0, -5]], way = markerOf(world.def, `way-${CAMP_WAY}`)!;
  const next = (seat = -1, by: Partial<PlayerInput> = {}): void => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, (_, s) => ({ ...NO_INPUT, aimX: (aim[s]?.[0] ?? 1) / AIM_UNIT, aimY: (aim[s]?.[1] ?? 0) / AIM_UNIT, ...(s === seat ? by : {}) }))); view.afterStep(world); };
  const say = (s: number, press1: number = CAMP_SAY.key): void => { next(s, { press0: CAMP_PRESS, press1 }); next(); }, click = (s: number): void => { next(); next(s, { buttons: BTN.force }); next(); };
  let held = false;
  const pull = (s: number, from: [number, number], to: [number, number]): void => { aim[s] = from; next(); next(s, { buttons: BTN.force }); aim[s] = to; next(s, { buttons: BTN.force }); };
  const until = (phase: number): void => { for (let k = 0; k < T(90) && nightPhase(world) !== phase; k++) next(); };
  const put = (s: number, dx: number, dy: number, what: number): void => { const f = nightFire(world)!; b.x[s] = f.x + dx; b.y[s] = f.y + dy; for (let k = 0; k < T(0.4); k++) next(); say(s, what); };
  for (let k = 0; k < T(0.5); k++) { for (const s of [0, 1]) { b.x[s] = way.x + s * 1.6; b.y[s] = way.y + s * 0.6; } next(); } // (until the ways round them are known)
  say(0);
  const on = ['hold', 'ask', 'lit', 'trap', 'draw', 'take', 'set', 'sit', 'bells', 'watch', 'open', 'morning'].indexOf(moment);
  if (on > 0) click(0);
  if (on > 1) { say(1); until(NIGHT_PHASE.lit); for (let k = 0; k < T(1.5); k++) next(); }
  if (on > 2 && moment !== 'open') {
    aim[0] = [4, 1]; put(0, 5.5, 4, CAMP_SAY.bell);
    if (on > 3) pull(0, [3.2, 2.6], [4.8, -0.6]);
    held = moment === 'draw';
    if (on > 4) next();
    if (on > 5) { put(0, -6, 4, CAMP_SAY.bell); pull(0, [-4.8, -0.5], [-3.2, 2.5]); next(); aim[1] = [1, 4]; put(1, 1, 6, CAMP_SAY.snare); click(1); aim[0] = aim[1] = [0, 3]; put(0, 2, 4, CAMP_SAY.key); if (n.sit[0]) say(0); }
  }
  if (on > 6) {
    for (const s of [0, 1]) { if (!n.sit[s]) { const f = nightFire(world)!; b.x[s] = f.x + (s ? 3 : -3); b.y[s] = f.y - 1; say(s); } }
    for (let k = 0; k < T(3); k++) next();
    say(1, moment === 'watch' ? CAMP_SAY.watch : CAMP_SAY.cook); say(0, CAMP_SAY.attune + EL.fire); say(1, CAMP_SAY.sleep);
    if (moment !== 'sit') { say(0, CAMP_SAY.sleep); until(NIGHT_PHASE.fight); }
    if (moment === 'morning') for (let k = 0; k < T(90) && nightPhase(world) !== NIGHT_PHASE.morning; k++) { for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && world.trip!.stop[i] === NIGHT_VISITOR) b.hp[i] = 0; next(); }
  }
  const on1 = (): void => next(held ? 0 : -1, held ? { buttons: BTN.force } : {});
  for (let k = 0; k < ticks; k++) on1();
  return on1;
}

/**
 * The shield fight, played: the goblins at the well fall, seat 0 steadies it, waits by the glass's end, drags one pane
 * along the open stretch and walks across behind it with seat 1, and sets the cart alight. Returns its next tick.
 */
function stageShield(world: World, view: View3D, ticks: number): () => void {
  const b = world.bodies, o = flameSite(world.def)!, st = world.flame!.state, [wx, wy] = o.well, last = FLAME.stretch[0] - 1.5;
  for (let i = 0; i < MAX_SEATS; i++) { b.x[i] = o.x + o.pylon + 16 + i * 2; b.y[i] = o.y + 5 + i; }
  let k = 0, cast = -1;
  const next = () => {
    const well = st[FS.phase] === FLAME_PHASE.well, stopped = glassStopped(world), done = st[FS.phase] === FLAME_PHASE.done;
    if (well && k > T(5)) for (let i = MAX_SEATS; i < b.kind.length; i++) if (world.flame!.tag[i] === FTAG.hauler || world.flame!.tag[i] === FTAG.roped) b.kind[i] = KIND.none;
    // (a party keeps the stampers off: every so often the nearest one is gone)
    if (st[FS.held] && k % T(1.6) === 0) { const n = world.flame!.tag.findIndex((g, i) => b.kind[i] !== KIND.none && (g === FTAG.stamper || g === FTAG.angry) && b.y[i] > o.y - 3); if (n >= 0) b.kind[n] = KIND.none; }
    const glass = world.walls.owner.some((n, j) => n === 0 && world.walls.type[j] === WALL.barrier);
    const inputs = Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = b.maxHp[i];
      const x = b.x[i] - o.x, y = b.y[i] - o.y, near = st[FS.held] !== 0 || x < last + 2;
      const [tx, ty] = well ? [wx + 3 + i * 1.6, wy + 0.6 + i * 1.4] : stopped && (glass || st[FS.held]) ? [last - i * 2.5, 3.2 + i * 0.6] : done ? [x, y] : [FLAME.pylons[1] + 1 + i * 1.6, 4.5 + i * 0.8];
      const dx = tx - x, dy = ty - y, r = Math.hypot(dx, dy) || 1, go = r > 0.5 ? 127 : 0;
      const aim = (ax: number, ay: number) => ({ aimX: (ax - x) / AIM_UNIT, aimY: (ay - y) / AIM_UNIT });
      if (i === 0 && !go && cast < 0 && stopped && (!glass || (near && !world.flame!.wedge[FW.lit]))) cast = 0;
      if (i === 0 && cast >= 0) {
        const c = cast++, fire = near;
        if (c > 55) cast = -1;
        return quantize({ ...NO_INPUT, ...(fire ? aim((CART[0] + CART[1]) / 2, 0) : aim(c < 8 ? FLAME.stretch[1] : FLAME.stretch[0] - 1, 1.8)), press0: c === 0 ? (fire ? EL.fire : EL.shield) : 0, buttons: c > 2 && c < (fire ? 45 : 20) ? (fire ? BTN.force : BTN.area) : 0 });
      }
      return quantize({ ...NO_INPUT, moveX: (dx / r) * go, moveY: (dy / r) * go, ...aim(tx - 4, ty), buttons: i === 0 && well && k > T(5) ? BTN.use : 0 });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    k++;
  };
  while (k < ticks) next();
  return next;
}

/**
 * The dry basin, played: seats 0 and 1 come up to the burning cart, its pack falls, seat 0 steadies the well, and both go
 * down to the boat, where seat 0 sprays Water at the nearest torchbearer; then they run after the last one. Returns its next tick.
 */
function stageBasin(world: World, view: View3D, ticks: number): () => void {
  const b = world.bodies, st = world.basin!.state;
  for (let i = 0; i < MAX_SEATS; i++) [b.x[i], b.y[i]] = byWell(world, [-22 + i * 2, -9.5 - i]);
  let k = 0, cast = -1;
  const next = () => {
    const p = st[BA.phase], run = basinRunner(world);
    if (p === BASIN_PHASE.well && k > T(6)) for (let i = MAX_SEATS; i < b.kind.length; i++) if (world.basin!.tag[i] === BTAG.pack) b.kind[i] = KIND.none;
    const inputs = Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = b.maxHp[i];
      const [tx, ty] = run >= 0 && p === BASIN_PHASE.run ? [b.x[run], b.y[run]] : byWell(world, p <= BASIN_PHASE.well ? (k > T(6) ? [-2.6 - i * 5, -2.8 + i] : [-6.5 - i * 3, 0.5 - i]) : [-10.5 - i * 1.5, 5 + i * 2.5]);
      const dx = tx - b.x[i], dy = ty - b.y[i], r = Math.hypot(dx, dy) || 1, go = r > (run >= 0 ? 4 : 0.4) ? 127 : 0;
      let foe = -1;
      for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.arch[j] === ARCH.torchbearer && b.hp[j] > 0 && (foe < 0 || Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < Math.hypot(b.x[foe] - b.x[i], b.y[foe] - b.y[i]))) foe = j;
      const [ax, ay] = foe >= 0 ? [b.x[foe], b.y[foe]] : byWell(world, BASIN.cart);
      if (i === 0 && cast < 0 && foe >= 0 && ((p === BASIN_PHASE.lesson && st[BA.t] > T(7)) || (p === BASIN_PHASE.run && st[BA.t] > T(8))) && Math.hypot(ax - b.x[0], ay - b.y[0]) < 6.5) cast = 0;
      const c = i === 0 && cast >= 0 ? cast++ : -1;
      if (c > 100) cast = -1;
      return quantize({ ...NO_INPUT, moveX: (dx / r) * go, moveY: (dy / r) * go, aimX: (ax - b.x[i]) / AIM_UNIT, aimY: (ay - b.y[i]) / AIM_UNIT, press0: c === 0 ? EL.water : 0, buttons: c > 1 && c < 100 ? BTN.force : i === 0 && p === BASIN_PHASE.well && k > T(6) && !go ? BTN.use : 0 });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    k++;
  };
  while (k < ticks) next();
  return next;
}

/** The last fight (sim floes.ts) at one of its moments, two wizards standing; returns its next tick. */
export function stageFloes(world: World, view: View3D, what: 'floes' | 'pack' | 'bolt' | 'held' | 'brute' | 'clear' | 'braced' | 'over-ice' | 'melts', ticks: number): () => void {
  const b = world.bodies, st = world.ice!.state, ls = world.lamp!.state, fl = world.floes!.state;
  const at = (x: number, y: number): void => { for (let i = 0; i < MAX_SEATS; i++) { [b.x[i], b.y[i]] = byStore(world, [x + (i & 1) * 1.1, y + i * 2.6]); b.vx[i] = b.vy[i] = 0; b.face[i] = 0.5; } };
  const ours = (): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && world.ice!.ours[i] === 3) out.push(i); return out; };
  st[IS.look] = T(BAY.look); st[IS.phase] = ICE_PHASE.over; st[IS.open] = st[IS.cast] = st[IS.laid] = st[IS.woke] = 1; st[IS.since] = T(20);
  grantRoute(world, EL.cold, 1); grantRoute(world, EL.lightning, 1);
  ls[LS.phase] = LAMP_PHASE.mended; ls[LS.t] = T(20); ls[LS.cast] = 1; ls[LS.met] = 2;
  const meets = what === 'braced' || what === 'over-ice', melts = what === 'melts', place = melts ? [-14, 13] : meets || what === 'floes' ? [-31, 51.6] : what === 'brute' || what === 'clear' ? [-3, 14] : [-5.5, 38], last = what === 'brute' || what === 'clear' ? 2 : 0;
  let el = 0, k = -1, by = false;
  const next = (): void => {
    if (what === 'floes') for (let i = 0; i < 2; i++) freezeRound(world, b.x[i], b.y[i], 2.2);
    // (by the brute's floe, on ice that stops short of it, or reaches it)
    if (meets) for (let i = 0; i < 2; i++) freezeRound(world, b.x[i] - (by && what === 'over-ice' ? 1.6 : 0), b.y[i], by && what === 'over-ice' ? 3 : 2);
    for (let i = 0; i < MAX_SEATS; i++) if (world.seats.active[i]) b.hp[i] = 100;
    const inputs = Array.from({ length: MAX_SEATS }, () => NO_INPUT), foe = ours()[0];
    if (el && foe !== undefined) { k++; for (let i = 0; i < 2; i++) inputs[i] = quantize({ ...NO_INPUT, aimX: (b.x[foe] - b.x[i]) / AIM_UNIT, aimY: (b.y[foe] - b.y[i]) / AIM_UNIT, press0: k === 0 && !i ? el : 0, buttons: !i && k > 1 && k < 60 ? (el === EL.lightning ? BTN.force : k < 8 ? BTN.area : 0) : 0 }); }
    // (one Fire after another on the brute's floe, which waits meanwhile, as do the others)
    if (melts) {
      fl[FL.waited] = 0; for (let j = 0; j < 3; j++) if (!fl[FL.broke + j]) fl[FL.in + j] = 0;
      const p = by && floeAt(world, 2), n = k++ % 85;
      if (p && !fl[FL.broke + 2]) { const [x, y] = byStore(world, p); world.seats.runes[EL.fire - 1] = 1; inputs[0] = quantize({ ...NO_INPUT, aimX: (x - b.x[0]) / AIM_UNIT, aimY: (y - b.y[0]) / AIM_UNIT, press0: n === 20 ? EL.fire : 0, buttons: n > 21 && n < 28 ? BTN.area : 0 }); }
    }
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
  };
  const until = (done: () => boolean): void => { for (let n = 0; n < T(120) && !done(); n++) next(); };
  at(place[0], place[1]);
  if (what === 'floes') until(() => fl[FL.t] > T(17));
  else if (melts) { grantRoute(world, EL.fire, 1); until(() => fl[FL.t] > T(34)); by = true; k = 0; }
  else if (meets) {
    until(() => fl[FL.t] > T(33));
    const [x, y] = floeAt(world, 2)!; at(x + floeSize(world, 2) + 3.8, y - 1.3); by = true;
  }
  else {
    // (those of the landings before are out of the way)
    until(() => { if (last) for (const i of ours()) if (!fl[FL.in + last]) b.kind[i] = KIND.none; return fl[FL.in + last] > 0 && ours().some((i) => isWet(world, i)); });
    if (what === 'bolt') el = EL.lightning;
    if (what === 'held') el = EL.cold;
    if (what === 'clear') { for (const i of ours()) b.kind[i] = KIND.none; until(() => { for (const i of ours()) b.kind[i] = KIND.none; return floePhase(world) === FLOE_PHASE.won; }); }
  }
  for (let n = 0; n < ticks; n++) next();
  return next;
}

/**
 * The opening's harbor, played by two who can't fall. UP: from the stair's foot to the store, seat 0 throwing Water at goblins
 * a gust has just chilled, or is about to, then Fire at the crystal. CALM starts at the crystal, CRACK as Cold comes (seat 0
 * casts it, and at the swimmers after), OVER on the causeway with the bay open. Returns its next tick.
 */
function stageHarbor(world: World, view: View3D, what: NonNullable<Shot['harbor']>, ticks: number): () => void {
  const b = world.bodies, st = world.ice!.state, tick = (inputs: PlayerInput[]) => { view.beforeStep(world); step(world, inputs); view.afterStep(world); };
  const at = (x: number, y: number) => { for (let i = 0; i < MAX_SEATS; i++) { [b.x[i], b.y[i]] = byStore(world, [x + i * 2.4, y + (i & 1) * 0.8]); b.face[i] = 0.75; } };
  const stood = { gap: [-10, 54], crossing: [-29, 54], saddle: [-50, 53], arch: [-74, 54], road: [-13, 4], wave: [-50, 54], thrown: [-55, 55.5], stung: [-55, 55.5], flare: [-75.5, 54], falter: [-75.5, 54], flash: [-75.5, 54], dark: [-75.5, 54], lightning: [-75.5, 54] } as const;
  if (what === 'floes' || what === 'pack' || what === 'bolt' || what === 'held' || what === 'brute' || what === 'clear' || what === 'braced' || what === 'over-ice' || what === 'melts') return stageFloes(world, view, what, ticks);
  st[IS.look] = what === 'look' ? 0 : T(BAY.look);
  if (what in stood) {
    // (nobody plays here: they stand, on ice of their own where there is only water)
    const [x, y] = stood[what as keyof typeof stood], done = what !== 'road';
    if (done) { st[IS.phase] = ICE_PHASE.over; st[IS.open] = 1; grantRoute(world, EL.cold, 1); }
    at(x, y);
    const lamp = world.lamp!, ls = lamp.state, struck = what === 'thrown' || what === 'stung', el = what === 'flare' ? EL.fire : what === 'flash' ? EL.water : 0;
    if (struck) { ls[LS.met] = 2; ls[LS.next] = 27; }
    if (what === 'wave') { while (!underWave(world, b.x[0], b.y[0])) { ls[LS.next] = 99; tick(Array.from({ length: MAX_SEATS }, () => NO_INPUT)); } }
    if (what === 'falter') ls[LS.idle] = T(LAMP.hint) - 2;
    if (what === 'dark' || what === 'lightning') ls[LS.phase] = LAMP_PHASE.dark;
    const next = () => {
      // (the waves leave these two as they are: one soaked, or both dry)
      if (struck) { lamp.waved.fill(1e6); if (k < 2) for (let i = 0; i < 2; i++) { b.wet[i] = what === 'thrown' && !i ? 1 : 0; b.soak[i] = b.wet[i] * 0.6; } }
      if (what === 'crossing') for (let i = 0; i < 2; i++) freezeRound(world, b.x[i], b.y[i], 2);
      const [cx, cy] = lampAt(world), aims = quantize({ ...NO_INPUT, aimX: (cx - b.x[0]) / AIM_UNIT, aimY: (cy - b.y[0]) / AIM_UNIT });
      const own = el ? { ...aims, press0: k === 0 ? el : 0, buttons: k > 1 && k < 8 ? BTN.area : 0 } : what === 'lightning' && k > 50 && ls[LS.phase] === LAMP_PHASE.dark ? { ...aims, buttons: BTN.use } : ls[LS.phase] === LAMP_PHASE.wild && !struck ? NO_INPUT : aims;
      k++;
      tick(Array.from({ length: MAX_SEATS }, (_, i) => (i ? NO_INPUT : own)));
    };
    let k = 0;
    while (k < ticks) next();
    return next;
  }
  if (what === 'over') { st[IS.phase] = ICE_PHASE.over; st[IS.open] = 1; at(-13, 54); }
  else if (what === 'up' || what === 'look') at(13.3, 48);
  else if (what === 'stair') at(12.4, 34);   // (half-way down, over the goblins on the quay)
  else {
    at(0, 50);
    tick(Array.from({ length: MAX_SEATS }, () => NO_INPUT)); // (lays the first goblins: a few stay, for the picture)
    for (let i = MAX_SEATS, n = 0; i < b.kind.length; i++) if (world.ice!.ours[i] && (n++ > 3 || what === 'crack')) b.kind[i] = KIND.none;
    st[IS.woke] = 1;
    if (what === 'calm') at(-1.2, 4.6); else if (what === 'haul') { at(-1.2, 3.4); st[IS.gust] = T(9999); } else { at(-5, 18); st[IS.heat] = ICE.casts; st[IS.gust] = T(9999); }
  }
  let cast = -1, el = 0, tx = 0, ty = 0;
  const throwAt = (e: number, x: number, y: number) => { if (world.seats.runes[e - 1] >= 1) { cast = 0; el = e; tx = x; ty = y; } };
  const next = () => {
    const p = st[IS.phase];
    if (cast > 40) cast = -1;
    if (cast < 0 && what !== 'stair' && what !== 'haul') {
      let near = -1, d = 9;
      for (let i = MAX_SEATS; i < b.kind.length; i++) { const r = Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]); if (world.ice!.ours[i] && b.kind[i] === KIND.enemy && !b.frozen[i] && r < d && r > 2.4) { near = i; d = r; } }
      const [cx, cy] = byStore(world, [0, 1]);
      if (p === ICE_PHASE.quay && Math.hypot(cx - b.x[0], cy - b.y[0]) < 6) { if (!st[IS.warmT]) throwAt(EL.fire, cx, cy); }
      else if (p === ICE_PHASE.quay && near >= 0 && !b.wet[near] && (b.chill[near] >= 0.3 || st[IS.gust] < 90)) throwAt(EL.water, b.x[near], b.y[near]);
      else if (p === ICE_PHASE.store && st[IS.since] > T(5) && !st[IS.cast]) throwAt(EL.cold, b.x[0] - 6, b.y[0]);
      else if (p === ICE_PHASE.swim && near >= 0) throwAt(EL.cold, b.x[near], b.y[near]);
    }
    const c = cast < 0 ? -1 : cast++, [ox, oy] = byStore(world, [0, 0]);
    tick(Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = Math.max(b.hp[i], 70);
      const x = b.x[i] - ox, y = b.y[i] - oy;
      const [gx, gy] = what !== 'up' ? [x, y] : x > 9 && y < 47 ? [5, 47] : y > 14 ? [i * 3 - 1.5, y - 4] : [i * 2.4 - 1.2, 4.8], dx = gx - x, dy = gy - y, r = Math.hypot(dx, dy), go = r > 0.3 ? 127 / r : 0;
      const [ax, ay] = !i && c >= 0 ? [tx - b.x[0], ty - b.y[0]] : p === ICE_PHASE.quay ? [0, -4] : [-4, 0];
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: ax / AIM_UNIT, aimY: ay / AIM_UNIT, press0: !i && c === 0 ? el : 0, buttons: what === 'haul' ? (st[IS.phase] === ICE_PHASE.quay ? BTN.use : 0) : !i && c > 1 && c < 8 ? BTN.area : 0 });
    }));
  };
  for (let k = 0; k < ticks; k++) next();
  return next;
}

/** When, in ticks, each part of stageQuarry begins: a brute frozen on the slab, the well with nobody left, and on to the cut. */
const PIT = { iced: 480, well: 780, cut: 1340 } as const;
/**
 * The opening's quarry, played through by two who can't fall, its parts at fixed ticks (PIT): they come in from the haul road and see
 * the hammer's first blow; a brute stands frozen on the slab for the next one; X stops it, the second wizard's hands joining the first's, Earth comes and is cast; and on up the cut.
 * Returns its next tick.
 */
function stageQuarry(world: World, view: View3D, ticks: number): () => void {
  const b = world.bodies, st = world.quarry!.state, at = (i: number, x: number, y: number) => { [b.x[i], b.y[i]] = bySlab(world, [x, y]); };
  const foes = (): number[] => { const f: number[] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && world.quarry!.tag[i]) f.push(i); return f; };
  for (let i = 0; i < MAX_SEATS; i++) at(i, 17 + i * 1.6, 17.5 + (i & 1));
  let k = 0;
  const next = () => {
    if (k === PIT.iced) { const iced = foes().find((i) => b.arch[i] === ARCH.brute); if (iced !== undefined) { at(iced, 1.5, 0.9); b.frozen[iced] = T(4); b.chill[iced] = 1; st[QS.beat] = 0; } at(0, 5.4, 7); at(1, -3.2, 7.4); }
    if (k === PIT.well) { for (const i of foes()) b.kind[i] = KIND.none; st[QS.second] = 1; st[QS.beat] = 0; at(0, -9.6, 3.9); at(1, -14.2, 3.6); }
    if (k === PIT.cut) { at(0, -20, -7); at(1, -18.6, -5); }
    view.beforeStep(world);
    step(world, Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = Math.max(b.hp[i], 70);
      const [ox, oy] = bySlab(world, [0, 0]), x = b.x[i] - ox, y = b.y[i] - oy, dx = (k < PIT.iced ? 4 + i * 2.6 : x) - x, dy = (k < PIT.iced ? 9.5 + i * 0.8 : y) - y, r = Math.hypot(dx, dy), go = r > 0.3 && k > 20 ? 127 / r : 0;
      const e = i ? -1 : k - PIT.well - 420;
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: (e >= 0 ? 6 : -x) / AIM_UNIT, aimY: (e >= 0 ? 3 : -y) / AIM_UNIT, press0: e === 0 ? EL.earth : 0, buttons: k > PIT.well + 20 + i * 45 && k < PIT.cut && !hammerStopped(world) ? BTN.use : e > 1 && e < 8 ? BTN.area : 0 });
    }));
    view.afterStep(world);
    k++;
  };
  while (k < ticks) next();
  return next;
}
/** The court with the ring off its track, played to its moment and `ticks` on. The party walks in from the west for the first sight; for the blows it stands by the ring's low end, kept well, and seat 0 casts. Returns its next tick. */
function stageRing(world: World, view: View3D, what: RingMoment, ticks: number): () => void {
  const b = world.bodies, st = world.ring!.state, walks = what === 'arrive' || what === 'shove', fight = (FIGHT_MOMENTS as readonly string[]).includes(what), el = what === 'glance' ? EL.fire : EL.earth;
  const tick = (inputs: PlayerInput[]) => { view.beforeStep(world); step(world, inputs); view.afterStep(world); };
  const [mx, my] = byRing(world, [0, 0]), [fx, fy] = onRing(world, 0, LOOSE.row.out);
  let k = 0;
  const next = () => {
    tick(Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = b.maxHp[i];
      if (walks) { const dx = mx - 21 - (i >> 1) * 2.4 - b.x[i], dy = my + 6 + (i & 1) * 2.6 - b.y[i], r = Math.hypot(dx, dy), go = r > 0.3 ? 127 / r : 0; return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: 4 / AIM_UNIT, aimY: 0 }); }
      const aim = { aimX: (fx - b.x[i]) / AIM_UNIT, aimY: (fy - b.y[i]) / AIM_UNIT };
      return quantize({ ...NO_INPUT, ...aim, press0: !i && k === 1 ? el : 0, buttons: !i && k > 2 && k < 12 ? BTN.area : 0 });
    }));
    k++;
  };
  if (walks) { while (!st[RS.look]) next(); if (what === 'shove') while (st[RS.look] < T(LOOSE.shove + 1.2)) next(); }
  else {
    for (let i = 0; i < MAX_SEATS; i++) if (b.kind[i] === KIND.wizard) { [b.x[i], b.y[i]] = onRing(world, -3 - i * 2.2, 15.4 + (i & 1) * 1.4); b.face[i] = 0.6; }
    while (st[RS.look] < T(LOOSE.look)) tick(Array.from({ length: MAX_SEATS }, () => NO_INPUT));
    if (what === 'three' || what === 'arcane' || fight) st[RS.steps] = LOOSE.steps - 1;
    k = 0;
    if (what === 'works' || what === 'ajar') {
      for (let i = MAX_SEATS; i < b.kind.length; i++) if (courtFoe(world, i)) b.hp[i] = 0;
      for (let i = 0; i < MAX_SEATS; i++) if (b.kind[i] === KIND.wizard) [b.x[i], b.y[i]] = what === 'ajar' ? byRing(world, [20.8 + i * 6.6, -4 + i]) : onRing(world, 5.5 + i * 2, 18.5);
      const now = () => (what === 'works' ? (ringWorks(world) ?? 0) > LOOSE.works.holds + 0.3 : tugging(0, world.clock[0] / 60).tug > 0.95 && world.court!.state[CF.peace] > T(2));
      for (let n = 0; n < 900 && !now(); n++) tick(Array.from({ length: MAX_SEATS }, () => NO_INPUT));
      return () => tick(Array.from({ length: MAX_SEATS }, () => NO_INPUT));
    }
    const was = st[RS.steps];
    while (k < 200 && (what === 'glance' ? st[RS.glance] > 1 : st[RS.steps] === was)) next();
    if (what === 'arcane' || fight) while (ringPhase(world) !== RING_PHASE.mended) next();
  }
  if (fight) return stageFight(world, tick, what, ticks);
  for (let n = 0; n < ticks; n++) next();
  return next;
}

/**
 * The last fight, from the calm after Arcane: the party stands by the near portal, seat 0 shuts it with Arcane (not for `glass`), and then
 * the wide one (only for `last`, once the rush is out). The others stand and cast Lightning at whoever is nearest. Returns its next tick.
 */
function stageFight(world: World, tick: (inputs: PlayerInput[]) => void, what: RingMoment, ticks: number): () => void {
  const b = world.bodies, m = world.magic!, held = Array.from({ length: MAX_SEATS }, () => 0);
  const edge = what === 'bram' ? LAST.bram.at : what === 'her' ? LAST.her.at : undefined;
  const spot = (i: number): [number, number] => byRing(world, riftDone(world, 0) ? edge ? [edge[0] + 1 - i * 3, edge[1] + 4] : [27 - i * 3.2, -9.5 + (i & 1) * 2] : [30.5 - i * 2.6, 2.5 + (i & 1) * 1.5]);
  for (let i = 0; i < MAX_SEATS; i++) if (b.kind[i] === KIND.wizard) [b.x[i], b.y[i]] = spot(i);
  const next = () => tick(Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
    if (b.kind[i] !== KIND.wizard) return NO_INPUT;
    b.hp[i] = Math.max(b.hp[i], 70);
    if (what === 'bites' && !i && !world.court!.state[CF.phase] && riftDone(world, 0)) { devRefillRunes(world, 0); held[0] = -12; } // (at the ready as it is hauled)
    let near = -1, nd = 9;
    for (let k = MAX_SEATS; k < b.kind.length; k++) if (courtFoe(world, k)) { const d = Math.hypot(b.x[k] - b.x[i], b.y[k] - b.y[i]); if (d < nd) { nd = d; near = k; } }
    const k = riftDone(world, 0) ? 1 : 0, shuts = !i && !courtCalm(world) && (k ? what === 'bites' || ((what === 'last' || what === 'fists') && world.court!.state[CF.phase] !== FIGHT.fists && world.court!.state[CF.phase] !== FIGHT.tears && world.court!.state[CF.out] > 9 && (what === 'last' || world.court!.state[CF.phase] === FIGHT.pours)) : what !== 'glass'), el = shuts ? EL.arcane : EL.lightning;
    const [tx, ty] = shuts ? [m.x[k], m.y[k]] : near >= 0 ? [b.x[near], b.y[near]] : [m.x[k], m.y[k]], [px, py] = spot(i), dx = px - b.x[i], dy = py - b.y[i], far = Math.hypot(dx, dy), go = far > 0.5 ? 127 / far : 0;
    const casts = !riftDone(world, k) && (shuts || (i > 0 && near >= 0 && what !== 'glass' && what !== 'wide')), c = casts ? held[i]++ % 70 : (held[i] = 0) - 1;
    return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: (tx - b.x[i]) / AIM_UNIT, aimY: (ty - b.y[i]) / AIM_UNIT, press0: c === 0 ? el : 0, buttons: c > 1 && c < 50 ? BTN.force : 0 });
  }));
  const until: Partial<Record<RingMoment, () => boolean>> = { glass: () => !courtCalm(world), first: () => riftDone(world, 0), wide: () => world.court!.state[CF.phase] !== 0, bites: () => m.bit[1] > 0, pours: () => world.court!.state[CF.out] >= 5, friends: () => world.court!.state[CF.friends] > 0, fists: () => world.court!.state[CF.phase] === FIGHT.fists, last: () => riftDone(world, 1), bram: () => courtBram(world) >= 0 && b.ai[courtBram(world)] === AI.windup, her: () => world.court!.state[CF.phase] === 2 && (fightShove(world) ?? 0) > 0.4 && Math.hypot(...byRing(world, LAST.her.at).map((v, k) => v - [b.x, b.y][k][ringSergeant(world)]) as [number, number]) < 1.5 };
  for (let n = 0; n < 3000 && !until[what]!(); n++) next();
  for (let n = 0; n < ticks; n++) next();
  return next;
}

/** The way back, walked: the party from the armillary along the way to its lanterns (`road` stays there), to its moment and `ticks` on. Returns its next tick. */
function stageHome(world: World, view: View3D, what: HomeMoment, ticks: number): () => void {
  const b = world.bodies, sides = [0, 1.5, -1.2, 2.4];
  const next = () => {
    const inputs = Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard || !world.seats.active[i] || what === 'road' || homeFor(world) < 0) return NO_INPUT;
      const { left, next: [x, y] } = homeWayLeft(world, i), to = lanternAt(world, i)!, last = Math.hypot(b.x[i] - to[0], b.y[i] - to[1]) < 12 || left < 12;
      const dx = last ? to[0] - b.x[i] : x + sides[i] * 0.5 - b.x[i], dy = last ? to[1] + 0.3 - b.y[i] : y - b.y[i], r = Math.hypot(dx, dy), go = r > 0.3 ? 127 / r : 0;
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: last ? 0 : dx / AIM_UNIT, aimY: last ? -3 / AIM_UNIT : dy / AIM_UNIT });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
  };
  const lit = (s: number): boolean => { for (let i = 0; i < MAX_SEATS; i++) if (world.seats.active[i] && lanternFor(world, i) < s) return false; return true; };
  const there = (): boolean => what === 'road' ? homeLamp(world, 0) >= 0.4 : what === 'passage' ? homeWayLeft(world, 0).left < HOME_LONG - 66 : what === 'court' ? homeWayLeft(world, 0).left < 28 : lit(what === 'letter' ? 3.4 : 0.2);
  for (let k = 0; k < 6000 && !there(); k++) next();
  for (let n = 0; n < ticks; n++) next();
  return next;
}

/**
 * The haul road, played by two who can't fall. WAGONS: up it from its foot, out of the first wagon's way; WRECK: waiting at its foot as they
 * come down. BEND: up the cut, Cold on the soaked brute and Earth once he is frozen, then his archers. LAMPS: that won, by the west road to
 * its gate. Returns its next tick.
 */
function stageHaul(world: World, view: View3D, what: NonNullable<Shot['haul']>, ticks: number): () => void {
  const down = what === 'wagons' || what === 'wreck';
  world.mode.checkpoints!.find((c) => c.id === (down ? 'quarry' : 'bend'))!.apply(world);
  const b = world.bodies, o = markerOf(world.def, down ? 'quarry-mouth' : 'quarry-bend')!;
  const way = what === 'way' ? [[100, 20], [113, 38], [113, 65], [169, 119], [230, 119]] : what === 'lamps' ? [[80, 0], [100, 20], [100, 28], [114, 37], [114, 58]] : what === 'bend' ? [[-1.6, 6], [2, 0]] : what === 'wreck' ? [[32, 5], [35.5, 6.5]] : [[35, 5], [31, 3.4], [2, 3.4]];
  if (what === 'lamps' || what === 'way') { world.bend!.state[BS_BEND.phase] = BEND_PHASE.won; if (what === 'way') world.bend!.state[BS_BEND.out] = 3; for (let i = 0; i < 2; i++) { b.x[i] = o.x + (what === 'way' ? 72 : 40); b.y[i] = o.y + i * 1.5; } }
  let leg = 0, at = -1, el = 0, button = 0, hold = 6;
  const next = () => {
    const [gx, gy] = way[leg], fights = what === 'bend' && bendPhase(world) !== BEND_PHASE.won;
    if (Math.hypot(b.x[0] - o.x - gx, b.y[0] - o.y - gy) < 1 && leg < way.length - 1 && !(fights && leg)) leg++;
    let foe = -1, d = 8.5;
    if (fights) for (let i = MAX_SEATS; i < b.kind.length; i++) { const r = Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) - (world.bend!.tag[i] === 1 ? 4 : 0); if (world.bend!.tag[i] && b.kind[i] === KIND.enemy && r < d) { foe = i; d = r; } }
    if (at > hold + 26) at = -1;
    if (at < 0 && foe >= 0) {
      const go = (e: number, k: number, n: number) => { if (world.seats.runes[e - 1] >= 1) { at = 0; el = e; button = k; hold = n; } };
      if (b.frozen[foe]) go(EL.earth, BTN.force, 30); else if (b.wet[foe] && world.bend!.tag[foe] === 1) go(EL.cold, BTN.area, 6); else if (world.bend!.tag[foe] > 1) go(EL.lightning, BTN.area, 6);
    }
    const c = at < 0 ? -1 : at++, stay = foe >= 0 && leg === 1;
    view.beforeStep(world);
    step(world, Array.from({ length: MAX_SEATS }, (_, i): PlayerInput => {
      if (b.kind[i] !== KIND.wizard) return NO_INPUT;
      b.hp[i] = Math.max(b.hp[i], 60);
      const dx = o.x + gx + (i ? 1.7 : 0) - b.x[i], dy = o.y + gy + (i ? 1.1 : 0) - b.y[i], r = Math.hypot(dx, dy), v = r > 0.5 && !stay ? 127 / r : 0;
      const [ax, ay] = foe >= 0 ? [b.x[foe] - b.x[i], b.y[foe] - b.y[i]] : [dx * 5, dy * 5];
      return quantize({ ...NO_INPUT, moveX: dx * v, moveY: dy * v, aimX: ax / AIM_UNIT, aimY: ay / AIM_UNIT, press0: !i && c === 0 ? el : 0, buttons: !i && c > 1 && c < 2 + hold ? button : 0 });
    }));
    view.afterStep(world);
  };
  for (let k = 0; k < ticks; k++) next();
  // (stepped on many ticks between two pictures, the camera is where it would have got to)
  return () => { next(); view.camera.reset(); view.bendLook.reset(); };
}

/**
 * The grey ice room, played: up the quay seat 0 throws Water at chilled goblins on the way to the door, and at the store it calms the crystal with Fire; once the ice has broken it stops the
 * swimmers with Cold; at the gap it lays its way over with everybody behind. The others stand by or follow. Returns its next tick.
 */
function stageIce(world: World, view: View3D, what: NonNullable<Shot['ice']>, ticks: number): () => void {
  const b = world.bodies, st = world.ice!.state, el = what === 'quay' ? EL.water : what === 'store' ? EL.fire : EL.cold;
  if (what === 'swim' || what === 'cross') world.mode.checkpoints!.find((c) => c.id === (what === 'cross' ? 'gap' : 'cold'))!.apply(world);
  if (what === 'swim') { grantRoute(world, EL.cold, 1); st[IS.gust] = T(9999); st[IS.phase] = ICE_PHASE.crack; st[IS.since] = 0; }
  for (let i = 0; i < MAX_SEATS; i++) { if (what === 'quay') break; b.x[i] = what === 'cross' ? 2 + i * 2.2 : 15.5 + (i >> 1) * 2; b.y[i] = what === 'cross' ? 0 : 7 + (i & 1) * 3; b.face[i] = 0.5; }
  if (what === 'store') for (let i = 0; i < MAX_SEATS; i++) { b.x[i] = ICE.store[0] - 1 + i * 2; b.y[i] = ICE.store[1] + 3; b.face[i] = 0.75; }
  let k = 0, at = -1, tx = 0, ty = 0;
  const next = () => {
    if (at < 0 && world.seats.runes[el - 1] >= 1) {
      let best = 11;
      if (what === 'store') { [tx, ty] = ICE.crystal; if (k > 200 && !st[IS.warmT]) at = 0; }
      else if (what !== 'cross') for (let i = MAX_SEATS; i < b.kind.length; i++) {
        const d = Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]);
        if (b.kind[i] === KIND.enemy && !b.frozen[i] && d < best && (what === 'swim' || b.chill[i] > 0.3 || (d > 3 && st[IS.gust] < 90))) { best = d; tx = b.x[i] - 0.4; ty = b.y[i]; at = 0; }
      } else {
        let edge = 0; while (edge < 9 && !openWater(world, b.x[0] - edge, 0)) edge += 0.25;
        if (edge < 3) { tx = b.x[0] - edge - 1.7; ty = 0; at = 0; }
      }
    }
    if (at > 40) at = -1;
    const c = at < 0 ? -1 : at++;
    const inputs = Array.from({ length: MAX_SEATS }, (_, i) => {
      b.hp[i] = Math.max(b.hp[i], 60);
      const go = what === 'cross' && (i ? b.x[i] - b.x[0] > i * 2.2 : !openWater(world, b.x[0] - 1.2, 0)) ? -127 : 0;
      const up = what === 'quay' && b.y[i] > ICE.store[1] + 1 + (i >> 1) ? -127 : 0;
      const [ax, ay] = i || c < 0 ? [-5, 0] : [tx - b.x[0], ty - b.y[0]];
      return quantize({ ...NO_INPUT, moveX: go, moveY: up, aimX: ax / AIM_UNIT, aimY: ay / AIM_UNIT, press0: !i && c === 0 ? el : 0, buttons: !i && c > 1 && c < 8 ? BTN.area : 0 });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    k++;
  };
  while (k < ticks) next();
  return next;
}

/**
 * The room of glass and portals, played to its moment and `ticks` on: a shaman's glass whole (`glass`), worn by Fire (`crack`) and
 * burst by an Arcane beam (`burst`); the small portal as it is hauled open (`rip`) and open (`open`); the wide one with both holders'
 * glass up (`held`), the tick a beam shuts it (`shut`), and one whose holder is down (`left`). Wizards stand to the south and are kept well.
 */
function stageMagic(world: World, view: View3D, what: NonNullable<Shot['magic']>, ticks: number): () => void {
  const b = world.bodies, m = world.magic!, wide = what === 'held' || what === 'shut', glass = what === 'glass' || what === 'crack' || what === 'burst';
  const caster = what === 'undone' ? 'fire' : what === 'fire' || what === 'cold' || what === 'life' || what === 'shield' ? what : undefined;
  if (!glass) world.mode.checkpoints!.find((c) => c.id === (caster ?? (wide ? 'wide' : 'portal')))!.apply(world);
  if (caster === 'life') for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.brute) b.hp[i] = b.maxHp[i] * 0.4;
  const el = what === 'crack' ? EL.fire : EL.arcane, casts = what === 'crack' || what === 'burst' || what === 'shut' || what === 'undone';
  const shamans = (): number[] => [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shaman);
  const target = shamans().at(-1)!, far = glass || caster ? 0 : wide ? -5.5 : -4.5;
  let c = -1;
  const next = () => {
    for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard) { b.x[s] = [-0.8, 1.6, -3.4, 4.2][s]; b.y[s] = far + (s >> 1); b.face[s] = 0.75; b.hp[s] = b.maxHp[s]; b.stun[s] = b.down[s] = 0; }
    if (what === 'undone' ? c < 0 && (castTime(world, target) ?? 0) > 0.7 : casts && c < 0 && paneOf(world, target) >= 0 && world.clock[0] - world.walls.born[paneOf(world, target)] > 30 && (glass || m.st[0] === RIFT.open)) c = 0;
    const k = c < 0 ? -1 : c++, pane = paneOf(world, target), tx = pane >= 0 ? (world.walls.x1[pane] + world.walls.x2[pane]) / 2 : b.x[target], ty = pane >= 0 ? (world.walls.y1[pane] + world.walls.y2[pane]) / 2 : b.y[target];
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => quantize({ ...NO_INPUT, aimX: ((s === 1 ? tx : 0) - b.x[s]) / AIM_UNIT, aimY: ((s === 1 ? ty : -13) - b.y[s]) / AIM_UNIT, press0: s === 1 && k === 0 ? el : 0, buttons: s === 1 && k > 1 && k < 200 ? BTN.force : 0 }));
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
  };
  const reached = (): boolean => {
    const panes = shamans().filter((i) => paneOf(world, i) >= 0 && world.clock[0] - world.walls.born[paneOf(world, i)] > 30);
    if (caster) return what === 'undone' ? m.undone[target] > 0 : (castTime(world, target) ?? 0) > 0.05;
    if (what === 'glass') return panes.length > 0;
    if (what === 'crack') return panes.length > 0 && world.walls.hp[paneOf(world, target)] < 0.55 * world.walls.maxHp[paneOf(world, target)];
    if (what === 'burst') return c > 0 && paneOf(world, target) < 0;
    if (what === 'rip') return m.st[0] === RIFT.hauling;
    if (what === 'shut') return m.st[0] === RIFT.shut;
    return m.st[0] === RIFT.open && m.t[0] > T(2.2) && (what !== 'held' || panes.length === 2);
  };
  for (let k = 0; k < T(30) && !reached(); k++) next();
  if (what === 'left') b.hp[target] = 0;
  for (let k = 0; k < ticks; k++) next();
  return next;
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
  st[1] = BSTEP.breath; st[2] = 1; // the crystal bursts, and its Fire has landed
  for (let i = 0; i < T(WELL.surge + WELL.land + 2); i++) run();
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
  for (const [x, y] of shot.brutes ?? []) devSpawnEnemy(world, ARCH.brute, simX(x), simY(y));
  if (shot.wall) {
    const wl = world.walls, [ax, ay, bx, by] = shot.wall, n = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.2);
    for (let k = 0; k < n; k++) { // in lengths like a cast wall's
      wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.hp[k] = wl.maxHp[k] = 200; wl.els[k * N_EL + EL.earth - 1] = 3; wl.born[k] = world.clock[0];
      wl.x1[k] = simX(ax + ((bx - ax) * k) / n); wl.y1[k] = simY(ay + ((by - ay) * k) / n); wl.x2[k] = simX(ax + ((bx - ax) * (k + 1)) / n); wl.y2[k] = simY(ay + ((by - ay) * (k + 1)) / n);
    }
  }
  for (const [x, y] of shot.torchbearers ?? []) devSpawnEnemy(world, ARCH.torchbearer, simX(x), simY(y));
  if (shot.blaze) { const x = simX(shot.blaze[0]), y = simY(shot.blaze[1]); floorDisc(world, x, y, 1.7, EL.fire, 1, 1); kindle(world, x, y, 1.7, 12, { floor: true }); }
  view.beforeStep(world);
  if (shot.archers || shot.torchbearers) {
    shotStep = () => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); };
    for (let k = 0, n = optNum('shotTicks', shot.ticks ?? 0); k < n; k++) shotStep();
  }
  if (shot.lesson) {
    stageLesson(world, view, shot.lesson);
    shotStep = () => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); };
  }
  if (shot.orderly) stageOrderly(world, view, shot.orderly);
  if (shot.court) stageCourt(world, view, shot.court);
  if (shot.lead) stageLead(world, view, shot.lead, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.follow !== undefined) {
    const r = leadRoutes(world.def)[LEAD_GUARD]!, b = world.bodies;
    shotStep = () => {
      const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
        if (!world.seats.active[s]) return NO_INPUT;
        const [x, y] = routePoint(r, routeAt(r, b.x[s], b.y[s]) + 2), dx = x - b.x[s], dy = y + s * 1.6 - b.y[s], d = Math.hypot(dx, dy) || 1;
        return { ...NO_INPUT, moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) };
      });
      view.beforeStep(world); step(world, inputs); view.afterStep(world);
    };
    for (let k = 0, n = optNum('shotFollow', shot.follow); k < n; k++) shotStep();
  }
  if (shot.run) stageRun(world, view, shot.run, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.stand) {
    let done = 0;
    shotStep = () => {
      if (done++ === shot.fells) for (let i = MAX_SEATS + 1; i < world.bodies.kind.length; i++) if (world.bodies.kind[i] === KIND.enemy) world.bodies.hp[i] = 0;
      view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world);
    };
    if (!shot.lead) for (let k = 0, n = optNum('shotTicks', shot.ticks ?? 0); k < n; k++) shotStep();
  }
  if (shot.hurt) stageHurt(world, view, shot.hurt);
  if (shot.camp) stageCamp(world, view, shot.camp);
  if (shot.well) stageWell(world, view);
  if (shot.down) shotStep = stageDown(world, view, shot.down);
  shot.then?.forEach(([x, y], s) => { world.bodies.x[s] = simX(x); world.bodies.y[s] = simY(y); });
  if (shot.say) stageSay(world, view, shot.say);
  if (shot.drill) {
    devDirectorDrill(world, simX(shot.drill[0]), simY(shot.drill[1]));
    const inputs = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
    for (let k = 0, n = optNum('shotTicks', optNum('ticks', shot.ticks ?? 0)); k < n; k++) { view.beforeStep(world); step(world, inputs); view.afterStep(world); }
  }
  if (shot.lake) shotStep = stageLake(world, view, shot.lake, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.klass) shotStep = stageClass(world, view, shot.klass, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.bellLand) shotStep = stageBellLand(world, view, shot.bellLand, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.oathLand) shotStep = stageOathLand(world, view, shot.oathLand, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.sun) shotStep = stageSun(world, view, shot.sun, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.war) shotStep = stageWar(world, view, shot.war, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.straw) shot.straw.forEach((t, k) => { const s = world.straw!; s.is[k] = t >= 1 ? STACK.ash : t ? STACK.burning : STACK.whole; s.burnt[k] = t * T(STRAW.burns); });
  if (shot.necromancer) shotStep = stageNecromancer(world, view, shot.necromancer, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.warn) shotStep = stageWarn(world, view, shot.warn, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.front) shotStep = stageFront(world, view, shot.front, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.stag) shotStep = stageStag(world, view, shot.stag, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.furrowLand) shotStep = stageFurrowLand(world, view, shot.furrowLand, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.yoke) shotStep = stageYoke(world, view, shot.yoke, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.bell) shotStep = stageBell(world, view, shot.bell, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.oath) shotStep = stageOath(world, view, shot.oath, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.book) world.enc.state[1] = 1;
  if (shot.ox) shotStep = stageOx(world, view, shot.ox, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.ring) shotStep = stageRing(world, view, shot.ring, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.home) shotStep = stageHome(world, view, shot.home, optNum('shotTicks', shot.ticks ?? 0));
  endTrades();
  if (shot.rival) shotStep = stageRival(world, view, shot.rival, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.cistern) shotStep = stageCistern(world, view, shot.cistern, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.trade) shotStep = stageTrade(world, view, shot.trade, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.dark) shotStep = stageDark(world, view, shot.dark, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.town) shotStep = stageTown(world, view, shot.town, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.magic) shotStep = stageMagic(world, view, shot.magic, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.ice) shotStep = stageIce(world, view, shot.ice, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.basin) shotStep = stageBasin(world, view, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.shield) shotStep = stageShield(world, view, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.haul) shotStep = stageHaul(world, view, shot.haul, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.quarry) shotStep = stageQuarry(world, view, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.harbor) shotStep = stageHarbor(world, view, shot.harbor, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.road) shotStep = stageRoad(world, view, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.yard) shotStep = stageYardFire(world, view, shot.yard, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.ending) shotStep = stageEnding(world, view, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.repair) {
    const on = () => { view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world); }, m = world.battery!.mend;
    for (let k = 0; k < T(WELL.wait + 1) && !m[2]; k++) on();
    world.bodies.burn[m[2] - 1] = 60;
    for (let k = 0, n = optNum('shotTicks', shot.ticks ?? 0); k <= n; k++) on();
    shotStep = on;
  }
  const casts = shot.casts ?? (shot.spell ? [{ spell: shot.spell, at: shot.at! }] : []);
  if (casts.length) {
    world.mode = { ...world.mode, runeMax: () => 5 };   // the court (and the party's pools) give no runes: five each, for this shot only
    if (world.party) world.party.free[0] = 1;
    casts.forEach((_, p) => devRefillRunes(world, p));
    if (shot.hold) devStage(world, { hold: true, puppet: -1, goal: null, aim: 0 });   // `hold`: the goblins stand where they were put
    const ds = casts.map((c) => parseDemo(`${c.spell}@${simX(c.at[0])},${simY(c.at[1])}`)!);
    let k = 0;
    const soldiers = [...world.bodies.kind.keys()].filter((i) => world.bodies.kind[i] === KIND.ally);
    const stepShot = (withView: boolean) => {
      casts.forEach((c, p) => { const i = soldiers[c.on ?? -1]; if (i !== undefined) for (const d of ds[p].seq ?? [ds[p]]) d.at = [world.bodies.x[i], world.bodies.y[i]]; });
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
  if (shot.queue) {
    world.mode = { ...world.mode, runeMax: () => 5 }; if (world.party) world.party.free[0] = 1;
    devRefillRunes(world, 0); devStage(world, { hold: true, puppet: -1, goal: null, aim: 0 });
    const ids = shot.queue.split('+').map((e) => elementId(e as Parameters<typeof elementId>[0])), [x, y] = shot.at!;
    shotStep = () => {
      const mine = { ...NO_INPUT, press0: ids.shift() ?? 0, aimX: (simX(x) - world.bodies.x[0]) * 32, aimY: (simY(y) - world.bodies.y[0]) * 32 };
      view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : mine))); view.afterStep(world);
    };
    for (let k = 0; k < 20; k++) shotStep();
  }
  if (shot.shades) shotStep = stageShades(world, view, optNum('shotTicks', shot.ticks ?? 0));
  if (shot.night) shotStep = stageNight(world, view, shot.night, optNum('shotTicks', shot.ticks ?? 0));
  if (optNum('tired', -1) >= 0) { setTired(world, optNum('tired', 0)); view.beforeStep(world); } // how worn out they are (sim tired.ts), 0 to 1
  if (shot.hud && !shot.queue) { hudShot(world, shot.gob); if (shot.buffs) buffShot(world); view.beforeStep(world); }
  return shotStep;
}
