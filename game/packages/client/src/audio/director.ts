/**
 * Sim -> sound. The director reads sim events and state and asks a Sink (the engine, or a fake in the
 * tests) to play recipes. It never writes to the sim. No Web Audio here, so all of it runs in node.
 *
 * Rollback, the same deal the effects have (game-view.ts replayStep, "late remote spells"):
 * - One-shots come from shown steps only: the replay skips afterStep, so nothing plays twice.
 * - A replay can bring out events we never showed (a remote cast that arrived late). replayStep sees
 *   every replayed event and keeps the ones nothing has played yet, and postRewind plays them. A
 *   replayed event counts as played if one of the same kind, by the same body, sounded within a few
 *   ticks: a corrected step moves things by a tick or two, and that must not sound twice.
 * - Sustained sounds aren't started or stopped by events at all. Each frame lists what the state says
 *   should be sounding and LoopTable diffs it, so a corrected prediction is a fade, never a click or a
 *   stuck loop, and a late remote channel simply starts sounding.
 * - State-change sounds (enemy attack beats, missiles landing, walls breaking) compare against what
 *   the last shown step saw, so a change made inside a replay is heard at the next shown step.
 */
import { chainAt, FRONT, aurasOn, auraRunes, wearersAbout,
  AI, ARCH, DEVICE, DRUM, DRUM_PHASE, DS, drumAt, drumLoose, EL, EV, HIT_KIND, KIND, LESSON, LESSON_PHASE, MAX_DEVICES, MAX_MISSILES, MAX_SEATS, MAX_WALLS, MAX_ZONES, MISSILE, N_EL, PHASE, QUEUE_MAX, STRUCT, T, TS, WALL, ZONE, chargeTicks, concMax, benchAt, chargingSpec, compile, elementName, queueFromCounts, specOf, terrainAlong,
  byRing, goingHome, silence, type SimEvent, type SpellSpec, type Terrain, type World,
  DISPELLED, flameOn,
  ARCHETYPES, JOBS, classNow, STATUS_BIT, SURF, cellAt, guardUp, worksAt, TERRAIN, WILD, charging, thornsStand, tickOf,
  AIM_AT, inSeat, isRival } from '@wizard-sim/sim';
import {
  composeAuraLoop, composeHornBlast, composeBeesGone, composeBoltLands, composeDrumBreak, composePotBurst, composeSting, composeHamLands, composeWheelBlock, composeShieldKnock, composeShieldBreaks, composeRockStops, composeCaster, composeCry, composePaneBurst, cryOf, composeBlink, composeOrbStrike, composeBlocked, composeBindingBack, composeBoil, composeChargeBurst, composeCoatSpent, composeConcLow, composeDispel, composeShieldBlocked, composeSigilBlocked, composeHorn, composeBurning, composeCharge, composeChargeFull, composeDeath, composeDismiss, composeDowned, composeDry, composeLanternHome, composeFlight, composeFloorFire,
  composeFootstep, composeFrostFog, composeHeal, composeInfusion, composeMissileLand, composeHit, composeImpact, composeIceBody, composeInteraction, composeMove, composeQueue, composeRain, composeRainStop, composeRockBreak,
  composeSparkField, composeSpell, composeArrow, composeVineBreak, composeVineHit, composeLeap, composeBench, composeWellBurst, composeWellOverload, composeSpring, composeSteamCloud, composeStinger, composeStrike, composeStop, composeSustain, composeTelegraph, composeUi,
  shapeOf, type ElementName, type EnemyKind, type Plan, type ShapeName, type SpellSound, type UiSound, type WeaponMove,
} from './recipes';
import type { Underfoot } from '../world/kit-ground';
import { CampSounds } from './camp-sounds';
import { LandLife, type Country } from './land-life';
import { LandWater } from './land-water';
import { type FallSpot, WaterFalls } from './water-falls';
import { RoadFights } from './road-fights';
import { MomentSounds } from './moment-sounds';
import { RoadLife } from './road-life';
import { wornOf } from '../guard-hits';
import { felled, harmedBy, hefty } from '../view3d/hitstop';
import { OathLandSounds } from './oath-land-sounds';
import { OathSounds, toldByDoors } from './oath-sounds';
import { StagSounds } from './stag-sounds';
import { VillageLife } from './village-life';
import { FurrowSounds } from './furrow-sounds';
import { LampSounds } from './lamp-sounds';
import { WarSounds, toldByWar } from './war-sounds';
import { SunSounds, toldBySun } from './sun-sounds';
import { LakeSounds } from './lake-sounds';
import { LakesideSounds } from './lakeside-sounds';
import { ClassSounds, toldByClass } from './class-sounds';
import { BellLandSounds } from './bell-land-sounds';
import { BellSounds } from './bell-sounds';
import { SceneSounds } from './scene-sounds';
import { JobSounds } from './job-sounds';
import { overload } from '../art/power-down';
import { INF } from '../infusion-beats';
import { ambienceAt, offKey } from './ambience';
import { ambienceMood, ambienceSet } from './ambience-trial';
import { composeBlow, type BlowWeapon } from './blows';
import { Weary, vary } from './vary';
import { LoopTable, Limiter, crosses, envOfRoom, placeOf, type EnvName, type GroupRule, type Listener, type Place, type Rand } from './variation';
import { FireEar } from './fires';
import { Cries } from './cries';
import { CRIES } from './enemy-voices';
import { SetPieces, hushed } from './set-pieces';
import { Crowd, MIX, TIER, type Tier } from './mix';

/** How many of the room's own rock walls lie on the line from the ears to a source (a low bank muffles nothing). */
function terrainBetween(t: Terrain, ax: number, ay: number, bx: number, by: number): number {
  let n = 0;
  for (let q = 0, m = terrainAlong(t, ax, ay, bx, by, 0); q < m; q++) {
    const k = t.out[q];
    if (!t.low[k] && crosses(ax, ay, bx, by, t.x1[k], t.y1[k], t.x2[k], t.y2[k])) n++;
  }
  return n;
}

/** What the director needs from the engine. */
export interface SoundSink {
  /** False until audio can actually play (before the first input, or with no Web Audio): the director then does nothing. */
  readonly ready: boolean;
  play(plan: Plan, place: Place, gain: number, tier: Tier): void;
  loop(key: string, plan: Plan, place: Place, gain: number, tier: Tier): void;
  place(key: string, place: Place, gain: number): void;
  stop(key: string): void;
  /** A short dip of everything that isn't the player's own: a warning at them is sounding. */
  dip(): void;
  setEnv(env: EnvName): void;
  /** The background's layers and their levels (ambience.ts); one left out fades away. */
  ambience(levels: ReadonlyMap<string, number>): void;
  /** All sound off (the armillary's silence) or back on. */
  mute(on: boolean): void;
}

/** Roughly how long each group's sounds ring, s, for the limiter's count of what's still sounding. */
const RULES: Readonly<Record<string, GroupRule & { len: number; prio: number }>> = {
  cast: { gap: 0, max: 8, len: 0.7, prio: 10 },
  ui: { gap: 0.02, max: 4, len: 0.1, prio: 10 },
  stinger: { gap: 0.4, max: 2, len: 1.2, prio: 9 },
  move: { gap: 0.03, max: 4, len: 0.3, prio: 7 },
  death: { gap: 0.05, max: 5, len: 0.8, prio: 7 },
  burst: { gap: 0.04, max: 5, len: 0.6, prio: 6 },
  // several things taken back at once are one sound
  dismiss: { gap: 0.15, max: 2, len: 0.3, prio: 4 },
  interaction: { gap: 0.08, max: 3, len: 0.6, prio: 6 },
  // a charge cry, over the fight but rare
  cry: { gap: 0.1, max: 3, len: 0.9, prio: 6 },
  impact: { gap: 0.04, max: 5, len: 0.4, prio: 5 },
  attack: { gap: 0.06, max: 5, len: 0.4, prio: 5 },
  // an enemy winding up at you: the moment to move, so it never waits for a slot that swings have taken
  warning: { gap: 0.06, max: 5, len: 0.4, prio: 5 },
  zap: { gap: 0.07, max: 3, len: 0.2, prio: 4 },
  // a lap's orbs can strike a tick apart (their ring re-spaces as one is spent): each is heard
  orbstrike: { gap: 0.01, max: 4, len: 0.5, prio: 5 },
  hit: { gap: 0.05, max: 5, len: 0.2, prio: 4 },
  // the big things of the opening's second half: a hammer's blow, a bolt, a wagon's crash
  piece: { gap: 0, max: 4, len: 1.2, prio: 8 },
  // a moment in which all stands still: nothing else is going on, and seven pitchforks or five lamps are each heard
  scene: { gap: 0, max: 8, len: 0.5, prio: 8 },
  // the ox's bell as it is carried: apart from footfalls, his own among them, so that none takes its place
  bell: { gap: 0.2, max: 2, len: 0.4, prio: 2 },
  // a hammer on the old chain: a goblin's quick ones, and yours that the troll comes to, are each heard, whatever else is going on
  knock: { gap: 0, max: 8, len: 0.6, prio: 9 },
  heal: { gap: 0.12, max: 2, len: 0.5, prio: 3 },
  // one thing out in the quiet land, gone as soon as anything else needs the room
  land: { gap: 0.5, max: 2, len: 2, prio: 1 },
  foot: { gap: 0.09, max: 3, len: 0.15, prio: 1 },
};

/** Fewer than this much left after distance and walls: not worth a voice. */
const INAUDIBLE = 0.025;
/** How many ticks apart a replayed event and a shown one can be and still be the same event. */
const SAME_EVENT_TICKS = 6;
/** The shortest a charge-up sounds, s, however quickly the button is let go. */
const CHARGE_MIN_S = 0.3;
/** How long a late event stays worth hearing (a rollback's 1 s window, and a little; a deeper one, in a quiet stretch, brings nothing worth hearing). */
const LATE_MAX_TICKS = 75;
/** Ticks the clock has to skip between two shown steps for the world to be another one, as on joining a match: what differs hasn't just happened. */
const JUMPED = 120;
/** World units walked per footfall. */
const STRIDE = 1.7;
/** At most this many sustained sounds at once, nearest first. */
const MAX_LOOPS = 10;
/** One already sounding counts as this much nearer, so two at the same distance don't take turns. */
const LOOP_STAY = 0.8;
/** Frames between looks at where you are, for the background: it moves slowly. */
const AMBIENCE_FRAMES = 12;
const SILENT: ReadonlyMap<string, number> = new Map();
/** The sim has stood still this long (s): a pause or a stalled link. Sustained sounds fade until it moves. */
const STILL_S = 0.2;

interface Req { group: string; key: string; x: number; y: number; make: () => Plan; centred: boolean; gain: number; tier: Tier; /** Too big for a wall to muffle. */ open: boolean }
interface Want { plan: () => Plan; x: number; y: number; gain: number; centred?: boolean; /** Too big for a wall to muffle. */ open?: boolean; /** What it sounds like as it ends, if not just a fade. */ tail?: () => Plan | null }

const elOf = (id: number | undefined): ElementName | null => (id !== undefined && id >= 1 && id <= N_EL ? elementName(id) as ElementName : null);

const ENEMY_NAME: Readonly<Record<number, EnemyKind>> = {
  [ARCH.swarmer]: 'swarmer', [ARCH.brute]: 'brute', [ARCH.shieldbearer]: 'shieldbearer', [ARCH.caster]: 'caster', [ARCH.grabber]: 'grabber', [ARCH.imp]: 'imp',
  [ARCH.oathSword]: 'deadKnight', [ARCH.oathSpear]: 'deadKnight', [ARCH.oathShield]: 'deadKnight',
  [ARCH.cultist]: 'cultist', [ARCH.cultBruiser]: 'cultBruiser', [ARCH.cultPriest]: 'cultPriest', [ARCH.skeleton]: 'skeleton', [ARCH.deadDrummer]: 'skeleton', [ARCH.necromancer]: 'necromancer', [ARCH.deadKnight]: 'deadKnight', [ARCH.king]: 'king',
  [ARCH.hornblower]: 'swarmer', [ARCH.wheeler]: 'wheeler', [ARCH.firepot]: 'firepot', [ARCH.drummer]: 'swarmer', [ARCH.boltcart]: 'boltcart', [ARCH.carrier]: 'brute', [ARCH.chief]: 'brute', [ARCH.beekeeper]: 'beekeeper',
  [ARCH.rootwalker]: 'rootwalker', [ARCH.rootling]: 'rootling', [ARCH.shade]: 'shade', [ARCH.follower]: 'shade', [ARCH.tallShade]: 'shade', [ARCH.wolf]: 'shade', [ARCH.greyWolf]: 'wolf', [ARCH.boar]: 'boar', [ARCH.greatBoar]: 'boar', [ARCH.highwayman]: 'highwayman', [ARCH.crossbow]: 'highwayman', [ARCH.pike]: 'pike', [ARCH.bellTroll]: 'troll', // (ARCH.wolf: one of the stag's, all smoke)
};

/** Bodies who fall with a brute's weight. */
const HEAVY: ReadonlySet<number> = new Set([ARCH.brute, ARCH.cultBruiser, ARCH.deadKnight, ARCH.oathSword, ARCH.oathSpear, ARCH.oathShield, ARCH.warlord, ARCH.sunpriest, ARCH.king, ARCH.carrier, ARCH.chief, ARCH.greatBoar, ARCH.bellTroll]);
/** Has a ham just come down at (x, y)? Asked in the step it happened. */
const hamAt = (w: World, x: number, y: number): boolean => { const m = w.missiles; for (let j = 0; j < MAX_MISSILES; j++) if (m.type[j] === MISSILE.ham && !m.alive[j] && m.x[j] === x && m.y[j] === y) return true; return false; };

/** Bodies whose steps are heard: those, and a walking root. */
const TREADS: ReadonlySet<number> = new Set([...HEAVY, ARCH.rootwalker]);
const big = (w: World, i: number): boolean => i >= MAX_SEATS && HEAVY.has(w.bodies.arch[i]);

/** The weapons that are swords, by the look their blows carry: the plain blade and the flame sword. */
const SWORDS: ReadonlySet<number> = new Set([EL.sigil, EL.fire]);

/**
 * Was this hit a sword's? Asked in the step it happened: its swing is among that step's events. A Sweep's later slices have
 * no swing of their own, so the body's last hit answers for them (another spell landing in the same tick may hide it).
 */
const bySword = (w: World, e: SimEvent): boolean => e.kind === 'hit' && SWORDS.has(e.look ?? 0) && (e.src ?? -1) >= 0 && e.src! < MAX_SEATS
  && (w.bodies.lastKind[e.who] === HIT_KIND.melee || w.events.some((m) => m.kind === 'move' && m.who === e.src && m.look === e.look && !!MOVES[m.text ?? ''] && m.text !== 'imbue'));

/**
 * Was this hit an archer's arrow? Its look is Arcane's, so the missile that struck and ended in this step answers for it (a
 * spent slot keeps its last hit until it's reused). In the flame's grey test (sim flame.ts), whose volleys fall without
 * missiles, it's a hit from nobody.
 */
const byArrow = (w: World, e: SimEvent): boolean => {
  const m = w.missiles, src = e.src ?? -1;
  // (the bow you carry, sim gear-blows.ts: its arrow comes down on the one it was loosed at)
  if (e.kind === 'hit' && !e.ev && e.look === EL.ice && src >= 0 && src < MAX_SEATS) for (let j = 0; j < MAX_MISSILES; j++) if (m.type[j] === MISSILE.shot && !m.alive[j] && m.life[j] <= 0 && m.owner[j] === src && m.lastHit[j] === e.who && Math.hypot(m.x[j] - e.x, m.y[j] - e.y) < 1.5) return true;
  if (e.kind !== 'hit' || e.look !== EL.arcane || e.ev) return false;
  if (src < 0) return flameOn(w);
  for (let j = 0; j < MAX_MISSILES; j++) if ((m.type[j] === MISSILE.arrow || m.type[j] === MISSILE.great || m.type[j] === MISSILE.shot) && !m.alive[j] && m.lastHit[j] === e.who && m.owner[j] === src
    && w.events.some((f) => f.kind === 'fizzle' && f.who === src && f.x === m.x[j] && f.y === m.y[j])) return true;
  return false;
};

/** Was what body i has just been spared stopped by a wheel: his own, or one held up beside him? (An enemy with a shield of his own has that.) */
const onWheel = (w: World, i: number): boolean => {
  const b = w.bodies;
  if (i < MAX_SEATS || b.arch[i] === ARCH.wheeler) return i >= MAX_SEATS;
  if (ARCHETYPES[b.arch[i]].guard) return false;
  for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.arch[j] === ARCH.wheeler && guardUp(w, j) && Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]) <= JOBS.coverBehind) return true;
  return false;
};

/** Thorny growth, cut rather than killed: the road's thorns, a well's vine knots, a bramble. why: design/2026-12-23-vines-sound-like-vines */
const PLANTS: ReadonlySet<number> = new Set([ARCH.thorns, ARCH.vine, ARCH.bramble, ARCH.rootwalker, ARCH.pod, ARCH.rootling]);

/** A weapon's blow that is heard heavier (hitstop.ts hefty): its place in the chain, what it carries, and whether it killed anybody. */
interface HeavyBlow { weapon: BlowWeapon; at: number; el: ElementName | null; kills: boolean }
/** The weapon by the element that leads it (FRONT.gear: which one you carry). */
const ARM_OF: Readonly<Record<number, BlowWeapon>> = { [EL.earth]: 'maul', [EL.cold]: 'spear', [EL.lightning]: 'whip' };
/** `World.seats.blowK` of a Heavy. */
const HEAVY_WOUND = 2;
/** The blow that met somebody and that `e` belongs to, as its swing or as a hit of it. A Heavy (`wound`: what each seat was winding up a step ago) is as big as a chain's last. */
const blowIn = (w: World, e: SimEvent, wound: Uint8Array): HeavyBlow | null => {
  const who = e.kind === 'move' && e.text === 'strike' ? e.who : e.kind === 'hit' ? e.src ?? -1 : -1;
  if (!hefty(w, who)) return null;
  const swing = w.events.find((m) => m.kind === 'move' && m.who === who && m.text === 'strike' && m.met !== 0);
  const harmed = swing ? harmedBy(w, who) : [];   // (`met` counts a friend it only nudged, whom nothing is heard from)
  return swing && harmed.length ? { weapon: ARM_OF[swing.look ?? 0] ?? 'sword', at: wound[who] === HEAVY_WOUND ? 2 : chainAt(w, who), el: elOf(swing.el === undefined ? e.look : swing.el || EL.sigil), kills: harmed.some((j) => felled(w, j)) } : null;
};

/** What a hit was struck with, or what it struck, where that has a sound of its own: a plant chopped by a blow or only touched by a spell; `held`, a beam's or spray's steady touch, is no blow; `zapped`, the zap is its sound. Asked in the step it happened. */
type Struck = 'sword' | 'arrow' | 'chop' | 'plant' | 'held' | 'zapped' | null;
const struckBy = (w: World, e: SimEvent): Struck => {
  const sword = bySword(w, e);
  if (e.kind === 'hit' && e.who >= 0 && w.bodies.kind[e.who] !== KIND.wizard && PLANTS.has(w.bodies.arch[e.who])) return sword || w.bodies.lastKind[e.who] === HIT_KIND.melee || !e.look || e.look === EL.sigil || e.look === EL.earth ? 'chop' : 'plant';
  if (sword) return 'sword';
  if (e.ev === EV.openPrice) return 'held'; // felt through an Opening: nothing struck them
  if (byArrow(w, e)) return 'arrow';
  if (e.kind !== 'hit' || e.who < 0 || !e.look) return null;
  const how = w.bodies.lastKind[e.who];
  return how === HIT_KIND.arc && w.events.some((z) => z.kind === 'zap' && z.ev !== EV.orbital) ? 'zapped' : how === HIT_KIND.channel || how === HIT_KIND.arc ? 'held' : null;
};

/**
 * Is this event already in another sound of its step? A cast is the whole sound of its own burst (a nova's), its imbued burst's
 * swing, and what it does to you when you cast it on yourself; a dismissal is that of the two runes cancelling. The sim may
 * report either first, so it's looked for among the step's events. why: design/2026-12-23-playtest-sounds
 */
const heardIn = (w: World, e: SimEvent): boolean => {
  if (e.who < 0 || e.who >= MAX_SEATS) return false;
  const by = (f: (o: SimEvent) => boolean): boolean => w.events.some((o) => o.who === e.who && f(o));
  if (e.kind === 'cancel') return by((o) => o.kind === 'burst' && o.ev === EV.dismiss);
  const own = e.kind === 'burst' ? !e.ev : e.kind === 'move' ? e.text === 'imbue' : e.kind === 'hit' && e.src === -1 && !e.look && !e.ev;
  // (a burst of another look is something else going off just then: a Blink's parting gift, stone armour breaking)
  return own && by((o) => o.kind === 'cast' && (e.kind !== 'burst' || o.look === e.look));
};

/** The sim's move names, as the moves the ear knows. */
const MOVES: Readonly<Record<string, WeaponMove>> = {
  strike: 'strike', stepin: 'dash', staff: 'strike', lash: 'strike', javelin: 'strike', arrow: 'strike', volley: 'heavy', hail: 'heavy', chargedbolt: 'heavy', sweep: 'sweep', tideslash: 'heavy', firewave: 'heavy', fissure: 'heavy', lance: 'heavy', imbue: 'strike',
  block: 'block', glance: 'block', guardbreak: 'block', parry: 'parry',
  backstep: 'retreat', shovestep: 'retreat', iceslide: 'retreat', flamestep: 'retreat', seedstep: 'retreat', phase: 'retreat', surge: 'retreat', tidewave: 'retreat', flameburst: 'retreat', spark: 'retreat',
  dash: 'dash', swap: 'swap',
};

export function spellSoundOf(spec: SpellSpec): SpellSound {
  const els: SpellSound['els'] = {};
  for (let i = 0; i < N_EL; i++) if (spec.counts[i]) els[elementName(i + 1) as ElementName] = spec.counts[i];
  return { els, shape: shapeOf(spec.shape), lead: elOf(spec.look) ?? undefined, form: spec.shape };
}

/** The spell a seat holds: its sound, a signature that restarts its loop, and the ticks it takes to charge full. */
/** u from the armillary within which its ring's breath of silence is heard. */
const HUSHED = 60;
const atRing = (w: World, l: Listener): boolean => { const [x, y] = byRing(w, [0, 0]); return Math.hypot(l.earX - x, l.earY - y) < HUSHED; };
interface Held { key: number; snd: SpellSound; sig: string; full: number }

export class SoundDirector {
  readonly limiter = new Limiter();
  private loops = new LoopTable<Want>();
  private pending: Req[] = [];
  private crowd = new Crowd();
  /** Whose the event being told is: something you do, or that happens to you, is yours unless its sound says otherwise. */
  private about: Tier = TIER.near;
  /** Which seats are played on this screen, as of the last step. */
  private mine = new Uint8Array(MAX_SEATS);
  /** Recently heard events, for telling a replayed event from a late one: a ring of tick, kind, who. */
  private heard: { tick: number; key: string }[] = [];
  private heardAt = 0;
  /** What each seat was winding up before this step: the sim has put it away by the time the blow is told. */
  private wound = new Uint8Array(MAX_SEATS);
  private late: { e: SimEvent; spell: SpellSound | null; struck: Struck; blow: HeavyBlow | null }[] = [];
  private lastTick = -1;
  private lastNowTick = -1;
  private stillSince = 0;
  private env: EnvName | null = null;
  private mAlive = new Uint8Array(MAX_MISSILES);
  /** Whom each missile had hit by the last step: a Mirror that turned an arrow counts, so only a change is a landing. */
  private mHit = new Int16Array(MAX_MISSILES);
  private mLook = new Uint8Array(MAX_MISSILES);
  private mX = new Float64Array(MAX_MISSILES); private mY = new Float64Array(MAX_MISSILES);
  private mR = new Float64Array(MAX_MISSILES); private mType = new Uint8Array(MAX_MISSILES);
  private prevAi: Uint8Array | null = null;
  private prevWall: Uint8Array | null = null;
  private walked: Float64Array | null = null;
  private lastX: Float64Array | null = null; private lastY: Float64Array | null = null;
  private lastCastTick = new Int32Array(MAX_SEATS).fill(-999);
  private fires = new FireEar();
  private pieces: SetPieces;
  private cries: Cries;
  private jobs: JobSounds;
  private furrow: FurrowSounds;
  private lamps: LampSounds;
  private oath: OathSounds;
  private sworn: OathLandSounds;
  private war: WarSounds;
  private sun: SunSounds;
  private klass: ClassSounds;
  private bell: BellSounds;
  private pass: BellLandSounds;
  private lake: LakeSounds;
  private lakeside: LakesideSounds;
  private scenes: SceneSounds;
  private camp: CampSounds;
  private land: LandLife;
  private water: LandWater;
  private falls: WaterFalls;
  private moments = new MomentSounds();
  private road: RoadLife;
  private stag: StagSounds;
  private fights: RoadFights;
  private village: VillageLife;
  private weary = new Weary();
  private held: (Held | null)[] = new Array(MAX_SEATS).fill(null);
  private frames = 0;
  /** Sustained sounds with an ending of their own, and where they last were. */
  private tails = new Map<string, { plan: () => Plan | null; x: number; y: number }>();
  /** The Sound Lab's ears: which kinds of sound may play (by group, or a loop's first word), whether blows have their punch, and a tap on what's played. */
  hear: ((kind: string) => boolean) | null = null;
  punches = true;
  onPlan: ((name: string, looped: boolean, id?: string) => void) | null = null;
  /** The Sound Lab's "just this part": a plan it returns false for isn't played (a loop it turns away stays silent until it restarts). */
  hearPlan: ((plan: Plan) => boolean) | null = null;
  private frameNow = 0;
  /** When each sustained sound started, real time: a charge let go at once still gets heard. */
  private started = new Map<string, number>();

  /** A charge let go within CHARGE_MIN_S still sounds that long, as a one-shot of its start, so fast clicks still hear a fraction of it. */
  private chargeTail(id: string, lead: ElementName): Plan | null {
    const age = this.frameNow - (this.started.get(id) ?? -1e9);
    this.started.delete(id);
    if (age >= CHARGE_MIN_S) return null;
    const p = composeCharge(lead);
    return { ...p, layers: p.layers.map((l) => ({ ...l, loop: false, at: 0, hold: CHARGE_MIN_S - age, release: 0.08, rateTo: l.rateTo ? l.rate + (l.rateTo - l.rate) * (CHARGE_MIN_S / 2.5) : undefined })) };
  }

  constructor(private sink: SoundSink, private rand: Rand = Math.random) { this.pieces = new SetPieces(rand); this.jobs = new JobSounds(rand); this.furrow = new FurrowSounds(rand); this.lamps = new LampSounds(rand); this.oath = new OathSounds(rand); this.sworn = new OathLandSounds(rand); this.war = new WarSounds(rand); this.sun = new SunSounds(rand); this.klass = new ClassSounds(rand); this.bell = new BellSounds(rand); this.pass = new BellLandSounds(rand); this.lake = new LakeSounds(rand); this.lakeside = new LakesideSounds(rand); this.scenes = new SceneSounds(rand); this.camp = new CampSounds(rand); this.land = new LandLife(rand); this.water = new LandWater(rand); this.falls = new WaterFalls(rand); this.road = new RoadLife(rand); this.stag = new StagSounds(rand); this.fights = new RoadFights(rand); this.village = new VillageLife(rand); this.cries = new Cries(rand, (arch) => { const who = cryOf(ENEMY_NAME[arch]); return who ? CRIES[who].gains.length : 0; }, (arch) => HEAVY.has(arch)); }

  private ok(): boolean { return this.sink.ready; }

  private seen(e: SimEvent): void {
    this.heard[this.heardAt++ & 255] = { tick: e.tick, key: `${e.kind}/${e.who}` };
  }
  private wasHeard(e: SimEvent): boolean {
    const k = `${e.kind}/${e.who}`;
    for (const h of this.heard) if (h && h.key === k && Math.abs(h.tick - e.tick) <= SAME_EVENT_TICKS) return true;
    return false;
  }

  /** The world started over (a room switch, a new match): forget the old one, quietly. */
  private reset(): void {
    for (const id of this.loops.clear()) this.sink.stop(id);
    this.pending = []; this.late = []; this.heard = []; this.heardAt = 0; this.tails.clear();
    this.prevAi = this.prevWall = this.walked = this.lastX = this.lastY = null;
    this.mAlive.fill(0); this.lastCastTick.fill(-999); this.fires.reset(); this.pieces.reset(); this.jobs.reset(); this.furrow.reset(); this.lamps.reset(); this.oath.reset(); this.sworn.reset(); this.sun.reset(); this.war.reset(); this.lake.reset(); this.lakeside.reset(); this.klass.reset(); this.bell.reset(); this.pass.reset(); this.scenes.reset(); this.camp.reset(); this.land.reset(); this.water.reset(); this.falls.reset(); this.road.reset(); this.stag.reset(); this.moments.reset(); this.fights.reset(); this.village.reset(); this.cries.reset(); this.weary.reset();
    this.limiter.reset(); this.crowd.reset();
  }

  /** After each shown sim step. `isLocal`: seats played on this screen hear their own queue. */
  afterStep(w: World, isLocal: (seat: number) => boolean): void {
    const tick = w.clock[0];
    if (tick < this.lastTick) this.reset();
    else if (this.lastTick >= 0 && tick > this.lastTick + JUMPED) { this.jobs.reset(); this.furrow.reset(); this.lamps.reset(); this.oath.reset(); this.sworn.reset(); this.sun.reset(); this.war.reset(); this.lake.reset(); this.lakeside.reset(); this.klass.reset(); this.bell.reset(); this.pass.reset(); this.scenes.reset(); this.camp.reset(); this.road.reset(); this.stag.reset(); this.moments.reset(); this.fights.reset(); this.village.reset(); this.cries.reset(); }
    this.lastTick = tick;
    if (!this.ok()) return;
    for (let i = 0; i < MAX_SEATS; i++) this.mine[i] = w.seats.active[i] && isLocal(i) ? 1 : 0;
    for (const e of w.events) { this.seen(e); if (!heardIn(w, e)) this.onEvent(w, e, isLocal, e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS ? spellSoundOf(specOf(w, e.who)) : null, struckBy(w, e), blowIn(w, e, this.wound)); }
    this.wound.set(w.seats.blowK);
    this.watchMissiles(w);
    this.watchEnemies(w);
    this.watchWalls(w);
    this.watchFeet(w);
    this.watchPieces(w);
    this.watchCries(w);
  }

  /** After each step a rollback replays: keep what was never heard, with the spell as it stood at that tick. */
  replayStep(w: World, localSeat: number): void {
    if (!this.ok()) return;
    for (const e of w.events) {
      if (e.who === localSeat || e.kind === 'queue' || e.kind === 'dry' || e.kind === 'cancel' || this.wasHeard(e)) continue;
      this.seen(e);
      if (heardIn(w, e)) continue;
      this.late.push({ e, spell: e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS ? spellSoundOf(specOf(w, e.who)) : null, struck: struckBy(w, e), blow: blowIn(w, e, this.wound) });
    }
    this.wound.set(w.seats.blowK);
  }

  /** The replay is done: late events sound now. Their missiles and channels are already in the state. */
  postRewind(w: World): void {
    const late = this.late, tick = w.clock[0];
    this.late = [];
    if (!this.ok()) return;
    for (const { e, spell, struck, blow } of late) if (tick - e.tick <= LATE_MAX_TICKS) this.onEvent(w, e, () => false, spell, struck, blow);
  }

  /** `sub` gives a kind of sound its own gap and ceiling within the group: a douse mustn't swallow a shatter. */
  /** The infusion's sound without its sim event: the 3D page's demo (?infusion=, view3d/fx/infusion.ts). */
  infuse(delay = 0): void { this.ask('stinger', 0, 0, () => composeInfusion(delay), 1, true); }

  private ask(group: string, x: number, y: number, make: () => Plan, gain = 1, centred = false, sub = '', tier: Tier = centred ? TIER.you : this.about, open = false): void {
    if (this.hear && !this.hear(group === 'warning' ? 'attack' : group)) return;
    // what's yours has its own room: a crowd of the same kind can't use it up
    this.pending.push({ group, key: group + sub + (tier === TIER.you ? ':you' : ''), x, y, make, gain, centred, tier, open });
  }

  private isMine(seat: number | undefined): boolean { return seat !== undefined && seat >= 0 && seat < MAX_SEATS && this.mine[seat] === 1; }

  /** Is enemy i's attack yours to answer? Aimed at you, or starting close enough to catch you. */
  private threatens(w: World, i: number): boolean {
    const b = w.bodies;
    if (this.isMine(b.target[i])) return true;
    for (let s = 0; s < MAX_SEATS; s++) if (this.mine[s] && Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]) <= MIX.reach) return true;
    return false;
  }

  private onEvent(w: World, e: SimEvent, isLocal: (seat: number) => boolean, spell: SpellSound | null, struck: Struck, blow: HeavyBlow | null): void {
    this.about = this.isMine(e.who) ? TIER.you : TIER.near;
    this.tell(w, e, isLocal, spell, struck, blow);
    this.about = TIER.near;
  }

  private tell(w: World, e: SimEvent, isLocal: (seat: number) => boolean, spell: SpellSound | null, struck: Struck, blow: HeavyBlow | null): void {
    // (a blow that spends its weapon's own runes sounds like what it carries, not like the weapon)
    const own = e.kind === 'move' ? e : e.kind === 'hit' && (FRONT.infuse || FRONT.feel) ? w.events.find((m) => m.kind === 'move' && m.who === e.src && m.text === 'strike') : undefined;
    const r = this.rand, el = elOf(own?.el === undefined ? e.look : own.el || EL.sigil), x = e.x, y = e.y;
    if (toldByDoors(w, e) || toldByWar(w, e) || toldBySun(w, e) || toldByClass(w, e)) return; // (oath-sounds.ts and the like have it)
    switch (e.kind) {
      case 'queue':
        if (isLocal(e.who) && el) { this.ask('ui', x, y, () => composeQueue(el, r), 1, true); }
        return;
      case 'dry':
        if (!isLocal(e.who) || e.text === 'none') return;   // (no spell at all: the runes shake, without a sound)
        // a Sigil cast with no free Binding, and a Shield cast under the reserve, each its own refusal
        this.ask('ui', x, y, e.look === EL.sigil ? composeSigilBlocked : e.look === EL.shield ? composeShieldBlocked : composeDry, 1, true);
        return;
      case 'cancel':
        this.ask('interaction', x, y, () => composeInteraction('cancel', r), isLocal(e.who) ? 1 : 0.6, false, 'cancel');
        return;
      case 'cast':
        if (e.who < 0) { this.onBanner(e.ev ?? EV.none); return; }
        if (spell) {
          this.lastCastTick[e.who] = e.tick;
          // a Blink sounds itself (the 'blink' event), and so does the burst it leaves behind; what an Arcane cast on yourself strips off is its sound
          if (spell.form === 'blink' || spell.shape === 'self' && w.events.some((o) => o.ev === EV.dispel && o.src === e.who && o.amount !== DISPELLED.nothing)) return;
          // what's placed sounds from where it lands, not from the hand
          const out = spell.shape === 'place';
          this.ask('cast', out ? w.seats.castAim[e.who * AIM_AT + 2] : x, out ? w.seats.castAim[e.who * AIM_AT + 3] : y, () => composeSpell(spell, r));
        }
        return;
      case 'hit': {
        if (e.ev === EV.doused) { this.ask('interaction', x, y, () => composeInteraction('douse', r), 1, false, 'douse'); return; }
        if (e.ev === EV.parry) { this.ask('move', x, y, () => composeMove('parry', null, r)); return; }
        if (e.ev === EV.grabbed) { this.ask('attack', x, y, () => composeHit(null, 20, r)); return; }
        // a burn's tick is silent: the burning loop already says so
        if (e.dot || struck === 'zapped' || e.blunted) return;
        const amount = e.amount ?? 0;
        // (an enemy's own blow says who struck in `by`, not `src`)
        const striker = e.by ?? -1, by = striker >= MAX_SEATS && w.bodies.kind[striker] === KIND.enemy ? ENEMY_NAME[w.bodies.arch[striker]] ?? null : null;
        if (amount > 0 && striker >= MAX_SEATS && w.bodies.arch[striker] === ARCH.bees) { this.ask('hit', x, y, () => composeSting(r)); return; }
        if (amount > 0 && blow) { this.ask('hit', x, y, () => composeBlow(blow.weapon, blow.at, blow.el, amount, blow.kills, r), 1, false, '', this.isMine(e.src) ? TIER.you : this.about); return; }   // (your own blow landing matters to you as much as its swing: a crowd mustn't bury it)
        if (amount > 0) this.ask(`hit`, x, y, () => (struck === 'arrow' ? (e.src ?? -1) >= MAX_SEATS && w.bodies.arch[e.src!] === ARCH.boltcart ? composeHit(null, amount, r, true, false, 'boltcart') : composeArrow('body', r) : struck === 'chop' || struck === 'plant' ? composeVineHit(el, amount, struck === 'chop', r) : composeHit(el, amount, r, this.punches && struck !== 'held', struck === 'sword', by)), 1, false, '',
          // what hurts you, then what you or an enemy near you did; one friend's blows on something else can go under
          this.about === TIER.near && (e.src ?? -1) >= 0 && e.src! < MAX_SEATS && !this.isMine(e.src) ? TIER.back : this.about);
        return;
      }
      case 'heal': this.ask('heal', x, y, () => composeHeal(r)); return;
      case 'burst': {
        // the battery's well bursting as it gives out: heard from anywhere (art/power-down.ts overload)
        if (e.ev === EV.wellDry) { this.ask('stinger', x, y, composeWellBurst, 1, true); return; }
        // rules D: a coat running out, a charged wall bursting, a puddle boiling to steam
        if (e.ev === EV.coatSpent) { this.ask('burst', x, y, composeCoatSpent, 1, false, 'coat'); return; }
        if (e.ev === EV.chargeBurst) { this.ask('burst', x, y, composeChargeBurst, 1, false, 'charge'); return; }
        if (e.ev === EV.boil) { this.ask('burst', x, y, composeBoil, 1, false, 'boil'); return; }
        // the party gaining an element at a well or the battery's crystal: the infusion's beats, in time with the local wizard's (view3d/fx/infusion.ts)
        if (e.ev === EV.infuse && e.who < 0) { // (a wizard's own, the yard's, has a `who`)
          const seats: number[] = [];
          for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard) seats.push(s);
          const k = Math.max(0, seats.findIndex(isLocal));
          this.ask('stinger', x, y, () => composeInfusion(k * INF.stagger), 1, true);
          return;
        }
        // a burst a tick or two after its cast: the cast already is that sound (heardIn has the ones in the same step)
        if (e.who >= 0 && e.who < MAX_SEATS && e.tick - this.lastCastTick[e.who] <= 2) return;
        if (e.who === WILD || (e.who === TERRAIN && (w.trip || w.yoke))) return; // thorns nobody raised, an old gate's doors and a yoke's roots: watchWalls, road-fights.ts and furrow-sounds.ts have them
        if (e.ev === EV.dismiss) { this.ask('dismiss', x, y, () => composeDismiss(el ?? 'arcane', r)); return; }
        if (e.ev === EV.wallBreak && e.who >= MAX_SEATS && e.look === EL.shield) { this.ask('burst', x, y, composePaneBurst, 1, false, 'pane'); return; } // an enemy's glass
        // a fire pot's: the same one that watchMissiles may hear landing
        if (e.who >= MAX_SEATS && e.look === EL.fire && w.bodies.arch[e.who] === ARCH.firepot) { this.ask('burst', x, y, () => composePotBurst(r), 1, false, 'pot'); return; }
        // (the chief's ham: watchMissiles hears it land; on foot he slams as a brute does)
        if (e.who >= MAX_SEATS && w.bodies.arch[e.who] === ARCH.chief && hamAt(w, x, y)) return;
        const size = Math.max(0.4, (e.amount ?? 1) / 2);
        this.ask('burst', x, y, () => composeImpact(el ?? 'arcane', size * 1.4, r, !!el));
        return;
      }
      case 'zap': {
        // an orb's strike has its own sound once one is chosen; until then only its element's hit is heard (not a Lightning zap)
        if (e.ev === EV.orbital) {
          const orb = composeOrbStrike(r);
          if (orb) this.ask('orbstrike', x, y, () => orb);
          return;
        }
        this.ask('zap', x, y, () => composeImpact('lightning', 0.4, r), 0.7);
        return;
      }
      case 'surge': this.ask('zap', x, y, () => composeImpact('lightning', 0.6, r)); return;
      case 'blink': if (e.ev !== EV.back) this.ask('move', x, y, () => composeBlink(r)); return;
      case 'shatter': if (big(w, e.who)) this.ask('interaction', x, y, () => composeIceBody('break', r), 1, false, 'shatter'); else this.ask('interaction', x, y, () => composeInteraction('shatter', r), 1, false, 'shatter'); return;
      case 'freeze': if (big(w, e.who)) this.ask('interaction', x, y, () => composeIceBody('set', r), 1, false, 'freeze'); else this.ask('interaction', x, y, () => composeInteraction('freeze', r), 1, false, 'freeze'); return;
      case 'fizzle':
        if (e.ev === EV.death) {
          if (e.look === ARCH.bees) { this.ask('death', x, y, () => composeBeesGone(r)); return; }
          if (e.look === ARCH.wardrum) { this.ask('death', x, y, () => composeDrumBreak(r)); return; }
          if (e.look === ARCH.rootwalker || e.look === ARCH.rootling) { this.ask('death', x, y, () => composeDeath(ENEMY_NAME[e.look!], null, r)); return; }
          if (e.look === ARCH.bellLeg) return; // (bell-sounds.ts)
          if (PLANTS.has(e.look ?? 0)) { this.ask('death', x, y, () => composeVineBreak(r)); return; }
          // a plain blow, the blade's or a guard's, brings no element to the death: what it struck with is the hit's to say
          const plain = e.shape === HIT_KIND.melee && (e.el === EL.sigil || e.el === EL.earth);
          if (e.look === ARCH.firepot && (e.el === EL.fire || ((e.status ?? 0) & STATUS_BIT.burning))) this.ask('burst', x, y, () => composePotBurst(r), 1, false, 'pot'); // (his pots go off at his feet)
          const kind = ENEMY_NAME[e.look ?? 0] ?? 'swarmer', killer = plain ? null : elOf(e.el);
          this.ask('death', x, y, () => composeDeath(kind, killer, r));
        } else if (e.ev === EV.downed) this.ask('death', x, y, composeDowned);
        else if (e.ev === EV.blocked && (e.by ?? -1) >= MAX_SEATS && !onWheel(w, e.by!)) this.ask('impact', x, y, () => composeShieldKnock(wornOf(w, e.by!) > 0.5 ? 'worn' : 'wood', r), 1, false, 'shield');
        else if (e.ev === EV.blocked) this.ask('impact', x, y, () => (onWheel(w, e.by ?? e.who) ? composeWheelBlock(r) : composeBlocked(r)));
        else if (e.ev === EV.rallyBroken) this.ask('ui', x, y, () => composeUi('error'));
        return;
      case 'move': {
        const m = e.met === 0 ? 'miss' : MOVES[e.text ?? ''];
        if (blow) return;   // (its hit is heard, and a swing under that would only hide it)
        if (m) this.ask('move', x, y, () => composeMove(m, el, r));
        return;
      }
      case 'note':
        if (e.ev === EV.chargeFull) {
          // thrown from the hand (its runes in `amount`) it is the heal-stone or the Rock, whatever that carries; else a nova or burst
          this.ask('cast', x, y, () => composeChargeFull(!e.amount ? 'arcane' : elOf(e.el) === 'life' ? 'life' : 'earth', r), isLocal(e.who) ? 1 : 0.45, false, 'full');
          for (const id of this.started.keys()) if (id.startsWith(`charge:${e.who}|`)) this.started.delete(id);   // a rise that filled needs no tail
          return;
        }
        if (e.ev === EV.guardGone) { this.ask('impact', x, y, () => composeShieldBreaks(r), 1, false, 'breaks'); return; }
        if (e.ev === EV.shotStopped) { this.ask('impact', x, y, () => composeRockStops(r), 1, false, 'rock'); return; }
        if (e.ev === EV.knock) { this.ask('move', x, y, () => composeMove('knock', null, r), 1, false, 'knock'); return; }
        if (e.ev === EV.bindingBack) { this.ask('ui', x, y, composeBindingBack, isLocal(e.who) ? 1 : 0.4, isLocal(e.who), isLocal(e.who) ? 'bind' : 'bind-other'); return; }
        if (e.ev === EV.dispel) { if (e.amount === DISPELLED.nothing) return; this.ask('cast', x, y, composeDispel, isLocal(e.src ?? -1) ? 1 : 0.7, false, 'dispel'); return; }
        // a goblin caster begins: a warning, if it is you he means
        if (e.ev === EV.castBegins) {
          const cast = elOf(e.look), vidar = w.klass && classNow(w)?.vidar === e.who, you = vidar || this.threatens(w, e.who) || this.isMine(w.magic?.onto[e.who]); // (Vidar means all who stand before him, and `onto` is the goblin casters')
          if (cast === 'fire' || cast === 'cold' || cast === 'life' || cast === 'shield' || cast === 'water' || cast === 'earth') this.ask(you ? 'warning' : 'attack', x, y, () => composeCaster(cast, r), 1, false, 'cast', you ? TIER.you : TIER.near);
          return;
        }
        if (e.ev === EV.kingCalls) { this.ask('attack', x, y, composeHornBlast, 1, false); return; }
        if (e.ev === EV.horn) { this.ask('stinger', x, y, composeHorn, 1, true, 'horn'); return; }
        // graduation's lanterns (sim teaching.ts); the first graduate's is who -1
        if (e.ev === EV.benchChime && goingHome(w)) this.ask('stinger', x, y, composeLanternHome, isLocal(e.who) ? 0.75 : 0.35, true, isLocal(e.who) ? 'bench' : 'bench-other');
        else if (e.ev === EV.benchChime) this.ask('stinger', x, y, () => composeBench(e.who + 1), 1, true, 'bench');
        else if (e.ev === EV.benchBurst) this.ask('stinger', x, y, composeWellBurst, 0.7, true);
        // silent here: the crystal lit, and the returning glass's panes and end (EV.wellLit, glassPane, glassEnd); see design/2026-12-22-crystal-bursts
        return;
      case 'todo': return;
    }
  }

  private onBanner(ev: number): void {
    const k = ev === EV.waveStart || ev === EV.newRun ? 'wave' : ev === EV.waveClear ? 'clear' : ev === EV.runOver || ev === EV.wiped ? 'lose' : null;
    if (k) this.ask('stinger', 0, 0, () => composeStinger(k), 1, true);
  }

  /** Missiles that ended since the last shown step land with their element. */
  private watchMissiles(w: World): void {
    const m = w.missiles;
    for (let j = 0; j < MAX_MISSILES; j++) {
      const ended = !m.alive[j] && this.mAlive[j];
      if (ended && this.mType[j] === MISSILE.pot) this.ask('burst', this.mX[j], this.mY[j], () => composePotBurst(this.rand), 1, false, 'pot');
      else if (ended && this.mType[j] === MISSILE.ham) this.ask('burst', this.mX[j], this.mY[j], () => composeHamLands(this.rand), 1, false, 'ham');
      else if (ended && (this.mType[j] === MISSILE.arrow || this.mType[j] === MISSILE.great || this.mType[j] === MISSILE.shot)) {
        const x = this.mX[j], y = this.mY[j], spent = m.life[j] <= 0; // (flown out its range: down into the ground)
        if (m.lastHit[j] < 0 || m.lastHit[j] === this.mHit[j]) this.ask('impact', x, y, this.mType[j] === MISSILE.great ? () => composeBoltLands(this.rand) : () => composeArrow(spent && this.floorAt(w, x, y) !== 'stone' ? 'ground' : 'wall', this.rand)); // in a body, the hit is the sound
      } else if (ended) {
        const el = elOf(this.mLook[j]) ?? 'arcane', size = this.mType[j] === 1 ? 1.6 : 0.5 + Math.min(0.8, this.mR[j]), x = this.mX[j], y = this.mY[j];
        const thrown = this.mType[j] === 1; // read now: the slot may be reused before the plan is made
        // (stopped by a shield or by rock: that is what is heard, over the spell's own landing)
        const stopped = w.events.some((e) => (e.ev === EV.blocked || e.ev === EV.shotStopped) && Math.hypot(e.x - x, e.y - y) < 1.6);
        this.ask('impact', x, y, () => (thrown ? composeMissileLand(el, size, this.rand) : composeImpact(el, size, this.rand)), stopped ? 0.35 : 1);
      }
      this.mAlive[j] = m.alive[j];
      this.mHit[j] = m.lastHit[j];
      if (m.alive[j]) { this.mLook[j] = m.look[j]; this.mX[j] = m.x[j]; this.mY[j] = m.y[j]; this.mR[j] = m.r[j]; this.mType[j] = m.type[j]; }
    }
  }

  /** An enemy's attack beats, from its ai state: the wind-up's telegraph, then the blow as it leaves. */
  private watchEnemies(w: World): void {
    const b = w.bodies, r = this.rand;
    if (!this.prevAi) this.prevAi = new Uint8Array(b.ai.length);
    const prev = this.prevAi;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      const ai = b.ai[i], was = prev[i];
      prev[i] = ai;
      if (b.kind[i] !== KIND.enemy || ai === was) continue;
      const kind = ENEMY_NAME[b.arch[i]];
      // (at its work nobody is being attacked: road-life.ts gives the blow its sound)
      if (!kind || worksAt(w, i) !== undefined) continue;
      const x = b.x[i], y = b.y[i], tier = this.threatens(w, i) ? TIER.you : TIER.back;
      const leaps = ARCHETYPES[b.arch[i]].charge?.leaps && charging(w, i);
      if (ai === AI.windup) this.ask(tier === TIER.you ? 'warning' : 'attack', x, y, () => (leaps ? composeLeap('crouch', r) : composeTelegraph(kind, r)), 1, false, '', tier);
      else if (was === AI.dash && b.hp[i] > 0 && ARCHETYPES[b.arch[i]].charge?.leaps) this.ask('attack', x, y, () => composeLeap('land', r), 1, false, '', tier);
      else if ((ai === AI.cooldown && was === AI.windup) || ai === AI.dash) this.ask('attack', x, y, () => composeStrike(kind, r), 1, false, '', tier);
    }
  }

  /** A rock wall that was standing and isn't any more has broken, or run out. */
  private watchWalls(w: World): void {
    const wl = w.walls;
    if (!this.prevWall) { this.prevWall = Uint8Array.from(wl.type); return; }
    for (let k = 0; k < wl.type.length; k++) {
      if (this.prevWall[k] === 1 && !wl.type[k]) {
        const x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
        // (thorns nobody raised wither all at once, and an old gate's doors open: road-fights.ts; a hedge of thorns burnt or cut through breaks as wood)
        if (wl.owner[k] >= 0) this.ask('burst', x, y, () => composeRockBreak(this.rand)); else if (wl.owner[k] === WILD && (thornsStand(w) || w.walls.bit[k] > 0)) this.ask('burst', x, y, () => composeVineBreak(this.rand));
      }
      this.prevWall[k] = wl.type[k];
    }
  }

  /** What lies under a foot at (x, y), from the view: the sim only knows water. */
  underfoot: ((x: number, y: number) => Underfoot) | null = null;
  /** Does (x, y) lie in a country with sounds of its own? From the view, like the ground. */
  country: ((x: number, y: number) => Country | undefined) | null = null;
  /** The bird in the picture that has begun to sing since this was last asked. From the view. */
  sings: (() => { x: number; y: number; kind: string } | null) | null = null;
  /** How fast the water at (x, y) is drawn running (1: a river's plain current). From the view too. */
  current: ((x: number, y: number) => number) | null = null;
  /** The waterfall nearest to (x, y). From the view too. */
  fall: ((x: number, y: number) => FallSpot | null) | null = null;
  /** What a wizard steps on: a puddle or low water by the sim, else the ground as it's drawn. */
  private floorAt(w: World, x: number, y: number): Underfoot {
    const c = cellAt(w, x, y);
    if (c >= 0 && w.surf.kind[c] === SURF.floe) return 'stone';
    if (c >= 0 && (w.surf.kind[c] === SURF.water || w.terrain.water[c])) return 'water';
    const on = c >= 0 && w.surf.kind[c] === SURF.ice ? 'stone' : this.underfoot?.(x, y) ?? 'stone';
    return on === 'water' ? 'stone' : on; // (the sea where one can walk on it is ice or a deck)
  }

  /** Footfalls by distance walked: wizards and brutes (a whole wave's feet would be noise). */
  private watchFeet(w: World): void {
    const b = w.bodies, n = b.kind.length;
    if (!this.walked) { this.walked = new Float64Array(n); this.lastX = Float64Array.from(b.x); this.lastY = Float64Array.from(b.y); return; }
    for (let i = 0; i < n; i++) {
      const k = b.kind[i], heavy = k === KIND.enemy && TREADS.has(b.arch[i]);
      if (k !== KIND.wizard && !heavy && !isRival(w, i)) continue;
      const d = Math.hypot(b.x[i] - this.lastX![i], b.y[i] - this.lastY![i]);
      this.lastX![i] = b.x[i]; this.lastY![i] = b.y[i];
      if (d > 1) continue; // a blink, a rollback snap
      this.walked[i] += d;
      if (this.walked[i] >= (heavy ? STRIDE * 1.6 : STRIDE)) {
        this.walked[i] = 0;
        const x = b.x[i], y = b.y[i];
        this.ask('foot', x, y, () => composeFootstep(this.rand, heavy ? ENEMY_NAME[b.arch[i]] : null, heavy ? 'stone' : this.floorAt(w, x, y)), 1, false, '', this.isMine(i) ? TIER.near : TIER.back);
      }
    }
  }

  /** Enemies charging out of a portal call out as they come, and those on the harbor's floes over the water (cries.ts). */
  private watchCries(w: World): void {
    const me = this.mine.indexOf(1), b = w.bodies, dt = 1 / 60;
    for (const { x, y, arch, take, rate, gain, wait, far } of [...this.cries.step(w, dt), ...(me < 0 ? [] : [...this.cries.afloat(w, dt, b.x[me], b.y[me]), ...this.cries.onRoad(w, dt, b.x[me], b.y[me])])]) {
      const who = cryOf(ENEMY_NAME[arch]);
      if (who) this.ask('cry', x, y, () => composeCry(who, take, rate, wait, far), gain, false, wait ? 'answer' : '', TIER.near, true);
    }
  }

  /** The hammer, the wagons, the lighthouse, the court and the letters (set-pieces.ts). A bolt about to fall on you is a warning like an enemy's. */
  private watchPieces(w: World): void {
    for (const { x, y, make, group = 'piece' } of this.jobs.step(w)) this.ask(group, x, y, make, 1, false, 'job');
    for (const { x, y, make, group = 'piece' } of this.furrow.step(w, 1 / 60)) this.ask(group, x, y, make, 1, false, 'furrow', TIER.near, true);
    for (const { x, y, make, group = 'piece' } of this.lamps.step(w, 1 / 60)) this.ask(group, x, y, make, 1, false, 'lamps', TIER.near, true);
    for (const { x, y, make, group = 'piece', aimed } of this.oath.step(w, 1 / 60)) { const yours = aimed !== undefined && this.isMine(aimed); this.ask(yours ? 'warning' : group, x, y, make, 1, false, 'oath', yours ? TIER.you : TIER.near, true); }
    for (const { x, y, make, group = 'piece' } of this.war.step(w, 1 / 60)) this.ask(group, x, y, make, 1, false, 'war', TIER.near, true);
    for (const { x, y, make, group = 'piece' } of this.sworn.step(w, 1 / 60)) this.ask(group, x, y, make, 1, false, 'sworn', group === 'foot' ? TIER.back : TIER.near, true);
    for (const { x, y, make, group = 'piece' } of this.sun.step(w)) this.ask(group, x, y, make, 1, false, 'sun', TIER.near, true);
    for (const { x, y, make, group = 'piece', aimed } of this.klass.step(w)) { const yours = aimed !== undefined && this.isMine(aimed); this.ask(yours ? 'warning' : group, x, y, make, 1, false, 'class', yours ? TIER.you : TIER.near, true); }
    for (const { x, y, make, group = 'piece', aimed } of this.bell.step(w, 1 / 60)) { const yours = aimed !== undefined && this.isMine(aimed); this.ask(yours ? 'warning' : group, x, y, make, 1, false, 'bell', yours ? TIER.you : TIER.near, true); }
    for (const { x, y, make, group = 'piece' } of this.pass.step(w, 1 / 60, this.mine.indexOf(1))) this.ask(group, x, y, make, 1, false, 'pass', group === 'foot' ? TIER.back : TIER.near, true);
    for (const { x, y, make, group = 'piece' } of this.lake.step(w, 1 / 60)) this.ask(group, x, y, make, 1, false, 'lake', group === 'foot' ? TIER.back : TIER.near, true);
    for (const { x, y, make, group = 'piece', aimed } of this.lakeside.step(w, 1 / 60)) { const yours = aimed !== undefined && this.isMine(aimed); this.ask(yours ? 'warning' : group, x, y, make, 1, false, 'lakeside', yours ? TIER.you : TIER.near, true); }
    for (const { x, y, make } of this.scenes.step(w)) this.ask('scene', x, y, make, 1, false, 'scene', TIER.near, true);
    for (const { x, y, make, gain = 1 } of this.camp.step(w, 1 / 60, this.mine.indexOf(1))) this.ask('piece', x, y, make, gain, false, 'camp');
    for (const { x, y, make } of this.land.step(w, 1 / 60, this.mine.indexOf(1), this.underfoot, this.country, this.sings)) this.ask('land', x, y, make, 1, false, '', TIER.back);
    for (const { x, y, make } of this.water.step(w, 1 / 60, this.mine.indexOf(1), this.underfoot, this.current)) this.ask('land', x, y, make, 1, false, 'shore', TIER.back, true);
    this.falls.step(w, 1 / 60, this.mine.indexOf(1), this.fall);
    for (const { x, y, make } of this.stag.step(w)) this.ask('piece', x, y, make, 1, false, 'stag', TIER.near, true);
    for (const { x, y, make, group = 'piece' } of this.road.step(w, 1 / 60, this.mine.indexOf(1))) this.ask(group, x, y, make, 1, false, 'road', group === 'piece' ? TIER.near : TIER.back, group === 'piece');
    for (const { x, y, make } of this.moments.step(w, 1 / 60)) this.ask('piece', x, y, make, 1, false, 'moment', TIER.near, true);
    // (`open`: a fight you hurry to, and doors seen from between houses, aren't lost behind one)
    for (const { x, y, make } of this.fights.step(w, 1 / 60, this.mine.indexOf(1))) this.ask('piece', x, y, make, 1, false, 'fights', TIER.near, true);
    for (const { x, y, make } of this.village.step(w, 1 / 60, this.mine.indexOf(1))) this.ask('land', x, y, make, 1, false, 'folk', TIER.back);
    for (const { x, y, make, aimed, seat, gain = 1, over } of this.pieces.step(w, this.mine.indexOf(1))) {
      if (over) this.pending = this.pending.filter((q) => !(q.group === 'impact' || q.group === 'burst') || Math.hypot(q.x - x, q.y - y) > over);
      const yours = aimed !== undefined && this.isMine(aimed);
      this.ask(yours ? 'warning' : 'piece', x, y, make, seat === undefined || this.isMine(seat) ? gain : gain * 0.35, false, '', yours ? TIER.you : TIER.near, true);
    }
  }

  /** Everything sustained stops, and whatever should still be sounding starts over as it now is. */
  restartLoops(): void {
    for (const id of this.loops.clear()) { this.sink.stop(id); this.onPlan?.('', true, id); }
    this.tails.clear();
  }

  /** The sim stands still while a menu is open offline; the UI still clicks. */
  ui(kind: UiSound): void {
    if (!this.ok()) return;
    this.ask('ui', 0, 0, () => composeUi(kind), 1, true);
  }

  /** The spell a seat is holding. Compiling one is costly and this runs every frame, so it's kept until the seat's spell changes. */
  private heldSpell(w: World, i: number): Held {
    const s = w.seats;
    let key = s.castId[i] * 2 + s.dragged[i];
    for (let k = 0; k < s.castLen[i]; k++) key = key * 11 + s.castQueue[i * QUEUE_MAX + k];
    const c = this.held[i];
    if (c && c.key === key) return c;
    const spec = specOf(w, i), snd = spellSoundOf(spec);
    return (this.held[i] = { key, snd, sig: spec.title + '/' + snd.shape, full: chargeTicks(spec) });
  }

  /** What the state says should be sounding, nearest first. */
  private wanted(w: World, l: Listener): Map<string, Want> {
    const out: [number, string, Want][] = [];
    const add = (id: string, want: Want) => { if (!this.hear || this.hear(id.split(/[:|]/)[0])) out.push([this.loopTier(id) === TIER.you ? -1 : Math.min(Math.hypot(want.x - l.cx, want.y - l.cy), Math.hypot(want.x - l.earX, want.y - l.earY)) * (this.loops.has(id) ? LOOP_STAY : 1), id, want]); };
    const s = w.seats, b = w.bodies, z = w.zones, m = w.missiles;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!inSeat(w, i)) continue;
      const ph = s.phase[i];
      if (ph === PHASE.channel) {
        const { snd, sig } = this.heldSpell(w, i);
        add(`chan:${i}|${sig}`, { plan: () => composeSustain(sustainOf(snd), this.rand), tail: () => composeStop(sustainOf(snd), this.rand), x: b.x[i], y: b.y[i], gain: 1 });
      } else if (ph !== PHASE.charge && s.weaponArm[i] && s.chargeT[i] > 0) {
        // an Arcane nova or burst charges in the hands, before its cast; every rise ends as the charge fills (EV.chargeFull)
        const spec = chargingSpec(w, i), id = `charge:${i}|arcane`;
        if (spec && s.chargeT[i] < chargeTicks(spec)) add(id, { plan: () => composeCharge('arcane'), tail: () => this.chargeTail(id, 'arcane'), x: b.x[i], y: b.y[i], gain: 1 });
      } else if (ph === PHASE.charge && s.chanTicks[i] < this.heldSpell(w, i).full) {
        const lead = this.heldSpell(w, i).snd.lead ?? 'earth';
        const id = `charge:${i}|${lead}`;
        add(id, { plan: () => composeCharge(lead), tail: () => this.chargeTail(id, lead), x: b.x[i], y: b.y[i], gain: 1 });
      }
    }
    // an aura sounds for as long as it lasts, each element in it its own
    for (const i of wearersAbout(w)) {
      const worn = aurasOn(w, i);
      if (!worn.length) continue;
      for (let e = 0; e < N_EL; e++) {
        if (!worn.some((k) => auraRunes(w, k, e + 1))) continue;
        const el = elOf(e + 1), plan = el ? composeAuraLoop(el, this.rand) : null;
        if (plan) add(`aura:${i}|${el}`, { plan: () => plan, x: b.x[i], y: b.y[i], gain: 1 });
      }
    }
    // a caster holding fields whose Concentration runs low hears them strain (the look: view3d/fx/force-field.ts strainOf), faint
    // at 45% of their headroom, full at the reserve
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!inSeat(w, i)) continue;
      const max = concMax(w, i);
      if (max <= STRUCT.reserve) continue;
      const strain = Math.min(1, Math.max(0, (0.45 - (s.conc[i] - STRUCT.reserve) / (max - STRUCT.reserve)) / 0.35));
      if (strain <= 0) continue;
      let holds = false;
      for (let k = 0; k < MAX_WALLS && !holds; k++) holds = w.walls.owner[k] === i && (w.walls.type[k] === WALL.barrier || w.walls.type[k] === WALL.curtain);
      if (holds) add(`conc:${i}|low`, { plan: composeConcLow, x: b.x[i], y: b.y[i], gain: 0.3 + 0.7 * strain });
    }
    const dv = w.devices;
    // circling orbitals are silent: they can sit on you for a long time
    // a turret's spray or beam is held, as a wizard's is (sim structures.ts)
    for (let k = 0; k < MAX_DEVICES; k++) {
      if (dv.type[k] !== DEVICE.turret || dv.chan[k] <= 0) continue;
      const snd = spellSoundOf(compile(queueFromCounts(dv.els, k), 'force'));
      add(`chan:device${k}|${snd.shape}`, { plan: () => composeSustain(sustainOf(snd), this.rand), tail: () => composeStop(sustainOf(snd), this.rand), x: dv.x[k], y: dv.y[k], gain: 0.8 });
    }
    for (let k = 0; k < MAX_ZONES; k++) {
      const t = z.type[k];
      const plan = t === ZONE.rain ? composeRain : t === ZONE.steam ? composeSteamCloud : t === ZONE.spring ? composeSpring : t === ZONE.spark ? composeSparkField
        : t === ZONE.frost ? () => composeFrostFog(this.rand) : null;
      if (plan) add(`zone:${k}|${t}`, { plan, tail: t === ZONE.rain ? composeRainStop : undefined, x: z.x[k], y: z.y[k], gain: 1 });
    }
    // missiles in flight, a thin trail of their element; a few are enough
    let flying = 0;
    for (let j = 0; j < MAX_MISSILES && flying < 3; j++) {
      if (!m.alive[j] || m.type[j] === MISSILE.arrow || m.type[j] >= MISSILE.pot) continue;
      const el = elOf(m.look[j]);
      if (el) { flying++; add(`flight:${j}|${el}`, { plan: () => composeFlight(el), x: m.x[j], y: m.y[j], gain: 1 }); }
    }
    // the battery's well overloading: a drone that climbs as it nears bursting, centred on you wherever you are
    const o = overload(w);
    if (o > 0.05) { const stage = Math.min(3, Math.floor(o * 4)); add(`well:overload|${stage}`, { plan: () => composeWellOverload(stage), x: l.cx, y: l.cy, gain: 0.5 + 0.5 * o }); }
    // graduation's lanterns failing: the same drone, climbing until they burst
    const bench = w.teach?.state[TS.phase] === LESSON_PHASE.dying && w.teach.state[TS.t] < T(LESSON.burst) ? benchAt(w) : undefined;
    if (bench) { const u = w.teach!.state[TS.t] / T(LESSON.burst), stage = Math.floor(u * 4); add(`well:overload|${stage}`, { plan: () => composeWellOverload(stage), x: bench.x, y: bench.y, gain: 0.5 + 0.5 * u }); }
    // the yard's drum breaking loose and running wild: the same drone, climbing with it and with each crack
    if (drumLoose(w)) { const st = w.drum!.state, u = st[DS.phase] === DRUM_PHASE.breaking ? 0.7 * st[DS.t] / T(DRUM.breaking) : 0.7 + 0.3 * st[DS.cracks] / Math.max(1, st[DS.need]), stage = Math.min(3, Math.floor(u * 4)), [x, y] = drumAt(w); add(`well:overload|${stage}`, { plan: () => composeWellOverload(stage), x, y, gain: 0.5 + 0.5 * u }); }
    for (const h of [...this.jobs.hums(w, l), ...this.camp.hums(w, l)]) add(h.id, h);
    for (const h of [...this.water.hums(), ...this.falls.hums(), ...this.fights.hums(w), ...this.oath.hums(w, l), ...this.sworn.hums(l), ...this.war.hums(w, l), ...this.sun.hums(w, l), ...this.lake.hums(w, l), ...this.furrow.hums(w, l), ...this.moments.hums(), ...this.pass.hums()]) add(h.id, { ...h, open: true });
    for (const h of this.pieces.hums(w, l)) add(h.id, { ...h, open: true });
    const fire = this.fires.hear(w, l, this.frameNow);
    if (fire.bodies) add('burn|fire', { plan: composeBurning, ...fire.bodies });
    if (fire.ground) add('floorfire|fire', { plan: composeFloorFire, ...fire.ground });
    out.sort((p, q) => p[0] - q[0]);
    const map = new Map<string, Want>();
    for (const [, id, want] of out.slice(0, MAX_LOOPS)) map.set(id, want);
    return map;
  }

  /**
   * Once a frame: send out what the steps asked for, within the limits, and bring the sustained
   * sounds in line with the state. `now` is real time in seconds.
   */
  frame(w: World, l: Listener, now: number): void {
    this.frameNow = now;
    if (!this.ok()) { this.pending = []; return; }
    this.frames++;
    const env = envOfRoom(w.def.id);
    if (env !== this.env) { this.env = env; this.sink.setEnv(env); }
    const hush = silence(w);
    // a pause leaves it playing: the place is still there behind the menu
    if (this.frames % AMBIENCE_FRAMES === 1) {
      const set = ambienceSet();
      const bed = set ? ambienceAt(w, l.earX, l.earY, set, ambienceMood()) : SILENT;
      // after the silence the background comes back a little flat, and stays that way
      this.sink.ambience(hush ? offKey(bed) : bed);
    }
    this.limiter.frame();
    // the room's own rock, as near the line as it is, counts as well as the walls that come and go
    const placeAt = (x: number, y: number, open = false): Place => open ? placeOf(x, y, l, null) : placeOf(x, y, l, w.walls, terrainBetween(w.terrain, l.earX, l.earY, x, y));
    if (this.pending.length) {
      const reqs = this.pending;
      this.pending = [];
      if (reqs.length > 1) reqs.sort((a, b) => (b.tier === TIER.you ? 1 : 0) - (a.tier === TIER.you ? 1 : 0) || RULES[b.group].prio - RULES[a.group].prio);
      for (const q of reqs) {
        const place = q.centred ? { pan: 0, gain: 1, lowpass: 20000, wet: 0.4 } : placeAt(q.x, q.y, q.open);
        if (place.gain * q.gain < INAUDIBLE) continue;
        const rule = RULES[q.group], g = this.limiter.admit(q.key, rule, now, rule.len, rule.prio >= 9 || q.tier === TIER.you);
        if (!g) continue;
        const plan = q.make();
        if (this.hearPlan && !this.hearPlan(plan)) continue;
        // (the menu's clicks are meant to sound the same, however often, and a rune's key is levelled take by take in its recipe)
        if (q.group !== 'ui') vary(plan, this.rand);
        const mine = q.tier === TIER.you, tired = q.group === 'ui' || (q.group === 'warning' && mine) ? 1 : this.weary.play(plan.name, now, mine);
        this.sink.play(plan, place, q.gain * g * tired * this.crowd.gain(q.tier, now), q.tier);
        this.crowd.add(now);
        if (q.group === 'warning') this.sink.dip();
        this.onPlan?.(plan.name, false);
      }
    }
    // the sim standing still (a pause, a stalled link): sustained sounds fade until it moves again
    if (tickOf(w) !== this.lastNowTick) { this.lastNowTick = tickOf(w); this.stillSince = now; }
    const still = now - this.stillSince > STILL_S;
    // (the armillary's silence, and the breath as its ring is home; a pause or a stalled link inside either must not hold the menu's clicks mute)
    this.sink.mute((silence(w) === 1 || (hushed(w) && atRing(w, l))) && !still);
    const want = still ? new Map<string, Want>() : this.wanted(w, l);
    const d = this.loops.sync(want);
    for (const id of d.stop) {
      this.sink.stop(id);
      const t = this.tails.get(id), plan = t && !still ? t.plan() : null;
      this.tails.delete(id);
      if (t && plan && (!this.hearPlan || this.hearPlan(plan))) { this.sink.play(vary(plan, this.rand), placeAt(t.x, t.y), 1, this.loopTier(id)); this.onPlan?.(plan.name, false); }
      this.onPlan?.('', true, id);
    }
    for (const { id, want: q } of d.start) {
      const plan = q.plan();
      if (!this.hearPlan || this.hearPlan(plan)) { this.sink.loop(id, plan, placeAt(q.x, q.y, q.open), q.gain, this.loopTier(id)); this.onPlan?.(plan.name, true, id); }
      if (q.tail) this.tails.set(id, { plan: q.tail, x: q.x, y: q.y });
      this.started.set(id, this.frameNow);
    }
    for (const { id, want: q } of d.update) { const t = this.tails.get(id); if (t) { t.x = q.x; t.y = q.y; } }
    if (this.frames % 4 === 0) for (const { id, want: q } of d.update) this.sink.place(id, placeAt(q.x, q.y, q.open), q.gain);
  }

  /** Your own held spell, charge or strain is yours; every other sustained sound is part of the fight. */
  private loopTier(id: string): Tier {
    const seat = /^(?:chan|charge|conc):(\d+)\|/.exec(id);
    return seat && this.isMine(+seat[1]) ? TIER.you : TIER.near;
  }

  get loopCount(): number { return this.loops.size; }
}

const sustainOf = (s: SpellSound): SpellSound => ({ ...s, shape: s.shape === 'spray' ? 'spray' : 'beam' as ShapeName });
