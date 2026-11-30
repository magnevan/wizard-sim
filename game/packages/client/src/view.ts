/**
 * The view reads the sim and never writes to it. It keeps last tick's positions so it can draw
 * between ticks (alpha in [0, 1)), which keeps motion smooth at any refresh rate while the sim
 * stays at a fixed 60 Hz. Sim events (zaps, bursts, hits) become short-lived cosmetic effects
 * that live only here (art/vfx.ts).
 *
 * The look is the Pixel Battlefield's: procedural rigs cached as frames (art/actors.ts), the
 * flagstone plaza (art/floor.ts), the gallery's spell effects drawn each frame into two field
 * canvases (under and over the actors), additive dithered lights, and the two-row rune HUD.
 *
 * Pixel-exactness: everything is laid out in whole art pixels and the root is scaled by an
 * integer with nearest filtering. Rendering into a low-res RenderTexture first would also snap
 * rotated or scaled sprites to the art grid, but in this setup that target's sprite never
 * reached the presented frame (tested on SwiftShader and D3D11). Nothing here rotates or
 * scales a sprite, so it isn't needed: rotation lives inside the Canvas2D effect drawing.
 */
import { Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import {
  EV, AI, ARCH, ARCHETYPES, ARMS, BSTEP, ARENA, CAST_ID, EL, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, PHASE, TAP, TUT_TAG, WALL, YTAG, elementName, firstCliff, heavyCharge, isPropWall,
  type SimEvent, type World,
} from '@wizard-sim/sim';
import { Camera, FY, PPU } from './camera';
import { ActorFrames, FEET_X, FEET_Y } from './art/actors';
import { comboNext, deathDir, deathFrame, mulTint, slugOf, spriteFrame, statusTint, type SpriteDeath } from './art/sprites';
import { flushLive } from './art/live3d';
import { Extras } from './art/extras';
import { Massing, massingParam } from './art/massing';
import { optOn } from './dev-options';
import { Deaths } from './art/deaths';
import { FIELD, fitField, gx, gy } from './art/field';
import { floorLayout, floorPlaceholder } from './art/floor';
import { groundTexture } from './art/ground-room';
import { liftAt, liftRange } from './art/heights';
import { Vistas, type LandmarkSpan } from './vista';
import { toU, toV, toX, toY, turnedWorld } from './iso-world';
import { PROP_LIGHTS, SceneLighting, moodOf } from './art/lighting';
import { EdgeMarks } from './edge-marks';
import { Lights } from './art/lights';
import { PropView } from './art/props';
import { blackout, wellShake } from './art/power-down';
import { propImage, propMeta, type PropSet } from './art/assets';
import { AMBIENT, canvas as pxCanvas, stats, text as pxText } from './art/px';
import { newRigState, type Anchors, type RigKind, type RigState } from './art/rigs';
import { infusion } from './art/infuse';
import { extrasOf } from './art/accent';
import { TAU, mod } from './art/util';
import { Vfx, type BodyView } from './art/vfx';
import { attackK, drawAttackFx, hitT } from './art/enemy-attacks';
import { StructureView, drawTelegraphs } from './view-structures';
import { drawStreamArcs } from './art/arc-debug';
import { Hud } from './hud';
import { TutorialHud } from './tutorial-view';
import type { SoundDirector } from './audio/director';
import type { GameView } from './game-view';

const STRIDE: Record<RigKind, number> = { wizard: 10, goblin: 7, archer: 7, brute: 13, dummy: 10, bramble: 10, sack: 9, soldier: 9 };
/** ?lighting=0 turns the scene lighting off, to compare. */
const LIGHTING = optOn('lighting');
/** How far the view leans out over the battlefield while you drive a defence: view units, across and up. */
const DRIVE_LOOK = 4.5;
/** When the battery's well runs dry, the view glides back to your wizard over this many seconds, at this rate (1/s). */
const DRY_GLIDE = 3.5, DRY_GLIDE_RATE = 1.5;
/** A tall landmark is kept whole in frame within LANDMARK_NEAR view units of the wizards, fading out by LANDMARK_FAR (about a screen). */
const LANDMARK_NEAR = 24, LANDMARK_FAR = 36;
const PROP_LABEL: Record<PropSet, string> = { lean: 'LEAN, ANGLED, FULL DETAIL', simple: 'SIMPLE, ANGLED, LOW DETAIL', code: 'CODE, STRAIGHT-ON' };

/** The move events that put the wizard's body through its weapon's blow clip (art/sprites.ts blowOf): each weapon's tap, heavy and special. */
/** The bow is held drawn while an enemy is within this share of its arrows' range and AIM_SIDE units of the aim line. */
const AIM_REACH = 0.8, AIM_SIDE = 1.2;
/** The blow moves that are a weapon's Heavy (hands.ts heavy): the body plays the weapon's heavy blow for them. */
/**
 * Turn steps (view.ts turnPh): a turn on the spot of more than TURN_MIN turns a tick owes TURN_STEPS walk cycles per
 * whole turn (a half turn, two steps), stepped at TURN_RATE cycles a second, at most TURN_OWE_MAX cycles behind; the
 * stepping starts once TURN_START cycles are owed (about 36 degrees turned).
 */
const TURN_MIN = 0.001, TURN_STEPS = 2, TURN_RATE = 1.8, TURN_OWE_MAX = 1.5, TURN_START = 0.2;
const HEAVY_MOVES =new Set(['tideslash', 'firewave', 'fissure', 'dash', 'chargedbolt']);
const BLOW_MOVES = new Set(['strike', 'sweep', 'arrow', 'volley', 'splinter', 'dash', 'javelin', 'lash', 'tideslash', 'firewave', 'fissure', 'bolt', 'chargedbolt']);
export class WorldView implements GameView {
  readonly camera = new Camera();
  /** Add this to the stage: the scene, and the HUD over it. */
  readonly root = new Container();
  /** The scene in art pixels, scaled by the camera's integer scale. */
  private scene = new Container();
  /** The rune HUD, wave strip and off-screen marks, at the screen's base scale. */
  private hudLayer = new Container();
  private edges = new EdgeMarks();
  readonly hud = new Hud(0);
  /** The tutorial's prompt line, beat titles and fade (tutorial-view.ts); hidden in other rooms. */
  readonly tut = new TutorialHud(0);
  /** Online, the local player may sit in any seat: the HUD and the rune swirl follow it. */
  setLocalSeat(seat: number): void { this.hud.seat = seat; this.tut.seat = seat; this.vfx.localSeat = seat; this.structs.localSeat = seat; this.isLocal = (s) => s === seat; }
  /** The seats played on this screen: a following camera frames their wizards. Offline, every seat (local co-op); online, just yours. */
  isLocal: (seat: number) => boolean = () => true;
  /** Painted for the Sanctum's and the Arena's play area; repainted at the first draw of a world with another (fitArena). */
  private floorAt = floorLayout(ARENA.w, ARENA.h);
  private floor = new Sprite(floorPlaceholder(this.floorAt));
  /** The play area the floor and effect canvases are painted for. */
  private arenaKey = '';
  /** The camera's scripted looks at a landmark (vista.ts). */
  readonly vista = new Vistas();
  /** Whether the floor's current texture is this view's own placeholder (the painted ground is shared). */
  private ownFloor = true;
  /** False while a room's painted ground is still on its way (tests and screenshots wait on it). */
  groundReady = true;
  /** The real world behind what's being drawn (`w` is its turned copy). */
  private real!: World;
  private vfx = new Vfx();
  private sGround = new Graphics(); // structures' floor layer (view-structures.ts)
  private sOverlay = new Graphics();
  private actors = new Container();
  private lights = new Lights();
  private frames = new ActorFrames();
  /** The people who live in the room (art/extras.ts): the drill yard's students and soldiers. */
  private extras: Extras;
  /** The rooms' buildings as grey blocks at real size, or their painted art (art/massing.ts), each in its own room. */
  private massing: Massing[] = [];
  /** The room's props (art/props.ts). The art test's prop set is `props.set`. */
  readonly props: PropView;
  /** The art test: the detailed wizard (art/rigs.ts), client side only. */
  wizardHd = false;
  private artLabel = new Sprite();
  private artTex: Texture | null = null;
  private artKey = '';
  private sprites: Sprite[] = [];
  private views: BodyView[] = [];
  private rig: RigState = newRigState();
  private structs: StructureView;
  private deaths: Deaths;
  /** Deaths of the warband's sprites: the knock-down, then lying still and fading (art/sprites.ts). */
  private spriteDeaths: (SpriteDeath & { who: number; tick: number; kind: RigKind })[] = [];
  private deathSprites: Sprite[] = [];
  private frame = 0;

  /**
   * Rollback corrections, eased: when a rewind moves a remote body, it is drawn offset by the error
   * and slides to its true spot over ~100 ms instead of snapping. The sim never sees this.
   */
  private smoothX = new Float64Array(MAX_BODIES);
  private smoothY = new Float64Array(MAX_BODIES);
  private preX = new Float64Array(MAX_BODIES);
  private preY = new Float64Array(MAX_BODIES);
  /** The world as this view draws it: a turned copy of the real one (iso-world.ts). */
  private seen(w: World): World { this.real = w; return turnedWorld(w); }

  notePreRewind(real: World): void { const w = this.seen(real); this.preX.set(w.bodies.x); this.preY.set(w.bodies.y); }
  notePostRewind(real: World, localSeat: number): void {
    const w = this.seen(real);
    const b = w.bodies;
    for (let i = 0; i < MAX_BODIES; i++) {
      if (i === localSeat || !b.kind[i]) continue;
      const dx = this.preX[i] - b.x[i], dy = this.preY[i] - b.y[i];
      if (dx * dx + dy * dy > 9) { this.smoothX[i] = 0; this.smoothY[i] = 0; continue; } // a real teleport: snap
      this.smoothX[i] += dx; this.smoothY[i] += dy;
    }
    // remote spells the replay started: shown from their first frame (art/vfx.ts), with the cast pose
    const t = this.simTime(w);
    for (const e of this.vfx.postRewind(w, t)) this.castPose(w, e.who, t);
    this.sound?.postRewind(w);
  }
  /** After each step the rollback replay runs (afterStep is skipped then): notes late remote spell starts. */
  replayStep(real: World): void { const w = this.seen(real); this.vfx.replayStep(w); this.sound?.replayStep(w, this.vfx.localSeat); }
  /** The game's sound (audio/director.ts): null in the help panel's previews and with ?sound=0. */
  sound: SoundDirector | null = null;
  /** Late remote spells: fast-forwarded from their first frame (true), or popping in where they are (false). */
  get catchUp(): boolean { return this.vfx.catchUp; }
  set catchUp(on: boolean) { this.vfx.catchUp = on; }
  /** How many late remote spells were caught up (Network test). */
  get caught(): Readonly<{ missiles: number; channels: number; casts: number }> { return this.vfx.caught; }
  /** Where missile j is drawn (world units) at real time ct, s: for tests. */
  missileDrawnAt(real: World, j: number, ct: number): [number, number] { const p = this.vfx.missileAt(this.seen(real), j, ct); return [toX(p[0], p[1]), toY(p[0], p[1])]; }
  private castPose(w: World, who: number, t: number): void {
    const id = w.seats.castId[who];
    if (id === CAST_ID.force || id === CAST_ID.conjure) this.holdUntil[who] = t + 0.35;
    if (id === CAST_ID.area || id === CAST_ID.self) { this.shot[who] = id === CAST_ID.area ? 2 : 3; this.shotAt[who] = t; }
  }
  /** Each seat's latest one-shot move for a live wizard (RigState.shot) and the sim time it went off. */
  private shot = new Uint8Array(MAX_SEATS);
  private shotAt = new Float64Array(MAX_SEATS);
  /** Which weapon blow a seat's last `shot` 1 was: 0 a Strike, 1 a Heavy, 2 a Sweep (RigState.blow). */
  private blowK = new Uint8Array(MAX_SEATS);
  /** Each seat's place in its Strike combo, and when its last Strike went off (RigState.combo). */
  private combo = new Uint8Array(MAX_SEATS);
  private strikeAt = new Float64Array(MAX_SEATS).fill(-9);
  /**
   * 1 when seat i's aim is on an enemy within its arrows' range: ahead, nearer than AIM_REACH of the range, and within
   * AIM_SIDE units (plus its radius) of the aim line. Read from synced state only, so a partner sees the same stance.
   */
  private aimedAt(w: World, i: number): number {
    const b = w.bodies, a = b.face[i] * TAU, dx = Math.cos(a), dy = Math.sin(a), range = ARMS.arrowSpeed * ARMS.arrowLife * AIM_REACH;
    for (let j = 0; j < MAX_BODIES; j++) {
      if (!b.kind[j] || j === i || b.team[j] === b.team[i] || b.downed[j] || b.kind[j] === KIND.wizard) continue;
      const rx = b.x[j] - b.x[i], ry = b.y[j] - b.y[i], along = rx * dx + ry * dy;
      if (along > 0 && along < range && Math.abs(-rx * dy + ry * dx) < AIM_SIDE + b.r[j]) return 1;
    }
    return 0;
  }
  private prevBX = new Float64Array(MAX_BODIES);
  /** Each enemy's swing count and last hitT (art/sprites.ts picks an attack variant per swing). */
  private swingN = new Uint16Array(MAX_BODIES);
  private lastHitT = new Float64Array(MAX_BODIES).fill(NaN);
  /** The client time of each enemy's last hit, so its sprite can finish the recovery after the sim's cooldown. */
  private hitAt = new Float64Array(MAX_BODIES).fill(NaN);
  private prevBY = new Float64Array(MAX_BODIES);
  private prevKind = new Uint8Array(MAX_BODIES);
  // cosmetic per-body state: walk phase, speed, hit flash (attack poses come straight from the sim's ai / aiT)
  private ph = new Float64Array(MAX_BODIES);
  /** Art px each body has walked, unrounded (live 3D models play walk and run by it). */
  private dist = new Float64Array(MAX_BODIES);
  private spd = new Float64Array(MAX_BODIES);
  /**
   * Turning on the spot (#3: "the feet don't move at all"): each body's facing before the step, its turn steps' phase in
   * walk cycles (RigState.turnPh) and the cycles still owed for the turn made. Owed cycles are paid out at a stepping
   * pace, and a started cycle is always finished, so the feet come back together where the standing pose has them.
   */
  private prevFace = new Float64Array(MAX_BODIES);
  private turnPh = new Float64Array(MAX_BODIES);
  private turnOwe = new Float64Array(MAX_BODIES);
  private flashT = new Float64Array(MAX_BODIES).fill(-9);
  private flashSoft = new Uint8Array(MAX_BODIES);
  // per seat: eased poses (staff raised / staff forward) and how long a Force pose lingers
  private prepS = new Float64Array(MAX_SEATS);
  private castS = new Float64Array(MAX_SEATS);
  private holdUntil = new Float64Array(MAX_SEATS);
  /**
   * Each seat's sim phase last step, and whether its recovery follows a cast (wind-up, charge or channel) rather than a
   * hand move (a Strike goes straight from idle to recovery and leaves the last cast's castId in place: read alone, that
   * id played the Force push after every jab once a Force spell had been cast; the user, 2026-11-20).
   */
  private lastPhase = new Uint8Array(MAX_SEATS);
  private recFromCast = new Uint8Array(MAX_SEATS);

  /** Scene lighting (art/lighting.ts), unless ?lighting=0; the help panel's little previews go without. Needs the renderer. */
  private lit: SceneLighting | null = null;
  /** A mood to use instead of the room's own (?mood=day, dusk, night or interior). */
  mood: string | null = null;
  private renderer: Renderer | null = null;
  /** The lit layers grouped, so the colour grade can cover them and not the effects over them. */
  private litLayer = new Container();
  setRenderer(r: Renderer): void { this.renderer = r; }
  /** What stands in the scene, for effects to go behind (art/vfx.ts). Positions are field px; fx0, fy0 convert from the scene's. */
  private occluderSource(w: World, fx0: number, fy0: number) {
    return (emit: (tex: Texture, x: number, y: number, footY: number, solid: boolean, z: number, piece?: boolean, chan?: boolean) => void) => {
      for (let i = 0; i < MAX_BODIES; i++) {
        const spr = this.sprites[i], v = this.views[i];
        if (!v.on || !spr.visible) continue;
        // a wizard channelling is no cover for their own beam (it leaves from them), but still hides a missile behind them
        const chan = i < MAX_SEATS && !!w.seats.active[i] && w.seats.phase[i] === PHASE.channel;
        emit(spr.texture, spr.position.x - fx0, spr.position.y - fy0, v.y, false, spr.zIndex, false, chan);
      }
      this.props.sprites((s, _x, y) => emit(s.texture, s.position.x - fx0, s.position.y - fy0, y - fy0, true, s.zIndex));
      // pieces carry the origin they were laid out with: effects that draw before the walls see last frame's
      const [px, py] = this.structs.pieceOrigin;
      this.structs.eachPiece((s, _x, y) => emit(s.texture, s.position.x - px, s.position.y - py, y - py, true, s.zIndex, true));
    };
  }

  constructor(lighting = LIGHTING) {
    if (lighting) this.lit = new SceneLighting(this.actors);
    const tint = this.lit ? 0xffffff : AMBIENT;
    this.actors.sortableChildren = true;
    this.structs = new StructureView(this.actors);
    this.props = new PropView(this.actors, tint, 'lean');
    this.deaths = new Deaths(this.actors);
    this.extras = new Extras(this.actors, this.frames);
    this.massing = massingParam().map((plan) => new Massing(this.actors, plan));
    this.props.skip = (u, v) => this.massing.some((m) => this.real?.def.id === m.plan.room && m.covers(u, v, this.real.dims.w, this.real.dims.h));
    if (this.lit) {
      this.litLayer.addChild(this.floor, this.props.under, this.vfx.ground, this.sGround, this.lit.shadowSprite, this.lit.lightSprite, this.lit.glowLayer, this.actors, this.lit.vig);
      this.litLayer.filters = [this.lit.grade];
      this.scene.addChild(this.litLayer, this.vfx.over, this.sOverlay);
    } else {
      this.scene.addChild(this.floor, this.props.under, this.vfx.ground, this.sGround, this.actors, this.lights.layer, this.vfx.over, this.sOverlay);
    }
    this.hudLayer.addChild(this.tut.fade, this.edges.g, this.hud.top, this.hud.sprite, this.hud.perks, this.hud.over, this.tut.sprite, this.tut.banner, this.repairFade, this.artLabel);
    this.root.addChild(this.scene, this.hudLayer);
    for (let i = 0; i < MAX_BODIES; i++) {
      const s = new Sprite(); s.visible = false; s.tint = tint;
      this.actors.addChild(s); this.sprites.push(s);
      this.views.push({ on: false, x: 0, y: 0, a: null, rig: 'goblin', seat: i < MAX_SEATS ? i : -1, f: null });
    }
  }

  /**
   * Frees everything this view made on the GPU and drops its display tree: the effect canvases' textures, the scene
   * lighting's maps, the actor frame pages, the structures' and deaths' canvases, the HUD's, the floor placeholder. What it
   * shares with other views stays: the painted ground, prop images, the baked sheets, live3d's atlas. The game never
   * destroys its view; the VFX Lab does on every rebuild.
   */
  destroy(): void {
    this.vfx.destroy();
    this.lit?.destroy();
    this.lights.destroy();
    this.frames.destroy();
    this.structs.destroy();
    this.deaths.destroy();
    this.props.destroy();
    this.hud.destroy();
    this.tut.destroy();
    if (this.ownFloor) this.floor.texture?.destroy(true);
    this.artTex?.destroy(true); this.artTex = null;
    this.litLayer.filters = [];
    this.root.destroy({ children: true });
  }

  /** Hide the additive lights (?lights=0), for checking what they add. */
  get lightsOn(): boolean { return this.lights.layer.visible; }
  set lightsOn(on: boolean) { this.lights.layer.visible = on; if (this.lit) this.lit.glowLayer.visible = on; }

  resize(screenW: number, screenH: number, forcedScale?: number): void {
    this.camera.fit(screenW, screenH, forcedScale);
    this.scene.scale.set(this.camera.scale);
    this.hudLayer.scale.set(this.camera.base);
  }

  /** Call right before each sim step, so the view can interpolate from here to the new state. */
  beforeStep(real: World): void {
    const w = this.seen(real);
    this.prevBX.set(w.bodies.x); this.prevBY.set(w.bodies.y); this.prevKind.set(w.bodies.kind); this.prevFace.set(w.bodies.face);
    this.vfx.noteBefore(w);
  }

  /** Call right after each sim step with its events. */
  afterStep(real: World): void {
    const w = this.seen(real);
    const b = w.bodies, s = w.seats, t = this.simTime(w);
    this.hud.noteStep(w);
    for (const e of w.events) {
      this.hud.onEvent(e.kind, e.who, e.look, e.text, t);
      if ((e.kind === 'hit' && (e.amount ?? 0) > 0) && e.who >= 0) {
        this.flashSoft[e.who] = t - this.flashT[e.who] < 0.35 ? 1 : 0;
        this.flashT[e.who] = t;
      }
      // Blink is instant: no sliding between the two spots
      if (e.kind === 'blink' && e.who >= 0) { this.prevBX[e.who] = b.x[e.who]; this.prevBY[e.who] = b.y[e.who]; }
      if (e.kind === 'fizzle' && e.ev === EV.death && e.who >= 0) this.onDeath(w, e, t);
      if (e.kind === 'move' && BLOW_MOVES.has(e.text ?? '') && e.who >= 0 && e.who < MAX_SEATS) { this.shot[e.who] = 1; this.shotAt[e.who] = t; this.blowK[e.who] = HEAVY_MOVES.has(e.text ?? '') ? 1 : e.text === 'sweep' ? 2 : 0;
        // Strikes in quick succession are a combo: each one soon after the last moves it on (a pause starts it over)
        if (e.text === 'strike') { const wk = w.seats.weapon[e.who] ? elementName(w.seats.weapon[e.who]) : 'staff', rec = (ARMS.strikeRecovery as Record<string, number>)[wk] ?? ARMS.strikeRecovery.staff; this.combo[e.who] = comboNext(this.combo[e.who], t - this.strikeAt[e.who], rec); this.strikeAt[e.who] = t; }
      }
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS) {
        this.castPose(w, e.who, t);
        for (let k = 0; k < s.castLen[e.who]; k++) if (e.who === this.hud.seat) this.hud.spent(s.castQueue[e.who * 5 + k], t);
      }
    }
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i]) continue;
      if (this.prevKind[i] !== b.kind[i]) { this.prevBX[i] = b.x[i]; this.prevBY[i] = b.y[i]; this.ph[i] = 0; this.dist[i] = 0; this.flashT[i] = -9; this.hitAt[i] = NaN; }
      const d = Math.hypot(b.x[i] - this.prevBX[i], b.y[i] - this.prevBY[i]);
      this.spd[i] += (d * 60 / 4.2 - this.spd[i]) * 0.3;
      this.ph[i] += (d * PPU / STRIDE[this.rigOf(w, i)]) * Math.PI;
      this.dist[i] += d * PPU;
      // turn steps: a half turn on the spot is a walk cycle (two steps), stepped at up to TURN_RATE cycles a second
      if (this.prevKind[i] !== b.kind[i]) { this.prevFace[i] = b.face[i]; this.turnPh[i] = 0; this.turnOwe[i] = 0; }
      const turned = Math.abs(mod(b.face[i] - this.prevFace[i] + 0.5, 1) - 0.5);
      if (this.spd[i] >= 0.15) { this.turnPh[i] = 0; this.turnOwe[i] = 0; }   // walking: the walk has the feet
      else {
        if (turned > TURN_MIN) this.turnOwe[i] = Math.min(TURN_OWE_MAX, this.turnOwe[i] + turned * TURN_STEPS);
        else if (this.turnPh[i] === 0) this.turnOwe[i] *= 0.9;   // a small aim wobble fades instead of building up to a step
        const ph = this.turnPh[i];
        if ((ph === 0 && this.turnOwe[i] >= TURN_START) || ph > 0) {
          const k = TURN_RATE / 60;
          if (this.turnOwe[i] <= 0 && ph + k >= 1) this.turnPh[i] = 0;   // the cycle finished: standing again
          else { this.turnPh[i] = (ph + k) % 1; this.turnOwe[i] = Math.max(0, this.turnOwe[i] - k); }
        }
      }
    }
    // eased poses: staff raised while gathering, Area and Place; held out level for Force
    for (let i = 0; i < MAX_SEATS; i++) {
      const ph = s.phase[i], id = s.castId[i];
      if (ph === PHASE.recover && this.lastPhase[i] !== PHASE.recover) this.recFromCast[i] = this.lastPhase[i] === PHASE.idle ? 0 : 1;
      this.lastPhase[i] = ph;
      const fromCast = ph !== PHASE.recover || this.recFromCast[i] === 1;
      const force = fromCast && (id === CAST_ID.force || id === CAST_ID.conjure);
      const cast = ph === PHASE.channel || (force && ph === PHASE.recover) || t < this.holdUntil[i] ? 1 : 0;
      const prep = !cast && (ph === PHASE.windup || ph === PHASE.charge || s.queueLen[i] > 0 || (fromCast && !force && ph === PHASE.recover)) ? 1 : 0;
      this.castS[i] += (cast - this.castS[i]) * 0.35;
      this.prepS[i] += (prep - this.prepS[i]) * 0.3;
    }
    this.structs.afterStep(w, t, this.vfx.skip);
    this.vfx.afterStep(w, t);
    this.sound?.afterStep(w, this.isLocal);
  }

  private drawSpriteDeaths(ct: number, fx0: number, fy0: number): void {
    const none = { tip: [0, 0], chest: [0, 0], head: [0, 0], hands: [], charge: [0, 0] } as Anchors;
    let k = 0;
    for (const d of this.spriteDeaths.slice()) {
      if (Number.isNaN(d.t0)) d.t0 = ct;
      const r = deathFrame(d, ct - d.t0, none);
      if (!r) { if (ct - d.t0 > 0.5 || ct < d.t0) this.spriteDeaths.splice(this.spriteDeaths.indexOf(d), 1); continue; }
      let spr = this.deathSprites[k];
      if (!spr) { spr = new Sprite(); this.actors.addChild(spr); this.deathSprites.push(spr); }
      spr.texture = r.f.tex; spr.alpha = r.alpha; spr.visible = true;
      spr.tint = this.lit ? 0xffffff : AMBIENT;
      spr.position.set(fx0 + d.x - FEET_X, fy0 + d.y - FEET_Y);
      spr.zIndex = d.y * 128 - 64; // lying bodies sort under the living at the same spot
      k++;
    }
    for (; k < this.deathSprites.length; k++) this.deathSprites[k].visible = false;
  }

  /** An enemy died this step: its death plays from the rig state it had (its slot is already empty). */
  private onDeath(w: World, e: SimEvent, t: number): void {
    const i = e.who, b = w.bodies;
    const s = this.rigState(w, i, t, this.lastCt);
    const slug = s.kind === 'wizard' ? null : slugOf(s); // a Double's end keeps its own effect, not a knock-down
    if (slug) {
      // rollback: a tick shown twice (or a corrected one) must not play the same death again
      if (this.spriteDeaths.some((d) => d.who === i && Math.abs(d.tick - e.tick) < 90)) return;
      this.spriteDeaths.push({ slug, dir: deathDir(s.face), face: s.face, x: Math.round(gx(b.x[i])), y: Math.round(gy(b.y[i])), t0: NaN, who: i, tick: e.tick, kind: s.kind });
      return;
    }
    this.deaths.add({ ...s, x: Math.round(gx(b.x[i])), y: Math.round(gy(b.y[i])), z: 0 }, {
      el: e.el ?? 0, mix: e.mix ?? 0, shape: e.shape ?? 0, status: e.status ?? 0, dirX: e.x2 ?? 0, dirY: e.y2 ?? 0,
      overkill: Math.max(0, e.amount ?? 0) / Math.max(1, b.maxHp[i]), arch: e.look ?? 0,
    }, i, e.tick);
  }

  private rigOf(w: World, i: number): RigKind {
    const k = w.bodies.kind[i];
    if (k === KIND.wizard || k === KIND.double) return 'wizard';
    if (k === KIND.dummy) return 'dummy';
    const a = w.bodies.arch[i];
    if (a === ARCH.bramble || a === ARCH.vine) return 'bramble'; // the infirmary's vine knots, as thorns (the 3D view draws the vines instead)
    if (a === ARCH.straw && (w.tut?.tag[i] === TUT_TAG.sack || w.yard?.tag[i] === YTAG.sack)) return 'sack';
    const yt = w.yard?.tag[i];
    if (yt === YTAG.mallet || yt === YTAG.bow) return 'soldier'; // the drill yard's sparring partners
    return a === ARCH.brute ? 'brute' : a === ARCH.caster ? 'archer' : 'goblin';
  }

  /**
   * Lays the scene out for this frame; the caller renders the stage. now is real time in ms: every
   * purely cosmetic animation (swirls, orbits, bobbing, flicker, fire, auras, shimmer, particle drift)
   * runs on it, so nothing freezes while the sim waits on the network or is paused. What stands for
   * sim state (positions, wind-ups, ages of sim events) stays on sim time and interpolation.
   */
  draw(real: World, alpha: number, now = performance.now()): void {
    const w = this.seen(real);
    this.frame++;
    const b = w.bodies, t = this.simTime(w, alpha), cam = this.camera, ct = now / 1000;
    const dt = this.lastCt ? ct - this.lastCt : 0;
    this.lastCt = ct;
    this.fitArena(w);
    this.props.room(w.def);
    this.aim(w, alpha, dt);
    // a death's or a brute slam's screen shake (last frame's, in whole art px): cosmetic only
    const sh = Math.max(this.deaths.shake, this.atkShake, w.battery ? wellShake(w) : 0), sx = sh > 0.3 ? Math.round(Math.sin(ct * 83) * sh) : 0, sy = sh > 0.3 ? Math.round(Math.cos(ct * 71) * sh * 0.6) : 0;
    this.scene.scale.set(cam.scale);
    this.scene.position.set(sx * cam.scale + cam.subX(), sy * cam.scale + cam.subY());
    // how long the sim has stood still (capped): lets sim-driven loops (orbitals) carry on smoothly
    if (t !== this.lastSimT) { this.lastSimT = t; this.stillSince = ct; }
    const lead = Math.min(0.5, ct - this.stillSince);
    const ox = cam.originX(), oy = cam.originY(), fx0 = ox - FIELD.OX, fy0 = oy - FIELD.OY;
    this.floor.position.set(ox - this.floorAt.OX, oy - this.floorAt.OY);
    // the effect canvases cover the field in view (a margin for shake and things at the edge): art/vfx.ts view()
    const M = 24;
    this.vfx.view(-fx0 - M, -fy0 - M, cam.w + 2 * M, cam.h + 2 * M);
    this.vfx.ground.position.set(fx0 + this.vfx.wx, fy0 + this.vfx.wy); this.vfx.over.position.set(fx0 + this.vfx.wx, fy0 + this.vfx.wy);
    // the scorch marks: brought up to date, then laid in under everything on the effects' ground canvas
    this.structs.scorch.draw(w, t);
    this.vfx.underlay = (g, wx, wy, W, H) => this.structs.scorch.layInto(g, wx, wy, W, H);
    this.props.place(fx0, fy0);
    this.props.powerDown(w, ct, fx0, fy0); // the battery's well alive, and its power going down once it runs dry
    this.props.turnHeads(w, fx0, fy0);
    // the battery's stakes give way as a defence is taken
    if (this.props.breakStakes(!!w.battery && w.enc.state[0] > 0 && w.enc.state[1] >= BSTEP.ring, fx0, fy0)) {
      w.def.props.forEach((p, k) => { if (p.asset === 'stakes' || p.asset === 'palisade') this.vfx.splinters(p.x, p.y, t, k); });
    }
    this.drawArtLabel(w);
    // the wave banner: over the arena's north edge, or near the top of the view when that is off screen
    this.vfx.bannerX = Math.round(cam.w / 2 - fx0);
    this.vfx.bannerY = Math.round(Math.max(FIELD.OY - (w.dims.h / 2) * PPU * FY + 22, (28 * cam.base) / cam.scale + 10 - fy0));
    this.frames.begin();

    for (let i = 0; i < MAX_BODIES; i++) {
      const spr = this.sprites[i], v = this.views[i];
      if (!b.kind[i]) { spr.visible = false; v.on = false; continue; }
      this.smoothX[i] *= 0.82; this.smoothY[i] *= 0.82; // the eased rollback correction fades each frame
      const home = i < MAX_SEATS && w.battery && w.battery.drive[i] >= 0; // driving a defence: your wizard stands where it stepped up
      const x = home ? toU(w.battery!.homeX[i], w.battery!.homeY[i]) : this.prevBX[i] + (b.x[i] - this.prevBX[i]) * alpha + this.smoothX[i], y = home ? toV(w.battery!.homeX[i], w.battery!.homeY[i]) : this.prevBY[i] + (b.y[i] - this.prevBY[i]) * alpha + this.smoothY[i];
      const fx = Math.round(gx(x)), fy = Math.round(gy(y)), up = liftAt(w.def, x, y); // drawn at the height under its feet, sorted by its feet
      const s = this.rigState(w, i, t, ct);
      // past the paint budget a body keeps its last frame; one that has none yet is painted anyway
      const rig = this.frames.get(s, !v.a);
      // the warband's 3D-rendered sprites stand in for their rigs (art/sprites.ts); the rig still gives the anchors
      const sp = rig ? spriteFrame(s, i, rig.a) : null, fr = sp ?? rig;
      if (fr) { spr.texture = fr.tex; v.a = fr.a; v.f = fr; }
      spr.visible = !!v.a;
      const dbl = b.kind[i] === KIND.double;
      spr.alpha = dbl ? 0.62 + 0.08 * Math.sin(ct * 5) : 1;
      spr.tint = dbl ? 0xd8b4ff : this.lit ? 0xffffff : AMBIENT;
      if (sp && !dbl) spr.tint = mulTint(spr.tint, statusTint(s));
      spr.position.set(fx0 + fx - FEET_X, fy0 + fy - up - FEET_Y);
      spr.zIndex = fy * 128 + i;
      v.on = true; v.x = fx; v.y = fy - up; v.rig = s.kind;
    }

    this.drawSpriteDeaths(ct, fx0, fy0);
    flushLive(); // the live 3D bodies booked above render into their atlas slots now (art/live3d.ts)
    for (const m of this.massing) {
      m.g.visible = w.def.id === m.plan.room && !w.def.height; // a tiered room's buildings are its own raised cells (art/heights.ts)
      if (m.g.visible) m.draw(this.real.dims.w, this.real.dims.h, fx0, fy0);
    }
    this.extras.draw(w.def, ct, fx0, fy0, this.lit ? 0xffffff : AMBIENT); // the people who live here (the drill yard's)
    const ax = (x: number) => ox + Math.round(x * PPU), ay = (y: number) => cam.toArtY(y);
    drawTelegraphs(w, { ground: this.sGround.clear(), overlay: this.sOverlay.clear(), ax, ay }, Math.round(ct * 60));
    if (optOn('arcs')) drawStreamArcs(this.sOverlay, w, (x, y) => [fx0 + gx(x), fy0 + gy(y)]); // ?arcs=1: the stream's curves, for tuning (w is the turned world: positions are already view axes)

    this.lights.begin();
    stats.fills = 0;
    const t0 = performance.now();
    const lit = this.lit;
    const light = lit ? (x: number, y: number, r: number, col: string, a: number, soft?: boolean) => lit.light(fx0 + x, fy0 + y, r, col, a, soft) : (x: number, y: number, r: number, col: string, a: number, soft?: boolean) => this.lights.add(fx0 + x, fy0 + y, r, col, a, soft);
    if (lit) {
      lit.fit(cam.w, cam.h);
      lit.begin(moodOf(w.def.id, this.mood), ct, fx0, fy0);
      this.props.standing((tex, fx, fy, x, y, asset, flat, on) => {
        if (!flat) lit.castShadow(tex, fx, fy, x, y);
        const l = PROP_LIGHTS[asset];
        if (l && on > 0.02) lit.light(x, y + 2, l[1], l[0], l[2] * on * (0.92 + 0.08 * Math.sin(ct * 7 + x))); // at its foot, on the camera's side, so it lights itself
      });
      for (let i = 0; i < MAX_BODIES; i++) {
        const v = this.views[i];
        if (!v.on || !v.f || b.kind[i] === KIND.double) continue;
        lit.shadow(v.f.tex, FEET_X, FEET_Y, fx0 + v.x, fy0 + v.y);
        if (i < MAX_SEATS && lit.carry) lit.light(fx0 + v.x, fy0 + v.y, 110, '#ffd9a8', lit.carry * 0.8, true);
      }
      this.extras.each((f, x, y) => lit.shadow(f.tex, FEET_X, FEET_Y, fx0 + x, fy0 + y), fx0, fy0);
      const wl = w.walls, tr = w.terrain;
      const wall = (ax: number, ay: number, bx: number, by: number, cast = true): void => {
        const x1 = fx0 + gx(ax), y1 = fy0 + gy(ay), x2 = fx0 + gx(bx), y2 = fy0 + gy(by);
        if (!cast) return;
        lit.occluder(x1, y1, x2, y2);
        if (flatRock) lit.wall(x1, y1, x2, y2);
      };
      // the room's own rock, then what's been cast. Furniture throws its own sprite shadow, and doesn't stop light.
      // A room with height tiers casts no flat rock shadows: its rock is the outline of every cell you can't walk on
      // (woods, parapets, buildings, cliffs), and each short edge's shadow, drawn at ground height, smeared dark diamonds
      // over the terraces and walls (the beauty critic, 2026-11-22). Its blocks are tiers, shaded where they're drawn
      // (art/heights.ts). Cliffs don't stop light either.
      const flatRock = !w.def.height, cliff0 = firstCliff(w.def), rockN = w.def.rock.length;
      for (let k = 0; k < tr.n; k++) if (!isPropWall(w, k)) wall(tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k], k < cliff0 || k >= rockN);
      for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock) wall(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    }
    this.vfx.occluders = this.occluderSource(w, fx0, fy0);
    this.vfx.ghostSource = (emit) => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const spr = this.sprites[i]; if (this.views[i].on && spr.visible && w.bodies.kind[i] === KIND.enemy) emit(spr.texture, spr.position.x - fx0, spr.position.y - fy0, spr.zIndex); } };
    this.structs.behind = this.vfx.behind;
    this.vfx.draw(w, t, this.views, light, (g, o) => { this.structs.draw(w, t, ct, lead, g, o, this.views, light, fx0, fy0); this.deaths.draw(g, o, ct, light, fx0, fy0); this.atkShake = drawAttackFx(w, this.views, g, o, light, alpha, ct); }, ct);
    this.lights.end();
    this.fxLastMs = performance.now() - t0;
    this.fxMs = this.fxMs * 0.9 + this.fxLastMs * 0.1;
    this.hud.draw(w, t, cam.hudW, cam.hudH);
    this.tut.draw(w, ct, cam.hudW, cam.hudH);
    // the battery's repair: the screen fades to black and back while the well is mended (art/power-down.ts)
    const black = w.battery ? blackout(w) : 0;
    this.repairFade.clear();
    if (black > 0.005) this.repairFade.rect(0, 0, cam.hudW, cam.hudH).fill({ color: 0x0a0810, alpha: black });
    this.edges.draw(w, cam, ct, (i) => this.drawnAt(i, w, alpha));
    this.frames.upload();
    if (lit && this.renderer) {
      lit.finishLights();
      for (let i = 0; i < MAX_BODIES; i++) if (this.views[i].on && this.sprites[i].visible) lit.relight(this.sprites[i], fx0 + this.views[i].x, fy0 + this.views[i].y);
      this.props.sprites((s, x, y) => lit.relight(s, x, y));
      this.structs.eachPiece((s, x, y) => lit.relight(s, x, y));
      this.structs.eachGlow((s, k) => lit.emit(s, k));
      lit.render(this.renderer);
    }
    const me = this.vfx.localSeat;
    this.sound?.frame(w, { cx: cam.cx, cy: cam.cy, halfW: cam.w / 2 / PPU, earX: b.x[me], earY: b.y[me] }, ct);
  }

  /** Which art is on show, top right: in the Academy, or wherever the detailed wizard is on. */
  private drawArtLabel(w: World): void {
    const inRoom = w.def.props.length > 0 && w.def.id === 'academy', on = inRoom || this.wizardHd; // the label is for judging art in the Academy
    this.artLabel.visible = on;
    if (!on) return;
    const lines = [...(inRoom ? [`PROPS: ${PROP_LABEL[this.props.set]} (O)`] : []), `WIZARD: ${this.wizardHd ? 'DETAILED' : 'TODAY'}${inRoom ? ' (I)' : ''}`];
    const key = lines.join('|');
    if (key !== this.artKey) {
      this.artKey = key;
      const wd = Math.max(...lines.map((l) => l.length)) * 4 + 4, { c, x } = pxCanvas(wd, lines.length * 7 + 3);
      lines.forEach((l, i) => pxText(x, l, wd - 2 - (l.length * 4 - 1), 2 + i * 7, '#ffd860', '#0a0810'));
      this.artTex?.destroy(true);
      this.artTex = Texture.from(c);
      this.artLabel.texture = this.artTex;
    }
    this.artLabel.position.set(this.camera.hudW - this.artTex!.width - 2, 30); // under the Tune button and the help hint
  }

  /** The last tick drawn or stepped, and how far the view's clock runs ahead of the world's (s). */
  private lastTick = 0;
  private epoch = 0;
  /**
   * Sim time as the view keys its effects by (s). A world replaced in place (an in-place room switch,
   * a restart from the menu, a new online match) starts its clock at 0 again; the view's clock carries
   * on instead, so nothing of the old room is left with an age that runs backwards, and the old room's
   * scorch marks go. Rollback never shows the view an earlier tick (replays skip afterStep).
   */
  private simTime(w: World, alpha = 0): number {
    const tick = w.clock[0];
    if (tick < this.lastTick) {
      this.epoch += this.lastTick / 60 + 60; // a minute on: every effect of the old room has run out
      this.structs.scorch.resize(); // the marks belong to the old floor
    }
    this.lastTick = tick;
    return (tick + alpha) / 60 + this.epoch;
  }

  /**
   * The nearest tall landmark (a Marker tagged `landmark`, with a prop standing on it) the camera should lean up to keep
   * in frame: its top in view units, and how much (full within LANDMARK_NEAR of the wizards' middle, none past
   * LANDMARK_FAR). Only when it stands up the screen from them: below, it's in frame already.
   */
  private landmarkKeep(w: World, spots: readonly { x: number; y: number }[]): { y: number; w: number } | undefined {
    if (!spots.length) return undefined;
    const cx = spots.reduce((a, p) => a + p.x, 0) / spots.length, cy = spots.reduce((a, p) => a + p.y, 0) / spots.length;
    let best: { y: number; w: number } | undefined;
    for (const m of w.def.markers) {
      const s = m.tag === 'landmark' ? this.landmarkSpan(w, m.x, m.y) : null;
      if (!s) continue;
      const d = Math.hypot(m.x - cx, m.y - cy);
      const k = Math.max(0, Math.min(1, (LANDMARK_FAR - d) / (LANDMARK_FAR - LANDMARK_NEAR)));
      if (k > 0 && m.y < cy + 4 && (!best || k > best.w)) best = { y: s.top, w: k };
    }
    return best;
  }

  /** The landmark standing at view point (x, y): a Marker tagged `landmark` there with a prop on it. Its foot and top, view units. */
  private landmarkSpan(w: World, x: number, y: number): LandmarkSpan | null {
    const m = w.def.markers.find((k) => k.tag === 'landmark' && Math.abs(k.x - x) < 0.5 && Math.abs(k.y - y) < 0.5);
    const prop = m && w.def.props.find((p) => Math.abs(p.x - m.x) < 0.5 && Math.abs(p.y - m.y) < 0.5);
    const im = prop && propImage(prop.asset, 'lean');
    if (!m || !prop || !im) return null;
    const lift = liftAt(w.def, m.x, m.y), tall = im.foot[1] + (propMeta(prop.asset)?.lift ?? 0) + lift; // art px from the flat ground to its top
    return { x: m.x, foot: m.y - lift / (PPU * FY), top: m.y - tall / (PPU * FY) };
  }

  /** The landmark nearest view point (x, y), for a vista there. */
  private nearestLandmark(w: World, x: number, y: number): LandmarkSpan | null {
    let best: LandmarkSpan | null = null, bd = Infinity;
    for (const m of w.def.markers) {
      if (m.tag !== 'landmark') continue;
      const d = Math.hypot(m.x - x, m.y - y), s = d < bd ? this.landmarkSpan(w, m.x, m.y) : null;
      if (s) { best = s; bd = d; }
    }
    return best;
  }

  /** Repaints the floor and resizes the effect canvases when the world's play area changes (a survive world is bigger). */
  private fitArena(w: World): void {
    const d = w.dims, key = `${d.w}x${d.h}${w.def.id}`;
    if (key === this.arenaKey) return;
    this.arenaKey = key;
    if (fitField(d.w, d.h)) { this.vfx.resize(); this.structs.scorch.resize(); }
    const lift = liftRange(w.def);
    this.floorAt = floorLayout(d.w, d.h, lift.up, lift.down);
    if (this.ownFloor) this.floor.texture?.destroy(true);
    this.floor.texture = floorPlaceholder(this.floorAt);
    this.ownFloor = true;
    this.camera.reset();
    this.groundReady = false;
    // the plain colour stands in for the moment the images take to arrive. The painted ground is shared with other views, so it's never destroyed here.
    void groundTexture(w.def.id, this.real.dims.w, this.real.dims.h, this.floorAt).then((t) => {
      if (key !== this.arenaKey) return;
      this.floor.texture?.destroy(true);
      this.ownFloor = false;
      this.floor.texture = t;
      this.groundReady = true;
    }).catch((e) => { console.warn('ground:', e); this.groundReady = true; });
  }

  /** Where body i is drawn this frame (interpolated), world units. */
  private drawnAt(i: number, w: World, alpha: number): [number, number] {
    const b = w.bodies;
    return [this.prevBX[i] + (b.x[i] - this.prevBX[i]) * alpha, this.prevBY[i] + (b.y[i] - this.prevBY[i]) * alpha];
  }

  /**
   * Points the camera at this screen's own wizards: the local seats' living ones (their middle, for
   * local co-op), or the downed ones if none is up, in every room. Other players' wizards don't pull
   * it: they get an arrow at the edge of the view (edge-marks.ts). With no local wizard at all, it
   * frames everyone. Several local seats share the screen (camera.ts `shared`).
   */
  /** The battery's fade to black and back for the repair, over everything. */
  private repairFade = new Graphics();
  /** Each seat's camera spot while the view glides back after the battery's well runs dry, x and y. */
  private glide = new Float64Array(MAX_SEATS * 2);
  private aim(w: World, alpha: number, dt: number): void {
    const b = w.bodies, up: { x: number; y: number }[] = [], down: { x: number; y: number }[] = [], all: { x: number; y: number }[] = [];
    for (let s = 0; s < MAX_SEATS; s++) {
      if (b.kind[s] !== KIND.wizard) continue;
      const [x0, y0] = this.drawnAt(s, w, alpha), far = s < MAX_SEATS && w.battery && w.battery.drive[s] >= 0 ? DRIVE_LOOK : 0;
      // aimed at where the wizard is drawn: in a tiered room, lifted by the height under its feet (art/heights.ts)
      let p = { x: x0 + far, y: y0 - liftAt(w.def, x0, y0) / (PPU * FY) - far }; // driving a defence, you look out over the battlefield: north is up and to the right
      // the battery's well has just run dry: the view glides back from the battlefield to your wizard, slowly
      const dryT = w.battery ? w.battery.wellT[1] / 60 : 0;
      if (dryT > 0 && dryT < DRY_GLIDE) {
        const k = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * DRY_GLIDE_RATE);
        this.glide[s * 2] += (p.x - this.glide[s * 2]) * k; this.glide[s * 2 + 1] += (p.y - this.glide[s * 2 + 1]) * k;
        p = { x: this.glide[s * 2], y: this.glide[s * 2 + 1] };
      } else { this.glide[s * 2] = p.x; this.glide[s * 2 + 1] = p.y; }
      all.push(p);
      if (this.isLocal(s)) (b.downed[s] ? down : up).push(p);
    }
    const mine = up.length + down.length;
    const lift = liftRange(w.def), spots = mine ? (up.length ? up : down) : all, rise = lift.up / (PPU * FY), sink = lift.down / (PPU * FY);
    // a vista (vista.ts): pulled back on the landmark for a moment, then back to following. It arms only once the room is
    // drawn (its props and ground loaded), so on a slow load it isn't spent on a screen nobody can see yet.
    const shown = this.props.ready && this.groundReady && optOn('vistas');
    const shot = this.vista.update(w.def, mine && shown ? up : [], performance.now() / 1000, (x, y) => this.nearestLandmark(w, x, y), (s) => this.camera.fitSpan(s), (x, y) => liftAt(w.def, x, y) / (PPU * FY));
    if (this.camera.zoom(shot && !shot.out ? shot.scale : this.camera.base)) this.scene.scale.set(this.camera.scale);
    if (shot && !shot.out) { this.camera.follow(w.dims.w, w.dims.h, [{ x: shot.x, y: this.camera.centreForTop(shot.top) }], false, dt, rise, sink); return; }
    this.camera.follow(w.dims.w, w.dims.h, spots, mine !== 1, dt, rise, sink, this.landmarkKeep(w, spots));
  }

  private fxMs = 0;
  /** The last draw's effects pass, ms, and the event-born effects alive (the VFX Lab's metrics). */
  fxLastMs = 0;
  get fxLive(): number { return this.vfx.live; }
  private atkShake = 0;
  private lastCt = 0;
  private lastSimT = -1;
  private stillSince = 0;
  /** For the debug line: the effects' cost and the actor frame cache. */
  debug(): string { return `fx ${(stats.fills / 1000).toFixed(1)}k fills ${this.fxMs.toFixed(1)}ms  frames ${this.frames.size} (${this.frames.painted} painted)  deaths ${this.deaths.count}  view ${this.camera.w}x${this.camera.h}${this.camera.following ? ' follow' : ''}`; }

  private ownerOf(w: World, i: number): number {
    for (let k = 0; k < MAX_SEATS; k++) if (w.seats.double[k] === i) return k;
    return 0;
  }

  /** The quantized rig state of body i: what its cached frame is keyed by. */
  private rigState(w: World, i: number, t: number, ct: number): RigState {
    const b = w.bodies, s = this.rig, kind = this.rigOf(w, i), arch = b.arch[i];
    s.kind = kind; s.seed = i & 1; s.variant = 0; s.pal = 0; s.hd = kind === 'wizard' && this.wizardHd ? 1 : 0;
    s.punch = -1; s.smash = -1; s.draw = 0; s.atk = -1; s.hold = 0; s.hitT = NaN; s.swing = 0; s.shot = 0; s.shotT = 0; s.prep = 0; s.cast = 0; s.vx = 0; s.vy = 0;
    // a Double is its owner's wizard (drawn translucent and violet-tinted by the sprite)
    const owner = b.kind[i] === KIND.double ? this.ownerOf(w, i) : i;
    // a conjured weapon or wand replaces the staff (a Double keeps the staff: only seats draw weapons)
    s.bare = kind === 'wizard' && i < MAX_SEATS && (w.seats.weapon[i] || w.seats.wand[i]) ? 1 : 0;
    s.weapon = kind === 'wizard' && i < MAX_SEATS ? w.seats.weapon[i] : 0;
    s.infuse = s.weapon ? infusion(s.weapon, extrasOf(w.seats.weaponEls, i, s.weapon)).mat : 0;
    s.guard = kind === 'wizard' && i < MAX_SEATS ? w.seats.guard[i] : 0;
    s.block = kind === 'wizard' && i < MAX_SEATS && w.seats.guard[i] ? w.seats.guardT[i] : 0;
    if (kind === 'wizard') s.pal = owner % 4;
    else if (b.kind[i] === KIND.enemy || b.kind[i] === KIND.none) { // none: an enemy that just died (onDeath)
      if (arch === ARCH.shieldbearer) { s.pal = 5; s.variant = 5; }
      else if (arch === ARCH.grabber) { s.pal = 4; s.variant = 4; }
      else if (arch === ARCH.imp) { s.pal = 3; s.variant = 3; }
      else if (arch === ARCH.straw || w.yard?.tag[i] === YTAG.goblin) { s.pal = 6; s.variant = 0; } // the tutorial's straw goblin; the yard's, animated
      else if (arch === ARCH.bramble) { s.variant = b.r[i] >= 0.65 ? 1 : 0; s.seed = i & 3; }
      else { s.pal = i % 3; s.variant = kind === 'goblin' ? i % 3 : 0; }
    }
    // facing in 16 directions; the dummy faces the camera
    s.face = kind === 'dummy' || kind === 'bramble' || kind === 'sack' ? Math.PI / 2 : (Math.round(b.face[i] * 16) / 16) * TAU;
    const sp = this.spd[i];
    s.spd = sp < 0.15 ? 0 : sp < 0.6 ? 0.5 : 1;
    s.ph = s.spd ? (Math.round(mod(this.ph[i], TAU) / TAU * 8) / 8) * TAU : 0;
    s.faceT = b.face[i] * TAU; s.dist = this.dist[i]; s.turnPh = s.spd ? 0 : this.turnPh[i];
    s.idle = (Math.round(mod(ct * 2.6 + i, TAU) / TAU * 4) / 4) * TAU;
    if (kind === 'wizard' && s.spd) {
      const vx = (b.x[i] - this.prevBX[i]) * 60 * PPU;
      s.vx = vx > 25 ? 60 : vx < -25 ? -60 : 0;
    }
    if (owner < MAX_SEATS) { s.prep = Math.round(this.prepS[owner] * 2) / 2; s.cast = Math.round(this.castS[owner] * 2) / 2; s.shot = this.shot[owner]; s.shotT = t - this.shotAt[owner]; s.blow = this.blowK[owner]; s.combo = this.combo[owner]; }
    s.charge = kind === 'wizard' && i < MAX_SEATS && w.seats.handT[i] > TAP ? Math.max(0.01, heavyCharge(w.seats.handT[i])) : 0;
    s.aimed = kind === 'wizard' && i < MAX_SEATS && w.seats.weapon[i] === EL.ice ? this.aimedAt(w, i) : 0;
    // hit: a squash and a white flash, soft while a beam keeps hitting
    const fa = t - this.flashT[i];
    s.flash = fa < 0 ? 0 : this.flashSoft[i] ? (fa < 0.08 ? 4 : 0) : fa < 0.05 ? 16 : fa < 0.1 ? 9 : fa < 0.18 ? 4 : 0;
    s.sq = fa >= 0 && fa < 0.15 ? (kind === 'dummy' ? (fa < 0.07 ? 0.3 : -0.3) : 0.3) : 0;
    // statuses
    s.dead = b.downed[i] ? 1 : b.down[i] > 0 ? 0.7 : 0;
    s.burn = b.burn[i] > 0 ? (b.burnPool[i] < 10 ? 0.5 : 1) : 0;
    s.burnF = s.burn ? Math.floor(ct * 16) % 4 : 0;
    s.wet = b.wet[i] > 0 ? Math.max(0.3, b.soak[i] > 0 ? b.soak[i] : 1) : 0; // damp drips lightly, soaked heavily (hit.ts soak)
    s.wetF = s.wet ? Math.floor(ct * 9) % 6 : 0;
    s.frozen = b.frozen[i] > 0 ? (b.frozen[i] < 12 ? 0.67 : Math.min(1, Math.ceil(Math.max(0, 150 - b.frozen[i]) / 6) / 3 || 0.34)) : 0;
    s.chill = Math.round(b.chill[i] * 4) / 4;
    s.shock = b.stun[i] > 0 ? Math.floor(ct * 26) % 2 : 0;
    if (b.heldBy[i] >= 0) s.sq = Math.floor(ct * 12) % 2 ? 0.2 : -0.2; // struggling in a grab
    // enemy attack poses, from the sim's attack state (art/enemy-attacks.ts)
    if (b.kind[i] === KIND.enemy) {
      const k = attackK(w, i);
      // a new swing starts when an attack begins or its clock jumps back (a fresh wind-up); the count picks the
      // sprite's attack variant. Counted here, not from sim ticks: a chill pauses the attack clock.
      const h = hitT(w, i), was = this.lastHitT[i];
      if (h === h && !(was === was && h >= was - 0.3)) this.swingN[i] = (this.swingN[i] + 1) & 0xffff;
      this.lastHitT[i] = h; s.swing = this.swingN[i];
      // the sprite's recovery plays to the clip's end even when the sim's cooldown ends first (a cut snaps back);
      // art/sprites.ts drops to walk or idle once the clip is over
      if (h === h) { s.hitT = h; this.hitAt[i] = h >= 0 ? ct - h : NaN; }
      else s.hitT = ct - this.hitAt[i] < 3 ? ct - this.hitAt[i] : NaN;
      if (kind === 'soldier') {
        s.variant = w.yard?.tag[i] === YTAG.mallet ? 1 : 2; s.pal = s.variant === 1 ? 0 : 1;
        if (s.variant === 1) s.smash = k;
        else { s.atk = k; if (b.ai[i] === AI.windup) s.draw = 1; }
      } else if (kind === 'brute') s.smash = k;
      else if (kind === 'archer') {
        const A = ARCHETYPES[arch];
        if (b.ai[i] === AI.windup) s.draw = Math.round(Math.min(1, b.aiT[i] / Math.max(1, A.windup * 60)) * 4) / 4;
        s.atk = k;
      } else {
        s.atk = k;
        // goblin-sized bodies crouch into the wind-up and stretch into the blow (it reads from any side)
        if (k >= 0 && s.flash === 0) s.sq = k < 0.5 ? Math.round(k * 4) / 10 : k <= 0.6 ? -0.2 : 0;
      }
      if (arch === ARCH.grabber) {
        if (b.ai[i] === AI.dash) s.spd = 1;
        if (b.ai[i] === AI.grab && b.holding[i] >= 0) { s.atk = -1; s.hold = Math.floor(ct * 6) % 2 ? 2 : 1; }
      }
    }
    return s;
  }
}
