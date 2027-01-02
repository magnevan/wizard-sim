/**
 * The cosmetic state the bodies' poses need beyond the sim's own (view3d/bodies.ts): how far each body has walked and
 * how fast, its steps when it turns on the spot, its hit flash, each seat's last weapon blow or cast and its combo,
 * the eased Force pose, each enemy's swing count and the time from its hit, and the deaths of the warband. Read from
 * the sim each step, never written back; turned into the RigState art/live-pose.ts reads to pick a pose.
 *
 * The notes below that cite view.ts (the retired pixel view's body tracking) say where a number came from. No canvas.
 */
import { wornOf } from '../guard-hits';
import { harborModel } from './harbor-folk';
import { harborPerson, bucketHandOf, CAMP, OLD, PATIENTS, courtBram, courtFriend, soldierFallen, fireBram, sleeperOf, WAYSIDE, patientOf, comradeAt, wayfarerOf, leaderOf, LEAD_GUARD, newsBody, WEST_LEAD, leadWho, gardenBody, gateWho, type GateWho,
  chainAt, trialArm, FRONT, heaving, isBucketer, AI, ARCH, ARMS, BLOW_SWEEP, CAST_ID, EL, EV, KIND, MAX_BODIES, MAX_SEATS, PHASE, TAP, YTAG, bowDrawn, chargeStage, clipRay, drumming, riderSees, riderWaits, ARCHETYPES, heavyCharge, strikeStartup, sweepSpin,
  type SimEvent, type World, blowKey,
  JOBS, formOf,
  chiefOf, folkDoes, isBellPlace,
  guardDown, rivalTier, workAdd,
} from '@wizard-sim/sim';
import { CHIEF_MODEL } from './chair';
import { LANDLORD_MODEL } from './lord-moves';
import { TRIP_FOLK } from './villagers';
import type { RigKind, RigState } from '../art/rig-state';
import { FALLS, planFalls, type FallPlan } from '../art/death-falls';
import { liveMeta } from '../art/model-pose';
import { comboNext } from '../art/live-pose';
import { thawOf } from '../art/thaw';
import { attackK, hitT } from '../art/enemy-attacks';
import { HURT_S, riseLead, riseTail } from '../art/live-pose';
import { TEAMS } from '../art/px';
import { packInlay } from '../art/inlay';
import { extrasOf } from '../art/accent';
import { DASH, dashPast, dashes } from './fx/dash-time';
import { HitStops, hefty } from './hitstop';
import { beamsArriving } from './fx/arcane';
import { flames } from './burning';
import { isRootFoe } from './furrow-foes';
import { isStagFoe } from './stag-foes';
import { isYokePart } from './furrow-yard';
import { CLASS_MODELS } from './class-people';
import { WAR_MODELS } from './war-people';
import { SUN_MODELS, underHood } from './sun-people';
import { isDoor } from './oath';
import { LOOKS } from './oath-people';
import { BELL_BODY, bellBody } from './bell-people';
import { BOAR, boarMove, isBoar } from './boar-moves';
import { GANG_MODELS } from './gang';
import { HIGHWAYMAN_MODEL } from './highwayman-moves';
import { PIKE_MODEL } from './pike-moves';

const TAU = Math.PI * 2;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Art px per world unit, the unit a walked distance is counted in (art/live-pose.ts plays walk and run by it). */
const DIST_PX = 16;
/** How far against its facing a body has to move to step backwards, and to go on doing it (cosine). */
const BACK = { on: 0.4, off: 0.15 };
/** The most hips turn off the chest (radians), and how fast (share a tick). */
const SIDE = { most: 1.15, ease: 0.15 };
/**
 * Legs: standing, walking or running, by the eased speed (1 a run). Each has its own thresholds up and down, and a body
 * has to want another for a few ticks before it changes: one that is pushed about in a crowd, or goes along at just the
 * speed between two, would swap clips several times a second, which stutters. Stepping backwards waits the same way. why: code/2026-12-27-legs-that-dont-stutter (Seats go by the bare speed: they answer to hands.)
 */
const GAIT = { walk: 0.15, stand: 0.1, run: 0.68, slow: 0.5, seat: 0.6, /** ticks: into or out of standing (or it holds a stride in the air), and between the others */ still: 4, change: 9 };
/** The gait a body with eased speed `sp` wants, going at gait `g` now: 0 standing, 1 walking, 2 running. */
const gaitFor = (sp: number, g: number): number => sp < (g ? GAIT.stand : GAIT.walk) ? 0 : sp < (g === 2 ? GAIT.slow : GAIT.run) ? 1 : 2;
/** Turn steps (view.ts turnPh): the same numbers as view.ts's. */
const TURN_MIN = 0.001, TURN_STEPS = 2, TURN_RATE = 1.8, TURN_OWE_MAX = 1.5, TURN_START = 0.2;
/** The blow moves that put the wizard's body through its weapon's blow clip, and which of them are a Heavy (view.ts). */
const HEAVY_MOVES = new Set(['tideslash', 'firewave', 'fissure', 'dash', 'chargedbolt']);
/** How far a blow that did no harm leans whoever it met, against 1 for one that hurt. */
const KNOCKED = 0.5;
const BLOW_MOVES = new Set(['strike', 'sweep', 'arrow', 'volley', 'hail', 'dash', 'javelin', 'lash', 'tideslash', 'firewave', 'fissure', 'bolt', 'chargedbolt']);

/** A warband body that died this step: its fall plays where it died (bodies.ts), from its last rig state. No plan for one killed in a knockdown: it is falling already. */
export interface Fallen { who: number; arch: number; tick: number; x: number; y: number; face: number; s: RigState; plan: FallPlan | null }
/** Ticks a shown death is remembered: longer than any rollback goes back. */
const REMEMBER = 1200;
/** How far a killing blow throws each kind of body against a goblin. */
const LIGHT: Partial<Record<RigKind, number>> = { brute: 0.3, soldier: 0.7 };

/** A fresh RigState (art/rig-state.ts). */
const blankRig = (): RigState => ({
  kind: 'goblin', pal: 0, variant: 0, seed: 0, face: 0, spd: 0, ph: 0, idle: 0, vx: 0, vy: 0, prep: 0, cast: 0, sq: 0, dead: 0,
  fell: NaN, toUp: 0, fallFace: 0, revived: 0,
  burn: 0, burnF: 0, wet: 0, wetF: 0, frozen: 0, thaw: 0, chill: 0, shock: 0, flash: 0, punch: -1, smash: -1, draw: 0, atk: -1, hold: 0, hitT: NaN, hurtT: NaN, swing: 0, faceT: 0, dist: 0, turnPh: 0, shot: 0, shotT: 0, blow: 0, charge: 0, tb: 0, tbSince: 0, tbTo: NaN, stage: 0, spinFace: NaN, spin: 0, combo: 0, chain: 0, aimed: 0, weapon: 0, guard: 0, weaponInlay: 0, guardInlay: 0, block: 0,
  bare: 0, size: 1,
});

/** The rig a body is drawn as (view.ts rigOf). */
export function rigOf(w: World, i: number): RigKind {
  const k = w.bodies.kind[i];
  if (k === KIND.wizard) return 'wizard';
  if (k === KIND.dummy) return 'dummy';
  const a = w.bodies.arch[i];
  if (a === ARCH.rival) return 'wizard';
  if (a === ARCH.sergeant) return 'brute'; // in the yard or, on your side, at the battery
  if (chiefOf(w) === i) return 'brute';
  if ((k === KIND.ally && a !== ARCH.bellTroll) || a === ARCH.soldier) return 'soldier'; // an ally, or one that just fell (its kind is none by then)
  if (a === ARCH.bramble || a === ARCH.vine) return 'bramble';
  if (a === ARCH.straw && w.yard?.tag[i] === YTAG.sack) return 'sack';
  const yt = w.yard?.tag[i];
  if (yt === YTAG.mallet || yt === YTAG.bow) return 'soldier';
  return a === ARCH.brute || a === ARCH.carrier || a === ARCH.chief ? 'brute' : a === ARCH.caster ? 'archer' : 'goblin';
}

/**
 * The model a rig state is drawn with, or null for a body that has none yet (the imp, the yard's straw goblin,
 * dummies, brambles, sacks, the yard's soldiers and students): as art/sprites.ts slugOf, without its switches.
 */
export function modelOf(s: RigState): string | null {
  if (s.slug) return s.slug;
  if (s.kind === 'wizard') return 'wizard';
  if (s.kind === 'archer') return 'archer';
  if (s.kind === 'soldier') return s.variant === 1 ? 'guard' : null;
  if (s.kind === 'brute') return s.variant === 1 ? 'sergeant' : 'chieftain';
  if (s.kind !== 'goblin' || s.pal === 6) return null;
  if (s.variant === 5) return 'shieldbearer';
  if (s.variant === 4) return 'hooker';
  if (s.variant === 3) return null;
  return s.variant === 1 ? 'raider-goggles' : 'raider-hooded';
}

/** The goblins with torches (torchbearers.ts), and how much smaller than a goblin they are. */
export const TORCHBEARER = { model: 'torchbearer', size: 0.78 } as const;
/** How tall an enemy wizard is beside you: an apprentice, a wizard, a master. */
const RIVAL_SIZE = [0.92, 1.04, 1.12];
/** The goblins who hold magic (enemy-magic.ts), and how much bigger they are. */
export const SHAMAN = { model: 'shaman', size: 1.15 } as const;
/** The dead and the sun cult (sim foes.ts): their models, and how far a killing blow throws the big ones against a goblin. */
export const FOE_MODEL: Readonly<Partial<Record<number, string>>> = {
  [ARCH.oathSword]: 'dead-knight', [ARCH.oathSpear]: 'dead-knight', [ARCH.oathShield]: 'dead-knight',
  [ARCH.skeleton]: 'skeleton', [ARCH.deadDrummer]: 'skeleton', [ARCH.cultist]: 'cultist', [ARCH.cultBruiser]: 'cult-bruiser', [ARCH.cultPriest]: 'cult-priest', [ARCH.necromancer]: 'necromancer', [ARCH.deadKnight]: 'dead-knight', [ARCH.warlord]: WAR_MODELS.lord, [ARCH.vidar]: CLASS_MODELS.vidar, [ARCH.pupil]: CLASS_MODELS.pupil, [ARCH.reader]: WAR_MODELS.reader, [ARCH.sunpriest]: SUN_MODELS.priest, [ARCH.bucketer]: 'raider-hooded~bucket', [ARCH.king]: LOOKS.king, [ARCH.yrsa]: LOOKS.yrsa, [ARCH.oathKnight]: 'dead-knight',
  [ARCH.bellTroll]: BELL_BODY.troll.model, [ARCH.bellCook]: BELL_BODY.cook.model, [ARCH.bellLid]: BELL_BODY.lid.model,
  [ARCH.hornblower]: 'goblin-piper', [ARCH.wheeler]: 'goblin-wheeler', [ARCH.firepot]: 'goblin-firepot', [ARCH.drummer]: 'goblin-drummer', [ARCH.boltcart]: 'goblin-boltcart',
  [ARCH.carrier]: 'goblin-carrier', [ARCH.beekeeper]: 'goblin-beekeeper', [ARCH.chief]: CHIEF_MODEL, [ARCH.landlord]: LANDLORD_MODEL, [ARCH.highwayman]: HIGHWAYMAN_MODEL, ...GANG_MODELS, [ARCH.pike]: PIKE_MODEL, [ARCH.boar]: BOAR.model, [ARCH.greatBoar]: BOAR.model,
};
/** The models whoever is of that kind can be drawn with (modelOf), to fetch them before the first one comes: till then they stand there as grey shapes. */
export const foeModels = (arch: number): readonly string[] => WARBAND[arch] ?? (FOE_MODEL[arch] ? [FOE_MODEL[arch]!] : []);
const RAIDERS = ['raider-hooded', 'raider-goggles'] as const;
const WARBAND: Readonly<Partial<Record<number, readonly string[]>>> = {
  [ARCH.swarmer]: RAIDERS, [ARCH.shade]: RAIDERS, [ARCH.follower]: RAIDERS, [ARCH.tallShade]: RAIDERS, // (a shade is smoke on a goblin's bones)
  [ARCH.caster]: ['archer'], [ARCH.brute]: ['chieftain'], [ARCH.shieldbearer]: ['shieldbearer'], [ARCH.grabber]: ['hooker'],
  [ARCH.shaman]: [SHAMAN.model], [ARCH.torchbearer]: [TORCHBEARER.model], [ARCH.rival]: ['wizard'],
};
/** The bolt carrier's clips: s after his shot he starts to reload (his shoot clip's end), where on that clip it goes off, and how fast his heaving round goes, clip s a turn of the barrow. */
const SHOT_S = 0.7, SHOT_AT = 0.1, HEAVE_S = 0.7 / (21 / 360);
/** Where on their clips, s: the horn blower's note ends; the brute's fist is up, and lands; the rider lets go, and his whole move. */
const HORN_HIT = 2, FIST = { up: 0.36, hit: 0.55 } as const, RIDER = { looses: 0.74, all: 1.3 } as const;
/** The one on the brute's back draws and shoots on his own beat (sim jobs.ts), whatever the brute does. */
function riderMove(w: World, i: number, t: number): RigState['rider'] {
  const waits = riderWaits(w, i) / 60 - (t - w.clock[0] / 60), since = ARCHETYPES[w.bodies.arch[i]].rider!.every - waits;
  const at = waits < RIDER.looses ? RIDER.looses - waits : RIDER.looses + since;
  return at < RIDER.all && riderSees(w, i) ? { move: 'ridershoot', t: at } : null;
}
const FOE_LIGHT: Readonly<Partial<Record<number, number>>> = { [ARCH.cultBruiser]: 0.6, [ARCH.necromancer]: 0.5, [ARCH.deadKnight]: 0.3, [ARCH.oathSword]: 0.3, [ARCH.oathSpear]: 0.3, [ARCH.oathShield]: 0.3, [ARCH.carrier]: 0.3 };
/** The two of the fight at the main gate (sim gate-fight.ts): the goblin is one like any other. */
const GATE_MODEL: Readonly<Record<GateWho, string>> = { goblin: 'raider-hooded', guard: 'young-soldier~gate' };
/** The bucket people at the dry basin (sim basin.ts). */
export const BUCKET_MODEL = ['groundskeeper', 'young-soldier'];
/** A person's own look on their body (tools/sprites-3d/looks.py names them by id), or the body as it is. */
const looked = (model: string, id: string): string => liveMeta(model)?.looks?.[id] ? `${model}~${id}` : model;
/** Patient k's model. */
/** What the people who lead the way are drawn with, in the sim's order (guide.ts LEADERS). */
const LEADER_MODEL = ['young-soldier~guard', 'nurse', 'guard'];
/** Who the shield fight brings (sim flame.ts, slipped.ts): the archers, the goblins at the cart, and the young guard with the news. */
export const FLAME_MODELS = ['archer', 'raider-hooded', 'raider-goggles', TORCHBEARER.model, LEADER_MODEL[0]];
/**
 * The four soldiers who come to the last fight (sim court-fight.ts), whom the party has met on the way: the one from the lawn, the young guard of the
 * shield fight, and the two who held each other up by the wall below the battery. Where the one on the lawn was left lying, somebody from the camp comes.
 */
export const FRIENDS = ['guard', LEADER_MODEL[0], 'wounded2~pair-0', 'wounded~pair-1'], CAMP_FRIEND = 'young-soldier~joss';
const friendModel = (w: World, i: number): string | undefined => { const n = courtFriend(w, i); return n === 0 && w.ambush && soldierFallen(w) ? CAMP_FRIEND : FRIENDS[n]; };
/** Leader n's model: who leads west is one of the patients, or the guard. */
const leaderModel = (w: World, n: number): string => (n === WEST_LEAD && leadWho(w) >= 0 ? patientModel(leadWho(w)) : LEADER_MODEL[n]);
export const patientModel = (k: number): string => looked(PATIENTS[k].model, PATIENTS[k].id);
/** Wayfarer k's model; none for k < 0. */
export const wayfarerModel = (k: number): string | undefined => k < 0 ? undefined : looked(WAYSIDE[k].model, WAYSIDE[k].id);

export class BodyTrack {
  /** Where each body was before the step being shown (interpolation runs from here to the sim's position). */
  readonly prevX = new Float64Array(MAX_BODIES);
  readonly prevY = new Float64Array(MAX_BODIES);
  private prevKind = new Uint8Array(MAX_BODIES);
  private prevFace = new Float64Array(MAX_BODIES);
  /** Art px each body has walked (DIST_PX a unit), its eased speed (1 a run), its turn steps' phase and what it still owes. */
  private dist = new Float64Array(MAX_BODIES);
  private spd = new Float64Array(MAX_BODIES);
  private gait = new Uint8Array(MAX_BODIES); // 0 standing, 1 walking, 2 running (GAIT)
  private gaitWant = new Uint8Array(MAX_BODIES); // ticks it has wanted another
  private back = new Uint8Array(MAX_BODIES); // 1 while its steps go backwards
  /** The way each goes, off the way it faces or, backing, off the way behind it (radians, eased): for hips that turn with the way (BodyFx.sidles). */
  readonly side = new Float64Array(MAX_BODIES);
  private backWant = new Uint8Array(MAX_BODIES); // ticks it has wanted them the other way
  private turnPh = new Float64Array(MAX_BODIES);
  private turnOwe = new Float64Array(MAX_BODIES);
  private flashT = new Float64Array(MAX_BODIES).fill(-9);
  private flashSoft = new Uint8Array(MAX_BODIES);
  private flashFar = new Uint8Array(MAX_BODIES);
  /** Each body's last real hit, for its recoil (bodies.ts): when, the unit direction away from who dealt it (sim x, y), how hard. */
  /** Whose shield has burst, until he is on his feet again. */
  private burst = new Uint8Array(MAX_BODIES);
  private recT = new Float64Array(MAX_BODIES).fill(-9);
  private recX = new Float32Array(MAX_BODIES);
  private recY = new Float32Array(MAX_BODIES);
  private recK = new Float32Array(MAX_BODIES);
  /** When each body's flinch (a `hurt` clip) last started: a full hit starts one once the last has played out (HURT_S). */
  private hurtAt = new Float64Array(MAX_BODIES).fill(-9);
  /** Each body's last knockdown: when it fell (NaN none), when it can act again (Infinity while out of health), and the facing it fell with (rad). */
  private fellAt = new Float64Array(MAX_BODIES).fill(NaN);
  private upAt = new Float64Array(MAX_BODIES);
  private fallFace = new Float64Array(MAX_BODIES);
  private revived = new Uint8Array(MAX_BODIES);
  /** The bolt carrier: how far he is into heaving his barrow round (-1 left to 1 right, eased), and how far he has turned it, turns. */
  private heaves = new Float32Array(MAX_BODIES);
  private heaved = new Float64Array(MAX_BODIES);
  private swingN = new Uint16Array(MAX_BODIES);
  private lastHitT = new Float64Array(MAX_BODIES).fill(NaN);
  private hitAt = new Float64Array(MAX_BODIES).fill(NaN);
  private shot = new Uint8Array(MAX_SEATS);
  private shotAt = new Float64Array(MAX_SEATS);
  private blowK = new Uint8Array(MAX_SEATS);
  /** A timed Sweep's spin: the facing it started on (rad), its length (s), and whether the sim is in it now. */
  private spinFace = new Float64Array(MAX_SEATS).fill(NaN);
  private spinLen = new Float64Array(MAX_SEATS);
  private spinning = new Uint8Array(MAX_SEATS);
  private combo = new Uint8Array(MAX_SEATS);
  private strikeAt = new Float64Array(MAX_SEATS).fill(-9);
  private castS = new Float64Array(MAX_SEATS);
  private holdUntil = new Float64Array(MAX_SEATS);
  private lastPhase = new Uint8Array(MAX_SEATS);
  private recFromCast = new Uint8Array(MAX_SEATS);
  /** A timed weapon's blow (ARMS.strikeStartup): when RMB went down (sim s), when the sim says it lands, and whether one is under way. */
  private pressAt = new Float64Array(MAX_SEATS).fill(-9);
  private contactAt = new Float64Array(MAX_SEATS).fill(NaN);
  private timedOn = new Uint8Array(MAX_SEATS);
  /** The drawn hit-stops of timed blows (hitstop.ts). */
  readonly stops = new HitStops();
  private rig = blankRig();
  /** The sim time's offset after a world with a lower tick replaced the last (a new room): times only go forward. */
  private epoch = 0;
  private lastTick = 0;
  /** Whether the loop calls beforeStep/afterStep; if not, observe() notices each new tick itself. */
  private hooked = false;
  private seenTick = -1;
  private snapX = new Float64Array(MAX_BODIES);
  private snapY = new Float64Array(MAX_BODIES);
  private snapKind = new Uint8Array(MAX_BODIES);
  private snapFace = new Float64Array(MAX_BODIES);
  /** Called for each warband body that dies in a step seen here. */
  onFall: ((f: Fallen) => void) | null = null;

  /** Sim seconds at the world's tick plus alpha of the next. */
  simTime(w: World, alpha = 0): number {
    const tick = w.clock[0];
    if (tick < this.lastTick) { this.epoch += this.lastTick / 60 + 60; this.shownFalls = []; }
    this.lastTick = tick;
    return this.epoch + (tick + alpha) / 60;
  }

  beforeStep(w: World): void {
    this.hooked = true;
    this.prevX.set(w.bodies.x); this.prevY.set(w.bodies.y); this.prevKind.set(w.bodies.kind); this.prevFace.set(w.bodies.face);
  }

  /**
   * Without the loop's beforeStep/afterStep (a lab page that steps the sim itself), each draw calls this: a tick not
   * seen yet is taken as one step from the positions of the last tick seen.
   */
  observe(w: World): void {
    const tick = w.clock[0];
    if (tick === this.seenTick) return;
    if (!this.hooked) {
      if (this.seenTick >= 0) { this.prevX.set(this.snapX); this.prevY.set(this.snapY); this.prevKind.set(this.snapKind); this.prevFace.set(this.snapFace); }
      else { this.prevX.set(w.bodies.x); this.prevY.set(w.bodies.y); this.prevKind.set(w.bodies.kind); this.prevFace.set(w.bodies.face); }
      this.afterStep(w);
    }
    this.seenTick = tick;
    this.snapX.set(w.bodies.x); this.snapY.set(w.bodies.y); this.snapKind.set(w.bodies.kind); this.snapFace.set(w.bodies.face);
  }

  /**
   * Body i's recoil at sim time t: how far it leans (radians) and which way (a unit sim x, y away from the blow). Fast
   * in (0.06 s), then back with a small rebound over about 0.4 s; none for a body that's down.
   */
  recoil(w: World, i: number, t: number): { lean: number; dx: number; dy: number } | null {
    if (w.bodies.downed[i] || w.bodies.down[i] > 0) return null;
    // in a hit-stop: a small lean away along the blow's line, shaking; the recoil proper starts as the stop lets go
    const vin = this.stops.victimIn(i, t);
    if (vin) return { lean: 0.06 + 0.03 * Math.sin(vin.k * 37 + i), dx: vin.s.dx, dy: vin.s.dy };
    const a = t - this.recT[i] - this.stops.victimLag(i, t);
    if (!(a >= 0 && a < 0.5)) return null;
    const env = a < 0.06 ? Math.sin((a / 0.06) * Math.PI / 2) : Math.exp(-(a - 0.06) * 7) * Math.cos((a - 0.06) * 9);
    const by = this.stops.byVictim[i], heavy = by && Math.abs(by.at - this.recT[i]) < 1e-3 && hefty(w, by.who); // (this recoil is that blow's, no later one)
    return { lean: (heavy ? 0.32 : 0.2) * this.recK[i] * env, dx: this.recX[i], dy: this.recY[i] };
  }

  /** A Blink that is run (fx/dash-time.ts): the small ones it goes close by rock aside as it passes. Nothing happens to them. */
  private brushed(w: World, e: SimEvent, t: number): void {
    const b = w.bodies, d = Math.hypot(e.x2! - e.x, e.y2! - e.y), ux = (e.x2! - e.x) / d, uy = (e.y2! - e.y) / d;
    workAdd('brushed', b.kind.length);
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || ARCHETYPES[b.arch[i]].heavy || b.frozen[i] > 0) continue;
      const ax = b.x[i] - e.x, ay = b.y[i] - e.y, on = ax * ux + ay * uy, off = ay * ux - ax * uy, near = b.r[i] + DASH.brushes;
      if (on < 0 || on > d || Math.abs(off) > near) continue;
      // (aside and a little along with it)
      const side = off < 0 ? -1 : 1, x = -uy * side * 0.9 + ux * 0.44, y = ux * side * 0.9 + uy * 0.44;
      this.recX[i] = x; this.recY[i] = y; this.recK[i] = 1.5 - 0.7 * Math.abs(off) / near; this.recT[i] = t + dashPast(on / d, d);
    }
  }

  /** A step played again after a friend's late input: only its deaths are taken, so that whoever dies by that input falls too. */
  replayStep(w: World): void {
    const t = this.epoch + w.clock[0] / 60; // (not simTime, which takes a tick going back for a new match)
    for (const e of w.events) {
      if (e.blunted || (e.kind === 'hit' && (e.amount ?? 0) > 0 && e.who >= 0 && !e.dot)) this.struckAt[e.who] = e.tick;
      if (e.kind === 'fizzle' && e.ev === EV.death && e.who >= 0) this.fall(w, e, t);
    }
    this.sendFalls(w);
  }

  shieldBurst(i: number): boolean { return this.burst[i] > 0; }

  afterStep(w: World): void {
    const b = w.bodies, s = w.seats, t = this.simTime(w);
    let arriving: Map<number, number> | undefined;
    this.seenTick = w.clock[0];
    for (let i = 0; i < b.kind.length; i++) this.iceLen[i] = b.frozen[i] > 0 ? Math.max(this.iceLen[i], b.frozen[i]) : 0;
    for (let i = 0; i < b.kind.length; i++) if (!b.down[i]) this.burst[i] = 0;
    for (const e of w.events) {
      // what a guard let through: he stands behind it, neither white nor flinching, and is only pushed a little
      if (e.ev === EV.blocked && e.by !== undefined && e.by === e.who && (e.src ?? -1) >= 0 && t - this.recT[e.who] > 0.2) {
        const dx = b.x[e.who] - b.x[e.src!], dy = b.y[e.who] - b.y[e.src!], d = Math.hypot(dx, dy) || 1;
        this.recX[e.who] = dx / d; this.recY[e.who] = dy / d; this.recK[e.who] = 0.35 + 0.9 * wornOf(w, e.who); this.recT[e.who] = t;
      }
      if (e.ev === EV.guardGone) this.burst[e.who] = 1;
      if (e.blunted) { this.struckAt[e.who] = e.tick; continue; }
      if (e.kind === 'hit' && (e.amount ?? 0) > 0 && e.who >= 0) {
        if (!e.dot) this.struckAt[e.who] = e.tick;
        // a repeat hit, or one on a burning body (burning is spent as a steady trickle of hits), only glimmers: as full
        // flashes they keep burning goblins ghost-white
        this.flashSoft[e.who] = t - this.flashT[e.who] < 0.35 || b.burn[e.who] > 0 ? 1 : 0;
        // blows that soldiers and goblins trade only glimmer too: the white is for what a wizard deals or takes (a goblin's blow names nobody)
        this.flashFar[e.who] = e.who >= MAX_SEATS && !((e.src ?? -1) >= 0 && e.src! < MAX_SEATS) ? 1 : 0;
        // a beam's first hit flashes (and flinches) as its look reaches the body, not at the sim's first tick
        // why: code/2026-12-14-beam-status-wait
        const at = t + ((arriving ??= beamsArriving(w)).get(e.who) ?? 0);
        this.flashT[e.who] = at;
        // a flinch: never in the body's own wind-up (its blow would skip its contact), nor over one still playing
        if (!this.flashSoft[e.who] && !e.dot && !(t - this.hurtAt[e.who] < HURT_S) && !(hitT(w, e.who) < 0)) this.hurtAt[e.who] = at;
        // the recoil: away from who dealt it (a burn's ticks and hits from the world don't push); a repeat only nudges
        const src = e.src ?? -1;
        if (!e.dot && src >= 0 && src !== e.who && b.kind[src]) {
          const dx = b.x[e.who] - b.x[src], dy = b.y[e.who] - b.y[src], d = Math.hypot(dx, dy);
          if (d > 1e-3) { this.recX[e.who] = dx / d; this.recY[e.who] = dy / d; this.recK[e.who] = this.flashSoft[e.who] ? 0.3 : 1; this.recT[e.who] = t; }
        }
      }
      // a blow that did it no harm still rocks it a little
      if (e.ev === EV.knock && e.who >= 0 && (e.src ?? -1) >= 0) {
        const dx = e.x - b.x[e.src!], dy = e.y - b.y[e.src!], d = Math.hypot(dx, dy);
        if (d > 1e-3) { this.recX[e.who] = dx / d; this.recY[e.who] = dy / d; this.recK[e.who] = KNOCKED; this.recT[e.who] = t; }
      }
      if (e.kind === 'blink' && e.who >= 0) { this.prevX[e.who] = b.x[e.who]; this.prevY[e.who] = b.y[e.who]; }
      if (dashes(w, e)) this.brushed(w, e, t);
      if (e.kind === 'fizzle' && e.ev === EV.death && e.who >= 0) this.fall(w, e, t);
      if (e.kind === 'move' && BLOW_MOVES.has(e.text ?? '') && e.who >= 0 && e.who < MAX_SEATS) {
        this.shot[e.who] = 1; this.shotAt[e.who] = t; this.blowK[e.who] = HEAVY_MOVES.has(e.text ?? '') ? 1 : e.text === 'sweep' ? 2 : 0;
        // a timed Sweep turns from the facing its spin started on (sim sweepSlice)
        const spin = e.text === 'sweep' && strikeStartup(w, e.who) ? sweepSpin(w, e.who) : 0;
        this.spinFace[e.who] = spin ? Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x) : NaN; this.spinLen[e.who] = spin;
        // a timed weapon's combo place was decided at its press (below)
        if (e.text === 'strike' && !strikeStartup(w, e.who)) {
          const wk = s.weapon[e.who] ? blowKey(s.weapon[e.who]) : 'staff', rec = (ARMS.strikeRecovery as Record<string, number>)[wk] ?? ARMS.strikeRecovery.staff;
          this.combo[e.who] = comboNext(this.combo[e.who], t - this.strikeAt[e.who], rec); this.strikeAt[e.who] = t;
        }
      }
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS) {
        const id = s.castId[e.who];
        if (id === CAST_ID.force || id === CAST_ID.conjure) this.holdUntil[e.who] = t + 0.35;
        if (id === CAST_ID.area || id === CAST_ID.self) { this.shot[e.who] = id === CAST_ID.area ? 2 : 3; this.shotAt[e.who] = t; }
      }
    }
    this.sendFalls(w);
    this.stops.afterStep(w, t);
    // a timed weapon's blow: from its press (the combo's place is decided here, as the swing starts) to its contact
    for (let i = 0; i < MAX_SEATS; i++) {
      // the healing hands time only their Strike (Link and Mend are their own)
      const life = s.weapon[i] === EL.life && (s.handT[i] > TAP || s.blowK[i] > 1);
      const on = (s.handT[i] > 0 || s.blowT[i] > 0) && strikeStartup(w, i) > 0 && !life;
      if (on && !this.timedOn[i] && s.blowK[i] >= BLOW_SWEEP) this.pressAt[i] = t - Math.max(0, s.areaHeld[i] - 1) / 60; // a Sweep: no combo
      else if (on && !this.timedOn[i]) {
        this.pressAt[i] = t - Math.max(0, s.handT[i] - 1) / 60;
        const rec = (ARMS.strikeRecovery as Record<string, number>)[blowKey(s.weapon[i])] ?? ARMS.strikeRecovery.staff;
        this.combo[i] = FRONT.chain && trialArm(w, i) ? chainAt(w, i) : comboNext(this.combo[i], t - this.strikeAt[i], rec); this.strikeAt[i] = t;
      }
      this.timedOn[i] = on ? 1 : 0;
      // a Sweep's contact is its spin's start; its spin is the end of blowT
      const spinT = s.blowK[i] >= BLOW_SWEEP ? Math.max(1, Math.round(sweepSpin(w, i) * 60)) : 0;
      this.contactAt[i] = on && s.blowT[i] > 0 ? t + (s.blowT[i] - spinT) / 60 : NaN;
      this.spinning[i] = spinT && s.blowT[i] < spinT ? 1 : 0;
    }
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i]) continue;
      if (this.prevKind[i] !== b.kind[i]) {
        this.prevX[i] = b.x[i]; this.prevY[i] = b.y[i]; this.dist[i] = 0; this.spd[i] = 0; this.gait[i] = 0; this.gaitWant[i] = 0; this.back[i] = 0; this.backWant[i] = 0; this.flashT[i] = -9; this.hurtAt[i] = -9; this.hitAt[i] = NaN; this.fellAt[i] = NaN;
        this.prevFace[i] = b.face[i]; this.turnPh[i] = 0; this.turnOwe[i] = 0;
      }
      this.knockdown(w, i, t);
      const d = Math.hypot(b.x[i] - this.prevX[i], b.y[i] - this.prevY[i]);
      this.spd[i] += ((d * 60) / 4.2 - this.spd[i]) * 0.3;
      // backing away from what he looks at, his legs go the other way round
      const along = (b.x[i] - this.prevX[i]) * Math.cos(b.face[i] * TAU) + (b.y[i] - this.prevY[i]) * Math.sin(b.face[i] * TAU);
      const back = d <= 0.002 ? this.back[i] : along < -BACK.on * d ? 1 : along > -BACK.off * d ? 0 : this.back[i];
      if (back === this.back[i]) this.backWant[i] = 0;
      else if (i < MAX_SEATS || !this.gait[i] || ++this.backWant[i] >= GAIT.change) { this.back[i] = back; this.backWant[i] = 0; }
      this.dist[i] += (this.back[i] ? -d : d) * DIST_PX;
      const off = d <= 0.002 ? 0 : mod((Math.atan2(b.y[i] - this.prevY[i], b.x[i] - this.prevX[i]) / TAU - b.face[i] + this.back[i] / 2) + 0.5, 1) - 0.5;
      this.side[i] += (Math.max(-SIDE.most, Math.min(SIDE.most, off * TAU)) - this.side[i]) * SIDE.ease;
      const turned = Math.abs(mod(b.face[i] - this.prevFace[i] + 0.5, 1) - 0.5);
      if (b.arch[i] === ARCH.boltcart) {
        const to = b.slamY[i], fresh = this.prevKind[i] !== b.kind[i], was = fresh ? 0 : this.heaves[i];
        this.heaves[i] = Math.abs(to - was) < 0.02 ? to : was + (to - was) * 0.2; this.heaved[i] += turned;
        if (to) this.spd[i] = this.gait[i] = 0;   // his steps round it are the heave's own
      }
      const legs = gaitFor(this.spd[i], this.gait[i]);
      if (legs === this.gait[i]) this.gaitWant[i] = 0;
      else if (++this.gaitWant[i] >= (legs && this.gait[i] ? GAIT.change : GAIT.still)) { this.gait[i] = legs; this.gaitWant[i] = 0; }
      if (i < MAX_SEATS ? this.spd[i] >= GAIT.walk : this.gait[i]) { this.turnPh[i] = 0; this.turnOwe[i] = 0; }
      else {
        if (turned > TURN_MIN) this.turnOwe[i] = Math.min(TURN_OWE_MAX, this.turnOwe[i] + turned * TURN_STEPS);
        else if (this.turnPh[i] === 0) this.turnOwe[i] *= 0.9;
        const ph = this.turnPh[i];
        if ((ph === 0 && this.turnOwe[i] >= TURN_START) || ph > 0) {
          const k = TURN_RATE / 60;
          if (this.turnOwe[i] <= 0 && ph + k >= 1) this.turnPh[i] = 0;
          else { this.turnPh[i] = (ph + k) % 1; this.turnOwe[i] = Math.max(0, this.turnOwe[i] - k); }
        }
      }
    }
    // the Force pose, eased in and out (view.ts castS; the rigs' raised-staff prep has no live clip)
    for (let i = 0; i < MAX_SEATS; i++) {
      const ph = s.phase[i], id = s.castId[i];
      if (ph === PHASE.recover && this.lastPhase[i] !== PHASE.recover) this.recFromCast[i] = this.lastPhase[i] === PHASE.idle ? 0 : 1;
      this.lastPhase[i] = ph;
      const fromCast = ph !== PHASE.recover || this.recFromCast[i] === 1;
      const force = fromCast && (id === CAST_ID.force || id === CAST_ID.conjure);
      const cast = ph === PHASE.channel || (force && ph === PHASE.recover) || t < this.holdUntil[i] ? 1 : 0;
      this.castS[i] += (cast - this.castS[i]) * 0.35;
    }
  }

  /** Body i's knockdown at this step: a new one, a longer one (knocked over again if it was getting up), or its end. */
  private knockdown(w: World, i: number, t: number): void {
    const b = w.bodies, out = b.downed[i] > 0, was = this.fellAt[i] === this.fellAt[i], up = this.upAt[i];
    if (out || b.down[i] > 0) {
      const ends = out ? Infinity : t + b.down[i] / 60;
      const rising = was && t > up - riseLead(up - this.fellAt[i]);
      if (!was || (rising && ends > up + 0.01)) {
        this.fellAt[i] = t; this.revived[i] = 0;
        // thrown onto its back along the knock; with none (a faint), straight back
        this.fallFace[i] = Math.hypot(b.kx[i], b.ky[i]) > 0.5 ? Math.atan2(-b.ky[i], -b.kx[i]) : b.face[i] * TAU;
      }
      this.upAt[i] = ends;
    } else if (was) {
      if (up === Infinity) { this.upAt[i] = t; this.revived[i] = 1; }
      // over, or taken back before its time (a rollback's correction, a reset)
      else if (t - up > riseTail(this.revived[i] > 0) || up - t > 0.05) this.fellAt[i] = NaN;
    }
  }

  /** The longest each body's freeze has had to go, ticks: how long it was, or how much was left when this view first saw it. */
  private iceLen = new Int32Array(MAX_BODIES);
  /** The tick each body was last hurt by a blow, not by its own burning. */
  private struckAt = new Int32Array(MAX_BODIES).fill(-99);
  /** The bodies that died in the step being read, waiting for sendFalls. */
  private fallen: { f: Fallen; e: SimEvent }[] = [];
  /** The deaths of the last REMEMBER ticks that had their fall. A rollback can go back past one long after its body has sunk away. */
  private shownFalls: { who: number; arch: number; tick: number }[] = [];
  /** A warband body died: its last rig state is kept for sendFalls. */
  private fall(w: World, e: SimEvent, t: number): void {
    const i = e.who, a = w.bodies.arch[i];
    // a cut vine or thorn knot draws back with its vines; the drum draws its own straw; a soaked torchbearer runs off (torchbearers.ts)
    if (!this.onFall || a === ARCH.vine || a === ARCH.thorns || a === ARCH.hung || a === ARCH.bale || a === ARCH.bees || a === ARCH.wardrum || a === ARCH.iceWall || a === ARCH.mirror || isRootFoe(a) || isStagFoe(a) || isYokePart(a) || isDoor(a) || isBellPlace(w, i) || (a === ARCH.torchbearer && e.el === EL.water)) return;
    // the sim's clock for the real one too: the corpse keeps this pose's flicker phases (burn, shock), and a wall-clock
    // phase would make a frozen lab frame depend on when the step ran
    const s = this.rigState(w, i, t, t);
    if (s.kind === 'wizard') return;
    // a tick played again, or a corrected one, must not show the same death twice
    if (this.shownFalls.some((d) => d.who === i && d.arch === a && Math.abs(d.tick - e.tick) < 90)) return;
    this.shownFalls = this.shownFalls.filter((d) => e.tick - d.tick < REMEMBER);
    this.shownFalls.push({ who: i, arch: a, tick: e.tick });
    if (s.fell < 0) s.fell = NaN; // knocked down only in the ticks that were taken back
    this.fallen.push({ f: { who: i, arch: a, tick: e.tick, x: w.bodies.x[i], y: w.bodies.y[i], face: s.faceT, s: { ...s }, plan: null }, e });
  }

  /** The step's dead go to onFall, their falls planned together so that a crowd doesn't fall as one (art/death-falls.ts). */
  private sendFalls(w: World): void {
    if (!this.fallen.length) return;
    const b = w.bodies, up = this.fallen.filter(({ f }) => f.s.fell !== f.s.fell && !isBoar(f.arch)); // (a boar goes over where it stands: it has one fall, and four legs)
    const plans = planFalls(up.map(({ f, e }) => {
      // a burn that finishes a body keeps its last blow's direction, however old
      const struck = b.lastHit[f.who] >= f.tick - 1 && (e.el !== EL.fire || f.tick - this.struckAt[f.who] <= 6);
      // the burst that killed it: the one it was pushed straight away from
      let from = 0;
      if (struck) for (const q of w.events) if (q.kind === 'burst') {
        const dx = f.x - q.x, dy = f.y - q.y, d = Math.hypot(dx, dy);
        if (d <= (q.amount ?? 0) + b.r[f.who] + 0.5 && dx * e.x2! + dy * e.y2! > 0.98 * d) from = Math.max(from, d);
      }
      const clips = Object.keys(liveMeta(modelOf(f.s) ?? '')?.clips ?? {}).filter((c) => c in FALLS);
      return { who: f.who, tick: f.tick, x: f.x, y: f.y, face: f.face, clips, light: FOE_LIGHT[f.arch] ?? LIGHT[f.s.kind] ?? 1, from,
        blow: struck ? { x: e.x2!, y: e.y2!, kind: e.shape!, over: (e.amount ?? 0) / Math.max(1, b.maxHp[f.who]) } : null };
    }));
    up.forEach(({ f }, k) => {
      const p = plans[k], far = Math.hypot(p.dx, p.dy);
      if (far > 0) {   // a wall or a bank stops the throw
        const r = b.r[f.who], clear = Math.max(0, clipRay(w, f.x, f.y, p.dx / far, p.dy / far, far + r, -1, true)[0] - r), share = Math.min(1, clear / far);
        p.dx *= share; p.dy *= share;
      }
      f.plan = p;
    });
    for (const { f } of this.fallen) this.onFall?.(f);
    this.fallen = [];
  }

  /**
   * Body i's rig state at sim time t and real time ct (s), as view.ts rigState fills it for a live model: the one
   * RigState is reused, so copy it to keep it.
   */
  rigState(w: World, i: number, t: number, ct: number): RigState {
    const b = w.bodies, s = this.rig, kind = rigOf(w, i), arch = b.arch[i], seat = i < MAX_SEATS;
    s.kind = kind; s.seed = i & 1; s.variant = 0; s.pal = 0; s.size = arch === ARCH.torchbearer ? TORCHBEARER.size : arch === ARCH.shaman ? SHAMAN.size : arch === ARCH.boar ? BOAR.size : arch === ARCH.greatBoar ? BOAR.great : bellBody(arch)?.size ?? 1;
    const who = patientOf(w, i);
    const here = who >= 0 ? who : comradeAt(w, i), lead = i === newsBody(w) ? LEAD_GUARD : leaderOf(w, i), held = gateWho(w, i), asleep = sleeperOf(w, i);
    s.slug = arch === ARCH.runaway ? underHood(w, i) ?? undefined : w.trip && arch === ARCH.bystander ? TRIP_FOLK[folkDoes(w, i)?.who ?? 0] : w.trip && arch === ARCH.patient ? TRIP_FOLK[w.trip.place[i] % TRIP_FOLK.length] : chiefOf(w) === i ? CHIEF_MODEL : arch === ARCH.torchbearer ? TORCHBEARER.model : arch === ARCH.shaman ? SHAMAN.model : FOE_MODEL[arch] ? FOE_MODEL[arch] : fireBram(w) === i || courtBram(w) === i ? patientModel(OLD) : here >= 0 ? patientModel(here) : lead >= 0 ? leaderModel(w, lead) : held ? GATE_MODEL[held] : bucketHandOf(w, i) >= 0 ? BUCKET_MODEL[bucketHandOf(w, i)] : gardenBody(w) === i ? 'hooker' : asleep >= 0 ? CAMP[asleep].model : friendModel(w, i) ?? harborModel(w, harborPerson(w, i)) ?? wayfarerModel(wayfarerOf(w, i));
    s.hold = 0; s.hitT = NaN; s.swing = 0; s.shot = 0; s.shotT = 0; s.cast = 0; s.blow = 0; s.combo = 0; s.chain = 0;
    s.bare = kind === 'wizard' && seat && (w.seats.weapon[i] || w.seats.wand[i]) ? 1 : 0;
    s.weapon = kind === 'wizard' && seat ? w.seats.weapon[i] : 0;
    s.weaponInlay = s.weapon ? packInlay(s.weapon, extrasOf(w.seats.weaponEls, i, s.weapon)) : 0;
    s.guard = kind === 'wizard' && seat && !guardDown(w, i) ? w.seats.guard[i] : 0; // a beaten one is gone from the arm until it's back
    const led = s.guard ? formOf(w.seats.guardEls, i) : 0;
    s.guardInlay = led ? packInlay(led, extrasOf(w.seats.guardEls, i, led)) : 0;
    s.block = s.guard ? w.seats.guardT[i] : 0;
    if (kind === 'wizard') { const tier = rivalTier(w, i); s.pal = tier < 0 ? i % 4 : TEAMS.length; if (tier >= 0) s.size = RIVAL_SIZE[tier]; }
    else if (arch === ARCH.sergeant) s.variant = 1;
    else if (arch === ARCH.soldier) s.variant = 1; // an ally soldier wears the academy guard's model (the yard's sparring soldiers have none yet)
    else if (b.kind[i] === KIND.enemy || b.kind[i] === KIND.none) {
      if (arch === ARCH.shieldbearer) { s.pal = 5; s.variant = 5; }
      else if (arch === ARCH.grabber) { s.pal = 4; s.variant = 4; }
      else if (arch === ARCH.imp) { s.pal = 3; s.variant = 3; }
      else if (arch === ARCH.straw || w.yard?.tag[i] === YTAG.goblin) { s.pal = 6; s.variant = 0; }
      else { s.pal = i % 3; s.variant = kind === 'goblin' ? i % 3 : 0; }
    }
    const sp = this.spd[i];
    s.spd = seat ? (sp < GAIT.walk ? 0 : sp < GAIT.seat ? 0.5 : 1) : this.gait[i] / 2;
    if (heaving(w, i) >= 0) { s.spd = 1; this.dist[i] += 0.035; }   // his feet dig in, and he gets nowhere (wagons.ts)
    s.face = kind === 'dummy' || kind === 'bramble' || kind === 'sack' ? Math.PI / 2 : b.face[i] * TAU;
    s.faceT = b.face[i] * TAU; s.dist = this.dist[i]; s.turnPh = s.spd ? 0 : this.turnPh[i];
    // a seat's swing runs on its drawn clock, held through a hit-stop (hitstop.ts)
    if (seat) { s.cast = Math.round(this.castS[i] * 2) / 2; s.shot = this.shot[i]; s.shotT = t - this.shotAt[i] - this.stops.seatLag(i, t); s.blow = this.blowK[i]; s.combo = this.combo[i]; s.chain = FRONT.chain && trialArm(w, i) ? 1 : 0; }
    s.charge = kind === 'wizard' && seat && w.seats.handT[i] > TAP ? Math.max(0.01, heavyCharge(w.seats.handT[i])) : 0;
    s.tb = 0; s.tbSince = 0; s.tbTo = NaN; s.stage = 0;
    s.spinFace = seat ? this.spinFace[i] : NaN; s.spin = seat ? this.spinLen[i] : 0;
    if (kind === 'wizard' && seat && this.timedOn[i] && !this.spinning[i]) {
      const se = w.seats;
      s.tb = se.handT[i] > TAP || se.blowK[i] === 2 ? 2 : se.blowK[i] >= BLOW_SWEEP ? 3 : 1;
      s.tbSince = t - this.pressAt[i];
      s.tbTo = se.blowT[i] > 0 ? Math.max(0, this.contactAt[i] - t) : NaN;
      s.stage = se.handT[i] > TAP ? chargeStage(se.handT[i]) : se.blowK[i] === 2 ? 1 + Math.round(se.blowQ[i] * 2) : 0;
    }
    s.aimed = kind === 'wizard' && seat && w.seats.weapon[i] === EL.ice && bowDrawn(w, i) ? 1 : 0;
    const fa = t - this.flashT[i];
    const ha = t - this.hurtAt[i] - this.stops.victimLag(i, t);   // held still through a hit-stop, as the recoil
    s.hurtT = ha >= 0 && ha < HURT_S ? ha : NaN;
    s.flash = fa < 0 ? 0 : this.flashSoft[i] || this.flashFar[i] ? (fa < 0.08 ? 4 : 0) : fa < 0.05 ? 16 : fa < 0.1 ? 9 : fa < 0.18 ? 4 : 0;
    s.dead = b.downed[i] ? 1 : b.down[i] > 0 ? 0.7 : 0;
    s.fell = t - this.fellAt[i]; s.toUp = this.upAt[i] - t; s.fallFace = this.fallFace[i]; s.revived = this.revived[i];
    if (s.toUp < -riseTail(s.revived > 0)) s.fell = NaN;
    s.burn = flames(w, i);
    s.burnF = s.burn ? Math.floor(ct * 16) % 4 : 0;
    s.wet = b.wet[i] > 0 ? (isBucketer(w, i) ? 0.3 : Math.max(0.35, b.soak[i] > 0 ? b.soak[i] : 1)) : 0;   // drying as the soak drains (sim hit.ts soakOf)
    s.frozen = b.frozen[i] > 0 ? 1 : 0;
    s.thaw = thawOf(b.frozen[i], Math.max(this.iceLen[i], b.frozen[i]));
    s.chill = Math.round(b.chill[i] * 4) / 4;
    s.shock = b.stun[i] > 0 ? Math.floor(ct * 26) % 2 : 0;
    if (b.kind[i] === KIND.enemy || b.kind[i] === KIND.ally) {
      s.atk = attackK(w, i);
      s.chases = b.ai[i] === AI.dash || (!!w.mode.hunts && (b.ai[i] === AI.windup || b.ai[i] === AI.cooldown) && Math.hypot(b.vx[i], b.vy[i]) > 1);
      const h = hitT(w, i), was = this.lastHitT[i];
      if (h === h && !(was === was && h >= was - 0.3)) this.swingN[i] = (this.swingN[i] + 1) & 0xffff;
      this.lastHitT[i] = h; s.swing = this.swingN[i];
      if (h === h) { s.hitT = h; this.hitAt[i] = h >= 0 ? ct - h : NaN; }
      else s.hitT = ct - this.hitAt[i] < 3 ? ct - this.hitAt[i] : NaN;
      if (b.ai[i] === AI.dash) s.spd = 1;
      if (arch === ARCH.grabber) {
        if (b.ai[i] === AI.grab && b.holding[i] >= 0) s.hold = Math.floor(ct * 6) % 2 ? 2 : 1;
      }
    }
    if (isBoar(arch)) s.dist /= s.size;   // (its strides are as long as it is big)
    s.own = isBoar(arch) ? boarMove(w, i, t, s) : arch >= ARCH.hornblower ? this.jobMove(w, i, t, s.spd > 0) : null;
    s.rider = arch === ARCH.carrier ? riderMove(w, i, t) : null;
    return s;
  }

  /**
   * The drummer drums, standing or on the march; the bolt carrier aims, shoots and hauls the string back, his bow turned as the sim has it, or heaves his barrow round; the beekeeper
   * stirs his hive. A horn's note and a brute's raised fist last as long as their warning does, though their clips are shorter.
   */
  private jobMove(w: World, i: number, t: number, walks: boolean): RigState['own'] {
    const b = w.bodies, last = (slug: string, move: string): number => liveMeta(slug)?.clips[move]?.duration ?? 1;
    if (b.arch[i] === ARCH.drummer) {
      if (!drumming(w, i)) return null;
      const move = walks ? 'drummarch' : 'drum';
      return { move, t: t % last('goblin-drummer', move), loop: true };
    }
    if (b.arch[i] !== ARCH.boltcart) {
      if (b.ai[i] !== AI.windup) return null;
      const age = b.aiT[i] / 60 + (t - w.clock[0] / 60), all = ARCHETYPES[b.arch[i]].windup;
      if (b.arch[i] === ARCH.beekeeper) return { move: 'stir', t: age, loop: false };
      if (b.arch[i] === ARCH.hornblower) return { move: 'attack0', t: (age / all) * HORN_HIT, loop: false };
      if (b.arch[i] === ARCH.carrier) return { move: 'attack0', t: Math.max(Math.min(age, FIST.up), FIST.hit - (all - age)), loop: false };
      return null;
    }
    if (walks) return null;
    // what he does with the bow, mixed with the same turned to the side as far as the bow is, under the heaving round
    const age = b.aiT[i] / 60 + (t - w.clock[0] / 60), since = age - SHOT_S, side = b.slamX[i] < 0 ? 'left' : 'right';
    const [move, sided, at] = b.ai[i] === AI.windup ? ['attack0', 'shoot', Math.max(0, SHOT_AT - (ARCHETYPES[ARCH.boltcart].windup - age))]
      : b.ai[i] === AI.cooldown && since < 0 ? ['attack0', 'shoot', SHOT_AT + age]
      : b.ai[i] === AI.cooldown && since < last('goblin-boltcart', 'reload') ? ['reload', 'reload', since] : ['aim', 'aim', t % last('goblin-boltcart', 'aim')];
    const h = this.heaves[i], round = Math.abs(h), off = Math.min(1, Math.abs(b.slamX[i]) / JOBS.greatCone);
    // (as he takes hold of the barrow the bow comes in by half at once, the rest as it is brought straight)
    return { move, t: at, loop: move === 'aim', mix: [[sided + side, off * (1 - round / 2), at], [h < 0 ? 'heaveleft' : 'heaveright', round * (1 - off / 2), (this.heaved[i] * HEAVE_S) % last('goblin-boltcart', 'heaveleft')]] };
  }
}
